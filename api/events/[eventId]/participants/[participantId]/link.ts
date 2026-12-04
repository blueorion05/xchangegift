import type { VercelRequest, VercelResponse } from "@vercel/node";
import { participantLinkSchema } from "../../../../../shared/contracts.js";
import { getAdminFirestore } from "../../../../_lib/firebase-admin.js";
import { requireHostUid, requireMethod, respondWithError, sendJson } from "../../../../_lib/http.js";
import { createFirestoreExchangeStore } from "../../../../_lib/firestore-store.js";
import { takeRateLimit } from "../../../../_lib/rate-limit.js";

function readParam(value: string | string[] | undefined): string | null {
  return typeof value === "string" && /^[A-Za-z0-9_-]{22}$/.test(value) ? value : null;
}

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<VercelResponse> {
  if (!requireMethod(request, response, ["GET"])) return response;

  const ownerUid = await requireHostUid(request, response);
  if (!ownerUid) return response;

  const eventId = readParam(request.query.eventId);
  const participantId = readParam(request.query.participantId);
  if (!eventId || !participantId) return sendJson(response, 404, { error: "That participant link is not available." });

  const retryAfter = takeRateLimit(`share:${ownerUid}`, 60, 60_000);
  if (retryAfter !== null) {
    response.setHeader("Retry-After", String(retryAfter));
    return sendJson(response, 429, { error: "Too many requests. Wait a little and try again." });
  }

  try {
    const store = createFirestoreExchangeStore(getAdminFirestore());
    const drawLink = await store.getParticipantDrawLink(eventId, participantId, ownerUid);
    return sendJson(response, 200, participantLinkSchema.parse({ drawLink }));
  } catch (error) {
    return respondWithError(response, "participant_link", error);
  }
}
