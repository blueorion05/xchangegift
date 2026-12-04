import type { ParticipantResult } from "../../shared/contracts.js";
import { DataIntegrityError } from "./errors.js";

export interface DrawParticipantState {
  id: string;
  name: string;
  status: "pending" | "drawn";
}

export function createParticipantResult(
  participants: readonly DrawParticipantState[],
  recipientByGiver: Readonly<Record<string, string>>,
  categoryByGiver: Readonly<Record<string, string>>,
  participantId: string,
): ParticipantResult {
  const recipientId = recipientByGiver[participantId];
  if (!recipientId || recipientId === participantId) throw new DataIntegrityError();
  const recipient = participants.find((participant) => participant.id === recipientId);
  if (!recipient) throw new DataIntegrityError();

  return {
    recipientName: recipient.name,
    category: categoryByGiver[participantId] ?? null,
  };
}

export function markParticipantDrawn(
  participants: readonly DrawParticipantState[],
  drawnCount: number,
  participantId: string,
): {
  participants: DrawParticipantState[];
  drawnCount: number;
  changed: boolean;
} {
  const participant = participants.find((entry) => entry.id === participantId);
  if (!participant) throw new DataIntegrityError();
  if (participant.status === "drawn") {
    return { participants: [...participants], drawnCount, changed: false };
  }

  return {
    participants: participants.map((entry) =>
      entry.id === participantId ? { ...entry, status: "drawn" } : { ...entry },
    ),
    drawnCount: drawnCount + 1,
    changed: true,
  };
}
