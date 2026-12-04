import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { ConfigurationError } from "./errors.js";

export const PARTICIPANT_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

const sessionClaimsSchema = z.object({
  eventId: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
  participantId: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
  drawGeneration: z.number().int().min(1),
  sessionVersion: z.number().int().min(0),
  expiresAt: z.number().int().positive(),
  nonce: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
}).strict();

export type ParticipantSessionClaims = z.infer<typeof sessionClaimsSchema>;

export function isParticipantSessionCurrent(
  claims: ParticipantSessionClaims,
  eventId: string,
  participantId: string,
  drawGeneration: number,
  sessionVersion: number,
): boolean {
  return claims.eventId === eventId &&
    claims.participantId === participantId &&
    claims.drawGeneration === drawGeneration &&
    claims.sessionVersion === sessionVersion;
}

function readSigningKey(encodedKey: string): Buffer {
  const key = Buffer.from(encodedKey, "base64");
  if (key.length !== 32) throw new ConfigurationError();
  return key;
}

export function getParticipantSessionSigningKey(): string {
  const key = process.env.PARTICIPANT_TOKEN_ENCRYPTION_KEY;
  if (!key) throw new ConfigurationError();
  readSigningKey(key);
  return key;
}

function sign(payload: string, encodedKey: string): Buffer {
  return createHmac("sha256", readSigningKey(encodedKey)).update(payload).digest();
}

export function createParticipantSessionToken(
  input: Omit<ParticipantSessionClaims, "expiresAt" | "nonce">,
  encodedKey: string,
  now = Date.now(),
): { token: string; expiresAt: number } {
  const expiresAt = now + PARTICIPANT_SESSION_MAX_AGE_SECONDS * 1000;
  const claims = sessionClaimsSchema.parse({
    ...input,
    expiresAt,
    nonce: randomBytes(16).toString("base64url"),
  });
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return { token: `${payload}.${sign(payload, encodedKey).toString("base64url")}`, expiresAt };
}

export function verifyParticipantSessionToken(
  token: string,
  encodedKey: string,
  now = Date.now(),
): ParticipantSessionClaims | null {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return null;

  const receivedSignature = Buffer.from(signature, "base64url");
  if (receivedSignature.length !== 32) return null;
  const expectedSignature = sign(payload, encodedKey);
  if (!timingSafeEqual(receivedSignature, expectedSignature)) return null;

  let value: unknown;
  try {
    value = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as unknown;
  } catch {
    return null;
  }

  const parsed = sessionClaimsSchema.safeParse(value);
  if (!parsed.success || parsed.data.expiresAt <= now) return null;
  return parsed.data;
}

export function participantSessionCookieName(eventId: string, participantId: string): string {
  return `xg_${eventId}_${participantId}`;
}

export function readCookie(
  header: string | string[] | undefined,
  name: string,
): string | null {
  if (typeof header !== "string") return null;
  const values = header.split(";").flatMap((part) => {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== name) return [];
    return [part.slice(separator + 1).trim()];
  });
  return values.length === 1 ? values[0] : null;
}

export function createParticipantSessionCookie(
  eventId: string,
  participantId: string,
  token: string,
): string {
  return `${participantSessionCookieName(eventId, participantId)}=${token}; Path=/api/draw; Max-Age=${PARTICIPANT_SESSION_MAX_AGE_SECONDS}; HttpOnly; Secure; SameSite=Strict`;
}

export function clearParticipantSessionCookie(eventId: string, participantId: string): string {
  return `${participantSessionCookieName(eventId, participantId)}=; Path=/api/draw; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;
}
