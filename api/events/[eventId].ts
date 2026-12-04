import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getAdminFirestore } from "../_lib/firebase-admin.js";
import { requireHostUid, requireMethod, respondWithError, sendJson } from "../_lib/http.js";
import { NotFoundError } from "../_lib/errors.js";
import { createFirestoreExchangeStore } from "../_lib/firestore-store.js";
import { takeRateLimit } from "../_lib/rate-limit.js";

function readEventId(request: VercelRequest): string | null {
  const value = request.query.eventId;
  return typeof value === "string" && /^[A-Za-z0-9_-]{22}$/.test(value) ? value : null;
}

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<VercelResponse> {
  if (!requireMethod(request, response, ["GET", "DELETE"])) return response;

  const ownerUid = await requireHostUid(request, response);
  if (!ownerUid) return response;
  const eventId = readEventId(request);
  if (!eventId) return sendJson(response, 404, { error: "This exchange is no longer available." });

  const retryAfter = takeRateLimit(`event:${ownerUid}`, request.method === "DELETE" ? 10 : 60, 60_000);
  if (retryAfter !== null) {
    response.setHeader("Retry-After", String(retryAfter));
    return sendJson(response, 429, { error: "Too many requests. Wait a little and try again." });
  }

  try {
    const store = createFirestoreExchangeStore(getAdminFirestore());
    if (request.method === "GET") {
      const event = await store.getOwnedEvent(eventId, ownerUid);
      if (!event) throw new NotFoundError();
      return sendJson(response, 200, event);
    }

    const deleted = await store.deleteOwnedEvent(eventId, ownerUid);
    if (!deleted) throw new NotFoundError();
    return sendJson(response, 200, { deleted: true });
  } catch (error) {
    return respondWithError(response, request.method === "DELETE" ? "event_delete" : "event_read", error);
  }
}
