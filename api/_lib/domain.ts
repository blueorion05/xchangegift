import { randomBytes, randomInt } from "node:crypto";
import { createEventRequestSchema, type CategoryMode, type CreateEventRequest } from "../../shared/contracts.js";
import { ValidationError } from "./errors.js";

export const MAX_ACTIVE_EVENTS = 25;
export const MAX_DAILY_EVENTS = 10;

export function parseCreateEventInput(value: unknown): CreateEventRequest {
  const parsed = createEventRequestSchema.safeParse(value);
  if (parsed.success) return parsed.data;

  const fieldErrors = parsed.error.issues.reduce<Record<string, string>>((errors, issue) => {
    const field =
      issue.path[0] === "participants"
        ? "participants"
        : issue.path.length
          ? issue.path.join(".")
          : "event";
    errors[field] ??= issue.message;
    return errors;
  }, {});

  throw new ValidationError("Check the event details and try again.", fieldErrors);
}

export function createOpaqueId(): string {
  return randomBytes(16).toString("base64url");
}

export function createParticipantToken(): string {
  return randomBytes(32).toString("base64url");
}

export function createDerangement(
  participantIds: readonly string[],
  nextInt: (max: number) => number = randomInt,
): Record<string, string> {
  if (participantIds.length < 2 || new Set(participantIds).size !== participantIds.length) {
    throw new RangeError("A derangement requires at least two unique participant IDs.");
  }

  let shuffled: string[];
  do {
    shuffled = [...participantIds];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swapIndex = nextInt(index + 1);
      if (!Number.isInteger(swapIndex) || swapIndex < 0 || swapIndex > index) {
        throw new RangeError("The random source returned an invalid index.");
      }
      [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
    }
  } while (shuffled.some((recipient, index) => recipient === participantIds[index]));

  return Object.fromEntries(participantIds.map((giver, index) => [giver, shuffled[index]]));
}

export function assignCategories(
  mode: CategoryMode,
  participantIds: readonly string[],
  sharedCategory: string | undefined,
  categories: readonly string[] | undefined,
  nextInt: (max: number) => number = randomInt,
): Record<string, string> {
  if (mode === "none") return {};
  if (mode === "shared") {
    if (!sharedCategory) throw new RangeError("Shared category mode requires a category.");
    return Object.fromEntries(participantIds.map((id) => [id, sharedCategory]));
  }
  if (!categories || categories.length < 2) {
    throw new RangeError("Random category mode requires at least two categories.");
  }

  return Object.fromEntries(
    participantIds.map((id) => [id, categories[nextInt(categories.length)]]),
  );
}
