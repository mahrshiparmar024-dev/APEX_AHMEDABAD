import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "../crypto";
import {
  createLocalSessionToken,
  verifyLocalSessionToken,
} from "@/lib/auth/session";

describe("Security Crypto & Session Tokens", () => {
  it("encrypts and decrypts room credentials with AES-256-GCM", () => {
    const encrypted = encryptSecret("MUMBAI-VAL-88412");
    expect(encrypted.split(":")).toHaveLength(3);
    expect(encrypted).not.toContain("MUMBAI-VAL-88412");
    expect(decryptSecret(encrypted)).toBe("MUMBAI-VAL-88412");
  });

  it("signs and verifies session tokens and rejects tampered payloads", () => {
    const token = createLocalSessionToken("user-123", "referee");
    const verified = verifyLocalSessionToken(token);
    expect(verified?.sub).toBe("user-123");
    expect(verified?.role).toBe("referee");

    const tampered = token.slice(0, -3) + "AAA";
    expect(verifyLocalSessionToken(tampered)).toBeNull();
  });
});
