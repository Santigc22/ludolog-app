import type {
  AllNotificationsReadResponse,
  Notification,
  NotificationAttentionResponse,
  NotificationListQuery,
  NotificationListResponse,
  NotificationReadResponse,
  NotificationType,
} from "@ludoteca/contracts";

import { databasePool } from "../../infrastructure/database/index.js";

type NotificationRow = Readonly<{
  id: string;
  type_code: NotificationType;
  resource_type: string | null;
  resource_id: string | null;
  read_at: Date | null;
  created_at: Date;
  action_pending: boolean;
  actor_user_id: string | null;
  actor_username: string | null;
  actor_display_name: string | null;
  actor_avatar_media_id: string | null;
  invitation_game_id: string | null;
  invitation_game_name: string | null;
  invitation_started_at: Date | null;
  invitation_match_status:
    | "PLANNED"
    | "COMPLETED"
    | "INCOMPLETE"
    | "CANCELLED"
    | null;
  invitation_outcome: "WIN" | "LOSS" | "DRAW" | "NO_RESULT" | null;
  invitation_score: string | number | null;
  invitation_status: "PENDING" | "ACCEPTED" | "DECLINED" | null;
  collection_invitation_collection_id: string | null;
  collection_invitation_name: string | null;
  collection_invitation_role: "MANAGER" | "VIEWER" | null;
  collection_invitation_status:
    | "PENDING"
    | "ACCEPTED"
    | "DECLINED"
    | "CANCELLED"
    | null;
}>;

function mapNotification(row: NotificationRow): Notification {
  return {
    id: row.id,
    type: row.type_code,
    actor:
      row.actor_user_id && row.actor_username
        ? {
            id: row.actor_user_id,
            username: row.actor_username,
            displayName: row.actor_display_name,
            avatarMediaId: row.actor_avatar_media_id,
          }
        : null,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    actionPending: row.action_pending,
    matchInvitation:
      row.invitation_game_id &&
      row.invitation_game_name &&
      row.invitation_started_at &&
      row.invitation_match_status &&
      row.invitation_outcome &&
      row.invitation_status
        ? {
            gameId: row.invitation_game_id,
            gameName: row.invitation_game_name,
            startedAt: row.invitation_started_at.toISOString(),
            matchStatus: row.invitation_match_status,
            outcome: row.invitation_outcome,
            score:
              row.invitation_score === null
                ? null
                : Number(row.invitation_score),
            invitationStatus: row.invitation_status,
          }
        : null,
    collectionInvitation:
      row.collection_invitation_collection_id &&
      row.collection_invitation_name &&
      row.collection_invitation_role &&
      row.collection_invitation_status
        ? {
            collectionId: row.collection_invitation_collection_id,
            collectionName: row.collection_invitation_name,
            role: row.collection_invitation_role,
            invitationStatus: row.collection_invitation_status,
          }
        : null,
    readAt: row.read_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
  };
}

export async function findNotifications(
  userId: string,
  query: NotificationListQuery,
): Promise<NotificationListResponse> {
  const unreadCondition = query.unreadOnly
    ? "AND notifications.read_at IS NULL"
    : "";
  const offset = (query.page - 1) * query.pageSize;
  const [items, total, unread] = await Promise.all([
    databasePool.query<NotificationRow>(
      `SELECT notifications.id, notifications.type_code,
              notifications.resource_type, notifications.resource_id,
              notifications.read_at, notifications.created_at,
              actor.id AS actor_user_id, actor.username AS actor_username,
              actor_profiles.display_name AS actor_display_name,
              invitation_matches.game_id AS invitation_game_id,
              invitation_games.name AS invitation_game_name,
              invitation_matches.started_at AS invitation_started_at,
              invitation_matches.status_code AS invitation_match_status,
              invitation_participants.outcome_type_code AS invitation_outcome,
              invitation_participants.score_numeric AS invitation_score,
              match_invitations.status_code AS invitation_status,
              collection_invitations.collection_id
                AS collection_invitation_collection_id,
              invitation_collections.name AS collection_invitation_name,
              collection_invitations.role_code AS collection_invitation_role,
              collection_invitations.status_code
                AS collection_invitation_status,
              CASE
                WHEN actor_profiles.visibility_code = 'PUBLIC'
                  OR actor.id = $1
                  OR EXISTS (
                    SELECT 1 FROM friendships
                    WHERE friendships.status_code = 'ACCEPTED'
                      AND (
                        (friendships.requester_user_id = $1
                         AND friendships.addressee_user_id = actor.id)
                        OR
                        (friendships.addressee_user_id = $1
                         AND friendships.requester_user_id = actor.id)
                      )
                  )
                  THEN actor_profiles.avatar_media_id
                ELSE NULL
              END AS actor_avatar_media_id,
              CASE
                WHEN notifications.type_code = 'FRIEND_REQUEST_RECEIVED'
                  THEN EXISTS (
                    SELECT 1 FROM friendships
                    WHERE friendships.id = notifications.resource_id
                      AND friendships.addressee_user_id = $1
                      AND friendships.status_code = 'PENDING'
                  )
                WHEN notifications.type_code = 'MATCH_INVITATION_RECEIVED'
                  THEN match_invitations.invited_user_id = $1
                    AND match_invitations.status_code = 'PENDING'
                WHEN notifications.type_code = 'COLLECTION_INVITATION_RECEIVED'
                  THEN collection_invitations.invited_user_id = $1
                    AND collection_invitations.status_code = 'PENDING'
                ELSE false
              END AS action_pending
       FROM notifications
       LEFT JOIN users AS actor ON actor.id = notifications.actor_user_id
       LEFT JOIN profiles AS actor_profiles ON actor_profiles.user_id = actor.id
       LEFT JOIN match_participant_invitations AS match_invitations
         ON notifications.resource_type = 'MATCH_INVITATION'
        AND match_invitations.id = notifications.resource_id
       LEFT JOIN match_participants AS invitation_participants
         ON invitation_participants.id = match_invitations.match_participant_id
       LEFT JOIN matches AS invitation_matches
         ON invitation_matches.id = match_invitations.match_id
       LEFT JOIN games AS invitation_games
         ON invitation_games.id = invitation_matches.game_id
       LEFT JOIN collection_member_invitations AS collection_invitations
         ON notifications.resource_type = 'COLLECTION_INVITATION'
        AND collection_invitations.id = notifications.resource_id
       LEFT JOIN collections AS invitation_collections
         ON invitation_collections.id = collection_invitations.collection_id
       WHERE notifications.recipient_user_id = $1
         ${unreadCondition}
       ORDER BY notifications.created_at DESC, notifications.id DESC
       LIMIT $2 OFFSET $3`,
      [userId, query.pageSize, offset],
    ),
    databasePool.query<{ count: number }>(
      `SELECT COUNT(*)::integer AS count
       FROM notifications
       WHERE recipient_user_id = $1 ${unreadCondition}`,
      [userId],
    ),
    findNotificationAttention(userId),
  ]);
  const totalItems = total.rows[0]?.count ?? 0;
  return {
    notifications: items.rows.map(mapNotification),
    unreadCount: unread.unreadCount,
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
      totalPages: Math.ceil(totalItems / query.pageSize),
    },
  };
}

export async function findNotificationAttention(
  userId: string,
): Promise<NotificationAttentionResponse> {
  const result = await databasePool.query<{ count: number }>(
    `SELECT COUNT(*)::integer AS count
     FROM notifications
     WHERE recipient_user_id = $1 AND read_at IS NULL`,
    [userId],
  );
  return { unreadCount: result.rows[0]?.count ?? 0 };
}

export async function markNotificationRead(
  userId: string,
  notificationId: string,
): Promise<NotificationReadResponse | null> {
  const result = await databasePool.query<{ id: string }>(
    `UPDATE notifications
     SET read_at = COALESCE(read_at, clock_timestamp())
     WHERE id = $1 AND recipient_user_id = $2
     RETURNING id`,
    [notificationId, userId],
  );
  return result.rows[0] ? { notificationId, read: true } : null;
}

export async function markAllNotificationsRead(
  userId: string,
): Promise<AllNotificationsReadResponse> {
  const result = await databasePool.query<{ id: string }>(
    `UPDATE notifications SET read_at = clock_timestamp()
     WHERE recipient_user_id = $1 AND read_at IS NULL
     RETURNING id`,
    [userId],
  );
  return { markedCount: result.rows.length };
}
