import type {
  CollectionInvitation,
  CollectionInvitationMutationResponse,
  CollectionInvitationStatus,
  CollectionMembershipMutationResponse,
  CollectionRole,
  CollectionShareRole,
  CollectionSharingResponse,
} from "@ludoteca/contracts";
import type { PoolClient } from "pg";

import { databasePool } from "../../infrastructure/database/index.js";

type AccessRow = Readonly<{
  role_code: CollectionRole;
  status_code: "ACTIVE" | "ARCHIVED";
}>;

type MemberRow = Readonly<{
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_media_id: string | null;
  role_code: CollectionRole;
  joined_at: Date;
}>;

type InvitationRow = Readonly<{
  id: string;
  collection_id: string;
  collection_name: string;
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_media_id: string | null;
  role_code: CollectionShareRole;
  status_code: CollectionInvitationStatus;
  created_at: Date;
  responded_at: Date | null;
}>;

export type CollectionSharingResult<T> =
  | Readonly<{ kind: "not_found" }>
  | Readonly<{ kind: "role_denied" }>
  | Readonly<{ kind: "archived" }>
  | Readonly<{ kind: "friend_not_found" }>
  | Readonly<{ kind: "already_member" }>
  | Readonly<{ kind: "invitation_pending" }>
  | Readonly<{ kind: "owner_protected" }>
  | Readonly<{
      kind: "already_responded";
      status: CollectionInvitationStatus;
    }>
  | Readonly<{ kind: "success"; value: T }>;

function mapInvitation(row: InvitationRow): CollectionInvitation {
  return {
    id: row.id,
    collectionId: row.collection_id,
    collectionName: row.collection_name,
    user: {
      id: row.user_id,
      username: row.username,
      displayName: row.display_name,
      avatarMediaId: row.avatar_media_id,
    },
    role: row.role_code,
    status: row.status_code,
    createdAt: row.created_at.toISOString(),
    respondedAt: row.responded_at?.toISOString() ?? null,
  };
}

async function rollback<T>(client: PoolClient, result: T): Promise<T> {
  await client.query("ROLLBACK");
  return result;
}

async function findLockedAccess(
  client: PoolClient,
  collectionId: string,
  userId: string,
): Promise<AccessRow | null> {
  const result = await client.query<AccessRow>(
    `SELECT collection_members.role_code, collections.status_code
     FROM collections
     INNER JOIN collection_members
       ON collection_members.collection_id = collections.id
      AND collection_members.user_id = $2
     WHERE collections.id = $1
     FOR UPDATE OF collections`,
    [collectionId, userId],
  );
  return result.rows[0] ?? null;
}

export async function findCollectionSharing(
  collectionId: string,
  userId: string,
): Promise<CollectionSharingResult<CollectionSharingResponse>> {
  const accessResult = await databasePool.query<AccessRow>(
    `SELECT collection_members.role_code, collections.status_code
     FROM collections
     INNER JOIN collection_members
       ON collection_members.collection_id = collections.id
      AND collection_members.user_id = $2
     WHERE collections.id = $1`,
    [collectionId, userId],
  );
  const access = accessResult.rows[0];
  if (!access) return { kind: "not_found" };

  const [members, invitations] = await Promise.all([
    databasePool.query<MemberRow>(
      `SELECT users.id AS user_id, users.username, profiles.display_name,
              profiles.avatar_media_id, collection_members.role_code,
              collection_members.joined_at
       FROM collection_members
       INNER JOIN users ON users.id = collection_members.user_id
       LEFT JOIN profiles ON profiles.user_id = users.id
       WHERE collection_members.collection_id = $1
       ORDER BY
         CASE collection_members.role_code
           WHEN 'OWNER' THEN 1 WHEN 'MANAGER' THEN 2
           WHEN 'MEMBER' THEN 3 ELSE 4
         END,
         lower(COALESCE(profiles.display_name, users.username)), users.id`,
      [collectionId],
    ),
    access.role_code === "OWNER"
      ? databasePool.query<InvitationRow>(
          `SELECT collection_member_invitations.id,
                  collection_member_invitations.collection_id,
                  collections.name AS collection_name,
                  users.id AS user_id, users.username,
                  profiles.display_name, profiles.avatar_media_id,
                  collection_member_invitations.role_code,
                  collection_member_invitations.status_code,
                  collection_member_invitations.created_at,
                  collection_member_invitations.responded_at
           FROM collection_member_invitations
           INNER JOIN collections
             ON collections.id = collection_member_invitations.collection_id
           INNER JOIN users
             ON users.id = collection_member_invitations.invited_user_id
           LEFT JOIN profiles ON profiles.user_id = users.id
           WHERE collection_member_invitations.collection_id = $1
             AND collection_member_invitations.status_code = 'PENDING'
           ORDER BY collection_member_invitations.created_at DESC,
                    collection_member_invitations.id DESC`,
          [collectionId],
        )
      : Promise.resolve({ rows: [] as InvitationRow[] }),
  ]);

  return {
    kind: "success",
    value: {
      viewerRole: access.role_code,
      canManageMembers: access.role_code === "OWNER",
      members: members.rows.map((member) => ({
        user: {
          id: member.user_id,
          username: member.username,
          displayName: member.display_name,
          avatarMediaId: member.avatar_media_id,
        },
        role: member.role_code,
        joinedAt: member.joined_at.toISOString(),
      })),
      pendingInvitations: invitations.rows.map(mapInvitation),
    },
  };
}

export async function inviteCollectionMember(
  collectionId: string,
  actorUserId: string,
  invitedUserId: string,
  role: CollectionShareRole,
): Promise<CollectionSharingResult<CollectionInvitationMutationResponse>> {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const access = await findLockedAccess(client, collectionId, actorUserId);
    if (!access) return rollback(client, { kind: "not_found" } as const);
    if (access.role_code !== "OWNER") {
      return rollback(client, { kind: "role_denied" } as const);
    }
    if (access.status_code !== "ACTIVE") {
      return rollback(client, { kind: "archived" } as const);
    }
    const friend = await client.query<{ id: string }>(
      `SELECT users.id
       FROM users
       WHERE users.id = $1 AND users.status_code = 'ACTIVE'
         AND EXISTS (
           SELECT 1 FROM friendships
           WHERE friendships.status_code = 'ACCEPTED'
             AND (
               (friendships.requester_user_id = $2
                AND friendships.addressee_user_id = users.id)
               OR
               (friendships.addressee_user_id = $2
                AND friendships.requester_user_id = users.id)
             )
         )`,
      [invitedUserId, actorUserId],
    );
    if (!friend.rows[0]) {
      return rollback(client, { kind: "friend_not_found" } as const);
    }
    const existingMember = await client.query<{ found: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM collection_members
         WHERE collection_id = $1 AND user_id = $2
       ) AS found`,
      [collectionId, invitedUserId],
    );
    if (existingMember.rows[0]?.found) {
      return rollback(client, { kind: "already_member" } as const);
    }
    const existingInvitation = await client.query<{ found: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM collection_member_invitations
         WHERE collection_id = $1 AND invited_user_id = $2
           AND status_code = 'PENDING'
       ) AS found`,
      [collectionId, invitedUserId],
    );
    if (existingInvitation.rows[0]?.found) {
      return rollback(client, { kind: "invitation_pending" } as const);
    }
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO collection_member_invitations (
         collection_id, invited_user_id, invited_by_user_id, role_code
       ) VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [collectionId, invitedUserId, actorUserId, role],
    );
    const invitationId = inserted.rows[0]!.id;
    await client.query(
      `INSERT INTO notifications (
         recipient_user_id, actor_user_id, type_code,
         resource_type, resource_id, dedupe_key
       ) VALUES ($1, $2, 'COLLECTION_INVITATION_RECEIVED',
                 'COLLECTION_INVITATION', $3, $4)
       ON CONFLICT (recipient_user_id, dedupe_key)
         WHERE dedupe_key IS NOT NULL
       DO UPDATE SET actor_user_id = EXCLUDED.actor_user_id,
                     resource_id = EXCLUDED.resource_id,
                     read_at = NULL,
                     created_at = clock_timestamp()`,
      [
        invitedUserId,
        actorUserId,
        invitationId,
        `collection-invitation:${collectionId}:${invitedUserId}`,
      ],
    );
    await client.query("COMMIT");
    return {
      kind: "success",
      value: { invitationId, status: "PENDING" },
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function respondToCollectionInvitation(
  invitationId: string,
  userId: string,
  decision: "ACCEPTED" | "DECLINED",
): Promise<CollectionSharingResult<CollectionInvitationMutationResponse>> {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query<{
      id: string;
      collection_id: string;
      invited_by_user_id: string;
      role_code: CollectionShareRole;
      status_code: CollectionInvitationStatus;
      collection_status_code: "ACTIVE" | "ARCHIVED";
    }>(
      `SELECT collection_member_invitations.id,
              collection_member_invitations.collection_id,
              collection_member_invitations.invited_by_user_id,
              collection_member_invitations.role_code,
              collection_member_invitations.status_code,
              collections.status_code AS collection_status_code
       FROM collection_member_invitations
       INNER JOIN collections
         ON collections.id = collection_member_invitations.collection_id
       WHERE collection_member_invitations.id = $1
         AND collection_member_invitations.invited_user_id = $2
       FOR UPDATE OF collection_member_invitations, collections`,
      [invitationId, userId],
    );
    const invitation = found.rows[0];
    if (!invitation) {
      return rollback(client, { kind: "not_found" } as const);
    }
    if (invitation.status_code !== "PENDING") {
      return rollback(client, {
        kind: "already_responded",
        status: invitation.status_code,
      } as const);
    }
    if (invitation.collection_status_code !== "ACTIVE") {
      return rollback(client, { kind: "archived" } as const);
    }
    if (decision === "ACCEPTED") {
      await client.query(
        `INSERT INTO collection_members (collection_id, user_id, role_code)
         VALUES ($1, $2, $3)
         ON CONFLICT (collection_id, user_id) DO UPDATE
           SET role_code = EXCLUDED.role_code`,
        [invitation.collection_id, userId, invitation.role_code],
      );
    }
    await client.query(
      `UPDATE collection_member_invitations
       SET status_code = $1, responded_at = clock_timestamp(),
           updated_at = clock_timestamp()
       WHERE id = $2`,
      [decision, invitationId],
    );
    await client.query(
      `UPDATE notifications
       SET read_at = COALESCE(read_at, clock_timestamp())
       WHERE recipient_user_id = $1
         AND type_code = 'COLLECTION_INVITATION_RECEIVED'
         AND resource_id = $2`,
      [userId, invitationId],
    );
    await client.query(
      `INSERT INTO notifications (
         recipient_user_id, actor_user_id, type_code,
         resource_type, resource_id, dedupe_key
       ) VALUES ($1, $2, $3, 'COLLECTION_INVITATION', $4, $5)
       ON CONFLICT (recipient_user_id, dedupe_key)
         WHERE dedupe_key IS NOT NULL
       DO NOTHING`,
      [
        invitation.invited_by_user_id,
        userId,
        decision === "ACCEPTED"
          ? "COLLECTION_INVITATION_ACCEPTED"
          : "COLLECTION_INVITATION_DECLINED",
        invitationId,
        `collection-invitation-response:${invitationId}`,
      ],
    );
    await client.query("COMMIT");
    return { kind: "success", value: { invitationId, status: decision } };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function cancelCollectionInvitation(
  collectionId: string,
  invitationId: string,
  actorUserId: string,
): Promise<CollectionSharingResult<CollectionInvitationMutationResponse>> {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const access = await findLockedAccess(client, collectionId, actorUserId);
    if (!access) return rollback(client, { kind: "not_found" } as const);
    if (access.role_code !== "OWNER") {
      return rollback(client, { kind: "role_denied" } as const);
    }
    const updated = await client.query<{ id: string; invited_user_id: string }>(
      `UPDATE collection_member_invitations
       SET status_code = 'CANCELLED', responded_at = clock_timestamp(),
           updated_at = clock_timestamp()
       WHERE id = $1 AND collection_id = $2 AND status_code = 'PENDING'
       RETURNING id, invited_user_id`,
      [invitationId, collectionId],
    );
    const invitation = updated.rows[0];
    if (!invitation) return rollback(client, { kind: "not_found" } as const);
    await client.query(
      `UPDATE notifications
       SET read_at = COALESCE(read_at, clock_timestamp())
       WHERE recipient_user_id = $1
         AND type_code = 'COLLECTION_INVITATION_RECEIVED'
         AND resource_id = $2`,
      [invitation.invited_user_id, invitationId],
    );
    await client.query("COMMIT");
    return {
      kind: "success",
      value: { invitationId, status: "CANCELLED" },
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function updateCollectionMemberRole(
  collectionId: string,
  memberUserId: string,
  actorUserId: string,
  role: CollectionShareRole,
): Promise<CollectionSharingResult<CollectionMembershipMutationResponse>> {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const access = await findLockedAccess(client, collectionId, actorUserId);
    if (!access) return rollback(client, { kind: "not_found" } as const);
    if (access.role_code !== "OWNER") {
      return rollback(client, { kind: "role_denied" } as const);
    }
    if (access.status_code !== "ACTIVE") {
      return rollback(client, { kind: "archived" } as const);
    }
    const member = await client.query<{ role_code: CollectionRole }>(
      `SELECT role_code FROM collection_members
       WHERE collection_id = $1 AND user_id = $2
       FOR UPDATE`,
      [collectionId, memberUserId],
    );
    if (!member.rows[0]) {
      return rollback(client, { kind: "not_found" } as const);
    }
    if (member.rows[0].role_code === "OWNER") {
      return rollback(client, { kind: "owner_protected" } as const);
    }
    await client.query(
      `UPDATE collection_members SET role_code = $1
       WHERE collection_id = $2 AND user_id = $3`,
      [role, collectionId, memberUserId],
    );
    await client.query("COMMIT");
    return {
      kind: "success",
      value: {
        collectionId,
        userId: memberUserId,
        membership: "ACTIVE",
        role,
      },
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function removeCollectionMember(
  collectionId: string,
  memberUserId: string,
  actorUserId: string,
): Promise<CollectionSharingResult<CollectionMembershipMutationResponse>> {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const access = await findLockedAccess(client, collectionId, actorUserId);
    if (!access) return rollback(client, { kind: "not_found" } as const);
    if (access.role_code !== "OWNER") {
      return rollback(client, { kind: "role_denied" } as const);
    }
    const removed = await client.query<{ role_code: CollectionRole }>(
      `DELETE FROM collection_members
       WHERE collection_id = $1 AND user_id = $2
         AND role_code <> 'OWNER'
       RETURNING role_code`,
      [collectionId, memberUserId],
    );
    if (!removed.rows[0]) {
      const owner = await client.query<{ found: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM collection_members
           WHERE collection_id = $1 AND user_id = $2 AND role_code = 'OWNER'
         ) AS found`,
        [collectionId, memberUserId],
      );
      return rollback(
        client,
        owner.rows[0]?.found
          ? ({ kind: "owner_protected" } as const)
          : ({ kind: "not_found" } as const),
      );
    }
    await client.query("COMMIT");
    return {
      kind: "success",
      value: {
        collectionId,
        userId: memberUserId,
        membership: "REMOVED",
        role: null,
      },
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function leaveCollection(
  collectionId: string,
  userId: string,
): Promise<CollectionSharingResult<CollectionMembershipMutationResponse>> {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const membership = await client.query<{ role_code: CollectionRole }>(
      `SELECT role_code FROM collection_members
       WHERE collection_id = $1 AND user_id = $2
       FOR UPDATE`,
      [collectionId, userId],
    );
    const current = membership.rows[0];
    if (!current) return rollback(client, { kind: "not_found" } as const);
    if (current.role_code === "OWNER") {
      return rollback(client, { kind: "owner_protected" } as const);
    }
    await client.query(
      `DELETE FROM collection_members
       WHERE collection_id = $1 AND user_id = $2`,
      [collectionId, userId],
    );
    await client.query("COMMIT");
    return {
      kind: "success",
      value: {
        collectionId,
        userId,
        membership: "LEFT",
        role: null,
      },
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
