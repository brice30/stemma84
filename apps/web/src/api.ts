/**
 * Calls to the Stemma84 server.
 *
 * - Requests that change something send the CSRF token received at sign-in
 *   (header X-CSRF-Token): the server refuses them otherwise.
 * - Errors come back as ApiError with the server's stable code
 *   ("invalid_credentials"...), translated by the screens with t("error.<code>").
 */
import { apiUrl } from "./treeBase.ts";

let csrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown>;

  constructor(status: number, code: string, details: Record<string, unknown> = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** Listeners told when the server says the session is over (to show the sign-in screen). */
const signedOutListeners = new Set<() => void>();
export function onSignedOut(listener: () => void): () => void {
  signedOutListeners.add(listener);
  return () => signedOutListeners.delete(listener);
}

/**
 * Envoie un gros fichier tel quel (application/octet-stream), avec la
 * progression : fetch ne la donne pas pour un envoi, XMLHttpRequest si.
 */
export function uploadFile<T>(url: string, file: Blob, onProgress: (fraction: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", apiUrl(url));
    request.setRequestHeader("Content-Type", "application/octet-stream");
    if (csrfToken) request.setRequestHeader("X-CSRF-Token", csrfToken);
    request.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    request.onerror = () => reject(new ApiError(0, "upload_failed"));
    request.onload = () => {
      let data: Record<string, unknown> | null = null;
      try {
        data = JSON.parse(request.responseText) as Record<string, unknown>;
      } catch {
        data = null;
      }
      if (request.status >= 200 && request.status < 300) resolve(data as T);
      else reject(new ApiError(request.status, String(data?.error ?? `http_${request.status}`), data ?? {}));
    };
    request.send(file);
  });
}

export async function api<T = unknown>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET" && csrfToken) headers["X-CSRF-Token"] = csrfToken;
  const response = await fetch(apiUrl(url), {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
  });
  const data = response.headers.get("content-type")?.includes("json") ? await response.json() : null;
  if (!response.ok) {
    const code = (data as { error?: string } | null)?.error ?? `http_${response.status}`;
    if (response.status === 401 && code === "not_signed_in") signedOutListeners.forEach((l) => l());
    throw new ApiError(response.status, code, (data as Record<string, unknown>) ?? {});
  }
  return data as T;
}

/** Shared types of the answers. */
export type Role = "owner" | "editor" | "reader";
export type Obligation = "change_password" | "enable_two_factor" | null;

export interface User {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  /** « link » : consultation par lien de partage. */
  kind: "account" | "link";
  totpEnabled: boolean;
  mustChangePassword: boolean;
  /** Une clé de secours est prête en cas de mot de passe oublié. */
  hasResetKey: boolean;
  /** Accès limité à une branche de l'arbre ; null : tout l'arbre. */
  branch: { personId: string; kind: string } | null;
  /** Peut brancher son IA. */
  ai: boolean;
  /** Lecteur ou lien autorisé à écrire au propriétaire (« Je sais quelque chose »). */
  contributes: boolean;
}

/**
 * Compte limité à une branche : le serveur refuse l'import, l'historique, les
 * fusions, le rangement… Les écrans ne proposent donc pas ces actions.
 */
let limitedToBranch = false;
export const isLimitedToBranch = (): boolean => limitedToBranch;
export const setLimitedToBranch = (value: boolean): void => void (limitedToBranch = value);

/** Ce visiteur peut écrire au propriétaire : ses fiches montrent « Je sais quelque chose ». */
let contributes = false;
export const canContribute = (): boolean => contributes;
export const setCanContribute = (value: boolean): void => void (contributes = value);

/** Vrai quand l'application Windows a ouvert l'arbre sans mot de passe : rien à déconnecter ni à changer. */
let withoutPassword = false;
export const isWithoutPassword = (): boolean => withoutPassword;
export const setWithoutPassword = (value: boolean): void => void (withoutPassword = value);

export interface AuthStatus {
  setupRequired: boolean;
  /** Version du serveur, connue avant la connexion. */
  version?: string;
  /** Sauvegardes trouvées alors que la base est vide (première installation : 0). */
  existingBackups?: number;
  /** Premier démarrage d'un serveur ouvert au réseau : le code d'installation est demandé. */
  setupCodeRequired?: boolean;
  /** Application Windows : seule, ou reliée à un serveur. Absent sur un serveur. */
  desktop?: "alone" | "server";
  /** Application Windows qui travaille seule : elle ouvre l'arbre elle-même, sans mot de passe. */
  opensAlone?: boolean;
  user: User | null;
  csrfToken: string | null;
  obligation: Obligation;
}

export interface SignedIn {
  user: User;
  csrfToken: string;
  obligation: Obligation;
}
