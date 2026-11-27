import { z } from "zod";

import {
  PaginationMetaSchema,
  PaginationQuerySchema,
} from "../common/pagination.contracts.js";
import { SocialUserSummarySchema } from "../social/social.contracts.js";

const nullableDescription = z.string().trim().min(1).max(2_000).nullable();

export const CollectionTypeSchema = z.literal("PERSONAL");
export const CollectionStatusSchema = z.enum(["ACTIVE", "ARCHIVED"]);
export const CollectionVisibilitySchema = z.enum(["PRIVATE", "PUBLIC"]);
export const CollectionRoleSchema = z.enum([
  "OWNER",
  "MANAGER",
  "MEMBER",
  "VIEWER",
]);
export const CollectionShareRoleSchema = z.enum(["MANAGER", "VIEWER"]);
export const CollectionInvitationStatusSchema = z.enum([
  "PENDING",
  "ACCEPTED",
  "DECLINED",
  "CANCELLED",
]);

export const CreateCollectionRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(140),
    description: nullableDescription.optional(),
    visibility: CollectionVisibilitySchema.optional().default("PRIVATE"),
  })
  .strict();

export const CollectionSchema = z.object({
  id: z.uuid(),
  type: CollectionTypeSchema,
  status: CollectionStatusSchema,
  name: z.string().min(1).max(140),
  description: z.string().nullable(),
  visibility: CollectionVisibilitySchema,
  isForSale: z.boolean(),
  gameCount: z.number().int().nonnegative(),
  createdByUserId: z.uuid(),
  effectiveRole: CollectionRoleSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  archivedAt: z.iso.datetime().nullable(),
});

export const CreateCollectionResponseSchema = z.object({
  collection: CollectionSchema,
});

export const CollectionListQuerySchema = PaginationQuerySchema.extend({
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .default("false")
    .transform((value) => value === "true"),
}).strict();

export const CollectionListResponseSchema = z.object({
  collections: z.array(CollectionSchema),
  pagination: PaginationMetaSchema,
});

export const CollectionIdParamsSchema = z.object({
  collectionId: z.uuid(),
});

export const CollectionDetailSchema = CollectionSchema.extend({
  effectiveRole: CollectionRoleSchema.nullable(),
  canEdit: z.boolean(),
});

export const CollectionDetailResponseSchema = z.object({
  collection: CollectionDetailSchema,
});

export const UpdateCollectionRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(140).optional(),
    description: nullableDescription.optional(),
    visibility: CollectionVisibilitySchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one collection field is required.",
  });

export const CollectionMemberSchema = z.object({
  user: SocialUserSummarySchema,
  role: CollectionRoleSchema,
  joinedAt: z.iso.datetime(),
});
export const CollectionInvitationSchema = z.object({
  id: z.uuid(),
  collectionId: z.uuid(),
  collectionName: z.string().min(1).max(140),
  user: SocialUserSummarySchema,
  role: CollectionShareRoleSchema,
  status: CollectionInvitationStatusSchema,
  createdAt: z.iso.datetime(),
  respondedAt: z.iso.datetime().nullable(),
});
export const CollectionSharingResponseSchema = z.object({
  viewerRole: CollectionRoleSchema,
  canManageMembers: z.boolean(),
  members: z.array(CollectionMemberSchema),
  pendingInvitations: z.array(CollectionInvitationSchema),
});
export const InviteCollectionMemberRequestSchema = z
  .object({
    userId: z.uuid(),
    role: CollectionShareRoleSchema,
  })
  .strict();
export const UpdateCollectionMemberRequestSchema = z
  .object({ role: CollectionShareRoleSchema })
  .strict();
export const CollectionMemberParamsSchema = z.object({
  collectionId: z.uuid(),
  memberUserId: z.uuid(),
});
export const CollectionInvitationParamsSchema = z.object({
  invitationId: z.uuid(),
});
export const CollectionInvitationMutationResponseSchema = z.object({
  invitationId: z.uuid(),
  status: CollectionInvitationStatusSchema,
});
export const CollectionMembershipMutationResponseSchema = z.object({
  collectionId: z.uuid(),
  userId: z.uuid(),
  membership: z.enum(["ACTIVE", "REMOVED", "LEFT"]),
  role: CollectionRoleSchema.nullable(),
});

export const PublicCollectionGameQuerySchema = PaginationQuerySchema.extend({
  q: z.string().trim().min(1).max(100).optional(),
}).strict();
export const PublicCollectionGameSchema = z.object({
  gameId: z.uuid(),
  name: z.string().min(1).max(220),
  coverMediaId: z.uuid().nullable(),
  minPlayers: z.number().int().min(1),
  maxPlayers: z.number().int().min(1),
  mechanics: z.array(z.string().min(1).max(120)),
  categories: z.array(z.string().min(1).max(120)),
  copyCount: z.number().int().positive(),
});
export const PublicCollectionGameListResponseSchema = z.object({
  games: z.array(PublicCollectionGameSchema),
  pagination: PaginationMetaSchema,
});

export type CreateCollectionRequest = z.input<
  typeof CreateCollectionRequestSchema
>;
export type NormalizedCreateCollectionRequest = z.output<
  typeof CreateCollectionRequestSchema
>;
export type Collection = z.infer<typeof CollectionSchema>;
export type CollectionRole = z.infer<typeof CollectionRoleSchema>;
export type CollectionShareRole = z.infer<typeof CollectionShareRoleSchema>;
export type CollectionInvitationStatus = z.infer<
  typeof CollectionInvitationStatusSchema
>;
export type CollectionMember = z.infer<typeof CollectionMemberSchema>;
export type CollectionInvitation = z.infer<typeof CollectionInvitationSchema>;
export type CollectionSharingResponse = z.infer<
  typeof CollectionSharingResponseSchema
>;
export type InviteCollectionMemberRequest = z.infer<
  typeof InviteCollectionMemberRequestSchema
>;
export type UpdateCollectionMemberRequest = z.infer<
  typeof UpdateCollectionMemberRequestSchema
>;
export type CollectionMemberParams = z.infer<
  typeof CollectionMemberParamsSchema
>;
export type CollectionInvitationParams = z.infer<
  typeof CollectionInvitationParamsSchema
>;
export type CollectionInvitationMutationResponse = z.infer<
  typeof CollectionInvitationMutationResponseSchema
>;
export type CollectionMembershipMutationResponse = z.infer<
  typeof CollectionMembershipMutationResponseSchema
>;
export type PublicCollectionGameQuery = z.output<
  typeof PublicCollectionGameQuerySchema
>;
export type PublicCollectionGame = z.infer<typeof PublicCollectionGameSchema>;
export type PublicCollectionGameListResponse = z.infer<
  typeof PublicCollectionGameListResponseSchema
>;
export type CreateCollectionResponse = z.infer<
  typeof CreateCollectionResponseSchema
>;
export type CollectionListQuery = z.output<typeof CollectionListQuerySchema>;
export type CollectionListResponse = z.infer<
  typeof CollectionListResponseSchema
>;
export type CollectionIdParams = z.infer<typeof CollectionIdParamsSchema>;
export type CollectionDetail = z.infer<typeof CollectionDetailSchema>;
export type CollectionDetailResponse = z.infer<
  typeof CollectionDetailResponseSchema
>;
export type UpdateCollectionRequest = z.input<
  typeof UpdateCollectionRequestSchema
>;
export type NormalizedUpdateCollectionRequest = z.output<
  typeof UpdateCollectionRequestSchema
>;
