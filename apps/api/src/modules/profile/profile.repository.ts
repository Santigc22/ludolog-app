import type {
  NormalizedUpdateOwnProfileRequest,
  OwnProfile,
  PublicProfile,
  PublicProfileCollectionListResponse,
  PublicProfileCollectionQuery,
  PublicProfileMatchDetail,
  PublicProfileMatchListResponse,
  PublicProfileMatchQuery,
} from "@ludoteca/contracts";

import { databasePool } from "../../infrastructure/database/index.js";

type ProfileRow = Readonly<{
  user_id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  avatar_media_id: string | null;
  location_text: string | null;
  visibility_code: "PRIVATE" | "PUBLIC";
  created_at: Date;
  updated_at: Date;
}>;

function mapProfile(row: ProfileRow): OwnProfile {
  return {
    userId: row.user_id,
    username: row.username,
    displayName: row.display_name,
    bio: row.bio,
    avatarUrl: row.avatar_url,
    avatarMediaId: row.avatar_media_id,
    locationText: row.location_text,
    visibility: row.visibility_code,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

const selectOwnProfile = `
  SELECT profiles.user_id, users.username, profiles.display_name, profiles.bio,
         profiles.avatar_url, profiles.avatar_media_id, profiles.location_text,
         profiles.visibility_code,
         profiles.created_at, profiles.updated_at
  FROM profiles
  INNER JOIN users ON users.id = profiles.user_id`;

export async function findOwnProfile(
  userId: string,
): Promise<OwnProfile | null> {
  const result = await databasePool.query<ProfileRow>(
    `${selectOwnProfile} WHERE profiles.user_id = $1`,
    [userId],
  );
  const row = result.rows[0];

  return row === undefined ? null : mapProfile(row);
}

type PublicProfileRow = Readonly<{
  user_id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  avatar_media_id: string | null;
  location_text: string | null;
  visibility_code: "PRIVATE" | "PUBLIC";
  is_friend: boolean;
}>;

export async function findVisibleProfileUserIdForViewer(
  username: string,
  viewerUserId: string,
): Promise<string | null> {
  const result = await databasePool.query<{ user_id: string }>(
    `SELECT users.id AS user_id
     FROM users
     INNER JOIN profiles ON profiles.user_id = users.id
     WHERE lower(users.username) = lower($1)
       AND users.status_code = 'ACTIVE'
       AND (
         profiles.visibility_code = 'PUBLIC'
         OR users.id = $2
         OR EXISTS (
           SELECT 1 FROM friendships
           WHERE friendships.status_code = 'ACCEPTED'
             AND (
               (friendships.requester_user_id = $2
                AND friendships.addressee_user_id = users.id)
               OR
               (friendships.addressee_user_id = $2
                AND friendships.requester_user_id = users.id)
             )
         )
       )`,
    [username, viewerUserId],
  );
  return result.rows[0]?.user_id ?? null;
}

export async function findPublicProfileForViewer(
  username: string,
  viewerUserId: string,
): Promise<PublicProfile | null> {
  const result = await databasePool.query<PublicProfileRow>(
    `SELECT profiles.user_id, users.username, profiles.display_name,
            profiles.bio, profiles.avatar_media_id, profiles.location_text,
            profiles.visibility_code,
            EXISTS (
              SELECT 1 FROM friendships
              WHERE friendships.status_code = 'ACCEPTED'
                AND (
                  (friendships.requester_user_id = $2
                   AND friendships.addressee_user_id = users.id)
                  OR
                  (friendships.addressee_user_id = $2
                   AND friendships.requester_user_id = users.id)
                )
            ) AS is_friend
     FROM profiles
     INNER JOIN users ON users.id = profiles.user_id
     WHERE lower(users.username) = lower($1)
       AND users.status_code = 'ACTIVE'
       AND (
         profiles.visibility_code = 'PUBLIC'
         OR users.id = $2
         OR EXISTS (
           SELECT 1 FROM friendships
           WHERE friendships.status_code = 'ACCEPTED'
             AND (
               (friendships.requester_user_id = $2
                AND friendships.addressee_user_id = users.id)
               OR
               (friendships.addressee_user_id = $2
                AND friendships.requester_user_id = users.id)
             )
         )
       )`,
    [username, viewerUserId],
  );
  const row = result.rows[0];
  if (!row) return null;

  const [collections, collectionCount] = await Promise.all([
    databasePool.query<{
      id: string;
      name: string;
      description: string | null;
      copy_count: number;
      updated_at: Date;
    }>(
      `SELECT collections.id, collections.name, collections.description,
            collections.updated_at,
            COUNT(games.id)::integer AS copy_count
     FROM collections
     INNER JOIN collection_members
       ON collection_members.collection_id = collections.id
      AND collection_members.user_id = $1
      AND collection_members.role_code = 'OWNER'
     LEFT JOIN copies
       ON copies.current_collection_id = collections.id
      AND copies.lifecycle_code = 'ACTIVE'
     LEFT JOIN games
       ON games.id = copies.game_id
      AND games.visibility_code = 'PUBLIC'
      AND games.moderation_status_code = 'APPROVED'
     WHERE collections.status_code = 'ACTIVE'
       AND collections.visibility_code = 'PUBLIC'
     GROUP BY collections.id
     ORDER BY collections.updated_at DESC, collections.id DESC
     LIMIT 3`,
      [row.user_id],
    ),
    databasePool.query<{ count: number }>(
      `SELECT COUNT(*)::integer AS count
       FROM collections
       INNER JOIN collection_members
         ON collection_members.collection_id = collections.id
        AND collection_members.user_id = $1
        AND collection_members.role_code = 'OWNER'
       WHERE collections.status_code = 'ACTIVE'
         AND collections.visibility_code = 'PUBLIC'`,
      [row.user_id],
    ),
  ]);

  return {
    userId: row.user_id,
    username: row.username,
    displayName: row.display_name,
    bio: row.bio,
    avatarMediaId: row.avatar_media_id,
    locationText: row.location_text,
    visibility: row.visibility_code,
    isFriend: row.is_friend,
    publicCollectionCount: collectionCount.rows[0]?.count ?? 0,
    collections: collections.rows.map((collection) => ({
      id: collection.id,
      name: collection.name,
      description: collection.description,
      copyCount: collection.copy_count,
      updatedAt: collection.updated_at.toISOString(),
    })),
  };
}

export async function findPublicProfileMatches(
  profileUserId: string,
  query: PublicProfileMatchQuery,
): Promise<PublicProfileMatchListResponse> {
  const offset = (query.page - 1) * query.pageSize;
  const [items, count] = await Promise.all([
    databasePool.query<{
      id: string;
      game_id: string;
      game_name: string;
      game_cover_media_id: string | null;
      started_at: Date;
      duration_minutes: number | null;
      profile_owner_outcome: "WIN" | "LOSS" | "DRAW" | "NO_RESULT" | null;
      profile_owner_score: string | number | null;
      participant_count: number;
    }>(
      `SELECT matches.id, games.id AS game_id, games.name AS game_name,
              games.cover_media_id AS game_cover_media_id,
              matches.started_at, matches.duration_minutes,
              (
                SELECT match_participants.outcome_type_code
                FROM match_participants
                WHERE match_participants.match_id = matches.id
                  AND match_participants.user_id = $1
                ORDER BY match_participants.seat_order
                LIMIT 1
              ) AS profile_owner_outcome,
              (
                SELECT match_participants.score_numeric
                FROM match_participants
                WHERE match_participants.match_id = matches.id
                  AND match_participants.user_id = $1
                ORDER BY match_participants.seat_order
                LIMIT 1
              ) AS profile_owner_score,
              (
                SELECT COUNT(*)::integer FROM match_participants
                WHERE match_participants.match_id = matches.id
              ) AS participant_count
       FROM matches
       INNER JOIN games ON games.id = matches.game_id
       INNER JOIN match_user_preferences
         ON match_user_preferences.match_id = matches.id
        AND match_user_preferences.user_id = $1
        AND match_user_preferences.visibility_code = 'PUBLIC'
       WHERE matches.status_code = 'COMPLETED'
         AND (
           matches.created_by_user_id = $1 OR EXISTS (
             SELECT 1 FROM match_participant_invitations
             WHERE match_participant_invitations.match_id = matches.id
               AND match_participant_invitations.invited_user_id = $1
               AND match_participant_invitations.status_code = 'ACCEPTED'
           )
         )
       ORDER BY matches.started_at DESC, matches.id DESC
       LIMIT $2 OFFSET $3`,
      [profileUserId, query.pageSize, offset],
    ),
    databasePool.query<{ count: number }>(
      `SELECT COUNT(*)::integer AS count
       FROM matches
       INNER JOIN match_user_preferences
         ON match_user_preferences.match_id = matches.id
        AND match_user_preferences.user_id = $1
        AND match_user_preferences.visibility_code = 'PUBLIC'
       WHERE matches.status_code = 'COMPLETED'
         AND (
           matches.created_by_user_id = $1 OR EXISTS (
             SELECT 1 FROM match_participant_invitations
             WHERE match_participant_invitations.match_id = matches.id
               AND match_participant_invitations.invited_user_id = $1
               AND match_participant_invitations.status_code = 'ACCEPTED'
           )
         )`,
      [profileUserId],
    ),
  ]);
  const totalItems = count.rows[0]?.count ?? 0;
  return {
    matches: items.rows.map((match) => ({
      id: match.id,
      game: {
        id: match.game_id,
        name: match.game_name,
        coverMediaId: match.game_cover_media_id,
      },
      startedAt: match.started_at.toISOString(),
      durationMinutes: match.duration_minutes,
      profileOwnerOutcome: match.profile_owner_outcome,
      profileOwnerScore:
        match.profile_owner_score === null
          ? null
          : Number(match.profile_owner_score),
      participantCount: match.participant_count,
    })),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
      totalPages: Math.ceil(totalItems / query.pageSize),
    },
  };
}

export async function findPublicProfileCollections(
  profileUserId: string,
  query: PublicProfileCollectionQuery,
): Promise<PublicProfileCollectionListResponse> {
  const offset = (query.page - 1) * query.pageSize;
  const [items, count] = await Promise.all([
    databasePool.query<{
      id: string;
      name: string;
      description: string | null;
      copy_count: number;
      updated_at: Date;
    }>(
      `SELECT collections.id, collections.name, collections.description,
              collections.updated_at,
              COUNT(games.id)::integer AS copy_count
       FROM collections
       INNER JOIN collection_members
         ON collection_members.collection_id = collections.id
        AND collection_members.user_id = $1
        AND collection_members.role_code = 'OWNER'
       LEFT JOIN copies
         ON copies.current_collection_id = collections.id
        AND copies.lifecycle_code = 'ACTIVE'
       LEFT JOIN games
         ON games.id = copies.game_id
        AND games.visibility_code = 'PUBLIC'
        AND games.moderation_status_code = 'APPROVED'
       WHERE collections.status_code = 'ACTIVE'
         AND collections.visibility_code = 'PUBLIC'
       GROUP BY collections.id
       ORDER BY collections.updated_at DESC, collections.id DESC
       LIMIT $2 OFFSET $3`,
      [profileUserId, query.pageSize, offset],
    ),
    databasePool.query<{ count: number }>(
      `SELECT COUNT(*)::integer AS count
       FROM collections
       INNER JOIN collection_members
         ON collection_members.collection_id = collections.id
        AND collection_members.user_id = $1
        AND collection_members.role_code = 'OWNER'
       WHERE collections.status_code = 'ACTIVE'
         AND collections.visibility_code = 'PUBLIC'`,
      [profileUserId],
    ),
  ]);
  const totalItems = count.rows[0]?.count ?? 0;
  return {
    collections: items.rows.map((collection) => ({
      id: collection.id,
      name: collection.name,
      description: collection.description,
      copyCount: collection.copy_count,
      updatedAt: collection.updated_at.toISOString(),
    })),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
      totalPages: Math.ceil(totalItems / query.pageSize),
    },
  };
}

export async function findPublicProfileMatchDetail(
  profileUserId: string,
  viewerUserId: string,
  matchId: string,
): Promise<PublicProfileMatchDetail | null> {
  const result = await databasePool.query<{
    id: string;
    game_id: string;
    game_name: string;
    game_cover_media_id: string | null;
    edition_name: string | null;
    started_at: Date;
    duration_minutes: number | null;
    location_text: string | null;
    notes: string | null;
    creator_details_visible: boolean;
  }>(
    `SELECT matches.id, games.id AS game_id, games.name AS game_name,
            games.cover_media_id AS game_cover_media_id,
            COALESCE(game_editions.edition_name, game_editions.edition_number)
              AS edition_name,
            matches.started_at, matches.duration_minutes,
            CASE WHEN matches.created_by_user_id = $1
              THEN matches.location_text ELSE NULL
            END AS location_text,
            CASE WHEN matches.created_by_user_id = $1
              THEN matches.notes ELSE NULL
            END AS notes,
            (matches.created_by_user_id = $1) AS creator_details_visible
     FROM matches
     INNER JOIN games ON games.id = matches.game_id
     LEFT JOIN game_editions ON game_editions.id = matches.game_edition_id
     INNER JOIN match_user_preferences
       ON match_user_preferences.match_id = matches.id
      AND match_user_preferences.user_id = $1
      AND match_user_preferences.visibility_code = 'PUBLIC'
     WHERE matches.id = $2
       AND matches.status_code = 'COMPLETED'
       AND (
         matches.created_by_user_id = $1 OR EXISTS (
           SELECT 1 FROM match_participant_invitations
           WHERE match_participant_invitations.match_id = matches.id
             AND match_participant_invitations.invited_user_id = $1
             AND match_participant_invitations.status_code = 'ACCEPTED'
         )
       )`,
    [profileUserId, matchId],
  );
  const match = result.rows[0];
  if (!match) return null;

  const participants = await databasePool.query<{
    user_id: string | null;
    display_name_snapshot: string;
    seat_order: number;
    outcome_type_code: "WIN" | "LOSS" | "DRAW" | "NO_RESULT";
    score_numeric: string | number | null;
    username: string | null;
    profile_display_name: string | null;
    identity_visible: boolean;
  }>(
    `SELECT match_participants.user_id,
            match_participants.display_name_snapshot,
            match_participants.seat_order,
            match_participants.outcome_type_code,
            match_participants.score_numeric,
            users.username,
            profiles.display_name AS profile_display_name,
            CASE
              WHEN match_participants.user_id = $1 THEN true
              WHEN match_participants.user_id IS NULL THEN false
              WHEN participant_preferences.visibility_code = 'PUBLIC' AND (
                profiles.visibility_code = 'PUBLIC'
                OR match_participants.user_id = $3
                OR EXISTS (
                  SELECT 1 FROM friendships
                  WHERE friendships.status_code = 'ACCEPTED'
                    AND (
                      (friendships.requester_user_id = $3
                       AND friendships.addressee_user_id =
                           match_participants.user_id)
                      OR
                      (friendships.addressee_user_id = $3
                       AND friendships.requester_user_id =
                           match_participants.user_id)
                    )
                )
              ) THEN true
              ELSE false
            END AS identity_visible
     FROM match_participants
     LEFT JOIN users ON users.id = match_participants.user_id
     LEFT JOIN profiles ON profiles.user_id = match_participants.user_id
     LEFT JOIN match_user_preferences AS participant_preferences
       ON participant_preferences.match_id = match_participants.match_id
      AND participant_preferences.user_id = match_participants.user_id
     WHERE match_participants.match_id = $2
     ORDER BY match_participants.seat_order`,
    [profileUserId, matchId, viewerUserId],
  );

  return {
    id: match.id,
    game: {
      id: match.game_id,
      name: match.game_name,
      coverMediaId: match.game_cover_media_id,
    },
    editionName: match.edition_name,
    startedAt: match.started_at.toISOString(),
    durationMinutes: match.duration_minutes,
    location: match.location_text,
    notes: match.notes,
    creatorDetailsVisible: match.creator_details_visible,
    participants: participants.rows.map((participant) => {
      const identity =
        participant.user_id === null
          ? ("GUEST" as const)
          : participant.identity_visible
            ? ("PROFILE" as const)
            : ("PRIVATE" as const);
      return {
        seatOrder: participant.seat_order,
        identity,
        displayName:
          identity === "PROFILE"
            ? participant.profile_display_name?.trim() ||
              participant.username ||
              participant.display_name_snapshot
            : identity === "GUEST"
              ? "Invitado"
              : "Participante privado",
        username: identity === "PROFILE" ? participant.username : null,
        outcome: participant.outcome_type_code,
        score:
          participant.score_numeric === null
            ? null
            : Number(participant.score_numeric),
      };
    }),
  };
}

export async function updateOwnProfile(
  userId: string,
  input: NormalizedUpdateOwnProfileRequest,
): Promise<OwnProfile | null> {
  const assignments: string[] = [];
  const values: unknown[] = [];
  const fields = [
    ["displayName", "display_name"],
    ["bio", "bio"],
    ["avatarUrl", "avatar_url"],
    ["locationText", "location_text"],
    ["visibility", "visibility_code"],
  ] as const;

  for (const [property, column] of fields) {
    if (Object.hasOwn(input, property)) {
      values.push(input[property]);
      assignments.push(`${column} = $${values.length}`);
    }
  }

  values.push(userId);
  await databasePool.query(
    `UPDATE profiles
     SET ${assignments.join(", ")}, updated_at = CURRENT_TIMESTAMP
     WHERE user_id = $${values.length}`,
    values,
  );

  return findOwnProfile(userId);
}
