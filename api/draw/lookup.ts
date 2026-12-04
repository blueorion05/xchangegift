import type { VercelRequest, VercelResponse } from "@vercel/node";
import { z } from "zod";
import { getAdminFirestore } from "../_lib/firebase-admin.js";
import { createFirestoreExchangeStore } from "../_lib/firestore-store.js";
import { AppError } from "../_lib/errors.js";
import { parseRequestBody, requireMethod, respondWithError, sendJson } from "../_lib/http.js";
import { getClientRateLimitKey, takeRateLimit } from "../_lib/rate-limit.js";
import { hashParticipantToken } from "../_lib/tokens.js";

const requestSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
}).strict();

export default async function handler(
  request: VercelRequest,
  response: VercelResponse,
): Promise<VercelResponse> {
  if (!requireMethod(request, response, ["POST"])) return response;

  const retryAfter = takeRateLimit(`lookup:${getClientRateLimitKey(request)}`, 300, 60_000);
  if (retryAfter !== null) {
    response.setHeader("Retry-After", String(retryAfter));
    return sendJson(response, 429, { error: "Too many attempts. Wait a little and try again." });
  }

  try {
    const parsed = requestSchema.safeParse(parseRequestBody(request));
    if (!parsed.success) throw new AppError("This private link is invalid or unavailable.", 404, "not_found");
    const tokenHash = hashParticipantToken(parsed.data.token);
    const tokenRetryAfter = takeRateLimit(`lookup-token:${tokenHash}`, 30, 60_000);
    if (tokenRetryAfter !== null) {
      response.setHeader("Retry-After", String(tokenRetryAfter));
      return sendJson(response, 429, { error: "Too many attempts for this link. Wait a little and try again." });
    }
    const store = createFirestoreExchangeStore(getAdminFirestore());
    const context = await store.getParticipantContext(tokenHash);
    return sendJson(response, 200, context);
  } catch (error) {
    return respondWithError(response, "draw_lookup", error);
  }
}
