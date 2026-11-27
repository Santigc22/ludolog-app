import type {
  FriendRequest,
  FriendshipMutationResponse,
  FriendshipRelation,
  SocialAttentionResponse,
  SocialFriend,
  SocialOverviewResponse,
  SocialUserSearchResult,
  SocialUserSummary,
} from "@ludoteca/contracts";

import { databasePool } from "../../infrastructure/database/index.js";

type SocialUserRow = Readonly<{
  relationship_id: string;
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_media_id: string | null;
  created_at: Date;
  accepted_at?: Date | null;
}>;

type SearchRow = Readonly<{
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_media_id: string | null;
  relationship_id: string | null;
  requester_user_id: string | null;
  status_code: "PENDING" | "ACCEPTED" | null;
  profile_visibility_code: "PRIVATE" | "PUBLIC";
}>;

function mapUser(row: {
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_media_id: string | null;
}): SocialUserSummary {
  return {
    id: row.user_id,
    username: row.username,
    displayName: row.display_name,
    avatarMediaId: row.avatar_media_id,
  };
}

function mapRequest(row: SocialUserRow): FriendRequest {
  return {
    relationshipId: row.relationship_id,
    user: mapUser(row),
    createdAt: row.created_at.toISOString(),
  };
}

function escapeLikePattern(value: string) {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll("%", "\\%")
    .replaceAll("_", "\\_");
}

export async function findSocialOverview(
  userId: string,
): Promise<SocialOverviewResponse> {
  const [friends, incoming, outgoing, attention] = await Promise.all([
    databasePool.query<SocialUserRow>(
      `SELECT friendships.id AS relationship_id,
              other_users.id AS user_id, other_users.username,
              other_profiles.display_name, other_profiles.avatar_media_id,
              friendships.created_at, friendships.accepted_at
       FROM friendships
       INNER JOIN users AS other_users
         ON other_users.id = CASE
           WHEN friendships.requester_user_id = $1
             THEN friendships.addressee_user_id
           ELSE friendships.requester_user_id
         END
       LEFT JOIN profiles AS other_profiles
         ON other_profiles.user_id = other_users.id
       WHERE friendships.status_code = 'ACCEPTED'
         AND ($1 IN (friendships.requester_user_id, friendships.addressee_user_id))
       ORDER BY friendships.accepted_at DESC, lower(other_users.username)`,
      [userId],
    ),
    databasePool.query<SocialUserRow>(
      `SELECT friendships.id AS relationship_id,
              requesters.id AS user_id, requesters.username,
              requester_profiles.display_name,
              CASE
                WHEN requester_profiles.visibility_code = 'PUBLIC'
                  THEN requester_profiles.avatar_media_id
                ELSE NULL
              END AS avatar_media_id,
              friendships.created_at
       FROM friendships
       INNER JOIN users AS requesters
         ON requesters.id = friendships.requester_user_id
       LEFT JOIN profiles AS requester_profiles
         ON requester_profiles.user_id = requesters.id
       WHERE friendships.addressee_user_id = $1
         AND friendships.status_code = 'PENDING'
       ORDER BY friendships.created_at DESC, friendships.id DESC`,
      [userId],
    ),
    databasePool.query<SocialUserRow>(
      `SELECT friendships.id AS relationship_id,
              addressees.id AS user_id, addressees.username,
              addressee_profiles.display_name,
              CASE
                WHEN addressee_profiles.visibility_code = 'PUBLIC'
                  THEN addressee_profiles.avatar_media_id
                ELSE NULL
              END AS avatar_media_id,
              friendships.created_at
       FROM friendships
       INNER JOIN users AS addressees
         ON addressees.id = friendships.addressee_user_id
       LEFT JOIN profiles AS addressee_profiles
         ON addressee_profiles.user_id = addressees.id
       WHERE friendships.requester_user_id = $1
         AND friendships.status_code = 'PENDING'
       ORDER BY friendships.created_at DESC, friendships.id DESC`,
      [userId],
    ),
    findSocialAttention(userId),
  ]);

  return {
    friends: friends.rows.map(
      (row): SocialFriend => ({
        relationshipId: row.relationship_id,
        user: mapUser(row),
        friendsSince: row.accepted_at!.toISOString(),
      }),
    ),
    incomingRequests: incoming.rows.map(mapRequest),
    outgoingRequests: outgoing.rows.map(mapRequest),
    unseenIncomingRequestCount: attention.unseenIncomingRequestCount,
  };
}

export async function findSocialAttention(
  userId: string,
): Promise<SocialAttentionResponse> {
  const result = await databasePool.query<{ count: number }>(
    `SELECT COUNT(*)::integer AS count
     FROM friendships
     WHERE addressee_user_id = $1
       AND status_code = 'PENDING'
       AND addressee_seen_at IS NULL`,
    [userId],
  );
  return { unseenIncomingRequestCount: result.rows[0]?.count ?? 0 };
}

export async function findSocialUsers(
  userId: string,
  search: string,
): Promise<SocialUserSearchResult[]> {
  const pattern = `%${escapeLikePattern(search)}%`;
  const result = await databasePool.query<SearchRow>(
    `SELECT users.id AS user_id, users.username, profiles.display_name,
            CASE
              WHEN profiles.visibility_code = 'PUBLIC'
                OR friendships.status_code = 'ACCEPTED'
                THEN profiles.avatar_media_id
              ELSE NULL
            END AS avatar_media_id,
            friendships.id AS relationship_id,
            friendships.requester_user_id, friendships.status_code,
            profiles.visibility_code AS profile_visibility_code
     FROM users
     LEFT JOIN profiles ON profiles.user_id = users.id
     LEFT JOIN friendships ON (
       friendships.requester_user_id = $1
       AND friendships.addressee_user_id = users.id
     ) OR (
       friendships.addressee_user_id = $1
       AND friendships.requester_user_id = users.id
     )
     WHERE users.id <> $1
       AND users.status_code = 'ACTIVE'
       AND (
         users.username ILIKE $2 ESCAPE '\\'
         OR profiles.display_name ILIKE $2 ESCAPE '\\'
       )
     ORDER BY (lower(users.username) = lower($3)) DESC,
              lower(users.username), users.id
     LIMIT 20`,
    [userId, pattern, search],
  );

  return result.rows.map((row) => {
    let relation: FriendshipRelation = "NONE";
    if (row.status_code === "ACCEPTED") relation = "FRIEND";
    else if (row.status_code === "PENDING") {
      relation =
        row.requester_user_id === userId
          ? "OUTGOING_PENDING"
          : "INCOMING_PENDING";
    }
    return {
      ...mapUser(row),
      relation,
      relationshipId: row.relationship_id,
      canViewProfile:
        row.profile_visibility_code === "PUBLIC" || relation === "FRIEND",
    };
  });
}

export type SendFriendRequestResult =
  | Readonly<{ kind: "user_not_found" }>
  | Readonly<{ kind: "self_request" }>
  | Readonly<{
      kind: "success";
      response: FriendshipMutationResponse;
    }>;

export async function createFriendRequest(
  userId: string,
  targetUserId: string,
): Promise<SendFriendRequestResult> {
  if (userId === targetUserId) return { kind: "self_request" };

  const target = await databasePool.query<{ found: boolean }>(
    `SELECT true AS found FROM users
     WHERE id = $1 AND status_code = 'ACTIVE'`,
    [targetUserId],
  );
  if (!target.rows[0]) return { kind: "user_not_found" };

  const inserted = await databasePool.query<{ id: string }>(
    `WITH inserted_friendship AS (
       INSERT INTO friendships (
         requester_user_id, addressee_user_id, status_code
       ) VALUES ($1, $2, 'PENDING')
       ON CONFLICT DO NOTHING
       RETURNING id
     ), created_notification AS (
       INSERT INTO notifications (
         recipient_user_id, actor_user_id, type_code,
         resource_type, resource_id, dedupe_key
       )
       SELECT $2, $1, 'FRIEND_REQUEST_RECEIVED',
              'FRIENDSHIP', inserted_friendship.id,
              'friend-request:' || inserted_friendship.id::text
       FROM inserted_friendship
       ON CONFLICT DO NOTHING
     )
     SELECT id FROM inserted_friendship`,
    [userId, targetUserId],
  );
  const insertedId = inserted.rows[0]?.id;
  if (insertedId) {
    return {
      kind: "success",
      response: {
        relationshipId: insertedId,
        relation: "OUTGOING_PENDING",
      },
    };
  }

  const existing = await databasePool.query<{
    id: string;
    requester_user_id: string;
    status_code: "PENDING" | "ACCEPTED";
  }>(
    `SELECT id, requester_user_id, status_code
     FROM friendships
     WHERE (requester_user_id = $1 AND addressee_user_id = $2)
        OR (requester_user_id = $2 AND addressee_user_id = $1)`,
    [userId, targetUserId],
  );
  const row = existing.rows[0];
  if (!row) throw new Error("Friendship conflict did not return a row");
  return {
    kind: "success",
    response: {
      relationshipId: row.id,
      relation:
        row.status_code === "ACCEPTED"
          ? "FRIEND"
          : row.requester_user_id === userId
            ? "OUTGOING_PENDING"
            : "INCOMING_PENDING",
    },
  };
}

export async function acceptFriendRequest(
  userId: string,
  relationshipId: string,
): Promise<FriendshipMutationResponse | null> {
  const result = await databasePool.query<{ id: string }>(
    `WITH accepted_friendship AS (
       UPDATE friendships
       SET status_code = 'ACCEPTED', accepted_at = clock_timestamp(),
           addressee_seen_at = COALESCE(addressee_seen_at, clock_timestamp()),
           updated_at = clock_timestamp()
       WHERE id = $1 AND addressee_user_id = $2 AND status_code = 'PENDING'
       RETURNING id, requester_user_id
     ), marked_request_notification AS (
       UPDATE notifications
       SET read_at = COALESCE(read_at, clock_timestamp())
       FROM accepted_friendship
       WHERE notifications.recipient_user_id = $2
         AND notifications.type_code = 'FRIEND_REQUEST_RECEIVED'
         AND notifications.resource_id = accepted_friendship.id
     ), created_notification AS (
       INSERT INTO notifications (
         recipient_user_id, actor_user_id, type_code,
         resource_type, resource_id, dedupe_key
       )
       SELECT accepted_friendship.requester_user_id, $2,
              'FRIEND_REQUEST_ACCEPTED', 'FRIENDSHIP',
              accepted_friendship.id,
              'friend-accepted:' || accepted_friendship.id::text
       FROM accepted_friendship
       ON CONFLICT DO NOTHING
     )
     SELECT id FROM accepted_friendship`,
    [relationshipId, userId],
  );
  return result.rows[0] ? { relationshipId, relation: "FRIEND" } : null;
}

async function deleteRelationship(
  relationshipId: string,
  userId: string,
  condition: "reject" | "cancel" | "remove",
): Promise<FriendshipMutationResponse | null> {
  const authorization = {
    reject: "addressee_user_id = $2 AND status_code = 'PENDING'",
    cancel: "requester_user_id = $2 AND status_code = 'PENDING'",
    remove:
      "$2 IN (requester_user_id, addressee_user_id) AND status_code = 'ACCEPTED'",
  }[condition];
  const notificationEffect = {
    reject: `UPDATE notifications
      SET read_at = COALESCE(read_at, clock_timestamp())
      FROM removed_relationship
      WHERE notifications.recipient_user_id = $2
        AND notifications.type_code = 'FRIEND_REQUEST_RECEIVED'
        AND notifications.resource_id = removed_relationship.id`,
    cancel: `DELETE FROM notifications
      USING removed_relationship
      WHERE notifications.type_code = 'FRIEND_REQUEST_RECEIVED'
        AND notifications.resource_id = removed_relationship.id`,
    remove: `SELECT id FROM removed_relationship WHERE false`,
  }[condition];
  const result = await databasePool.query<{ id: string }>(
    `WITH removed_relationship AS (
       DELETE FROM friendships
       WHERE id = $1 AND ${authorization}
       RETURNING id
     ), affected_notification AS (
       ${notificationEffect}
     )
     SELECT id FROM removed_relationship`,
    [relationshipId, userId],
  );
  return result.rows[0] ? { relationshipId, relation: "NONE" } : null;
}

export const rejectFriendRequest = (userId: string, relationshipId: string) =>
  deleteRelationship(relationshipId, userId, "reject");

export const cancelFriendRequest = (userId: string, relationshipId: string) =>
  deleteRelationship(relationshipId, userId, "cancel");

export const removeFriendship = (userId: string, relationshipId: string) =>
  deleteRelationship(relationshipId, userId, "remove");

export async function markIncomingFriendRequestsSeen(userId: string) {
  await databasePool.query(
    `UPDATE friendships
     SET addressee_seen_at = clock_timestamp(), updated_at = clock_timestamp()
     WHERE addressee_user_id = $1
       AND status_code = 'PENDING'
       AND addressee_seen_at IS NULL`,
    [userId],
  );
}
