import { z } from "zod";

import {
  PaginationMetaSchema,
  PaginationQuerySchema,
} from "../common/pagination.contracts.js";

export const MatchStatusSchema = z.enum([
  "PLANNED",
  "COMPLETED",
  "INCOMPLETE",
  "CANCELLED",
]);
export const MatchVisibilitySchema = z.enum(["PRIVATE", "PUBLIC"]);
export const MatchOutcomeSchema = z.enum(["WIN", "LOSS", "DRAW", "NO_RESULT"]);
export const MatchInvitationStatusSchema = z.enum([
  "PENDING",
  "ACCEPTED",
  "DECLINED",
]);

const nullableText = (maximum: number) =>
  z.string().trim().min(1).max(maximum).nullable();

export const MatchParticipantInputSchema = z
  .object({
    participantId: z.uuid().optional(),
    userId: z.uuid().nullable().optional(),
    invitedUserId: z.uuid().nullable().optional(),
    guestName: nullableText(160).optional(),
    outcome: MatchOutcomeSchema.optional().default("NO_RESULT"),
    score: z
      .number()
      .min(-9_999_999_999.9999)
      .max(9_999_999_999.9999)
      .nullable()
      .optional(),
  })
  .strict()
  .superRefine((value, context) => {
    const identities =
      Number(value.userId != null) +
      Number(value.invitedUserId != null) +
      Number(value.guestName != null);
    if (identities !== 1) {
      context.addIssue({
        code: "custom",
        message:
          "Choose one registered user, one invited friend or one guest name.",
        path: ["userId"],
      });
    }
  });

const matchFields = {
  status: MatchStatusSchema.optional().default("COMPLETED"),
  visibility: MatchVisibilitySchema.optional().default("PRIVATE"),
  startedAt: z.iso.datetime({ offset: true }),
  durationMinutes: z.number().int().min(0).max(1_000_000).nullable().optional(),
  location: nullableText(220).optional(),
  notes: nullableText(2_000).optional(),
  rating: z.number().min(1).max(10).multipleOf(0.1).nullable().optional(),
  participants: z.array(MatchParticipantInputSchema).min(1).max(100),
};

function validateRatingStatus(
  value: Readonly<{
    status?: z.infer<typeof MatchStatusSchema> | undefined;
    rating?: number | null | undefined;
  }>,
  context: z.RefinementCtx,
) {
  if (value.rating !== undefined && value.status !== "COMPLETED") {
    context.addIssue({
      code: "custom",
      message: "Only a completed match can update a game rating.",
      path: ["rating"],
    });
  }
}

function validatePublicVisibility(
  value: Readonly<{
    status?: z.infer<typeof MatchStatusSchema> | undefined;
    visibility?: z.infer<typeof MatchVisibilitySchema> | undefined;
  }>,
  context: z.RefinementCtx,
) {
  if (value.visibility === "PUBLIC" && value.status !== "COMPLETED") {
    context.addIssue({
      code: "custom",
      message: "Only a completed match can be public.",
      path: ["visibility"],
    });
  }
}

function validateParticipantResults(
  value: Readonly<{
    status?: z.infer<typeof MatchStatusSchema> | undefined;
    participants?:
      | Array<z.output<typeof MatchParticipantInputSchema>>
      | undefined;
  }>,
  context: z.RefinementCtx,
) {
  if (
    value.status === undefined ||
    value.status === "COMPLETED" ||
    value.participants === undefined
  ) {
    return;
  }
  value.participants.forEach((participant, index) => {
    if (participant.outcome !== "NO_RESULT") {
      context.addIssue({
        code: "custom",
        message: "Only completed matches can have final outcomes.",
        path: ["participants", index, "outcome"],
      });
    }
    if (value.status === "PLANNED" && participant.score != null) {
      context.addIssue({
        code: "custom",
        message: "Planned matches cannot have scores.",
        path: ["participants", index, "score"],
      });
    }
  });
}

function validateUniqueParticipantIdentities(
  value: Readonly<{
    participants?:
      | Array<z.output<typeof MatchParticipantInputSchema>>
      | undefined;
  }>,
  context: z.RefinementCtx,
) {
  const seen = new Set<string>();
  value.participants?.forEach((participant, index) => {
    const identity = participant.userId ?? participant.invitedUserId;
    if (identity == null) return;
    if (seen.has(identity)) {
      context.addIssue({
        code: "custom",
        message:
          "A registered or invited user can only appear once in a match.",
        path: [
          "participants",
          index,
          participant.userId ? "userId" : "invitedUserId",
        ],
      });
    }
    seen.add(identity);
  });
}

export const CreateMatchRequestSchema = z
  .object({
    gameId: z.uuid(),
    gameEditionId: z.uuid().nullable().optional(),
    copyId: z.uuid().nullable().optional(),
    ...matchFields,
  })
  .strict()
  .superRefine(validateParticipantResults)
  .superRefine(validateRatingStatus)
  .superRefine(validatePublicVisibility)
  .superRefine(validateUniqueParticipantIdentities);

export const UpdateMatchRequestSchema = z
  .object({
    copyId: z.uuid().nullable().optional(),
    status: MatchStatusSchema.optional(),
    visibility: MatchVisibilitySchema.optional(),
    startedAt: z.iso.datetime({ offset: true }).optional(),
    durationMinutes: z
      .number()
      .int()
      .min(0)
      .max(1_000_000)
      .nullable()
      .optional(),
    location: nullableText(220).optional(),
    notes: nullableText(2_000).optional(),
    rating: z.number().min(1).max(10).multipleOf(0.1).nullable().optional(),
    participants: z
      .array(MatchParticipantInputSchema)
      .min(1)
      .max(100)
      .optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided.",
  })
  .superRefine(validateParticipantResults)
  .superRefine((value, context) => {
    if (
      value.rating !== undefined &&
      value.status !== undefined &&
      value.status !== "COMPLETED"
    ) {
      context.addIssue({
        code: "custom",
        message: "Only a completed match can update a game rating.",
        path: ["rating"],
      });
    }
  })
  .superRefine((value, context) => {
    if (
      value.visibility === "PUBLIC" &&
      value.status !== undefined &&
      value.status !== "COMPLETED"
    ) {
      context.addIssue({
        code: "custom",
        message: "Only a completed match can be public.",
        path: ["visibility"],
      });
    }
  })
  .superRefine(validateUniqueParticipantIdentities);

export const MatchParticipantSchema = z.object({
  id: z.uuid(),
  userId: z.uuid().nullable(),
  invitedUserId: z.uuid().nullable(),
  invitationStatus: MatchInvitationStatusSchema.nullable(),
  guestName: z.string().nullable(),
  displayName: z.string().min(1).max(160),
  seatOrder: z.number().int().min(1),
  outcome: MatchOutcomeSchema,
  score: z.number().nullable(),
});

export const MatchGameReferenceSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(220),
  coverMediaId: z.uuid().nullable(),
  minPlayers: z.number().int().min(1),
  maxPlayers: z.number().int().min(1),
});

export const MatchEditionReferenceSchema = z.object({
  id: z.uuid(),
  name: z.string().nullable(),
});

export const MatchCopyReferenceSchema = z.object({
  id: z.uuid(),
  alias: z.string().nullable(),
});

export const MatchCollectionReferenceSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
});

export const MatchSchema = z.object({
  id: z.uuid(),
  game: MatchGameReferenceSchema,
  edition: MatchEditionReferenceSchema.nullable(),
  copy: MatchCopyReferenceSchema.nullable(),
  collection: MatchCollectionReferenceSchema.nullable(),
  createdByUserId: z.uuid(),
  status: MatchStatusSchema,
  visibility: MatchVisibilitySchema,
  startedAt: z.iso.datetime(),
  durationMinutes: z.number().int().min(0).nullable(),
  location: z.string().nullable(),
  notes: z.string().nullable(),
  viewerRating: z.number().min(1).max(10).nullable(),
  participants: z.array(MatchParticipantSchema),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  canEdit: z.boolean(),
});

export const MatchListQuerySchema = PaginationQuerySchema.extend({
  gameId: z.uuid().optional(),
  status: MatchStatusSchema.optional(),
  startedFrom: z.iso.datetime({ offset: true }).optional(),
  startedBefore: z.iso.datetime({ offset: true }).optional(),
})
  .strict()
  .refine(
    ({ startedFrom, startedBefore }) =>
      startedFrom === undefined ||
      startedBefore === undefined ||
      new Date(startedFrom) < new Date(startedBefore),
    {
      message: "startedBefore must be after startedFrom.",
      path: ["startedBefore"],
    },
  );
export const MatchAvailableCopiesQuerySchema = z
  .object({ gameId: z.uuid() })
  .strict();
export const MatchAvailableCopySchema = z.object({
  id: z.uuid(),
  alias: z.string().nullable(),
  gameId: z.uuid(),
  gameEditionId: z.uuid().nullable(),
  editionName: z.string().nullable(),
  collectionId: z.uuid(),
  collectionName: z.string().min(1),
});
export const MatchAvailableCopiesResponseSchema = z.object({
  copies: z.array(MatchAvailableCopySchema),
});
export const MatchIdParamsSchema = z.object({ matchId: z.uuid() });
export const MatchInvitationIdParamsSchema = z.object({
  invitationId: z.uuid(),
});
export const MatchInvitationMutationResponseSchema = z.object({
  invitationId: z.uuid(),
  status: MatchInvitationStatusSchema,
});
export const RateMatchRequestSchema = z
  .object({
    rating: z.number().min(1).max(10).multipleOf(0.1).nullable(),
  })
  .strict();
export const UpdateMatchProfileVisibilityRequestSchema = z
  .object({ visibility: MatchVisibilitySchema })
  .strict();
export const RateMatchResponseSchema = z.object({
  gameId: z.uuid(),
  rating: z.number().min(1).max(10).nullable(),
});
export const MatchResponseSchema = z.object({ match: MatchSchema });
export const MatchListResponseSchema = z.object({
  matches: z.array(MatchSchema),
  pagination: PaginationMetaSchema,
});

export type MatchStatus = z.infer<typeof MatchStatusSchema>;
export type MatchOutcome = z.infer<typeof MatchOutcomeSchema>;
export type MatchInvitationStatus = z.infer<typeof MatchInvitationStatusSchema>;
export type MatchParticipantInput = z.input<typeof MatchParticipantInputSchema>;
export type NormalizedMatchParticipantInput = z.output<
  typeof MatchParticipantInputSchema
>;
export type CreateMatchRequest = z.input<typeof CreateMatchRequestSchema>;
export type NormalizedCreateMatchRequest = z.output<
  typeof CreateMatchRequestSchema
>;
export type UpdateMatchRequest = z.input<typeof UpdateMatchRequestSchema>;
export type NormalizedUpdateMatchRequest = z.output<
  typeof UpdateMatchRequestSchema
>;
export type Match = z.infer<typeof MatchSchema>;
export type MatchListQuery = z.output<typeof MatchListQuerySchema>;
export type MatchAvailableCopiesQuery = z.infer<
  typeof MatchAvailableCopiesQuerySchema
>;
export type MatchAvailableCopy = z.infer<typeof MatchAvailableCopySchema>;
export type MatchAvailableCopiesResponse = z.infer<
  typeof MatchAvailableCopiesResponseSchema
>;
export type MatchIdParams = z.infer<typeof MatchIdParamsSchema>;
export type MatchInvitationIdParams = z.infer<
  typeof MatchInvitationIdParamsSchema
>;
export type MatchInvitationMutationResponse = z.infer<
  typeof MatchInvitationMutationResponseSchema
>;
export type RateMatchRequest = z.infer<typeof RateMatchRequestSchema>;
export type RateMatchResponse = z.infer<typeof RateMatchResponseSchema>;
export type UpdateMatchProfileVisibilityRequest = z.infer<
  typeof UpdateMatchProfileVisibilityRequestSchema
>;
export type MatchResponse = z.infer<typeof MatchResponseSchema>;
export type MatchListResponse = z.infer<typeof MatchListResponseSchema>;
