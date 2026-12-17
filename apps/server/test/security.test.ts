import { describe, expect, it } from "vitest";
import { hashPassword, passwordProblem, verifyPassword } from "../src/security/crypto.ts";
import { base32Decode, base32Encode, checkTotp, totpCode } from "../src/security/totp.ts";

describe("passwords", () => {
  it("hashes and verifies, never storing the password", async () => {
    const hash = await hashPassword("un mot de passe assez long");
    expect(hash).not.toContain("mot de passe");
    expect(await verifyPassword("un mot de passe assez long", hash)).toBe(true);
    expect(await verifyPassword("un autre mot de passe", hash)).toBe(false);
  });

  it("refuses weak passwords", () => {
    expect(passwordProblem("court")).toBe("password_too_short");
    expect(passwordProblem("aaaaaaaaaaaaaaa")).toBe("password_too_simple");
    expect(passwordProblem("proprietaire-2026!", "proprietaire")).toBe("password_contains_username");
    expect(passwordProblem("cheval agrafe batterie")).toBeNull();
  });
});

describe("two-factor codes", () => {
  // RFC 6238 test secret "12345678901234567890" (ASCII).
  const secret = base32Encode(Buffer.from("12345678901234567890"));

  it("encodes base32 both ways", () => {
    expect(base32Decode(secret).toString()).toBe("12345678901234567890");
  });

  it("matches the RFC 6238 reference values", () => {
    expect(totpCode(secret, Math.floor(59 / 30), 8)).toBe("94287082");
    expect(totpCode(secret, Math.floor(1111111109 / 30), 8)).toBe("07081804");
    expect(totpCode(secret, Math.floor(2000000000 / 30), 8)).toBe("69279037");
  });

  it("accepts the current code once, with a small clock drift", () => {
    const now = 1_700_000_000_000;
    const step = Math.floor(now / 30000);
    expect(checkTotp(secret, totpCode(secret, step), now)).toBe(step);
    expect(checkTotp(secret, totpCode(secret, step - 1), now)).toBe(step - 1);
    expect(checkTotp(secret, totpCode(secret, step - 3), now)).toBeNull();
    expect(checkTotp(secret, totpCode(secret, step), now, step)).toBeNull(); // replay refused
  });
});
