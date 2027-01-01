/**
 * Accounts and sessions, on top of the tables of migration 002.
 * The HTTP side (cookies, routes) is in routes/auth.ts and auth/guard.ts.
 */
import { randomInt, randomUUID } from "node:crypto";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { BRANCH_KINDS, type Branch, type BranchKind } from "../privacy/branch.ts";
import type { ReaderShows } from "../privacy/reader-view.ts";
import { transaction } from "../tree/write.ts";
import { hashPassword, randomToken, sameSecret, sha256 } from "../security/crypto.ts";

export type Role = "owner" | "editor" | "reader";

export interface User {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  /** « account » : compte avec mot de passe ; « link » : lien de partage (lecture seule). */
  kind: "account" | "link";
  totpEnabled: boolean;
  mustChangePassword: boolean;
  /** Une clé de secours est prête en cas de mot de passe oublié. */
  hasResetKey: boolean;
  /** Lecteur ou lien : ce que le propriétaire a choisi de lui montrer en plus. */
  shows: ReaderShows;
  /** Accès limité à une branche de l'arbre ; null : tout l'arbre (toujours, pour le propriétaire). */
  branch: Branch | null;
  /** Lecteur ou lien autorisé à écrire au propriétaire (« Je sais quelque chose »). */
  contributes: boolean;
  /** Peut brancher son IA : le propriétaire, et les éditeurs à qui il l'a permis. */
  ai: boolean;
}

/** Full row, with the secrets, for the sign-in code only. */
export interface UserRow extends User {
  passwordHash: string;
  totpSecret: string | null;
  totpLastStep: number | null;
  recoveryCodes: string[];
  resetKey: string | null;
}

const showsOf = (row: Record<string, unknown>): ReaderShows => ({
  living: row.shows_living === 1,
  privatePeople: row.shows_private_people === 1,
  privateActs: row.shows_private_acts === 1,
});

/** Une limite incomplète reste une limite : la branche est alors vide, jamais l'arbre entier. */
const branchOf = (row: Record<string, unknown>): Branch | null =>
  row.role === "owner" || (row.branch_person_id === null && row.branch_kind === null)
    ? null
    : { personId: String(row.branch_person_id ?? ""), kind: BRANCH_KINDS.includes(row.branch_kind as BranchKind) ? (row.branch_kind as BranchKind) : "descendants" };
const aiOf = (row: Record<string, unknown>) => row.role === "owner" || (row.role === "editor" && row.ai_allowed === 1);
const contributesOf = (row: Record<string, unknown>) => row.role === "reader" && row.can_contribute === 1;

function toUserRow(row: Record<string, unknown>): UserRow {
  return {
    id: String(row.id),
    username: String(row.username),
    displayName: String(row.display_name),
    role: row.role as Role,
    kind: row.kind === "link" ? "link" : "account",
    totpEnabled: row.totp_enabled === 1,
    mustChangePassword: row.must_change_password === 1,
    hasResetKey: Boolean(row.reset_key),
    resetKey: (row.reset_key as string | null) ?? null,
    shows: showsOf(row),
    branch: branchOf(row),
    ai: aiOf(row),
    contributes: contributesOf(row),
    passwordHash: String(row.password_hash),
    totpSecret: (row.totp_secret as string | null) ?? null,
    totpLastStep: (row.totp_last_step as number | null) ?? null,
    recoveryCodes: row.recovery_codes ? (JSON.parse(String(row.recovery_codes)) as string[]) : [],
  };
}

/** Public view of a user (no secrets). */
export function publicUser(u: UserRow): User {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    role: u.role,
    kind: u.kind,
    totpEnabled: u.totpEnabled,
    mustChangePassword: u.mustChangePassword,
    hasResetKey: u.hasResetKey,
    shows: u.shows,
    branch: u.branch,
    ai: u.ai,
    contributes: u.contributes,
  };
}

export function countUsers(db: DatabaseSync): number {
  return Number(db.prepare("SELECT COUNT(*) AS n FROM users").get()?.n ?? 0);
}

export function findUserByName(db: DatabaseSync, username: string): UserRow | null {
  const row = db
    .prepare("SELECT * FROM users WHERE lower(username) = lower(?) AND disabled_at IS NULL AND kind = 'account'")
    .get(username.trim());
  return row ? toUserRow(row) : null;
}

export function findUserById(db: DatabaseSync, id: string): UserRow | null {
  const row = db
    .prepare("SELECT * FROM users WHERE id = ? AND disabled_at IS NULL AND (link_expires_at IS NULL OR link_expires_at > ?)")
    .get(id, new Date().toISOString());
  return row ? toUserRow(row) : null;
}

// ---------------------------------------------------------------------------
// Comptes gérés par le propriétaire, et liens de partage
// ---------------------------------------------------------------------------

/** Le propriétaire de l'arbre (un seul, tenu par la base). */
export function findOwner(db: DatabaseSync): UserRow | null {
  const row = db.prepare("SELECT id FROM users WHERE role = 'owner' AND kind = 'account' AND disabled_at IS NULL ORDER BY created_at LIMIT 1").get();
  return row ? findUserById(db, String(row.id)) : null;
}

export interface AccountSummary {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  kind: "account" | "link";
  createdAt: string;
  disabled: boolean;
  expiresAt: string | null;
  expired: boolean;
  lastSeenAt: string | null;
  totpEnabled: boolean;
  mustChangePassword: boolean;
  shows: ReaderShows;
  /** `personName` : null quand la personne de départ n'est plus dans l'arbre (l'accès ne montre alors rien). */
  branch: (Branch & { personName: string | null }) | null;
  ai: boolean;
  contributes: boolean;
}

export function listAccounts(db: DatabaseSync): AccountSummary[] {
  const now = new Date().toISOString();
  const nameOf = db.prepare(
    "SELECT trim(n.surname || ' ' || n.given) AS name FROM persons p JOIN person_names n ON n.person_id = p.id AND n.position = 0 AND n.deleted_at IS NULL WHERE p.id = ? AND p.deleted_at IS NULL",
  );
  const named = (branch: Branch | null) => branch && { ...branch, personName: (nameOf.get(branch.personId)?.name as string | undefined) ?? null };
  return (
    db
      .prepare(
        `SELECT u.*, (SELECT MAX(s.last_seen_at) FROM sessions s WHERE s.user_id = u.id) AS last_seen
         FROM users u ORDER BY u.kind, u.role = 'owner' DESC, lower(u.display_name)`,
      )
      .all() as Record<string, unknown>[]
  ).map((r) => ({
    id: String(r.id),
    username: String(r.username),
    displayName: String(r.display_name),
    role: r.role as Role,
    kind: r.kind === "link" ? "link" : "account",
    createdAt: String(r.created_at),
    disabled: r.disabled_at !== null,
    expiresAt: (r.link_expires_at as string | null) ?? null,
    expired: r.link_expires_at !== null && String(r.link_expires_at) <= now,
    lastSeenAt: (r.last_seen as string | null) ?? null,
    totpEnabled: r.totp_enabled === 1,
    mustChangePassword: r.must_change_password === 1,
    shows: showsOf(r),
    branch: named(branchOf(r)),
    ai: aiOf(r),
    contributes: contributesOf(r),
  }));
}

/** Mot de passe provisoire lisible (sans 0/O, 1/l/I), à changer à la première connexion. */
export function temporaryPassword(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const group = () => Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join("");
  return [group(), group(), group(), group()].join("-");
}

/** Crée un lien de partage (compte lecteur sans mot de passe) ; renvoie le jeton, montré une seule fois. */
export async function createShareLink(db: DatabaseSync, input: { label: string; expiresAt: string | null }): Promise<{ id: string; token: string }> {
  const token = randomToken();
  const id = randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO users (id, username, display_name, password_hash, role, kind, link_token_hash, link_expires_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'reader', 'link', ?, ?, ?, ?)`,
  ).run(id, `lien-${id.slice(0, 8)}`, input.label.trim(), await hashPassword(randomToken()), sha256(token), input.expiresAt, now, now);
  return { id, token };
}

/** Le compte d'un lien de partage valide (actif, pas expiré), d'après le jeton reçu. */
export function findShareLink(db: DatabaseSync, token: string): UserRow | null {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const row = db
    .prepare(
      `SELECT * FROM users WHERE kind = 'link' AND link_token_hash = ? AND disabled_at IS NULL
         AND (link_expires_at IS NULL OR link_expires_at > ?)`,
    )
    .get(sha256(token), new Date().toISOString());
  return row ? toUserRow(row) : null;
}

export function updateAccount(db: DatabaseSync, id: string, changes: { role?: Role; displayName?: string; disabled?: boolean; shows?: ReaderShows; branch?: Branch | null; ai?: boolean; contributes?: boolean }): void {
  const now = new Date().toISOString();
  if (changes.branch !== undefined) {
    db.prepare("UPDATE users SET branch_person_id = ?, branch_kind = ?, updated_at = ? WHERE id = ?").run(changes.branch?.personId ?? null, changes.branch?.kind ?? null, now, id);
  }
  if (changes.ai !== undefined) db.prepare("UPDATE users SET ai_allowed = ?, updated_at = ? WHERE id = ?").run(Number(changes.ai), now, id);
  if (changes.contributes !== undefined) db.prepare("UPDATE users SET can_contribute = ?, updated_at = ? WHERE id = ?").run(Number(changes.contributes), now, id);
  if (changes.shows) {
    db.prepare("UPDATE users SET shows_living = ?, shows_private_people = ?, shows_private_acts = ?, updated_at = ? WHERE id = ?").run(
      Number(changes.shows.living),
      Number(changes.shows.privatePeople),
      Number(changes.shows.privateActs),
      now,
      id,
    );
  }
  if (changes.role) db.prepare("UPDATE users SET role = ?, updated_at = ? WHERE id = ?").run(changes.role, now, id);
  if (changes.displayName) db.prepare("UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?").run(changes.displayName.trim(), now, id);
  if (changes.disabled !== undefined) {
    db.prepare("UPDATE users SET disabled_at = ?, updated_at = ? WHERE id = ?").run(changes.disabled ? now : null, now, id);
    if (changes.disabled) db.prepare("DELETE FROM sessions WHERE user_id = ?").run(id);
  }
}

/** Efface un compte ou un lien, avec ses sessions et ses jetons (le journal d'activité garde son nom). */
export function deleteAccount(db: DatabaseSync, id: string): void {
  db.prepare("DELETE FROM sessions WHERE user_id = ?").run(id);
  db.prepare("DELETE FROM api_tokens WHERE user_id = ?").run(id);
  db.prepare("DELETE FROM users WHERE id = ?").run(id);
}

/** Sign-in names: letters, digits, dot, dash, underscore; 3 to 40 characters. */
export function usernameProblem(username: string): string | null {
  return /^[\p{L}\p{N}._-]{3,40}$/u.test(username.trim()) ? null : "invalid_username";
}

export async function createUser(
  db: DatabaseSync,
  /** password null : compte d'un PC qui travaille seul, ouvert par l'application elle-même. */
  input: { username: string; displayName: string; password: string | null; role: Role },
): Promise<UserRow> {
  const now = new Date().toISOString();
  const id = randomUUID();
  db.prepare(
    `INSERT INTO users (id, username, display_name, password_hash, role, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, input.username.trim(), input.displayName.trim(), input.password === null ? NO_PASSWORD : await hashPassword(input.password), input.role, now, now);
  return findUserById(db, id)!;
}

/** À la place de l'empreinte : aucun mot de passe n'ouvre ce compte (verifyPassword refuse toujours). */
export const NO_PASSWORD = "none";

/** Retire le mot de passe, et ce qui va avec, d'un compte que l'application Windows ouvre seule. */
export function removePassword(db: DatabaseSync, userId: string): void {
  db.prepare(
    `UPDATE users SET password_hash = ?, must_change_password = 0, totp_enabled = 0, totp_secret = NULL, totp_last_step = NULL,
     recovery_codes = NULL, reset_key = NULL, updated_at = ? WHERE id = ?`,
  ).run(NO_PASSWORD, new Date().toISOString(), userId);
}

/** Ce qui donne accès à l'arbre, parents avant enfants. */
const ACCESS_TABLES = ["users", "sessions", "oauth_clients", "oauth_requests", "oauth_grants", "api_tokens", "sync_devices", "login_failures",
  // Les messages reçus depuis restent, et ceux qu'on a effacés ne reviennent pas.
  "contributions"];
export type AccessRows = Record<string, Record<string, SQLInputValue>[]>;

/** Comptes, liens, sessions, jetons et portables reliés, avant une restauration. */
export const readAccess = (db: DatabaseSync): AccessRows =>
  Object.fromEntries(ACCESS_TABLES.map((t) => [t, db.prepare(`SELECT * FROM ${t}`).all() as Record<string, SQLInputValue>[]]));

/** Les remet à la place de ceux de la sauvegarde : rien de ce qui a été retiré depuis ne revient. */
export function writeAccess(db: DatabaseSync, rows: AccessRows): void {
  db.exec("PRAGMA foreign_keys = OFF");
  try {
    transaction(db, () => {
      for (const table of ACCESS_TABLES) {
        db.exec(`DELETE FROM ${table}`);
        for (const row of rows[table] ?? []) {
          const names = Object.keys(row);
          db.prepare(`INSERT INTO ${table} (${names.join(", ")}) VALUES (${names.map(() => "?").join(", ")})`).run(...names.map((n) => row[n]!));
        }
      }
      db.exec("UPDATE proposals SET token_id = NULL WHERE token_id NOT IN (SELECT id FROM api_tokens)");
    });
  } finally {
    db.exec("PRAGMA foreign_keys = ON");
  }
}

/**
 * Archive d'un PC sans mot de passe, restaurée ici : son propriétaire prend
 * l'identifiant et le mot de passe de celui d'avant, sinon personne ne pourrait plus se connecter.
 */
export function keepCredentials(db: DatabaseSync, before: UserRow | null): void {
  const owner = findOwner(db);
  if (!owner || owner.passwordHash !== NO_PASSWORD || !before || before.passwordHash === NO_PASSWORD) return;
  const taken = db.prepare("SELECT 1 FROM users WHERE username = ? COLLATE NOCASE AND id <> ?").get(before.username, owner.id);
  db.prepare(
    `UPDATE users SET username = ?, display_name = ?, password_hash = ?, must_change_password = ?, totp_enabled = ?, totp_secret = ?,
     totp_last_step = ?, recovery_codes = ?, reset_key = ?, updated_at = ? WHERE id = ?`,
  ).run(
    taken ? owner.username : before.username,
    before.displayName,
    before.passwordHash,
    before.mustChangePassword ? 1 : 0,
    before.totpEnabled ? 1 : 0,
    before.totpSecret,
    before.totpLastStep,
    JSON.stringify(before.recoveryCodes),
    before.resetKey,
    new Date().toISOString(),
    owner.id,
  );
  deleteAllSessions(db, owner.id);
}

export async function setPassword(db: DatabaseSync, userId: string, password: string, mustChange = false): Promise<void> {
  db.prepare("UPDATE users SET password_hash = ?, must_change_password = ?, updated_at = ? WHERE id = ?").run(
    await hashPassword(password),
    mustChange ? 1 : 0,
    new Date().toISOString(),
    userId,
  );
}

// ---------------------------------------------------------------------------
// Two-factor authentication
// ---------------------------------------------------------------------------

export function setPendingTotpSecret(db: DatabaseSync, userId: string, secret: string): void {
  db.prepare("UPDATE users SET totp_secret = ?, totp_enabled = 0, updated_at = ? WHERE id = ?").run(
    secret,
    new Date().toISOString(),
    userId,
  );
}

/** Letters and digits that cannot be confused when read on paper (no 0/o, 1/l/i). */
const PAPER_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const paperCode = (groups: number) =>
  Array.from({ length: groups }, () => Array.from({ length: 5 }, () => PAPER_ALPHABET[randomInt(PAPER_ALPHABET.length)]).join("")).join("-");

/** Nouvelle clé de secours (99 bits) ; l'ancienne ne vaut plus. Montrée une seule fois : seule son empreinte est gardée. */
export function createResetKey(db: DatabaseSync, userId: string): string {
  const key = paperCode(4);
  db.prepare("UPDATE users SET reset_key = ?, updated_at = ? WHERE id = ?").run(resetKeyHash(key), new Date().toISOString(), userId);
  return key;
}
/** Tapée depuis une feuille : majuscules, espaces et tirets n'ont pas d'importance. */
const resetKeyHash = (typed: string) => sha256(typed.toLowerCase().replace(/[^a-z0-9]/g, ""));
export const isResetKey = (user: UserRow, typed: string): boolean => user.resetKey !== null && sameSecret(user.resetKey, resetKeyHash(typed));

/** Change le mot de passe avec la clé de secours, qui ne sert plus ensuite. */
export async function resetWithKey(db: DatabaseSync, user: UserRow, password: string): Promise<boolean> {
  const hash = await hashPassword(password);
  // La clé est vérifiée et retirée d'un coup : deux demandes en même temps ne passent pas toutes les deux.
  const done = db
    .prepare("UPDATE users SET password_hash = ?, must_change_password = 0, reset_key = NULL, updated_at = ? WHERE id = ? AND reset_key = ?")
    .run(hash, new Date().toISOString(), user.id, user.resetKey);
  return done.changes === 1;
}

/** Turns 2FA on and returns ten single-use recovery codes, shown once. */
export function enableTotp(db: DatabaseSync, userId: string, step: number): string[] {
  const codes = Array.from({ length: 10 }, () => paperCode(2));
  db.prepare(
    "UPDATE users SET totp_enabled = 1, totp_last_step = ?, recovery_codes = ?, updated_at = ? WHERE id = ?",
  ).run(step, JSON.stringify(codes.map((c) => sha256(c))), new Date().toISOString(), userId);
  return codes;
}

export function disableTotp(db: DatabaseSync, userId: string): void {
  db.prepare(
    "UPDATE users SET totp_enabled = 0, totp_secret = NULL, totp_last_step = NULL, recovery_codes = NULL, updated_at = ? WHERE id = ?",
  ).run(new Date().toISOString(), userId);
}

export function recordTotpStep(db: DatabaseSync, userId: string, step: number): void {
  db.prepare("UPDATE users SET totp_last_step = ? WHERE id = ?").run(step, userId);
}

/** Uses a recovery code if it is valid; each code works once. */
export function useRecoveryCode(db: DatabaseSync, user: UserRow, code: string): boolean {
  const hash = sha256(code.trim().toLowerCase());
  if (!user.recoveryCodes.includes(hash)) return false;
  const left = user.recoveryCodes.filter((c) => c !== hash);
  db.prepare("UPDATE users SET recovery_codes = ? WHERE id = ?").run(JSON.stringify(left), user.id);
  return true;
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export interface Session {
  id: string;
  userId: string;
  csrfToken: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  remember: boolean;
  userAgent: string | null;
  ip: string | null;
}

function toSession(row: Record<string, unknown>): Session {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    csrfToken: String(row.csrf_token),
    createdAt: String(row.created_at),
    lastSeenAt: String(row.last_seen_at),
    expiresAt: String(row.expires_at),
    remember: row.remember === 1,
    userAgent: (row.user_agent as string | null) ?? null,
    ip: (row.ip as string | null) ?? null,
  };
}

/** A session that is not "remembered" lasts at most this long. */
export const SHORT_SESSION_HOURS = 12;

/** Creates a session and returns the token to put in the cookie (never stored). */
export function createSession(
  db: DatabaseSync,
  userId: string,
  options: { remember: boolean; sessionDays: number; userAgent?: string; ip?: string },
): { token: string; session: Session } {
  const token = randomToken();
  const now = new Date();
  const expires = new Date(
    now.getTime() + (options.remember ? options.sessionDays * 24 : SHORT_SESSION_HOURS) * 3600_000,
  );
  db.prepare(
    `INSERT INTO sessions (id, user_id, csrf_token, created_at, last_seen_at, expires_at, remember, user_agent, ip)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    sha256(token),
    userId,
    randomToken(),
    now.toISOString(),
    now.toISOString(),
    expires.toISOString(),
    options.remember ? 1 : 0,
    options.userAgent?.slice(0, 300) ?? null,
    options.ip ?? null,
  );
  return { token, session: findSession(db, token)! };
}

/** Session for a cookie token, or null when unknown or expired (expired ones are deleted). */
export function findSession(db: DatabaseSync, token: string): Session | null {
  const row = db.prepare("SELECT * FROM sessions WHERE id = ?").get(sha256(token));
  if (!row) return null;
  const session = toSession(row);
  if (session.expiresAt <= new Date().toISOString()) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(session.id);
    return null;
  }
  return session;
}

/**
 * Notes that the session is in use. A remembered session is extended (it ends
 * after sessionDays without any visit). Written at most once a minute.
 */
export function touchSession(db: DatabaseSync, session: Session, sessionDays: number): void {
  const now = Date.now();
  if (now - Date.parse(session.lastSeenAt) < 60_000) return;
  const expires = session.remember ? new Date(now + sessionDays * 24 * 3600_000).toISOString() : session.expiresAt;
  db.prepare("UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?").run(
    new Date(now).toISOString(),
    expires,
    session.id,
  );
}

export function listSessions(db: DatabaseSync, userId: string): Session[] {
  return db
    .prepare("SELECT * FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY last_seen_at DESC")
    .all(userId, new Date().toISOString())
    .map(toSession);
}

export function deleteSession(db: DatabaseSync, sessionId: string, userId: string): boolean {
  return Number(db.prepare("DELETE FROM sessions WHERE id = ? AND user_id = ?").run(sessionId, userId).changes) > 0;
}

/** Signs a user out everywhere (after a password change or a reset), except one session if given. */
export function deleteAllSessions(db: DatabaseSync, userId: string, except?: string): void {
  db.prepare("DELETE FROM sessions WHERE user_id = ? AND id <> ?").run(userId, except ?? "");
}

/**
 * Coupe les accès qui ne passent pas par le mot de passe : jetons et connecteurs de l'IA, clés des
 * portables reliés. Changer le mot de passe seul ne les arrête pas. Rend le nombre d'accès coupés.
 */
export function cutOtherAccess(db: DatabaseSync, userId: string): number {
  const now = new Date().toISOString();
  db.exec("SAVEPOINT cut_access");
  try {
    // Les jetons courts d'un connecteur partent avec lui : ils ne comptent pas à part.
    db.prepare("DELETE FROM api_tokens WHERE user_id = ? AND grant_id IS NOT NULL").run(userId);
    const cut = [
      "UPDATE oauth_grants SET revoked_at = ?, refresh_hash = NULL, code_hash = NULL WHERE user_id = ? AND revoked_at IS NULL",
      "UPDATE api_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL",
      "UPDATE sync_devices SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL",
    ].reduce((n, sql) => n + Number(db.prepare(sql).run(now, userId).changes), 0);
    db.exec("RELEASE cut_access");
    return cut;
  } catch (error) {
    db.exec("ROLLBACK TO cut_access; RELEASE cut_access");
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Slowing down password guessing
// ---------------------------------------------------------------------------

/** Failures allowed before waiting. */
export const FREE_ATTEMPTS = 5;
/**
 * Pour un compte, toutes adresses confondues : bien plus, sinon un inconnu qui tape de mauvais
 * mots de passe empêcherait son propriétaire d'entrer. Chaque adresse reste arrêtée après FREE_ATTEMPTS.
 */
export const FREE_ATTEMPTS_ACCOUNT = 50;
const KNOWN_ADDRESS_DAYS = 90;

/** Ce qui compte les échecs d'une connexion : son adresse et le compte visé. */
export const attemptKeys = (username: string, ip: string): string[] => [`user:${username.toLowerCase()}`, `ip:${ip}`];

/** Attente avant un nouvel essai. Une adresse d'où ce compte s'est connecté récemment ne répond que de ses propres échecs. */
export function loginWait(db: DatabaseSync, username: string, ip: string): number {
  const since = new Date(Date.now() - KNOWN_ADDRESS_DAYS * 24 * 3600_000).toISOString();
  const known = db.prepare("SELECT 1 FROM audit_log WHERE action = 'login' AND username = ? COLLATE NOCASE AND ip = ? AND at > ? LIMIT 1").get(username, ip, since);
  return lockedFor(db, known ? [`ip:${ip}`] : attemptKeys(username, ip));
}

/** Seconds to wait before the next attempt is allowed for any of the keys, or 0. */
export function lockedFor(db: DatabaseSync, keys: string[]): number {
  const now = Date.now();
  let wait = 0;
  for (const key of keys) {
    const row = db.prepare("SELECT locked_until FROM login_failures WHERE key = ?").get(key);
    const until = row?.locked_until ? Date.parse(String(row.locked_until)) : 0;
    if (until > now) wait = Math.max(wait, Math.ceil((until - now) / 1000));
  }
  return wait;
}

/**
 * Records a failure. After FREE_ATTEMPTS failures (FREE_ATTEMPTS_ACCOUNT for an account), each new one locks the key
 * for 1, 2, 4, 8... minutes, at most one hour. Counts restart after a day
 * without failure.
 */
export function recordFailure(db: DatabaseSync, keys: string[]): void {
  const now = new Date();
  for (const key of keys) {
    const row = db.prepare("SELECT failures, last_failure_at FROM login_failures WHERE key = ?").get(key);
    const stale = row && now.getTime() - Date.parse(String(row.last_failure_at)) > 24 * 3600_000;
    const failures = row && !stale ? Number(row.failures) + 1 : 1;
    const free = key.startsWith("user:") ? FREE_ATTEMPTS_ACCOUNT : FREE_ATTEMPTS;
    const minutes = failures >= free ? Math.min(2 ** (failures - free), 60) : 0;
    const lockedUntil = minutes ? new Date(now.getTime() + minutes * 60_000).toISOString() : null;
    db.prepare(
      `INSERT INTO login_failures (key, failures, last_failure_at, locked_until) VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET failures = excluded.failures,
         last_failure_at = excluded.last_failure_at, locked_until = excluded.locked_until`,
    ).run(key, failures, now.toISOString(), lockedUntil);
  }
}

export function clearFailures(db: DatabaseSync, keys: string[]): void {
  for (const key of keys) db.prepare("DELETE FROM login_failures WHERE key = ?").run(key);
}

// ---------------------------------------------------------------------------
// Personal access tokens (MCP)
// ---------------------------------------------------------------------------

export function findApiToken(
  db: DatabaseSync,
  token: string,
): { id: string; userId: string; scope: "read" | "propose" } | null {
  const row = db
    .prepare("SELECT id, user_id, scope, grant_id FROM api_tokens WHERE token_hash = ? AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?)")
    .get(sha256(token), new Date().toISOString());
  if (!row) return null;
  const now = new Date().toISOString();
  db.prepare("UPDATE api_tokens SET last_used_at = ? WHERE id = ?").run(now, String(row.id));
  // Jeton OAuth : la dernière utilisation se lit sur l'accès (ses jetons courts sont remplacés chaque heure).
  if (row.grant_id) db.prepare("UPDATE oauth_grants SET last_used_at = ? WHERE id = ?").run(now, String(row.grant_id));
  return { id: String(row.id), userId: String(row.user_id), scope: row.scope as "read" | "propose" };
}
