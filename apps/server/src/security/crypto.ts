/**
 * Small cryptographic helpers, built on node:crypto only (no dependency).
 *
 * - Passwords are stored as a scrypt hash: a slow, memory-hard function, so
 *   that a stolen database cannot be brute-forced quickly.
 * - Tokens (session cookies, access tokens, recovery codes) are random and only
 *   their SHA-256 is stored.
 * - Comparisons of secrets are done in constant time.
 */
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";

/** scrypt cost parameters. N = 2^15 takes about 50-100 ms on a NAS. */
const SCRYPT = { N: 32768, r: 8, p: 1, keyLength: 64 } as const;

function scrypt(password: string, salt: Buffer, N: number, r: number, p: number, length: number): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCallback(password.normalize("NFC"), salt, length, { N, r, p, maxmem: 128 * N * r * 2 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );
}

/** Hash to store for a password: "scrypt$N$r$p$salt$hash" (base64). */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, SCRYPT.N, SCRYPT.r, SCRYPT.p, SCRYPT.keyLength);
  return ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, n, r, p, salt, hash] = stored.split("$");
  if (algo !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const key = await scrypt(password, Buffer.from(salt, "base64"), Number(n), Number(r), Number(p), expected.length);
  return timingSafeEqual(key, expected);
}

/**
 * A hash computed for nothing, used when the account does not exist, so that
 * the answer takes the same time and does not reveal which names exist.
 */
let decoy: Promise<string> | null = null;
export async function spendPasswordTime(password: string): Promise<void> {
  decoy ??= hashPassword("decoy-password-never-used");
  await verifyPassword(password, await decoy);
}

/** Why a new password is refused, or null when it is acceptable. */
export function passwordProblem(password: string, username?: string): string | null {
  if (password.length < 12) return "password_too_short";
  if (password.length > 256) return "password_too_long";
  if (username && password.toLowerCase().includes(username.toLowerCase())) return "password_contains_username";
  if (/^(.)\1+$/.test(password)) return "password_too_simple";
  return null;
}

/** Random token, URL-safe, 256 bits by default. */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function sha256(text: string | Buffer): string {
  return createHash("sha256").update(text).digest("hex");
}

/** Constant-time string comparison. */
export function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
