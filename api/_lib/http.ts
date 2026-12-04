import { randomUUID } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { apiErrorSchema } from "../../shared/contracts.js";
import { getAdminAuth } from "./firebase-admin.js";
import { AppError, ConfigurationError } from "./errors.js";
import { verifyHostToken } from "./authorization.js";

export function setPrivateHeaders(response: VercelResponse): void {
  response.setHeader("Cache-Control", "private, no-store, max-age=0");
  response.setHeader("Pragma", "no-cache");
  response.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
}

export function sendJson(
  response: VercelResponse,
  status: number,
  body: unknown,
): VercelResponse {
  setPrivateHeaders(response);
  return response.status(status).json(body);
}

export function requireMethod(
  request: VercelRequest,
  response: VercelResponse,
  allowed: string[],
): boolean {
  if (request.method && allowed.includes(request.method)) return true;
  response.setHeader("Allow", allowed.join(", "));
  sendJson(response, 405, { error: "This action is not available." });
  return false;
}

export function parseRequestBody(request: VercelRequest): unknown {
  const length = Number(request.headers["content-length"] ?? 0);
  if (Number.isFinite(length) && length > 64_000) {
    throw new AppError("This request is too large.", 413, "payload_too_large");
  }

  if (typeof request.body === "string") {
    try {
      return JSON.parse(request.body) as unknown;
    } catch {
      throw new AppError("The request could not be read.", 400, "invalid_json");
    }
  }
  return request.body;
}

export async function requireHostUid(
  request: VercelRequest,
  response: VercelResponse,
): Promise<string | null> {
  try {
    return await verifyHostToken(request.headers.authorization, (token) =>
      getAdminAuth().verifyIdToken(token),
    );
  } catch (error) {
    if (error instanceof ConfigurationError) {
      sendJson(response, 503, { error: "Host services are not configured yet." });
      return null;
    }

    if (error instanceof AppError && error.status === 401) {
      sendJson(response, 401, { error: error.message });
      return null;
    }

    const code =
      typeof error === "object" && error !== null && "code" in error
        ? error.code
        : undefined;
    if (typeof code === "string" && code.startsWith("auth/")) {
      sendJson(response, 401, { error: "Your sign-in has expired. Sign in again." });
      return null;
    }

    const requestId = randomUUID();
    console.error(`[XG:${requestId}] host_auth_unavailable`);
    sendJson(response, 503, { error: "Sign-in verification is temporarily unavailable." });
    return null;
  }
}

export function respondWithError(
  response: VercelResponse,
  operation: string,
  error: unknown,
): VercelResponse {
  if (error instanceof ConfigurationError) {
    return sendJson(response, 503, { error: "Server services are not configured yet." });
  }

  if (error instanceof AppError) {
    const parsed = apiErrorSchema.parse({
      error: error.message,
      ...(error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}),
    });
    return sendJson(response, error.status, parsed);
  }

  const code =
    typeof error === "object" && error !== null && "code" in error
      ? error.code
      : undefined;
  const requestId = randomUUID();
  console.error(`[XG:${requestId}] ${operation}_${typeof code === "string" ? code : "failed"}`);
  return sendJson(response, 500, {
    error: "Something went wrong. Your exchange was not changed; please try again.",
  });
}
