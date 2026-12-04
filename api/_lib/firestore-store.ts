import { z } from "zod";
import {
  Timestamp,
  type Firestore,
} from "firebase-admin/firestore";
import {
  giftRulesSchema,
  hostEventSchema,
  participantContextSchema,
  currencySchema,
  type GiftRules,
  type HostEvent,
  type ParticipantContext,
  type ParticipantResult,
} from "../../shared/contracts.js";
import { DataIntegrityError, LimitError, NotFoundError } from "./errors.js";
import { MAX_ACTIVE_EVENTS, MAX_DAILY_EVENTS } from "./domain.js";
import { createParticipantResult, markParticipantDrawn } from "./draw-state.js";
import { isEventOwnedBy } from "./authorization.js";
import {
  decryptParticipantToken,
  getTokenEncryptionKey,
} from "./tokens.js";

const storedParticipantSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  status: z.enum(["pending", "drawn"]),
  drawnAt: z.instanceof(Timestamp).nullable().optional(),
});

const storedEventSchema = z.object({
  ownerUid: z.string().min(1),
  name: z.string().min(1),
  exchangeDate: z.string().nullable(),
  budget: z.number().nullable(),
  currency: currencySchema,
  categoryMode: z.enum(["none", "shared", "random"]),
  sharedCategory: z.string().nullable(),
  categories: z.array(z.string()),
  instructions: z.string().nullable(),
  participants: z.array(storedParticipantSchema).min(2).max(100),
  drawnCount: z.number().int().min(0),
  createdAt: z.instanceof(Timestamp),
});

const assignmentSchema = z.object({
  recipientByGiver: z.record(z.string(), z.string()),
  categoryByGiver: z.record(z.string(), z.string()),
  tokenHashByParticipant: z.record(z.string(), z.string()),
});

const storedTokenSchema = z.object({
  eventId: z.string().min(1),
  participantId: z.string().min(1),
  encryptedToken: z.string().min(1),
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

export interface NewParticipantToken {
  hash: string;
  participantId: string;
  encryptedToken: string;
}

export interface NewEventRecord {
  id: string;
  ownerUid: string;
  name: string;
  rules: GiftRules;
  participants: NewParticipant[];
  recipientByGiver: Record<string, string>;
  categoryByGiver: Record<string, string>;
  tokens: NewParticipantToken[];
}

interface StoredParticipant {
  id: string;
  name: string;
  status: "pending" | "drawn";
  drawnAt?: Timestamp | null;
}

interface StoredEvent {
  ownerUid: string;
  name: string;
  exchangeDate: string | null;
  budget: number | null;
  currency: string;
  categoryMode: GiftRules["categoryMode"];
  sharedCategory: string | null;
  categories: string[];
  instructions: string | null;
  participants: StoredParticipant[];
  drawnCount: number;
  createdAt: Timestamp;
}

interface PrivateAssignment {
  recipientByGiver: Record<string, string>;
  categoryByGiver: Record<string, string>;
  tokenHashByParticipant: Record<string, string>;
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
    participants: event.participants.map(({ id: participantId, name, status }) => ({
      id: participantId,
      name,
      status,
    })),
  });
}

export class FirestoreExchangeStore {
  constructor(private readonly database: Firestore) {}

  async createEventAtomic(record: NewEventRecord): Promise<void> {
    const eventReference = this.database.collection("events").doc(record.id);
    const assignmentReference = this.database.collection("privateAssignments").doc(record.id);
    const statsReference = this.database.collection("hostStats").doc(record.ownerUid);
    const eventCreatedAt = Timestamp.now();
    const participantTokenHashes: Record<string, string> = {};

    for (const token of record.tokens) participantTokenHashes[token.participantId] = token.hash;

    const eventDocument = {
      ownerUid: record.ownerUid,
      name: record.name,
      exchangeDate: record.rules.exchangeDate,
      budget: record.rules.budget,
      currency: record.rules.currency,
      categoryMode: record.rules.categoryMode,
      sharedCategory: record.rules.sharedCategory,
      categories: record.rules.categories,
      instructions: record.rules.instructions,
      participants: record.participants.map((participant) => ({
        ...participant,
        status: "pending" as const,
        drawnAt: null,
      })),
      drawnCount: 0,
      createdAt: eventCreatedAt,
    };

    const privateAssignment: PrivateAssignment = {
      recipientByGiver: record.recipientByGiver,
      categoryByGiver: record.categoryByGiver,
      tokenHashByParticipant: participantTokenHashes,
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
      for (const token of record.tokens) {
        transaction.create(this.database.collection("participantTokens").doc(token.hash), {
          eventId: record.id,
          participantId: token.participantId,
          encryptedToken: token.encryptedToken,
          createdAt: eventCreatedAt,
        });
      }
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

  async getParticipantContext(tokenHash: string): Promise<ParticipantContext> {
    const tokenSnapshot = await this.database.collection("participantTokens").doc(tokenHash).get();
    if (!tokenSnapshot.exists) throw new NotFoundError();
    const token = storedTokenSchema.safeParse(tokenSnapshot.data());
    if (!token.success) throw new DataIntegrityError();

    const eventSnapshot = await this.database.collection("events").doc(token.data.eventId).get();
    if (!eventSnapshot.exists) throw new NotFoundError();
    const event = storedEventSchema.safeParse(eventSnapshot.data());
    if (!event.success) throw new DataIntegrityError();
    const participant = event.data.participants.find((entry) => entry.id === token.data.participantId);
    if (!participant) throw new NotFoundError();

    let result: ParticipantResult | undefined;
    if (participant.status === "drawn") {
      const assignmentSnapshot = await this.database
        .collection("privateAssignments")
        .doc(token.data.eventId)
        .get();
      if (!assignmentSnapshot.exists) throw new DataIntegrityError();
      const assignment = parseAssignment(assignmentSnapshot.data());
      result = createParticipantResult(
        event.data.participants,
        assignment.recipientByGiver,
        assignment.categoryByGiver,
        participant.id,
      );
    }

    return participantContextSchema.parse({
      eventName: event.data.name,
      participantName: participant.name,
      rules: eventRules(event.data),
      drawn: participant.status === "drawn",
      ...(result ? { result } : {}),
    });
  }

  async revealParticipant(tokenHash: string): Promise<ParticipantContext> {
    const tokenReference = this.database.collection("participantTokens").doc(tokenHash);
    return this.database.runTransaction(async (transaction) => {
      const tokenSnapshot = await transaction.get(tokenReference);
      if (!tokenSnapshot.exists) throw new NotFoundError();
      const token = storedTokenSchema.safeParse(tokenSnapshot.data());
      if (!token.success) throw new DataIntegrityError();

      const eventReference = this.database.collection("events").doc(token.data.eventId);
      const assignmentReference = this.database.collection("privateAssignments").doc(token.data.eventId);
      const [eventSnapshot, assignmentSnapshot] = await Promise.all([
        transaction.get(eventReference),
        transaction.get(assignmentReference),
      ]);
      if (!eventSnapshot.exists || !assignmentSnapshot.exists) throw new NotFoundError();

      const eventResult = storedEventSchema.safeParse(eventSnapshot.data());
      if (!eventResult.success) throw new DataIntegrityError();
      const event = eventResult.data;
      const assignment = parseAssignment(assignmentSnapshot.data());
      const participantIndex = event.participants.findIndex(
        (participant) => participant.id === token.data.participantId,
      );
      if (participantIndex === -1) throw new NotFoundError();

      const participant = event.participants[participantIndex];
      const result = createParticipantResult(
        event.participants,
        assignment.recipientByGiver,
        assignment.categoryByGiver,
        participant.id,
      );
      const transition = markParticipantDrawn(event.participants, event.drawnCount, participant.id);
      if (transition.changed) {
        const updatedParticipants = transition.participants.map((entry) =>
          entry.id === participant.id ? { ...entry, drawnAt: Timestamp.now() } : entry,
        );
        transaction.update(eventReference, {
          participants: updatedParticipants,
          drawnCount: transition.drawnCount,
        });
      }

      return participantContextSchema.parse({
        eventName: event.name,
        participantName: participant.name,
        rules: eventRules(event),
        drawn: true,
        result,
      });
    });
  }

  async getParticipantDrawLink(
    eventId: string,
    participantId: string,
    ownerUid: string,
  ): Promise<string> {
    const eventReference = this.database.collection("events").doc(eventId);
    const assignmentReference = this.database.collection("privateAssignments").doc(eventId);
    const [eventSnapshot, assignmentSnapshot] = await Promise.all([
      eventReference.get(),
      assignmentReference.get(),
    ]);
    if (!eventSnapshot.exists || !assignmentSnapshot.exists) throw new NotFoundError();

    const event = storedEventSchema.safeParse(eventSnapshot.data());
    if (!event.success) throw new DataIntegrityError();
    if (!isEventOwnedBy(event.data.ownerUid, ownerUid)) throw new NotFoundError();
    if (!event.data.participants.some((participant) => participant.id === participantId)) {
      throw new NotFoundError();
    }

    const assignment = parseAssignment(assignmentSnapshot.data());
    const tokenHash = assignment.tokenHashByParticipant[participantId];
    if (!tokenHash) throw new DataIntegrityError();
    const tokenSnapshot = await this.database.collection("participantTokens").doc(tokenHash).get();
    if (!tokenSnapshot.exists) throw new DataIntegrityError();
    const token = storedTokenSchema.safeParse(tokenSnapshot.data());
    if (
      !token.success ||
      token.data.eventId !== eventId ||
      token.data.participantId !== participantId
    ) {
      throw new DataIntegrityError();
    }

    const secret = decryptParticipantToken(token.data.encryptedToken, getTokenEncryptionKey());
    const configuredOrigin =
      process.env.PUBLIC_APP_URL ??
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");
    let origin: URL;
    try {
      origin = new URL(configuredOrigin);
    } catch {
      throw new DataIntegrityError();
    }
    if (origin.protocol !== "https:" && origin.hostname !== "localhost") {
      throw new DataIntegrityError();
    }

    return `${origin.origin}/draw#${secret}`;
  }
}

export function createFirestoreExchangeStore(database: Firestore): FirestoreExchangeStore {
  return new FirestoreExchangeStore(database);
}
