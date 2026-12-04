import { z } from "zod";

const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid calendar date.")
  .refine((value) => {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.toISOString().slice(0, 10) === value;
  }, "Use a valid calendar date.");

const normalized = (value: string) => value.normalize("NFKC").trim().toLowerCase();

export const categoryModeSchema = z.enum(["none", "shared", "random"]);
export const supportedCurrencyCodes = [
  "PHP",
  "USD",
  "SGD",
  "AUD",
  "CAD",
  "EUR",
  "GBP",
  "INR",
  "JPY",
  "NZD",
] as const;
export const currencySchema = z.enum(supportedCurrencyCodes);

export const createEventRequestSchema = z
  .object({
    name: z.string().trim().min(1, "Enter an event name.").max(80),
    participants: z
      .array(z.string().trim().min(1, "Each participant needs a name.").max(60))
      .min(2, "Add at least two participants.")
      .max(100, "An exchange can have up to 100 participants."),
    exchangeDate: dateOnlySchema.optional(),
    budget: z.number().finite().min(0).max(1_000_000).optional(),
    currency: currencySchema.default("PHP"),
    categoryMode: categoryModeSchema.default("none"),
    sharedCategory: z.string().trim().min(1).max(80).optional(),
    categories: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
    instructions: z.string().trim().max(1200).optional(),
  })
  .strict()
  .superRefine((value, context) => {
    const names = new Set<string>();
    value.participants.forEach((name, index) => {
      const key = normalized(name);
      if (names.has(key)) {
        context.addIssue({
          code: "custom",
          path: ["participants", index],
          message: "Give identical names a distinguishing detail, such as “Alex (Mom)”.",
        });
      }
      names.add(key);
    });

    if (value.categoryMode === "shared" && !value.sharedCategory) {
      context.addIssue({
        code: "custom",
        path: ["sharedCategory"],
        message: "Enter the category everyone will use.",
      });
    }

    if (value.categoryMode === "random" && (!value.categories || value.categories.length < 2)) {
      context.addIssue({
        code: "custom",
        path: ["categories"],
        message: "Add at least two categories for random category mode.",
      });
    }

    if (value.categories) {
      const categoryNames = value.categories.map(normalized);
      if (new Set(categoryNames).size !== categoryNames.length) {
        context.addIssue({
          code: "custom",
          path: ["categories"],
          message: "Each category must be different.",
        });
      }
    }

    if (value.categoryMode !== "shared" && value.sharedCategory) {
      context.addIssue({
        code: "custom",
        path: ["sharedCategory"],
        message: "Remove the shared category or choose shared category mode.",
      });
    }

    if (value.categoryMode !== "random" && value.categories?.length) {
      context.addIssue({
        code: "custom",
        path: ["categories"],
        message: "Remove the category list or choose random category mode.",
      });
    }
  });

export const hostParticipantSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  status: z.enum(["pending", "drawn"]),
});

export const giftRulesSchema = z.object({
  exchangeDate: dateOnlySchema.nullable(),
  budget: z.number().nullable(),
  currency: currencySchema,
  categoryMode: categoryModeSchema,
  sharedCategory: z.string().nullable(),
  categories: z.array(z.string()),
  instructions: z.string().nullable(),
});

export const hostEventSchema = giftRulesSchema.extend({
  id: z.string().min(1),
  name: z.string().min(1),
  createdAt: z.string().nullable(),
  participantCount: z.number().int().min(2),
  drawnCount: z.number().int().min(0),
  drawOpen: z.boolean(),
  participants: z.array(hostParticipantSchema),
});

export const participantEventSchema = giftRulesSchema.extend({
  eventId: z.string().min(1),
  eventName: z.string().min(1),
  drawOpen: z.boolean(),
  participants: z.array(hostParticipantSchema),
  savedParticipantIds: z.array(z.string().min(1)),
});

export const participantResultSchema = z.object({
  recipientName: z.string().min(1),
  category: z.string().nullable(),
});

export const participantResultContextSchema = z.object({
  eventName: z.string().min(1),
  participantName: z.string().min(1),
  rules: giftRulesSchema,
  result: participantResultSchema,
});

export const drawSelectionSchema = z.object({
  eventId: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
  participantId: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
}).strict();

export const eventCreatedSchema = z.object({
  eventId: z.string().min(1),
  eventName: z.string().min(1),
  participantCount: z.number().int().min(2),
});

export const eventInvitationSchema = z.object({
  inviteLink: z.string().url(),
});

export const eventDetailsUpdateSchema = z.object({
  name: z.string().trim().min(1, "Enter an event name.").max(80).optional(),
  exchangeDate: dateOnlySchema.nullable().optional(),
  budget: z.number().finite().min(0).max(1_000_000).nullable().optional(),
  instructions: z.string().trim().max(1200).nullable().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Change at least one event detail.");

export const participantNameUpdateSchema = z.object({
  name: z.string().trim().min(1, "Enter a participant name.").max(60),
}).strict();

export const drawStateUpdateSchema = z.object({
  drawOpen: z.boolean(),
}).strict();

export const undoDrawRequestSchema = z.object({
  confirmUndo: z.literal(true),
}).strict();

export const resetEventSchema = z.object({
  confirmReset: z.literal(true),
  participants: z.array(z.object({
    id: z.string().regex(/^[A-Za-z0-9_-]{22}$/).nullable(),
    name: z.string().trim().min(1).max(60),
  }).strict()).min(2, "An exchange needs at least two participants.")
    .max(100, "An exchange can have up to 100 participants."),
}).strict().superRefine((value, context) => {
  const names = new Set<string>();
  const ids = new Set<string>();
  value.participants.forEach((participant, index) => {
    const nameKey = normalized(participant.name);
    if (names.has(nameKey)) {
      context.addIssue({
        code: "custom",
        path: ["participants", index, "name"],
        message: "Give identical names a distinguishing detail.",
      });
    }
    names.add(nameKey);

    if (participant.id) {
      if (ids.has(participant.id)) {
        context.addIssue({
          code: "custom",
          path: ["participants", index, "id"],
          message: "A participant can appear only once.",
        });
      }
      ids.add(participant.id);
    }
  });
});

export const apiErrorSchema = z.object({
  error: z.string(),
  fieldErrors: z.record(z.string(), z.string()).optional(),
});

export type CategoryMode = z.infer<typeof categoryModeSchema>;
export type CreateEventRequest = z.infer<typeof createEventRequestSchema>;
export type GiftRules = z.infer<typeof giftRulesSchema>;
export type HostParticipant = z.infer<typeof hostParticipantSchema>;
export type HostEvent = z.infer<typeof hostEventSchema>;
export type ParticipantEvent = z.infer<typeof participantEventSchema>;
export type ParticipantResultContext = z.infer<typeof participantResultContextSchema>;
export type ParticipantResult = z.infer<typeof participantResultSchema>;
