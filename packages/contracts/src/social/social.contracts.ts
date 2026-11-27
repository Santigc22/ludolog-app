import { z } from "zod";

export const FriendshipRelationSchema = z.enum([
  "NONE",
  "OUTGOING_PENDING",
  "INCOMING_PENDING",
  "FRIEND",
]);

export const SocialUserSummarySchema = z.object({
  id: z.uuid(),
  username: z.string().min(1),
  displayName: z.string().nullable(),
  avatarMediaId: z.uuid().nullable(),
});

export const SocialFriendSchema = z.object({
  relationshipId: z.uuid(),
  user: SocialUserSummarySchema,
  friendsSince: z.iso.datetime(),
});

export const FriendRequestSchema = z.object({
  relationshipId: z.uuid(),
  user: SocialUserSummarySchema,
  createdAt: z.iso.datetime(),
});

export const SocialOverviewResponseSchema = z.object({
  friends: z.array(SocialFriendSchema),
  incomingRequests: z.array(FriendRequestSchema),
  outgoingRequests: z.array(FriendRequestSchema),
  unseenIncomingRequestCount: z.number().int().nonnegative(),
});

export const SocialAttentionResponseSchema = z.object({
  unseenIncomingRequestCount: z.number().int().nonnegative(),
});

export const SocialUserSearchQuerySchema = z
  .object({
    q: z.string().trim().min(2).max(80),
  })
  .strict();

export const SocialUserSearchResultSchema = SocialUserSummarySchema.extend({
  relation: FriendshipRelationSchema,
  relationshipId: z.uuid().nullable(),
  canViewProfile: z.boolean(),
});

export const SocialUserSearchResponseSchema = z.object({
  users: z.array(SocialUserSearchResultSchema).max(20),
});

export const SendFriendRequestSchema = z.object({
  targetUserId: z.uuid(),
});

export const RelationshipIdParamsSchema = z.object({
  relationshipId: z.uuid(),
});

export const FriendshipMutationResponseSchema = z.object({
  relationshipId: z.uuid(),
  relation: FriendshipRelationSchema,
});

export const FriendRequestsSeenResponseSchema = z.object({
  markedSeen: z.literal(true),
});

export type FriendshipRelation = z.infer<typeof FriendshipRelationSchema>;
export type SocialUserSummary = z.infer<typeof SocialUserSummarySchema>;
export type SocialFriend = z.infer<typeof SocialFriendSchema>;
export type FriendRequest = z.infer<typeof FriendRequestSchema>;
export type SocialOverviewResponse = z.infer<
  typeof SocialOverviewResponseSchema
>;
export type SocialAttentionResponse = z.infer<
  typeof SocialAttentionResponseSchema
>;
export type SocialUserSearchQuery = z.infer<typeof SocialUserSearchQuerySchema>;
export type SocialUserSearchResult = z.infer<
  typeof SocialUserSearchResultSchema
>;
export type SocialUserSearchResponse = z.infer<
  typeof SocialUserSearchResponseSchema
>;
export type SendFriendRequest = z.infer<typeof SendFriendRequestSchema>;
export type RelationshipIdParams = z.infer<typeof RelationshipIdParamsSchema>;
export type FriendshipMutationResponse = z.infer<
  typeof FriendshipMutationResponseSchema
>;
export type FriendRequestsSeenResponse = z.infer<
  typeof FriendRequestsSeenResponseSchema
>;
