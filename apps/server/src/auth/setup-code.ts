/**
 * Code d'installation : prouve que celui qui crée le compte propriétaire est bien celui qui a
 * installé le serveur. Sans lui, le premier inconnu arrivé sur l'adresse prendrait l'arbre.
 *
 * Il se lit là où seul l'installateur a accès : dans le journal du conteneur et dans le fichier
 * code-installation.txt du dossier des données. Un hébergeur peut aussi le fixer
 * (STEMMA_SETUP_CODE). Il disparaît avec la création du compte.
 *
 * Pas de code quand seul cet ordinateur atteint le serveur (application Windows, développement).
 */
import { randomInt } from "node:crypto";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { ServerConfig } from "../config.ts";
import { sameSecret, sha256 } from "../security/crypto.ts";

export const SETUP_CODE_FILE = "code-installation.txt";
/** Sans 0/o, 1/l/i : le code se recopie à la main. */
const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";
const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1"]);

export const needsSetupCode = (config: ServerConfig): boolean => config.setupCode !== null || (!config.desktop && (!LOOPBACK.has(config.host) || config.trustProxy !== null));

const plain = (code: string) => code.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Le code en cours, créé au besoin ; le même après un redémarrage. Null s'il n'en faut pas. */
export function setupCode(config: ServerConfig): string | null {
  if (!needsSetupCode(config)) return null;
  if (config.setupCode) return config.setupCode;
  const file = path.join(config.dataDir, SETUP_CODE_FILE);
  try {
    const known = /\b[a-z2-9]{4}-[a-z2-9]{4}\b/.exec(readFileSync(file, "utf8"));
    if (known) return known[0];
  } catch {
    // Pas encore de fichier.
  }
  const part = () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
  const code = `${part()}-${part()}`;
  writeFileSync(file, `${code}\r\n\r\nCode d'installation de Stemma84, demandé une seule fois pour créer le compte propriétaire.\r\nStemma84 setup code, asked only once to create the owner account.\r\n`);
  return code;
}

export function setupCodeMatches(config: ServerConfig, typed: string): boolean {
  const code = setupCode(config);
  return code === null || sameSecret(sha256(plain(typed)), sha256(plain(code)));
}

/** Le compte existe : le code ne sert plus. */
export function forgetSetupCode(config: ServerConfig): void {
  rmSync(path.join(config.dataDir, SETUP_CODE_FILE), { force: true });
}
