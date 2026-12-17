/**
 * Two-factor authentication codes (TOTP, RFC 6238), as produced by
 * authenticator apps: a 6-digit code that changes every 30 seconds, computed
 * from a secret shared once with the app (by QR code or by typing it).
 */
import { createHmac, randomBytes } from "node:crypto";
import { sameSecret } from "./crypto.ts";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(data: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of data) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text: string): Buffer {
  const clean = text.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const index = ALPHABET.indexOf(char);
    if (index < 0) throw new Error("Invalid base32 character");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** New secret for an account: 160 bits, as recommended by RFC 4226. */
export function newTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

/** The code for a given 30-second step. */
export function totpCode(secret: string, step: number, digits = 6): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = mac[mac.length - 1]! & 15;
  const binary = (mac.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits;
  return binary.toString().padStart(digits, "0");
}

/**
 * Checks a code typed by the user. One step before and after is accepted, to
 * allow for a phone clock slightly off. Returns the step used, so the caller
 * can refuse the same code twice (replay), or null.
 */
export function checkTotp(secret: string, code: string, now = Date.now(), lastUsedStep?: number): number | null {
  const typed = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(typed)) return null;
  const current = Math.floor(now / 30000);
  for (const step of [current, current - 1, current + 1]) {
    if (lastUsedStep !== undefined && step <= lastUsedStep) continue;
    if (sameSecret(totpCode(secret, step), typed)) return step;
  }
  return null;
}

/** Link understood by authenticator apps (also the content of the QR code). */
export function otpauthUrl(secret: string, account: string, issuer = "Stemma84"): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}
