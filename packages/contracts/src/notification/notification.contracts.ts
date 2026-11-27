import { z } from "zod";

import {
  PaginationMetaSchema,
  PaginationQuerySchema,
} from "../common/pagination.contracts.js";
import { SocialUserSummarySchema } from "../social/social.contracts.js";

export const NotificationTypeSchema = z.enum([
  "FRIEND_REQUEST_RECEIVED",
  "FRIEND_REQUEST_ACCEPTED",
  "MATCH_INVITATION_RECEIVED",
  "MATCH_INVITATION_ACCEPTED",
  "MATCH_INVITATION_DECLINED",
  "COLLECTION_INVITATION_RECEIVED",
  "COLLECTION_INVITATION_ACCEPTED",
  "COLLECTION_INVITATION_DECLINED",
]);

export const NotificationMatchInvitationSchema = z.object({
  gameId: z.uuid(),
  gameName: z.string().min(1).max(220),
  startedAt: z.iso.datetime(),
  matchStatus: z.enum(["PLANNED", "COMPLETED", "INCOMPLETE", "CANCELLED"]),
  outcome: z.enum(["WIN", "LOSS", "DRAW", "NO_RESULT"]),
  score: z.number().nullable(),
  invitationStatus: z.enum(["PENDING", "ACCEPTED", "DECLINED"]),
});
export const NotificationCollectionInvitationSchema = z.object({
  collectionId: z.uuid(),
  collectionName: z.string().min(1).max(140),
  role: z.enum(["MANAGER", "VIEWER"]),
  invitationStatus: z.enum(["PENDING", "ACCEPTED", "DECLINED", "CANCELLED"]),
});

export const NotificationListQuerySchema = PaginationQuerySchema.extend({
  unreadOnly: z
    .enum(["true", "false"])
    .optional()
    .default("false")
    .transform((value) => value === "true"),
});

export const NotificationSchema = z.object({
  id: z.uuid(),
  type: NotificationTypeSchema,
  actor: SocialUserSummarySchema.nullable(),
  resourceType: z.string().min(1).max(40).nullable(),
  resourceId: z.uuid().nullable(),
  actionPending: z.boolean(),
  matchInvitation: NotificationMatchInvitationSchema.nullable(),
  collectionInvitation: NotificationCollectionInvitationSchema.nullable(),
  readAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});

export const NotificationListResponseSchema = z.object({
  notifications: z.array(NotificationSchema),
  unreadCount: z.number().int().nonnegative(),
  pagination: PaginationMetaSchema,
});

export const NotificationAttentionResponseSchema = z.object({
  unreadCount: z.number().int().nonnegative(),
});

export const NotificationIdParamsSchema = z.object({
  notificationId: z.uuid(),
});

export const NotificationReadResponseSchema = z.object({
  notificationId: z.uuid(),
  read: z.literal(true),
});

export const AllNotificationsReadResponseSchema = z.object({
  markedCount: z.number().int().nonnegative(),
});

export type NotificationType = z.infer<typeof NotificationTypeSchema>;
export type NotificationListQuery = z.infer<typeof NotificationListQuerySchema>;
export type Notification = z.infer<typeof NotificationSchema>;
export type NotificationListResponse = z.infer<
  typeof NotificationListResponseSchema
>;
export type NotificationAttentionResponse = z.infer<
  typeof NotificationAttentionResponseSchema
>;
export type NotificationIdParams = z.infer<typeof NotificationIdParamsSchema>;
export type NotificationReadResponse = z.infer<
  typeof NotificationReadResponseSchema
>;
export type AllNotificationsReadResponse = z.infer<
  typeof AllNotificationsReadResponseSchema
>;
