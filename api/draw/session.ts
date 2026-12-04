import type { VercelRequest, VercelResponse } from "@vercel/node";
import { drawSelectionSchema } from "../../shared/contracts.js";
import { getAdminFirestore } from "../_lib/firebase-admin.js";
import { AppError } from "../_lib/errors.js";
import { createFirestoreExchangeStore } from "../_lib/firestore-store.js";
import { parseRequestBody, requireMethod, respondWithError, sendJson } from "../_lib/http.js";
import { getClientRateLimitKey, takeRateLimit } from "../_lib/rate-limit.js";
import {
  createParticipantSessionCookie,
  createParticipantSessionToken,
  getParticipantSessionSigningKey,
} from "../_lib/participant-session.js";

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<VercelResponse> {
  if (!requireMethod(request, response, ["POST"])) return response;
  const retryAfter = takeRateLimit(`session:${getClientRateLimitKey(request)}`, 60, 60_000);
  if (retryAfter !== null) {
    response.setHeader("Retry-After", String(retryAfter));
    return sendJson(response, 429, { error: "Too many attempts. Wait a little and try again." });
  }

  try {
    const parsed = drawSelectionSchema.safeParse(parseRequestBody(request));
    if (!parsed.success) throw new AppError("This exchange or participant is no longer available.", 404, "not_found");

    const store = createFirestoreExchangeStore(getAdminFirestore());
    const state = await store.getParticipantSessionState(parsed.data.eventId, parsed.data.participantId);
    const secret = getParticipantSessionSigningKey();
    const { token } = createParticipantSessionToken({
      eventId: parsed.data.eventId,
      participantId: parsed.data.participantId,
      drawGeneration: state.drawGeneration,
      sessionVersion: state.sessionVersion,
    }, secret);

    response.setHeader(
      "Set-Cookie",
      createParticipantSessionCookie(parsed.data.eventId, parsed.data.participantId, token),
    );
    return sendJson(response, 200, { ready: true });
  } catch (error) {
    return respondWithError(response, "participant_session", error);
  }
}
