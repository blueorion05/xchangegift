import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getAdminFirestore } from "../_lib/firebase-admin.js";
import { NotFoundError } from "../_lib/errors.js";
import { createFirestoreExchangeStore } from "../_lib/firestore-store.js";
import { requireMethod, respondWithError, sendJson } from "../_lib/http.js";
import {
  participantSessionCookieName,
  getParticipantSessionSigningKey,
  readCookie,
  verifyParticipantSessionToken,
} from "../_lib/participant-session.js";
import { takeRateLimit, getClientRateLimitKey } from "../_lib/rate-limit.js";

function readParam(value: string | string[] | undefined): string | null {
  return typeof value === "string" && /^[A-Za-z0-9_-]{22}$/.test(value) ? value : null;
}

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<VercelResponse> {
  if (!requireMethod(request, response, ["GET"])) return response;
  const eventId = readParam(request.query.eventId);
  const participantId = readParam(request.query.participantId);
  if (!eventId || !participantId) {
    return sendJson(response, 404, { error: "This saved result is no longer available." });
  }

  const retryAfter = takeRateLimit(`result:${getClientRateLimitKey(request)}`, 60, 60_000);
  if (retryAfter !== null) {
    response.setHeader("Retry-After", String(retryAfter));
    return sendJson(response, 429, { error: "Too many requests. Wait a little and try again." });
  }

  try {
    const cookie = readCookie(
      request.headers.cookie,
      participantSessionCookieName(eventId, participantId),
    );
    if (!cookie) throw new NotFoundError();
    const claims = verifyParticipantSessionToken(cookie, getParticipantSessionSigningKey());
    if (!claims || claims.eventId !== eventId || claims.participantId !== participantId) {
      throw new NotFoundError();
    }

    const store = createFirestoreExchangeStore(getAdminFirestore());
    return sendJson(
      response,
      200,
      await store.getParticipantResult(eventId, participantId, claims),
    );
  } catch (error) {
    return respondWithError(response, "participant_result", error);
  }
}
