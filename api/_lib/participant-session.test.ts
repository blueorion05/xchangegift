import { describe, expect, it } from "vitest";
import {
  createParticipantSessionCookie,
  createParticipantSessionToken,
  isParticipantSessionCurrent,
  participantSessionCookieName,
  readCookie,
  verifyParticipantSessionToken,
} from "./participant-session.js";

const signingKey = Buffer.alloc(32, 7).toString("base64");
const eventId = "e".repeat(22);
const participantId = "p".repeat(22);
const claims = { eventId, participantId, drawGeneration: 3, sessionVersion: 2 };

describe("participant browser sessions", () => {
  it("signs a persistent session bound to one participant and generation", () => {
    const now = 1_800_000_000_000;
    const session = createParticipantSessionToken(claims, signingKey, now);
    const verified = verifyParticipantSessionToken(session.token, signingKey, now + 1);
    if (!verified) throw new Error("The generated session should verify.");

    expect(verified).toMatchObject({
      ...claims,
      expiresAt: session.expiresAt,
    });
    expect(session.expiresAt).toBeGreaterThan(now);
    expect(verifyParticipantSessionToken(session.token, Buffer.alloc(32, 8).toString("base64"), now)).toBeNull();
    expect(isParticipantSessionCurrent(verified, eventId, participantId, 3, 2)).toBe(true);
    expect(isParticipantSessionCurrent(verified, eventId, participantId, 4, 2)).toBe(false);
    expect(isParticipantSessionCurrent(verified, eventId, participantId, 3, 3)).toBe(false);
  });

  it("rejects tampered, expired, and malformed credentials", () => {
    const now = 1_800_000_000_000;
    const session = createParticipantSessionToken(claims, signingKey, now);
    const [payload, signature] = session.token.split(".");

    const changedSignature = `${signature.slice(0, -1)}${signature.endsWith("A") ? "B" : "A"}`;
    expect(verifyParticipantSessionToken(`${payload}.${changedSignature}`, signingKey, now)).toBeNull();
    expect(verifyParticipantSessionToken(session.token, signingKey, session.expiresAt)).toBeNull();
    expect(verifyParticipantSessionToken("not-a-session", signingKey, now)).toBeNull();
  });

  it("uses participant-scoped HttpOnly cookies and rejects duplicate cookie names", () => {
    const name = participantSessionCookieName(eventId, participantId);
    const cookie = createParticipantSessionCookie(eventId, participantId, "signed.payload");

    expect(name).toBe(`xg_${eventId}_${participantId}`);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Strict");
    expect(readCookie(`${name}=one; other=two`, name)).toBe("one");
    expect(readCookie(`${name}=one; ${name}=two`, name)).toBeNull();
  });
});
