import { describe, expect, it } from "vitest";
import { createParticipantToken } from "./domain.js";
import { decryptParticipantToken, encryptParticipantToken, hashParticipantToken } from "./tokens.js";

const encryptionKey = Buffer.alloc(32, 7).toString("base64");

describe("participant access tokens", () => {
  it("generates 256-bit URL-safe tokens and stores a one-way hash", () => {
    const token = createParticipantToken();

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    expect(hashParticipantToken(token)).toMatch(/^[a-f0-9]{64}$/);
    expect(hashParticipantToken(token)).not.toBe(token);
  });

  it("encrypts tokens for host link recovery and rejects tampering", () => {
    const token = createParticipantToken();
    const encrypted = encryptParticipantToken(token, encryptionKey);
    const [iv, tag, ciphertext] = encrypted.split(".");
    const changedTag = `${tag[0] === "A" ? "B" : "A"}${tag.slice(1)}`;

    expect(decryptParticipantToken(encrypted, encryptionKey)).toBe(token);
    expect(() => decryptParticipantToken(`${iv}.${changedTag}.${ciphertext}`, encryptionKey)).toThrow();
  });
});
