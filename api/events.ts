import type { VercelRequest, VercelResponse } from "@vercel/node";
import { eventCreatedSchema } from "../shared/contracts.js";
import { assignCategories, createDerangement, createOpaqueId, createParticipantToken, parseCreateEventInput } from "./_lib/domain.js";
import { getAdminFirestore } from "./_lib/firebase-admin.js";
import { parseRequestBody, requireHostUid, requireMethod, respondWithError, sendJson } from "./_lib/http.js";
import { createFirestoreExchangeStore } from "./_lib/firestore-store.js";
import { takeRateLimit } from "./_lib/rate-limit.js";
import { encryptParticipantToken, getTokenEncryptionKey, hashParticipantToken } from "./_lib/tokens.js";

function enforceLimit(
  key: string,
  limit: number,
  windowMs: number,
  response: VercelResponse,
): boolean {
  const retryAfter = takeRateLimit(key, limit, windowMs);
  if (retryAfter === null) return true;
  response.setHeader("Retry-After", String(retryAfter));
  sendJson(response, 429, { error: "Too many requests. Wait a little and try again." });
  return false;
}

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<VercelResponse> {
  if (!requireMethod(request, response, ["GET", "POST"])) {
    return response;
  }

  const ownerUid = await requireHostUid(request, response);
  if (!ownerUid) return response;

  const limitKey = request.method === "POST" ? `create:${ownerUid}` : `events:${ownerUid}`;
  const limit = request.method === "POST" ? 5 : 60;
  const windowMs = request.method === "POST" ? 60 * 60 * 1000 : 60 * 1000;
  if (!enforceLimit(limitKey, limit, windowMs, response)) return response;

  try {
    const store = createFirestoreExchangeStore(getAdminFirestore());
    if (request.method === "GET") {
      return sendJson(response, 200, { events: await store.listOwnedEvents(ownerUid) });
    }

    const input = parseCreateEventInput(parseRequestBody(request));
    const participantIds: string[] = [];
    const uniqueIds = new Set<string>();
    while (participantIds.length < input.participants.length) {
      const id = createOpaqueId();
      if (!uniqueIds.has(id)) {
        participantIds.push(id);
        uniqueIds.add(id);
      }
    }

    const participants = input.participants.map((name, index) => ({
      id: participantIds[index],
      name,
    }));
    const recipientByGiver = createDerangement(participantIds);
    const categoryByGiver = assignCategories(
      input.categoryMode,
      participantIds,
      input.sharedCategory,
      input.categories,
    );
    const encryptionKey = getTokenEncryptionKey();
    const tokens = participants.map((participant) => {
      const token = createParticipantToken();
      return {
        hash: hashParticipantToken(token),
        participantId: participant.id,
        encryptedToken: encryptParticipantToken(token, encryptionKey),
      };
    });

    const eventId = createOpaqueId();
    const rules = {
      exchangeDate: input.exchangeDate ?? null,
      budget: input.budget ?? null,
      currency: input.currency,
      categoryMode: input.categoryMode,
      sharedCategory: input.sharedCategory ?? null,
      categories: input.categories ?? [],
      instructions: input.instructions ?? null,
    };

    await store.createEventAtomic({
      id: eventId,
      ownerUid,
      name: input.name,
      rules,
      participants,
      recipientByGiver,
      categoryByGiver,
      tokens,
    });

    const result = eventCreatedSchema.parse({
      eventId,
      eventName: input.name,
      participantCount: participants.length,
    });
    return sendJson(response, 201, result);
  } catch (error) {
    return respondWithError(response, "event_create", error);
  }
}
