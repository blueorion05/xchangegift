import {
  apiErrorSchema as responseErrorSchema,
  drawSelectionSchema,
  eventDetailsUpdateSchema,
  type CreateEventRequest,
  type HostEvent,
  type ParticipantEvent,
  type ParticipantResultContext,
} from "../../shared/contracts";
import {
  drawStateUpdateSchema,
  eventInvitationSchema,
  eventCreatedSchema,
  hostEventSchema,
  participantEventSchema,
  participantResultContextSchema,
  resetEventSchema,
  undoDrawRequestSchema,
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
    const contentType = response.headers.get("content-type") ?? "";
    if (import.meta.env.DEV && path.startsWith("/api/") && /javascript/i.test(contentType)) {
      throw new ApiError(
        "Vite is serving the frontend without API routes. Run `vercel dev` and open its URL (usually http://localhost:3000).",
        502,
      );
    }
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

export function getEventInvitation(
  eventId: string,
  idToken: string,
): Promise<{ inviteLink: string }> {
  return requestJson(
    `/api/events/${encodeURIComponent(eventId)}/invite`,
    eventInvitationSchema,
    { method: "GET", headers: authHeaders(idToken) },
  );
}

export function updateHostEvent(
  eventId: string,
  update: z.infer<typeof eventDetailsUpdateSchema>,
  idToken: string,
): Promise<HostEvent> {
  return requestJson(`/api/events/${encodeURIComponent(eventId)}`, hostEventSchema, {
    method: "PATCH",
    headers: authHeaders(idToken),
    body: JSON.stringify(update),
  });
}

export function updateHostParticipantName(
  eventId: string,
  participantId: string,
  name: string,
  idToken: string,
): Promise<HostEvent> {
  return requestJson(
    `/api/events/${encodeURIComponent(eventId)}/participants/${encodeURIComponent(participantId)}`,
    hostEventSchema,
    {
      method: "PATCH",
      headers: authHeaders(idToken),
      body: JSON.stringify({ name }),
    },
  );
}

export function undoHostParticipantDraw(
  eventId: string,
  participantId: string,
  idToken: string,
): Promise<HostEvent> {
  return requestJson(
    `/api/events/${encodeURIComponent(eventId)}/participants/${encodeURIComponent(participantId)}/undo`,
    hostEventSchema,
    {
      method: "POST",
      headers: authHeaders(idToken),
      body: JSON.stringify({ confirmUndo: true } satisfies z.infer<typeof undoDrawRequestSchema>),
    },
  );
}

export function setHostEventDrawOpen(
  eventId: string,
  drawOpen: boolean,
  idToken: string,
): Promise<HostEvent> {
  return requestJson(`/api/events/${encodeURIComponent(eventId)}/draw`, hostEventSchema, {
    method: "PATCH",
    headers: authHeaders(idToken),
    body: JSON.stringify({ drawOpen } satisfies z.infer<typeof drawStateUpdateSchema>),
  });
}

export function resetHostEvent(
  eventId: string,
  participants: z.infer<typeof resetEventSchema>["participants"],
  idToken: string,
): Promise<HostEvent> {
  return requestJson(`/api/events/${encodeURIComponent(eventId)}/reset`, hostEventSchema, {
    method: "POST",
    headers: authHeaders(idToken),
    body: JSON.stringify({
      confirmReset: true,
      participants,
    } satisfies z.infer<typeof resetEventSchema>),
  });
}

export function getParticipantEvent(eventId: string): Promise<ParticipantEvent> {
  return requestJson(
    `/api/draw/lookup?eventId=${encodeURIComponent(eventId)}`,
    participantEventSchema,
    { method: "GET" },
  );
}

function selectionBody(eventId: string, participantId: string): string {
  return JSON.stringify(drawSelectionSchema.parse({ eventId, participantId }));
}

export function startParticipantSession(eventId: string, participantId: string): Promise<{ ready: true }> {
  return requestJson("/api/draw/session", z.object({ ready: z.literal(true) }), {
    method: "POST",
    body: selectionBody(eventId, participantId),
  });
}

export function getParticipantResult(
  eventId: string,
  participantId: string,
): Promise<ParticipantResultContext> {
  const query = new URLSearchParams({ eventId, participantId });
  return requestJson(`/api/draw/result?${query}`, participantResultContextSchema, {
    method: "GET",
  });
}

export function revealParticipant(
  eventId: string,
  participantId: string,
): Promise<ParticipantResultContext> {
  return requestJson("/api/draw/reveal", participantResultContextSchema, {
    method: "POST",
    body: selectionBody(eventId, participantId),
  });
}

export function apiErrorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}
