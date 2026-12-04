import {
  apiErrorSchema as responseErrorSchema,
  type CreateEventRequest,
  type HostEvent,
  type ParticipantContext,
} from "../../shared/contracts";
import {
  eventCreatedSchema,
  hostEventSchema,
  participantContextSchema,
  participantLinkSchema,
} from "../../shared/contracts";
import { z } from "zod";

export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors?: Record<string, string>;

  constructor(
    message: string,
    status: number,
    fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

async function requestJson<T>(
  path: string,
  schema: z.ZodType<T>,
  init: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      cache: "no-store",
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError("The service could not be reached. Check your connection and try again.", 0);
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ApiError("The service returned an unreadable response. Please try again.", 502);
  }

  if (!response.ok) {
    const error = responseErrorSchema.safeParse(body);
    if (error.success) {
      throw new ApiError(error.data.error, response.status, error.data.fieldErrors);
    }
    throw new ApiError("The request could not be completed. Please try again.", response.status);
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError("The service returned data that could not be verified.", 502);
  }
  return parsed.data;
}

function authHeaders(idToken?: string): HeadersInit {
  return idToken ? { Authorization: `Bearer ${idToken}` } : {};
}

export function getHostEvents(idToken: string): Promise<{ events: HostEvent[] }> {
  return requestJson(
    "/api/events",
    z.object({ events: z.array(hostEventSchema) }),
    { method: "GET", headers: authHeaders(idToken) },
  );
}

export function getHostEvent(id: string, idToken: string): Promise<HostEvent> {
  return requestJson(`/api/events/${encodeURIComponent(id)}`, hostEventSchema, {
    method: "GET",
    headers: authHeaders(idToken),
  });
}

export function createHostEvent(
  input: CreateEventRequest,
  idToken: string,
): Promise<{ eventId: string; eventName: string; participantCount: number }> {
  return requestJson("/api/events", eventCreatedSchema, {
    method: "POST",
    headers: authHeaders(idToken),
    body: JSON.stringify(input),
  });
}

export function deleteHostEvent(id: string, idToken: string): Promise<{ deleted: true }> {
  return requestJson(`/api/events/${encodeURIComponent(id)}`, z.object({ deleted: z.literal(true) }), {
    method: "DELETE",
    headers: authHeaders(idToken),
  });
}

export function getParticipantLink(
  eventId: string,
  participantId: string,
  idToken: string,
): Promise<{ drawLink: string }> {
  return requestJson(
    `/api/events/${encodeURIComponent(eventId)}/participants/${encodeURIComponent(participantId)}/link`,
    participantLinkSchema,
    { method: "GET", headers: authHeaders(idToken) },
  );
}

export function lookupParticipant(token: string): Promise<ParticipantContext> {
  return requestJson("/api/draw/lookup", participantContextSchema, {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

export function revealParticipant(token: string): Promise<ParticipantContext> {
  return requestJson("/api/draw/reveal", participantContextSchema, {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

export function apiErrorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}
