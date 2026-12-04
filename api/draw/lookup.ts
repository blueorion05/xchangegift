import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getAdminFirestore } from "../_lib/firebase-admin.js";
import { createFirestoreExchangeStore } from "../_lib/firestore-store.js";
import { sendJson, requireMethod, respondWithError } from "../_lib/http.js";
import { getClientRateLimitKey, takeRateLimit } from "../_lib/rate-limit.js";
import {
  getParticipantSessionSigningKey,
  verifyParticipantSessionToken,
  type ParticipantSessionClaims,
} from "../_lib/participant-session.js";

function readEventId(request: VercelRequest): string | null {
  const value = request.query.eventId;
  return typeof value === "string" && /^[A-Za-z0-9_-]{22}$/.test(value) ? value : null;
}

function readSessionClaims(
  request: VercelRequest,
  eventId: string,
): Map<string, ParticipantSessionClaims> {
  const header = request.headers.cookie;
  const prefix = `xg_${eventId}_`;
  if (typeof header !== "string" || !header.split(";").some((part) => part.trim().startsWith(prefix))) {
    return new Map();
  }

  const secret = getParticipantSessionSigningKey();
  const claimsByParticipant = new Map<string, ParticipantSessionClaims>();
  for (const part of header.split(";")) {
    const [name, ...valueParts] = part.trim().split("=");
    if (!name.startsWith(prefix) || valueParts.length !== 1) continue;
    const participantId = name.slice(prefix.length);
    if (!/^[A-Za-z0-9_-]{22}$/.test(participantId)) continue;
    const claims = verifyParticipantSessionToken(valueParts[0], secret);
    if (claims && claims.eventId === eventId && claims.participantId === participantId) {
      claimsByParticipant.set(participantId, claims);
    }
  }
  return claimsByParticipant;
}

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<VercelResponse> {
  if (!requireMethod(request, response, ["GET"])) return response;
  const eventId = readEventId(request);
  if (!eventId) return sendJson(response, 404, { error: "This exchange is no longer available." });

  const retryAfter = takeRateLimit(`invite:${eventId}:${getClientRateLimitKey(request)}`, 120, 60_000);
  if (retryAfter !== null) {
    response.setHeader("Retry-After", String(retryAfter));
    return sendJson(response, 429, { error: "Too many requests. Wait a little and try again." });
  }

  try {
    const store = createFirestoreExchangeStore(getAdminFirestore());
    const event = await store.getParticipantEvent(eventId, readSessionClaims(request, eventId));
    return sendJson(response, 200, event);
  } catch (error) {
    return respondWithError(response, "draw_lookup", error);
  }
}
