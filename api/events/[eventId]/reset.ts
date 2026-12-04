import type { VercelRequest, VercelResponse } from "@vercel/node";
import { resetEventSchema } from "../../../shared/contracts.js";
import { getAdminFirestore } from "../../_lib/firebase-admin.js";
import { NotFoundError, ValidationError } from "../../_lib/errors.js";
import { createFirestoreExchangeStore } from "../../_lib/firestore-store.js";
import { parseRequestBody, requireHostUid, requireMethod, respondWithError, sendJson } from "../../_lib/http.js";
import { takeRateLimit } from "../../_lib/rate-limit.js";

function readEventId(value: string | string[] | undefined): string | null {
  return typeof value === "string" && /^[A-Za-z0-9_-]{22}$/.test(value) ? value : null;
}

function readInput(request: VercelRequest) {
  const parsed = resetEventSchema.safeParse(parseRequestBody(request));
  if (parsed.success) return parsed.data;
  const fieldErrors = parsed.error.issues.reduce<Record<string, string>>((errors, issue) => {
    const field = issue.path[0] === "participants" ? "participants" : "event";
    errors[field] ??= issue.message;
    return errors;
  }, {});
  throw new ValidationError("Confirm the reset and check the participant list.", fieldErrors);
}

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<VercelResponse> {
  if (!requireMethod(request, response, ["POST"])) return response;
  const ownerUid = await requireHostUid(request, response);
  if (!ownerUid) return response;
  const eventId = readEventId(request.query.eventId);
  if (!eventId) return sendJson(response, 404, { error: "This exchange is no longer available." });

  const retryAfter = takeRateLimit(`event-reset:${ownerUid}`, 10, 60_000);
  if (retryAfter !== null) {
    response.setHeader("Retry-After", String(retryAfter));
    return sendJson(response, 429, { error: "Too many requests. Wait a little and try again." });
  }

  try {
    const input = readInput(request);
    const event = await createFirestoreExchangeStore(getAdminFirestore())
      .resetOwnedEvent(eventId, ownerUid, input.participants);
    if (!event) throw new NotFoundError();
    return sendJson(response, 200, event);
  } catch (error) {
    return respondWithError(response, "event_reset", error);
  }
}
