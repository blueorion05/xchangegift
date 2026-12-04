import type { VercelRequest, VercelResponse } from "@vercel/node";
import { participantNameUpdateSchema } from "../../../../shared/contracts.js";
import { getAdminFirestore } from "../../../_lib/firebase-admin.js";
import { NotFoundError, ValidationError } from "../../../_lib/errors.js";
import { createFirestoreExchangeStore } from "../../../_lib/firestore-store.js";
import { parseRequestBody, requireHostUid, requireMethod, respondWithError, sendJson } from "../../../_lib/http.js";
import { takeRateLimit } from "../../../_lib/rate-limit.js";

function readParam(value: string | string[] | undefined): string | null {
  return typeof value === "string" && /^[A-Za-z0-9_-]{22}$/.test(value) ? value : null;
}

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<VercelResponse> {
  if (!requireMethod(request, response, ["PATCH"])) return response;
  const ownerUid = await requireHostUid(request, response);
  if (!ownerUid) return response;
  const eventId = readParam(request.query.eventId);
  const participantId = readParam(request.query.participantId);
  if (!eventId || !participantId) return sendJson(response, 404, { error: "This participant is no longer available." });

  const retryAfter = takeRateLimit(`participant-edit:${ownerUid}`, 30, 60_000);
  if (retryAfter !== null) {
    response.setHeader("Retry-After", String(retryAfter));
    return sendJson(response, 429, { error: "Too many requests. Wait a little and try again." });
  }

  try {
    const parsed = participantNameUpdateSchema.safeParse(parseRequestBody(request));
    if (!parsed.success) {
      const fieldErrors = parsed.error.issues.reduce<Record<string, string>>((errors, issue) => {
        errors.name ??= issue.message;
        return errors;
      }, {});
      throw new ValidationError("Enter a participant name.", fieldErrors);
    }
    const event = await createFirestoreExchangeStore(getAdminFirestore())
      .renameOwnedParticipant(eventId, participantId, ownerUid, parsed.data.name);
    if (!event) throw new NotFoundError();
    return sendJson(response, 200, event);
  } catch (error) {
    return respondWithError(response, "participant_name_update", error);
  }
}
