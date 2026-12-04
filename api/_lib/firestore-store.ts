import { z } from "zod";
import {
  Timestamp,
  type Firestore,
} from "firebase-admin/firestore";
import {
  eventDetailsUpdateSchema,
  giftRulesSchema,
  hostEventSchema,
  participantEventSchema,
  participantResultContextSchema,
  resetEventSchema,
  currencySchema,
  type GiftRules,
  type HostEvent,
  type ParticipantEvent,
  type ParticipantResultContext,
} from "../../shared/contracts.js";
import { ConflictError, DataIntegrityError, LimitError, NotFoundError, ValidationError } from "./errors.js";
import { assignCategories, createDerangement, createOpaqueId, MAX_ACTIVE_EVENTS, MAX_DAILY_EVENTS } from "./domain.js";
import { createParticipantResult } from "./draw-state.js";
import { isEventOwnedBy } from "./authorization.js";
import {
  isParticipantSessionCurrent,
  type ParticipantSessionClaims,
} from "./participant-session.js";

const storedParticipantSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  status: z.enum(["pending", "drawn"]),
  drawnAt: z.instanceof(Timestamp).nullable().optional(),
  sessionVersion: z.number().int().min(0).default(0),
});

const storedEventSchema = z.object({
  schemaVersion: z.number().int().min(1).default(1),
  ownerUid: z.string().min(1),
  name: z.string().min(1),
  exchangeDate: z.string().nullable(),
  budget: z.number().nullable(),
  currency: currencySchema,
  categoryMode: z.enum(["none", "shared", "random"]),
  sharedCategory: z.string().nullable(),
  categories: z.array(z.string()),
  instructions: z.string().nullable(),
  drawOpen: z.boolean().default(true),
  drawGeneration: z.number().int().min(1).default(1),
  participants: z.array(storedParticipantSchema).min(2).max(100),
  drawnCount: z.number().int().min(0),
  createdAt: z.instanceof(Timestamp),
});

const assignmentSchema = z.object({
  recipientByGiver: z.record(z.string(), z.string()),
  categoryByGiver: z.record(z.string(), z.string()),
  tokenHashByParticipant: z.record(z.string(), z.string()).optional(),
});

const hostStatsSchema = z.object({
  activeEvents: z.number().int().min(0),
  creationDate: z.string().optional(),
  createdToday: z.number().int().min(0).optional(),
});

export interface NewParticipant {
  id: string;
  name: string;
}

export interface ResetParticipant {
  id: string | null;
  name: string;
}

export interface NewEventRecord {
  id: string;
  ownerUid: string;
  name: string;
  rules: GiftRules;
  participants: NewParticipant[];
  recipientByGiver: Record<string, string>;
  categoryByGiver: Record<string, string>;
}

interface StoredParticipant {
  id: string;
  name: string;
  status: "pending" | "drawn";
  drawnAt?: Timestamp | null;
  sessionVersion: number;
}

interface StoredEvent {
  schemaVersion: number;
  ownerUid: string;
  name: string;
  exchangeDate: string | null;
  budget: number | null;
  currency: string;
  categoryMode: GiftRules["categoryMode"];
  sharedCategory: string | null;
  categories: string[];
  instructions: string | null;
  drawOpen: boolean;
  drawGeneration: number;
  participants: StoredParticipant[];
  drawnCount: number;
  createdAt: Timestamp;
}

interface PrivateAssignment {
  recipientByGiver: Record<string, string>;
  categoryByGiver: Record<string, string>;
  tokenHashByParticipant?: Record<string, string>;
}

function parseStoredEvent(value: unknown): StoredEvent {
  const parsed = storedEventSchema.safeParse(value);
  if (!parsed.success) throw new DataIntegrityError();
  return parsed.data;
}

function parseAssignment(value: unknown): PrivateAssignment {
  const parsed = assignmentSchema.safeParse(value);
  if (!parsed.success) throw new DataIntegrityError();
  return parsed.data;
}

function eventRules(event: StoredEvent): GiftRules {
  return giftRulesSchema.parse({
    exchangeDate: event.exchangeDate,
    budget: event.budget,
    currency: event.currency,
    categoryMode: event.categoryMode,
    sharedCategory: event.sharedCategory,
    categories: event.categories,
    instructions: event.instructions,
  });
}

function toHostEvent(id: string, event: StoredEvent): HostEvent {
  return hostEventSchema.parse({
    id,
    name: event.name,
    ...eventRules(event),
    createdAt: event.createdAt.toDate().toISOString(),
    participantCount: event.participants.length,
    drawnCount: event.drawnCount,
    drawOpen: event.drawOpen,
    participants: event.participants.map(({ id: participantId, name, status }) => ({
      id: participantId,
      name,
      status,
    })),
  });
}

function isSessionCurrent(
  eventId: string,
  event: StoredEvent,
  participant: StoredParticipant,
  claims: ParticipantSessionClaims,
): boolean {
  return isParticipantSessionCurrent(
    claims,
    eventId,
    participant.id,
    event.drawGeneration,
    participant.sessionVersion,
  );
}

function participantResultContext(
  event: StoredEvent,
  participant: StoredParticipant,
  assignment: PrivateAssignment,
): ParticipantResultContext {
  return participantResultContextSchema.parse({
    eventName: event.name,
    participantName: participant.name,
    rules: eventRules(event),
    result: createParticipantResult(
      event.participants,
      assignment.recipientByGiver,
      assignment.categoryByGiver,
      participant.id,
    ),
  });
}

function normalizedName(name: string): string {
  return name.normalize("NFKC").trim().toLowerCase();
}

export class FirestoreExchangeStore {
  constructor(private readonly database: Firestore) {}

  async createEventAtomic(record: NewEventRecord): Promise<void> {
    const eventReference = this.database.collection("events").doc(record.id);
    const assignmentReference = this.database.collection("privateAssignments").doc(record.id);
    const statsReference = this.database.collection("hostStats").doc(record.ownerUid);
    const eventCreatedAt = Timestamp.now();

    const eventDocument = {
      schemaVersion: 2,
      ownerUid: record.ownerUid,
      name: record.name,
      exchangeDate: record.rules.exchangeDate,
      budget: record.rules.budget,
      currency: record.rules.currency,
      categoryMode: record.rules.categoryMode,
      sharedCategory: record.rules.sharedCategory,
      categories: record.rules.categories,
      instructions: record.rules.instructions,
      drawOpen: true,
      drawGeneration: 1,
      participants: record.participants.map((participant) => ({
        ...participant,
        status: "pending" as const,
        drawnAt: null,
        sessionVersion: 0,
      })),
      drawnCount: 0,
      createdAt: eventCreatedAt,
    };

    const privateAssignment: PrivateAssignment = {
      recipientByGiver: record.recipientByGiver,
      categoryByGiver: record.categoryByGiver,
    };

    await this.database.runTransaction(async (transaction) => {
      const statsSnapshot = await transaction.get(statsReference);
      const currentStats = statsSnapshot.exists
        ? hostStatsSchema.parse(statsSnapshot.data())
        : { activeEvents: 0 };
      const today = new Date().toISOString().slice(0, 10);
      const createdToday =
        currentStats.creationDate === today ? (currentStats.createdToday ?? 0) : 0;
      if (currentStats.activeEvents >= MAX_ACTIVE_EVENTS) {
        throw new LimitError(`You can have up to ${MAX_ACTIVE_EVENTS} active exchanges. Delete one to create another.`);
      }
      if (createdToday >= MAX_DAILY_EVENTS) {
        throw new LimitError(`You can create up to ${MAX_DAILY_EVENTS} exchanges per day.`);
      }

      transaction.create(eventReference, eventDocument);
      transaction.create(assignmentReference, privateAssignment);
      transaction.set(
        statsReference,
        {
          activeEvents: currentStats.activeEvents + 1,
          creationDate: today,
          createdToday: createdToday + 1,
        },
        { merge: true },
      );
    });
  }

  async listOwnedEvents(ownerUid: string): Promise<HostEvent[]> {
    const snapshot = await this.database
      .collection("events")
      .where("ownerUid", "==", ownerUid)
      .limit(MAX_ACTIVE_EVENTS)
      .get();

    return snapshot.docs
      .map((document) => toHostEvent(document.id, parseStoredEvent(document.data())))
      .sort((left, right) => (right.createdAt ?? "").localeCompare(left.createdAt ?? ""));
  }

  async getOwnedEvent(eventId: string, ownerUid: string): Promise<HostEvent | null> {
    const snapshot = await this.database.collection("events").doc(eventId).get();
    if (!snapshot.exists) return null;
    const event = storedEventSchema.safeParse(snapshot.data());
    if (!event.success) throw new DataIntegrityError();
    if (!isEventOwnedBy(event.data.ownerUid, ownerUid)) return null;
    return toHostEvent(snapshot.id, event.data);
  }

  async deleteOwnedEvent(eventId: string, ownerUid: string): Promise<boolean> {
    const eventReference = this.database.collection("events").doc(eventId);
    const assignmentReference = this.database.collection("privateAssignments").doc(eventId);
    const statsReference = this.database.collection("hostStats").doc(ownerUid);
    const tokenQuery = this.database.collection("participantTokens").where("eventId", "==", eventId);

    return this.database.runTransaction(async (transaction) => {
      const [eventSnapshot, statsSnapshot, tokenSnapshot] = await Promise.all([
        transaction.get(eventReference),
        transaction.get(statsReference),
        transaction.get(tokenQuery),
      ]);
      if (!eventSnapshot.exists) return false;

      const event = storedEventSchema.safeParse(eventSnapshot.data());
      if (!event.success) throw new DataIntegrityError();
      if (!isEventOwnedBy(event.data.ownerUid, ownerUid)) return false;
      if (!statsSnapshot.exists) throw new DataIntegrityError();

      const stats = hostStatsSchema.safeParse(statsSnapshot.data());
      if (!stats.success || stats.data.activeEvents < 1) throw new DataIntegrityError();

      transaction.delete(eventReference);
      transaction.delete(assignmentReference);
      for (const token of tokenSnapshot.docs) transaction.delete(token.ref);
      transaction.update(statsReference, { activeEvents: stats.data.activeEvents - 1 });
      return true;
    });
  }

  async getParticipantEvent(
    eventId: string,
    sessionClaims: ReadonlyMap<string, ParticipantSessionClaims>,
  ): Promise<ParticipantEvent> {
    const snapshot = await this.database.collection("events").doc(eventId).get();
    if (!snapshot.exists) throw new NotFoundError();
    const parsed = storedEventSchema.safeParse(snapshot.data());
    if (!parsed.success) throw new DataIntegrityError();
    const event = parsed.data;
    const savedParticipantIds = event.participants
      .filter((participant) => {
        const claims = sessionClaims.get(participant.id);
        return participant.status === "drawn" &&
          claims !== undefined &&
          isSessionCurrent(eventId, event, participant, claims);
      })
      .map(({ id }) => id);

    return participantEventSchema.parse({
      eventId,
      eventName: event.name,
      ...eventRules(event),
      drawOpen: event.drawOpen,
      participants: event.participants.map(({ id, name, status }) => ({ id, name, status })),
      savedParticipantIds,
    });
  }

  async getParticipantSessionState(
    eventId: string,
    participantId: string,
  ): Promise<{ drawGeneration: number; sessionVersion: number }> {
    const snapshot = await this.database.collection("events").doc(eventId).get();
    if (!snapshot.exists) throw new NotFoundError();
    const parsed = storedEventSchema.safeParse(snapshot.data());
    if (!parsed.success) throw new DataIntegrityError();
    const event = parsed.data;
    const participant = event.participants.find((entry) => entry.id === participantId);
    if (!participant) throw new NotFoundError();
    if (participant.status === "drawn") {
      throw new ConflictError("That name has already drawn. Use its saved result in this browser.");
    }
    if (!event.drawOpen) {
      throw new ConflictError("The host has paused new draws for this exchange.");
    }
    return {
      drawGeneration: event.drawGeneration,
      sessionVersion: participant.sessionVersion,
    };
  }

  async getParticipantResult(
    eventId: string,
    participantId: string,
    claims: ParticipantSessionClaims,
  ): Promise<ParticipantResultContext> {
    const eventReference = this.database.collection("events").doc(eventId);
    const assignmentReference = this.database.collection("privateAssignments").doc(eventId);
    return this.database.runTransaction(async (transaction) => {
      const [eventSnapshot, assignmentSnapshot] = await Promise.all([
        transaction.get(eventReference),
        transaction.get(assignmentReference),
      ]);
      if (!eventSnapshot.exists || !assignmentSnapshot.exists) throw new NotFoundError();
      const parsedEvent = storedEventSchema.safeParse(eventSnapshot.data());
      if (!parsedEvent.success) throw new DataIntegrityError();
      const event = parsedEvent.data;
      const participant = event.participants.find((entry) => entry.id === participantId);
      if (!participant || !isSessionCurrent(eventId, event, participant, claims)) throw new NotFoundError();
      if (participant.status !== "drawn") {
        throw new ConflictError("This draw is not complete yet.");
      }
      const assignment = parseAssignment(assignmentSnapshot.data());
      return participantResultContext(event, participant, assignment);
    });
  }

  async revealParticipant(
    eventId: string,
    participantId: string,
    claims: ParticipantSessionClaims,
  ): Promise<ParticipantResultContext> {
    const eventReference = this.database.collection("events").doc(eventId);
    const assignmentReference = this.database.collection("privateAssignments").doc(eventId);
    return this.database.runTransaction(async (transaction) => {
      const [eventSnapshot, assignmentSnapshot] = await Promise.all([
        transaction.get(eventReference),
        transaction.get(assignmentReference),
      ]);
      if (!eventSnapshot.exists || !assignmentSnapshot.exists) throw new NotFoundError();

      const parsedEvent = storedEventSchema.safeParse(eventSnapshot.data());
      if (!parsedEvent.success) throw new DataIntegrityError();
      const event = parsedEvent.data;
      const participant = event.participants.find((entry) => entry.id === participantId);
      if (!participant || !isSessionCurrent(eventId, event, participant, claims)) throw new NotFoundError();
      const assignment = parseAssignment(assignmentSnapshot.data());
      const result = participantResultContext(event, participant, assignment);

      if (participant.status === "drawn") return result;
      if (!event.drawOpen) {
        throw new ConflictError("The host has paused new draws for this exchange.");
      }

      transaction.update(eventReference, {
        participants: event.participants.map((entry) =>
          entry.id === participantId
            ? { ...entry, status: "drawn" as const, drawnAt: Timestamp.now() }
            : entry,
        ),
        drawnCount: event.drawnCount + 1,
      });
      return result;
    });
  }

  async updateOwnedEvent(
    eventId: string,
    ownerUid: string,
    updates: z.infer<typeof eventDetailsUpdateSchema>,
  ): Promise<HostEvent | null> {
    const eventReference = this.database.collection("events").doc(eventId);
    return this.database.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(eventReference);
      if (!snapshot.exists) return null;
      const parsed = storedEventSchema.safeParse(snapshot.data());
      if (!parsed.success) throw new DataIntegrityError();
      if (!isEventOwnedBy(parsed.data.ownerUid, ownerUid)) return null;
      const updated = { ...parsed.data, ...updates };
      transaction.update(eventReference, updates);
      return toHostEvent(eventId, updated);
    });
  }

  async renameOwnedParticipant(
    eventId: string,
    participantId: string,
    ownerUid: string,
    name: string,
  ): Promise<HostEvent | null> {
    const eventReference = this.database.collection("events").doc(eventId);
    return this.database.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(eventReference);
      if (!snapshot.exists) return null;
      const parsed = storedEventSchema.safeParse(snapshot.data());
      if (!parsed.success) throw new DataIntegrityError();
      const event = parsed.data;
      if (!isEventOwnedBy(event.ownerUid, ownerUid)) return null;
      const participant = event.participants.find((entry) => entry.id === participantId);
      if (!participant) return null;
      const normalized = normalizedName(name);
      if (event.participants.some((entry) => entry.id !== participantId && normalizedName(entry.name) === normalized)) {
        throw new ValidationError("Give identical names a distinguishing detail.");
      }
      const participants = event.participants.map((entry) =>
        entry.id === participantId ? { ...entry, name } : entry,
      );
      transaction.update(eventReference, { participants });
      return toHostEvent(eventId, { ...event, participants });
    });
  }

  async setOwnedEventDrawOpen(
    eventId: string,
    ownerUid: string,
    drawOpen: boolean,
  ): Promise<HostEvent | null> {
    const eventReference = this.database.collection("events").doc(eventId);
    return this.database.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(eventReference);
      if (!snapshot.exists) return null;
      const parsed = storedEventSchema.safeParse(snapshot.data());
      if (!parsed.success) throw new DataIntegrityError();
      if (!isEventOwnedBy(parsed.data.ownerUid, ownerUid)) return null;
      transaction.update(eventReference, { drawOpen });
      return toHostEvent(eventId, { ...parsed.data, drawOpen });
    });
  }

  async undoOwnedParticipantDraw(
    eventId: string,
    participantId: string,
    ownerUid: string,
  ): Promise<HostEvent | null> {
    const eventReference = this.database.collection("events").doc(eventId);
    const assignmentReference = this.database.collection("privateAssignments").doc(eventId);
    return this.database.runTransaction(async (transaction) => {
      const [eventSnapshot, assignmentSnapshot] = await Promise.all([
        transaction.get(eventReference),
        transaction.get(assignmentReference),
      ]);
      if (!eventSnapshot.exists) return null;
      if (!assignmentSnapshot.exists) throw new DataIntegrityError();
      const parsed = storedEventSchema.safeParse(eventSnapshot.data());
      if (!parsed.success) throw new DataIntegrityError();
      const event = parsed.data;
      if (!isEventOwnedBy(event.ownerUid, ownerUid)) return null;
      const participant = event.participants.find((entry) => entry.id === participantId);
      if (!participant) return null;
      if (participant.status !== "drawn") {
        throw new ConflictError("That participant has no completed draw to undo.");
      }

      const assignment = parseAssignment(assignmentSnapshot.data());
      const legacyTokenHash = assignment.tokenHashByParticipant?.[participantId];
      const legacyTokenReference = legacyTokenHash
        ? this.database.collection("participantTokens").doc(legacyTokenHash)
        : null;
      if (legacyTokenReference) await transaction.get(legacyTokenReference);

      const participants = event.participants.map((entry) =>
        entry.id === participantId
          ? {
              ...entry,
              status: "pending" as const,
              drawnAt: null,
              sessionVersion: entry.sessionVersion + 1,
            }
          : entry,
      );
      transaction.update(eventReference, {
        participants,
        drawnCount: event.drawnCount - 1,
      });
      if (legacyTokenReference) transaction.delete(legacyTokenReference);
      return toHostEvent(eventId, { ...event, participants, drawnCount: event.drawnCount - 1 });
    });
  }

  async resetOwnedEvent(
    eventId: string,
    ownerUid: string,
    participantsInput: ResetParticipant[],
  ): Promise<HostEvent | null> {
    const eventReference = this.database.collection("events").doc(eventId);
    const assignmentReference = this.database.collection("privateAssignments").doc(eventId);
    const legacyTokenQuery = this.database.collection("participantTokens").where("eventId", "==", eventId);
    const parsedInput = resetEventSchema.safeParse({
      confirmReset: true,
      participants: participantsInput,
    });
    if (!parsedInput.success) {
      const fieldErrors = parsedInput.error.issues.reduce<Record<string, string>>((errors, issue) => {
        const field = issue.path[0] === "participants" ? "participants" : "event";
        errors[field] ??= issue.message;
        return errors;
      }, {});
      throw new ValidationError("Check the participant list and try again.", fieldErrors);
    }

    return this.database.runTransaction(async (transaction) => {
      const [eventSnapshot, assignmentSnapshot, legacyTokensSnapshot] = await Promise.all([
        transaction.get(eventReference),
        transaction.get(assignmentReference),
        transaction.get(legacyTokenQuery),
      ]);
      if (!eventSnapshot.exists) return null;
      if (!assignmentSnapshot.exists) throw new DataIntegrityError();
      const parsed = storedEventSchema.safeParse(eventSnapshot.data());
      if (!parsed.success) throw new DataIntegrityError();
      const event = parsed.data;
      if (!isEventOwnedBy(event.ownerUid, ownerUid)) return null;
      const oldParticipants = new Map(event.participants.map((participant) => [participant.id, participant]));
      const participantIds = new Set<string>();
      const participants = parsedInput.data.participants.map(({ id, name }) => {
        if (id && !oldParticipants.has(id)) {
          throw new ValidationError("This participant list is out of date. Reload the exchange and try again.");
        }
        let participantId = id;
        if (!participantId) {
          do {
            participantId = createOpaqueId();
          } while (participantIds.has(participantId));
        }
        participantIds.add(participantId);
        const previous = oldParticipants.get(participantId);
        return {
          id: participantId,
          name,
          status: "pending" as const,
          drawnAt: null,
          sessionVersion: (previous?.sessionVersion ?? 0) + 1,
        };
      });
      const ids = participants.map(({ id }) => id);
      const recipientByGiver = createDerangement(ids);
      const categoryByGiver = assignCategories(
        event.categoryMode,
        ids,
        event.sharedCategory ?? undefined,
        event.categories,
      );
      const nextEvent: StoredEvent = {
        ...event,
        schemaVersion: 2,
        drawGeneration: event.drawGeneration + 1,
        participants,
        drawnCount: 0,
      };

      transaction.update(eventReference, {
        schemaVersion: nextEvent.schemaVersion,
        drawGeneration: nextEvent.drawGeneration,
        participants,
        drawnCount: 0,
      });
      transaction.set(assignmentReference, { recipientByGiver, categoryByGiver });
      for (const token of legacyTokensSnapshot.docs) transaction.delete(token.ref);
      return toHostEvent(eventId, nextEvent);
    });
  }

  async getOwnedEventInvitation(eventId: string, ownerUid: string): Promise<string | null> {
    const snapshot = await this.database.collection("events").doc(eventId).get();
    if (!snapshot.exists) return null;
    const parsed = storedEventSchema.safeParse(snapshot.data());
    if (!parsed.success) throw new DataIntegrityError();
    if (!isEventOwnedBy(parsed.data.ownerUid, ownerUid)) return null;

    const configuredOrigin =
      process.env.PUBLIC_APP_URL ??
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");
    let origin: URL;
    try {
      origin = new URL(configuredOrigin);
    } catch {
      throw new DataIntegrityError();
    }
    if (origin.protocol !== "https:" && origin.hostname !== "localhost" && origin.hostname !== "127.0.0.1") {
      throw new DataIntegrityError();
    }
    return `${origin.origin}/draw/${eventId}`;
  }
}

export function createFirestoreExchangeStore(database: Firestore): FirestoreExchangeStore {
  return new FirestoreExchangeStore(database);
}
