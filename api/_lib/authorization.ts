import { AppError } from "./errors.js";

export function extractBearerToken(
  authorization: string | string[] | undefined,
): string | null {
  if (typeof authorization !== "string") return null;
  const match = authorization.match(/^Bearer ([^\s]+)$/);
  return match?.[1] ?? null;
}

export function isEventOwnedBy(eventOwnerUid: string, requesterUid: string): boolean {
  return eventOwnerUid === requesterUid;
}

export async function verifyHostToken(
  authorization: string | string[] | undefined,
  verify: (token: string) => Promise<{ uid: string }>,
): Promise<string> {
  const token = extractBearerToken(authorization);
  if (!token) throw new AppError("Sign in to manage this exchange.", 401, "unauthorized");
  const identity = await verify(token);
  if (!identity.uid) throw new AppError("Your sign-in has expired. Sign in again.", 401, "unauthorized");
  return identity.uid;
}
