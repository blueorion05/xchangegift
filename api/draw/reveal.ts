import type { VercelRequest, VercelResponse } from "@vercel/node";
import { drawSelectionSchema } from "../../shared/contracts.js";
import { getAdminFirestore } from "../_lib/firebase-admin.js";
import { AppError, NotFoundError } from "../_lib/errors.js";
import { createFirestoreExchangeStore } from "../_lib/firestore-store.js";
import { parseRequestBody, requireMethod, respondWithError, sendJson } from "../_lib/http.js";
import { takeRateLimit, getClientRateLimitKey } from "../_lib/rate-limit.js";
import {
  participantSessionCookieName,
  getParticipantSessionSigningKey,
  readCookie,
  verifyParticipantSessionToken,
} from "../_lib/participant-session.js";

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<VercelResponse> {
  if (!requireMethod(request, response, ["POST"])) return response;
  const retryAfter = takeRateLimit(`reveal:${getClientRateLimitKey(request)}`, 60, 60_000);
  if (retryAfter !== null) {
    response.setHeader("Retry-After", String(retryAfter));
    return sendJson(response, 429, { error: "Too many attempts. Wait a little and try again." });
  }

  try {
    const parsed = drawSelectionSchema.safeParse(parseRequestBody(request));
    if (!parsed.success) throw new AppError("This exchange or participant is no longer available.", 404, "not_found");
    const { eventId, participantId } = parsed.data;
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
    return sendJson(response, 200, await store.revealParticipant(eventId, participantId, claims));
  } catch (error) {
    return respondWithError(response, "draw_reveal", error);
  }
}
