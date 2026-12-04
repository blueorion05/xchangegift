import type { VercelRequest, VercelResponse } from "@vercel/node";
import { eventDetailsUpdateSchema } from "../../shared/contracts.js";
import { getAdminFirestore } from "../_lib/firebase-admin.js";
import { parseRequestBody, requireHostUid, requireMethod, respondWithError, sendJson } from "../_lib/http.js";
import { NotFoundError, ValidationError } from "../_lib/errors.js";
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
  if (!requireMethod(request, response, ["GET", "PATCH", "DELETE"])) return response;

  const ownerUid = await requireHostUid(request, response);
  if (!ownerUid) return response;
  const eventId = readEventId(request);
  if (!eventId) return sendJson(response, 404, { error: "This exchange is no longer available." });

  const retryAfter = takeRateLimit(
    `event:${ownerUid}`,
    request.method === "DELETE" ? 10 : request.method === "PATCH" ? 30 : 60,
    60_000,
  );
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

    if (request.method === "PATCH") {
      const parsed = eventDetailsUpdateSchema.safeParse(parseRequestBody(request));
      if (!parsed.success) {
        const fieldErrors = parsed.error.issues.reduce<Record<string, string>>((errors, issue) => {
          const field = issue.path[0] === "exchangeDate" || issue.path[0] === "budget" || issue.path[0] === "instructions"
            ? String(issue.path[0])
            : "name";
          errors[field] ??= issue.message;
          return errors;
        }, {});
        throw new ValidationError("Check the event details and try again.", fieldErrors);
      }
      const event = await store.updateOwnedEvent(eventId, ownerUid, parsed.data);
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
