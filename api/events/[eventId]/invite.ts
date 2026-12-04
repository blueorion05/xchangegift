import type { VercelRequest, VercelResponse } from "@vercel/node";
import { eventInvitationSchema } from "../../../shared/contracts.js";
import { getAdminFirestore } from "../../_lib/firebase-admin.js";
import { requireHostUid, requireMethod, respondWithError, sendJson } from "../../_lib/http.js";
import { NotFoundError } from "../../_lib/errors.js";
import { createFirestoreExchangeStore } from "../../_lib/firestore-store.js";
import { takeRateLimit } from "../../_lib/rate-limit.js";

function readEventId(value: string | string[] | undefined): string | null {
  return typeof value === "string" && /^[A-Za-z0-9_-]{22}$/.test(value) ? value : null;
}

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<VercelResponse> {
  if (!requireMethod(request, response, ["GET"])) return response;
  const ownerUid = await requireHostUid(request, response);
  if (!ownerUid) return response;
  const eventId = readEventId(request.query.eventId);
  if (!eventId) return sendJson(response, 404, { error: "This exchange is no longer available." });

  const retryAfter = takeRateLimit(`invite-link:${ownerUid}`, 60, 60_000);
  if (retryAfter !== null) {
    response.setHeader("Retry-After", String(retryAfter));
    return sendJson(response, 429, { error: "Too many requests. Wait a little and try again." });
  }

  try {
    const inviteLink = await createFirestoreExchangeStore(getAdminFirestore())
      .getOwnedEventInvitation(eventId, ownerUid);
    if (!inviteLink) throw new NotFoundError();
    return sendJson(response, 200, eventInvitationSchema.parse({ inviteLink }));
  } catch (error) {
    return respondWithError(response, "event_invitation", error);
  }
}
