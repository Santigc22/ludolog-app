import type {
  Match,
  MatchAvailableCopiesResponse,
  MatchListQuery,
  MatchListResponse,
  MatchInvitationMutationResponse,
  MatchInvitationStatus,
  RateMatchResponse,
  MatchOutcome,
  NormalizedCreateMatchRequest,
  NormalizedMatchParticipantInput,
  NormalizedUpdateMatchRequest,
} from "@ludoteca/contracts";
import type { PoolClient } from "pg";

import { databasePool } from "../../infrastructure/database/index.js";

type MatchParticipantJson = Readonly<{
  id: string;
  userId: string | null;
  invitedUserId: string | null;
  invitationStatus: MatchInvitationStatus | null;
  guestName: string | null;
  displayName: string;
  seatOrder: number;
  outcome: MatchOutcome;
  score: string | number | null;
}>;

type MatchRow = Readonly<{
  id: string;
  game_id: string;
  game_name: string;
  game_cover_media_id: string | null;
  game_min_players: number;
  game_max_players: number;
  game_edition_id: string | null;
  edition_name: string | null;
  copy_id: string | null;
  copy_alias: string | null;
  collection_id: string | null;
  collection_name: string | null;
  created_by_user_id: string;
  status_code: Match["status"];
  visibility_code: Match["visibility"];
  started_at: Date;
  duration_minutes: number | null;
  location_text: string | null;
  notes: string | null;
  viewer_rating: string | number | null;
  participants: MatchParticipantJson[];
  created_at: Date;
  updated_at: Date;
}>;

type MatchValidationRow = Readonly<{
  id: string;
  game_id: string;
  min_players: number;
  max_players: number;
  status_code: Match["status"];
  visibility_code: Match["visibility"];
  copy_id: string | null;
}>;

type AccessibleCopyRow = Readonly<{
  id: string;
  alias: string | null;
  game_id: string;
  game_edition_id: string | null;
  edition_name: string | null;
  collection_id: string;
  collection_name: string;
}>;

type PreservedInvitation = Readonly<{
  invitation_id: string;
  participant_id: string;
  invited_user_id: string;
  status_code: MatchInvitationStatus;
}>;

export type CreateMatchResult =
  | Readonly<{ kind: "game_not_found" }>
  | Readonly<{ kind: "edition_not_found" }>
  | Readonly<{ kind: "copy_not_found" }>
  | Readonly<{ kind: "copy_edition_mismatch" }>
  | Readonly<{ kind: "participant_range"; minimum: number; maximum: number }>
  | Readonly<{ kind: "participant_user_not_found" }>
  | Readonly<{ kind: "rating_not_allowed" }>
  | Readonly<{ kind: "visibility_not_allowed" }>
  | Readonly<{ kind: "success"; match: Match }>;

export type UpdateMatchResult =
  | Readonly<{ kind: "match_not_found" }>
  | Readonly<{ kind: "copy_not_found" }>
  | Readonly<{ kind: "participant_range"; minimum: number; maximum: number }>
  | Readonly<{ kind: "participant_user_not_found" }>
  | Readonly<{ kind: "final_outcome_not_allowed" }>
  | Readonly<{ kind: "rating_not_allowed" }>
  | Readonly<{ kind: "visibility_not_allowed" }>
  | Readonly<{ kind: "success"; match: Match }>;

export type RespondToMatchInvitationResult =
  | Readonly<{ kind: "invitation_not_found" }>
  | Readonly<{
      kind: "already_responded";
      status: MatchInvitationStatus;
    }>
  | Readonly<{
      kind: "success";
      response: MatchInvitationMutationResponse;
    }>;

export type RateMatchResult =
  | Readonly<{ kind: "match_not_found" }>
  | Readonly<{ kind: "rating_not_allowed" }>
  | Readonly<{ kind: "success"; response: RateMatchResponse }>;

export type UpdateMatchProfileVisibilityResult =
  | Readonly<{ kind: "match_not_found" }>
  | Readonly<{ kind: "visibility_not_allowed" }>
  | Readonly<{ kind: "success"; match: Match }>;

async function updateGameRating(
  client: PoolClient,
  userId: string,
  gameId: string,
  rating: number | null,
) {
  if (rating === null) {
    await client.query(
      "DELETE FROM user_game_ratings WHERE user_id = $1 AND game_id = $2",
      [userId, gameId],
    );
    return;
  }
  await client.query(
    `INSERT INTO user_game_ratings (user_id, game_id, rating)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id, game_id) DO UPDATE
       SET rating = EXCLUDED.rating, updated_at = clock_timestamp()`,
    [userId, gameId, rating],
  );
}

function mapMatch(row: MatchRow, viewerUserId: string): Match {
  return {
    id: row.id,
    game: {
      id: row.game_id,
      name: row.game_name,
      coverMediaId: row.game_cover_media_id,
      minPlayers: row.game_min_players,
      maxPlayers: row.game_max_players,
    },
    edition:
      row.game_edition_id === null
        ? null
        : { id: row.game_edition_id, name: row.edition_name },
    copy:
      row.copy_id === null ? null : { id: row.copy_id, alias: row.copy_alias },
    collection:
      row.collection_id === null || row.collection_name === null
        ? null
        : { id: row.collection_id, name: row.collection_name },
    createdByUserId: row.created_by_user_id,
    status: row.status_code,
    visibility: row.visibility_code,
    startedAt: row.started_at.toISOString(),
    durationMinutes: row.duration_minutes,
    location: row.location_text,
    notes: row.notes,
    viewerRating: row.viewer_rating === null ? null : Number(row.viewer_rating),
    participants: row.participants.map((participant) => ({
      ...participant,
      score: participant.score === null ? null : Number(participant.score),
    })),
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    canEdit: row.created_by_user_id === viewerUserId,
  };
}

const matchSelect = (viewerParameter: number) => `
  SELECT matches.id, matches.game_id, games.name AS game_name,
         games.cover_media_id AS game_cover_media_id,
         games.min_players AS game_min_players,
         games.max_players AS game_max_players,
         matches.game_edition_id,
         COALESCE(game_editions.edition_name, game_editions.edition_number)
           AS edition_name,
         matches.copy_id, copies.alias AS copy_alias,
         matches.collection_id, collections.name AS collection_name,
         matches.created_by_user_id, matches.status_code,
         COALESCE((
           SELECT match_user_preferences.visibility_code
           FROM match_user_preferences
           WHERE match_user_preferences.match_id = matches.id
             AND match_user_preferences.user_id = $${viewerParameter}
         ), 'PRIVATE') AS visibility_code,
         matches.started_at,
         matches.duration_minutes, matches.location_text, matches.notes,
         (
           SELECT user_game_ratings.rating
           FROM user_game_ratings
           WHERE user_game_ratings.user_id = $${viewerParameter}
             AND user_game_ratings.game_id = matches.game_id
         ) AS viewer_rating,
         matches.created_at, matches.updated_at,
         COALESCE(
           json_agg(
             json_build_object(
               'id', match_participants.id,
               'userId', match_participants.user_id,
               'invitedUserId', match_participant_invitations.invited_user_id,
               'invitationStatus', match_participant_invitations.status_code,
               'guestName', match_participants.guest_name,
               'displayName', match_participants.display_name_snapshot,
               'seatOrder', match_participants.seat_order,
               'outcome', match_participants.outcome_type_code,
               'score', match_participants.score_numeric
             ) ORDER BY match_participants.seat_order
           ) FILTER (WHERE match_participants.id IS NOT NULL),
           '[]'::json
         ) AS participants
  FROM matches
  INNER JOIN games ON games.id = matches.game_id
  LEFT JOIN game_editions ON game_editions.id = matches.game_edition_id
  LEFT JOIN copies ON copies.id = matches.copy_id
  LEFT JOIN collections ON collections.id = matches.collection_id
  LEFT JOIN match_participants ON match_participants.match_id = matches.id
  LEFT JOIN match_participant_invitations
    ON match_participant_invitations.match_participant_id = match_participants.id`;

const matchGroupBy = `
  GROUP BY matches.id, games.id, game_editions.id, copies.id, collections.id`;

async function findMatchWithClient(
  client: Pick<PoolClient, "query">,
  matchId: string,
  userId: string,
): Promise<Match | null> {
  const result = await client.query<MatchRow>(
    `${matchSelect(2)}
     WHERE matches.id = $1 AND (
       matches.created_by_user_id = $2 OR EXISTS (
         SELECT 1
         FROM match_participant_invitations AS viewer_invitations
         WHERE viewer_invitations.match_id = matches.id
           AND viewer_invitations.invited_user_id = $2
           AND viewer_invitations.status_code = 'ACCEPTED'
       )
     )
     ${matchGroupBy}`,
    [matchId, userId],
  );
  return result.rows[0] === undefined ? null : mapMatch(result.rows[0], userId);
}

async function insertParticipants(
  client: PoolClient,
  matchId: string,
  actorUserId: string,
  participants: NormalizedMatchParticipantInput[],
  preservedInvitations = new Map<string, PreservedInvitation>(),
): Promise<boolean> {
  const userIds = participants.flatMap(({ userId }) =>
    userId == null ? [] : [userId],
  );
  if (userIds.some((userId) => userId !== actorUserId)) return false;
  const invitedUserIds = participants.flatMap(({ invitedUserId }) =>
    invitedUserId == null ? [] : [invitedUserId],
  );
  if (invitedUserIds.includes(actorUserId)) return false;
  const preservedInvitedUserIds = [
    ...new Set(
      participants.flatMap((participant) => {
        if (!participant.participantId) return [];
        const preserved = preservedInvitations.get(participant.participantId);
        return preserved &&
          preserved.invited_user_id === participant.invitedUserId
          ? [preserved.invited_user_id]
          : [];
      }),
    ),
  ];
  const users =
    userIds.length + invitedUserIds.length === 0
      ? []
      : (
          await client.query<{
            id: string;
            display_name: string;
          }>(
            `SELECT users.id,
                    COALESCE(profiles.display_name, users.username)
                      AS display_name
             FROM users
             LEFT JOIN profiles ON profiles.user_id = users.id
             WHERE users.id = ANY($1::uuid[])
               AND users.status_code = 'ACTIVE'
               AND (
                 users.id = $2 OR users.id = ANY($3::uuid[]) OR EXISTS (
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
            [
              [...new Set([...userIds, ...invitedUserIds])],
              actorUserId,
              preservedInvitedUserIds,
            ],
          )
        ).rows;
  const names = new Map(users.map((user) => [user.id, user.display_name]));
  if (names.size !== new Set([...userIds, ...invitedUserIds]).size)
    return false;

  for (const [index, participant] of participants.entries()) {
    const preserved = participant.participantId
      ? preservedInvitations.get(participant.participantId)
      : undefined;
    if (preserved && preserved.invited_user_id !== participant.invitedUserId) {
      return false;
    }
    const invitationStatus = participant.invitedUserId
      ? (preserved?.status_code ?? "PENDING")
      : null;
    const linkedUserId =
      invitationStatus === "ACCEPTED"
        ? participant.invitedUserId!
        : participant.userId;
    const displayName = participant.invitedUserId
      ? names.get(participant.invitedUserId)!
      : participant.userId == null
        ? participant.guestName!
        : names.get(participant.userId)!;
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO match_participants (
         match_id, user_id, guest_name, display_name_snapshot,
         seat_order, outcome_type_code, score_numeric
       ) VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        matchId,
        linkedUserId ?? null,
        linkedUserId == null ? (participant.guestName ?? displayName) : null,
        displayName,
        index + 1,
        participant.outcome,
        participant.score ?? null,
      ],
    );
    if (participant.invitedUserId) {
      const invitation = await client.query<{ id: string }>(
        `INSERT INTO match_participant_invitations (
           match_id, match_participant_id, invited_user_id,
           invited_by_user_id, status_code, responded_at
         ) VALUES ($1, $2, $3, $4, $5::varchar,
                   CASE WHEN $5::varchar = 'PENDING'
                     THEN NULL ELSE clock_timestamp() END)
         RETURNING id`,
        [
          matchId,
          inserted.rows[0]!.id,
          participant.invitedUserId,
          actorUserId,
          invitationStatus,
        ],
      );
      if (preserved) {
        await client.query(
          `UPDATE notifications SET resource_id = $1
           WHERE resource_type = 'MATCH_INVITATION' AND resource_id = $2`,
          [invitation.rows[0]!.id, preserved.invitation_id],
        );
      }
      if (invitationStatus === "PENDING") {
        await client.query(
          `INSERT INTO notifications (
             recipient_user_id, actor_user_id, type_code,
             resource_type, resource_id, dedupe_key
           ) VALUES ($1, $2, 'MATCH_INVITATION_RECEIVED',
                     'MATCH_INVITATION', $3, $4)
           ON CONFLICT (recipient_user_id, dedupe_key)
             WHERE dedupe_key IS NOT NULL
           DO UPDATE SET actor_user_id = EXCLUDED.actor_user_id,
                         resource_id = EXCLUDED.resource_id,
                         read_at = NULL,
                         created_at = clock_timestamp()`,
          [
            participant.invitedUserId,
            actorUserId,
            invitation.rows[0]!.id,
            `match-invitation:${matchId}:${participant.invitedUserId}`,
          ],
        );
      }
    }
  }
  return true;
}

async function rollback<T>(client: PoolClient, result: T): Promise<T> {
  await client.query("ROLLBACK");
  return result;
}

async function findAccessibleCopy(
  client: Pick<PoolClient, "query">,
  copyId: string,
  gameId: string,
  userId: string,
): Promise<AccessibleCopyRow | null> {
  const result = await client.query<AccessibleCopyRow>(
    `SELECT copies.id, copies.alias, copies.game_id,
            copies.game_edition_id,
            COALESCE(game_editions.edition_name, game_editions.edition_number)
              AS edition_name,
            collections.id AS collection_id,
            collections.name AS collection_name
     FROM copies
     INNER JOIN collections
       ON collections.id = copies.current_collection_id
      AND collections.status_code = 'ACTIVE'
     INNER JOIN collection_members
       ON collection_members.collection_id = collections.id
      AND collection_members.user_id = $3
     LEFT JOIN game_editions ON game_editions.id = copies.game_edition_id
     WHERE copies.id = $1
       AND copies.game_id = $2
       AND copies.lifecycle_code = 'ACTIVE'`,
    [copyId, gameId, userId],
  );
  return result.rows[0] ?? null;
}

export async function createMatch(
  userId: string,
  input: NormalizedCreateMatchRequest,
): Promise<CreateMatchResult> {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    if (input.visibility === "PUBLIC" && input.status !== "COMPLETED") {
      return rollback(client, { kind: "visibility_not_allowed" } as const);
    }
    const game = await client.query<{
      id: string;
      min_players: number;
      max_players: number;
    }>(
      `SELECT id, min_players, max_players
       FROM games
       WHERE id = $1 AND archived_at IS NULL
         AND (
           (
             visibility_code = 'PUBLIC'
             AND classification_code IN ('OFFICIAL', 'COMMUNITY')
             AND moderation_status_code = 'APPROVED'
           ) OR (
             visibility_code = 'PRIVATE'
             AND classification_code = 'PRIVATE'
             AND created_by_user_id = $2
           )
         )`,
      [input.gameId, userId],
    );
    const visibleGame = game.rows[0];
    if (visibleGame === undefined) {
      return rollback(client, { kind: "game_not_found" } as const);
    }
    if (
      input.participants.length < visibleGame.min_players ||
      input.participants.length > visibleGame.max_players
    ) {
      return rollback(client, {
        kind: "participant_range",
        minimum: visibleGame.min_players,
        maximum: visibleGame.max_players,
      } as const);
    }

    let collectionId: string | null = null;
    let editionId = input.gameEditionId ?? null;
    if (input.copyId != null) {
      const accessibleCopy = await findAccessibleCopy(
        client,
        input.copyId,
        input.gameId,
        userId,
      );
      if (accessibleCopy === null) {
        return rollback(client, { kind: "copy_not_found" } as const);
      }
      if (
        input.gameEditionId != null &&
        input.gameEditionId !== accessibleCopy.game_edition_id
      ) {
        return rollback(client, { kind: "copy_edition_mismatch" } as const);
      }
      editionId = accessibleCopy.game_edition_id;
      collectionId = accessibleCopy.collection_id;
    }

    if (editionId !== null) {
      const edition = await client.query<{ id: string }>(
        `SELECT id
         FROM game_editions
         WHERE id = $1 AND game_id = $2
           AND (
             moderation_status_code = 'APPROVED'
             OR created_by_user_id = $3
           )`,
        [editionId, input.gameId, userId],
      );
      if (edition.rows[0] === undefined) {
        return rollback(client, { kind: "edition_not_found" } as const);
      }
    }

    const inserted = await client.query<{ id: string }>(
      `INSERT INTO matches (
         game_id, game_edition_id, copy_id, collection_id,
         created_by_user_id, status_code, started_at,
         duration_minutes, location_text, notes
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id`,
      [
        input.gameId,
        editionId,
        input.copyId ?? null,
        collectionId,
        userId,
        input.status,
        new Date(input.startedAt),
        input.durationMinutes ?? null,
        input.location ?? null,
        input.notes ?? null,
      ],
    );
    const matchId = inserted.rows[0]!.id;
    await client.query(
      `INSERT INTO match_user_preferences (
         match_id, user_id, visibility_code
       ) VALUES ($1, $2, $3)`,
      [matchId, userId, input.visibility],
    );
    if (
      !(await insertParticipants(client, matchId, userId, input.participants))
    ) {
      return rollback(client, { kind: "participant_user_not_found" } as const);
    }
    if (Object.hasOwn(input, "rating")) {
      if (input.status !== "COMPLETED") {
        return rollback(client, { kind: "rating_not_allowed" } as const);
      }
      await updateGameRating(
        client,
        userId,
        input.gameId,
        input.rating ?? null,
      );
    }
    await client.query(
      `INSERT INTO audit_logs (
         actor_user_id, action, resource_type, resource_id,
         after_state, context
       ) VALUES ($1, 'match.created', 'MATCH', $2, $3::jsonb, $4::jsonb)`,
      [
        userId,
        matchId,
        JSON.stringify({
          gameId: input.gameId,
          status: input.status,
          visibility: input.visibility,
          startedAt: input.startedAt,
          participantCount: input.participants.length,
        }),
        JSON.stringify({
          copyId: input.copyId ?? null,
          collectionId,
          gameEditionId: editionId,
        }),
      ],
    );
    await client.query("COMMIT");
    const match = await findMatchWithClient(client, matchId, userId);
    if (match === null) throw new Error("Created match disappeared");
    return { kind: "success", match };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function findMatches(
  userId: string,
  query: MatchListQuery,
): Promise<MatchListResponse> {
  const filters: string[] = [
    `(matches.created_by_user_id = $1 OR EXISTS (
       SELECT 1
       FROM match_participant_invitations AS viewer_invitations
       WHERE viewer_invitations.match_id = matches.id
         AND viewer_invitations.invited_user_id = $1
         AND viewer_invitations.status_code = 'ACCEPTED'
     ))`,
  ];
  const values: unknown[] = [userId];
  if (query.gameId !== undefined) {
    filters.push(`matches.game_id = $${values.push(query.gameId)}`);
  }
  if (query.status !== undefined) {
    filters.push(`matches.status_code = $${values.push(query.status)}`);
  }
  if (query.startedFrom !== undefined) {
    filters.push(`matches.started_at >= $${values.push(query.startedFrom)}`);
  }
  if (query.startedBefore !== undefined) {
    filters.push(`matches.started_at < $${values.push(query.startedBefore)}`);
  }
  const where = filters.join(" AND ");
  const offset = (query.page - 1) * query.pageSize;
  const itemValues = [...values, query.pageSize, offset];
  const [items, count] = await Promise.all([
    databasePool.query<MatchRow>(
      `${matchSelect(1)}
       WHERE ${where}
       ${matchGroupBy}
       ORDER BY matches.started_at DESC, matches.id DESC
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      itemValues,
    ),
    databasePool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM matches WHERE ${where}`,
      values,
    ),
  ]);
  const totalItems = Number(count.rows[0]?.count ?? 0);
  return {
    matches: items.rows.map((row) => mapMatch(row, userId)),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
      totalPages: Math.ceil(totalItems / query.pageSize),
    },
  };
}

export async function findMatch(
  matchId: string,
  userId: string,
): Promise<Match | null> {
  return findMatchWithClient(databasePool, matchId, userId);
}

export async function rateAccessibleMatch(
  matchId: string,
  userId: string,
  rating: number | null,
): Promise<RateMatchResult> {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query<{
      game_id: string;
      status_code: Match["status"];
    }>(
      `SELECT matches.game_id, matches.status_code
       FROM matches
       WHERE matches.id = $1 AND (
         matches.created_by_user_id = $2 OR EXISTS (
           SELECT 1 FROM match_participant_invitations
           WHERE match_participant_invitations.match_id = matches.id
             AND match_participant_invitations.invited_user_id = $2
             AND match_participant_invitations.status_code = 'ACCEPTED'
         )
       )
       FOR SHARE OF matches`,
      [matchId, userId],
    );
    const match = found.rows[0];
    if (!match) {
      return rollback(client, { kind: "match_not_found" } as const);
    }
    if (match.status_code !== "COMPLETED") {
      return rollback(client, { kind: "rating_not_allowed" } as const);
    }
    await updateGameRating(client, userId, match.game_id, rating);
    await client.query(
      `INSERT INTO audit_logs (
         actor_user_id, action, resource_type, resource_id, context
       ) VALUES ($1, 'game.personal_rating.updated', 'GAME', $2, $3::jsonb)`,
      [userId, match.game_id, JSON.stringify({ matchId, rating })],
    );
    await client.query("COMMIT");
    return {
      kind: "success",
      response: { gameId: match.game_id, rating },
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function updateAccessibleMatchProfileVisibility(
  matchId: string,
  userId: string,
  visibility: Match["visibility"],
): Promise<UpdateMatchProfileVisibilityResult> {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query<{ status_code: Match["status"] }>(
      `SELECT matches.status_code
       FROM matches
       WHERE matches.id = $1 AND (
         matches.created_by_user_id = $2 OR EXISTS (
           SELECT 1 FROM match_participant_invitations
           WHERE match_participant_invitations.match_id = matches.id
             AND match_participant_invitations.invited_user_id = $2
             AND match_participant_invitations.status_code = 'ACCEPTED'
         )
       )
       FOR SHARE OF matches`,
      [matchId, userId],
    );
    const match = found.rows[0];
    if (!match) {
      return rollback(client, { kind: "match_not_found" } as const);
    }
    if (visibility === "PUBLIC" && match.status_code !== "COMPLETED") {
      return rollback(client, { kind: "visibility_not_allowed" } as const);
    }
    await client.query(
      `INSERT INTO match_user_preferences (
         match_id, user_id, visibility_code
       ) VALUES ($1, $2, $3)
       ON CONFLICT (match_id, user_id) DO UPDATE
         SET visibility_code = EXCLUDED.visibility_code,
             updated_at = clock_timestamp()`,
      [matchId, userId, visibility],
    );
    await client.query(
      `INSERT INTO audit_logs (
         actor_user_id, action, resource_type, resource_id, context
       ) VALUES ($1, 'match.profile_visibility.updated', 'MATCH', $2, $3::jsonb)`,
      [userId, matchId, JSON.stringify({ visibility })],
    );
    await client.query("COMMIT");
    const updated = await findMatchWithClient(client, matchId, userId);
    if (updated === null) throw new Error("Updated match disappeared");
    return { kind: "success", match: updated };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function findAvailableCopiesForMatch(
  userId: string,
  gameId: string,
): Promise<MatchAvailableCopiesResponse> {
  const result = await databasePool.query<AccessibleCopyRow>(
    `SELECT copies.id, copies.alias, copies.game_id,
            copies.game_edition_id,
            COALESCE(game_editions.edition_name, game_editions.edition_number)
              AS edition_name,
            collections.id AS collection_id,
            collections.name AS collection_name
     FROM copies
     INNER JOIN collections
       ON collections.id = copies.current_collection_id
      AND collections.status_code = 'ACTIVE'
     INNER JOIN collection_members
       ON collection_members.collection_id = collections.id
      AND collection_members.user_id = $1
     LEFT JOIN game_editions ON game_editions.id = copies.game_edition_id
     WHERE copies.game_id = $2
       AND copies.lifecycle_code = 'ACTIVE'
     ORDER BY collections.name, copies.alias NULLS LAST,
              copies.created_at, copies.id`,
    [userId, gameId],
  );
  return {
    copies: result.rows.map((copy) => ({
      id: copy.id,
      alias: copy.alias,
      gameId: copy.game_id,
      gameEditionId: copy.game_edition_id,
      editionName: copy.edition_name,
      collectionId: copy.collection_id,
      collectionName: copy.collection_name,
    })),
  };
}

export async function updateMatch(
  matchId: string,
  userId: string,
  input: NormalizedUpdateMatchRequest,
): Promise<UpdateMatchResult> {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const locked = await client.query<MatchValidationRow>(
      `SELECT matches.id, matches.game_id, games.min_players,
              games.max_players, matches.status_code,
              COALESCE(match_user_preferences.visibility_code, 'PRIVATE')
                AS visibility_code,
              matches.copy_id
       FROM matches
       INNER JOIN games ON games.id = matches.game_id
       LEFT JOIN match_user_preferences
         ON match_user_preferences.match_id = matches.id
        AND match_user_preferences.user_id = $2
       WHERE matches.id = $1 AND matches.created_by_user_id = $2
       FOR UPDATE OF matches`,
      [matchId, userId],
    );
    const current = locked.rows[0];
    if (current === undefined) {
      return rollback(client, { kind: "match_not_found" } as const);
    }
    const nextStatus = input.status ?? current.status_code;
    if (input.visibility === "PUBLIC" && nextStatus !== "COMPLETED") {
      return rollback(client, { kind: "visibility_not_allowed" } as const);
    }
    if (input.participants !== undefined) {
      if (
        input.participants.length < current.min_players ||
        input.participants.length > current.max_players
      ) {
        return rollback(client, {
          kind: "participant_range",
          minimum: current.min_players,
          maximum: current.max_players,
        } as const);
      }
      if (
        nextStatus !== "COMPLETED" &&
        input.participants.some(({ outcome }) => outcome !== "NO_RESULT")
      ) {
        return rollback(client, {
          kind: "final_outcome_not_allowed",
        } as const);
      }
      if (
        nextStatus === "PLANNED" &&
        input.participants.some(({ score }) => score != null)
      ) {
        return rollback(client, {
          kind: "final_outcome_not_allowed",
        } as const);
      }
    } else if (nextStatus !== "COMPLETED") {
      const finalResults = await client.query<{ found: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM match_participants
           WHERE match_id = $1
             AND (
               outcome_type_code <> 'NO_RESULT'
               OR ($2 = 'PLANNED' AND score_numeric IS NOT NULL)
             )
         ) AS found`,
        [matchId, nextStatus],
      );
      if (finalResults.rows[0]?.found) {
        return rollback(client, {
          kind: "final_outcome_not_allowed",
        } as const);
      }
    }
    if (Object.hasOwn(input, "rating")) {
      if (nextStatus !== "COMPLETED") {
        return rollback(client, { kind: "rating_not_allowed" } as const);
      }
      await updateGameRating(
        client,
        userId,
        current.game_id,
        input.rating ?? null,
      );
    }

    const assignments: string[] = [];
    const values: unknown[] = [];
    if (Object.hasOwn(input, "copyId")) {
      if (input.copyId == null) {
        values.push(null);
        assignments.push(`copy_id = $${values.length}`);
        values.push(null);
        assignments.push(`collection_id = $${values.length}`);
      } else if (input.copyId !== current.copy_id) {
        const accessibleCopy = await findAccessibleCopy(
          client,
          input.copyId!,
          current.game_id,
          userId,
        );
        if (accessibleCopy === null) {
          return rollback(client, { kind: "copy_not_found" } as const);
        }
        values.push(accessibleCopy.id);
        assignments.push(`copy_id = $${values.length}`);
        values.push(accessibleCopy.collection_id);
        assignments.push(`collection_id = $${values.length}`);
        values.push(accessibleCopy.game_edition_id);
        assignments.push(`game_edition_id = $${values.length}`);
      }
    }
    const fields = [
      ["status", "status_code"],
      ["durationMinutes", "duration_minutes"],
      ["location", "location_text"],
      ["notes", "notes"],
    ] as const;
    for (const [property, column] of fields) {
      if (Object.hasOwn(input, property)) {
        values.push(input[property]);
        assignments.push(`${column} = $${values.length}`);
      }
    }
    const nextVisibility =
      nextStatus === "COMPLETED"
        ? (input.visibility ?? current.visibility_code)
        : "PRIVATE";
    if (input.startedAt !== undefined) {
      values.push(new Date(input.startedAt));
      assignments.push(`started_at = $${values.length}`);
    }
    if (assignments.length > 0) {
      values.push(matchId);
      await client.query(
        `UPDATE matches
         SET ${assignments.join(", ")}, updated_at = clock_timestamp()
         WHERE id = $${values.length}`,
        values,
      );
    }
    if (
      input.visibility !== undefined ||
      nextVisibility !== current.visibility_code
    ) {
      await client.query(
        `INSERT INTO match_user_preferences (
           match_id, user_id, visibility_code
         ) VALUES ($1, $2, $3)
         ON CONFLICT (match_id, user_id) DO UPDATE
           SET visibility_code = EXCLUDED.visibility_code,
               updated_at = clock_timestamp()`,
        [matchId, userId, nextVisibility],
      );
    }
    if (input.participants !== undefined) {
      const previousInvitations = await client.query<PreservedInvitation>(
        `SELECT id AS invitation_id,
                match_participant_id AS participant_id, invited_user_id,
                status_code
         FROM match_participant_invitations
         WHERE match_id = $1`,
        [matchId],
      );
      const preservedInvitations = new Map(
        previousInvitations.rows.map((invitation) => [
          invitation.participant_id,
          invitation,
        ]),
      );
      if (previousInvitations.rows.length > 0) {
        await client.query(
          `UPDATE notifications
           SET read_at = COALESCE(read_at, clock_timestamp())
           WHERE type_code = 'MATCH_INVITATION_RECEIVED'
             AND resource_id = ANY($1::uuid[])`,
          [previousInvitations.rows.map(({ invitation_id }) => invitation_id)],
        );
      }
      await client.query("DELETE FROM match_participants WHERE match_id = $1", [
        matchId,
      ]);
      if (
        !(await insertParticipants(
          client,
          matchId,
          userId,
          input.participants,
          preservedInvitations,
        ))
      ) {
        return rollback(client, {
          kind: "participant_user_not_found",
        } as const);
      }
      await client.query(
        `DELETE FROM match_user_preferences
         WHERE match_id = $1 AND user_id <> $2
           AND NOT EXISTS (
             SELECT 1 FROM match_participant_invitations
             WHERE match_participant_invitations.match_id = $1
               AND match_participant_invitations.invited_user_id =
                   match_user_preferences.user_id
               AND match_participant_invitations.status_code = 'ACCEPTED'
           )`,
        [matchId, userId],
      );
    }
    await client.query(
      `INSERT INTO audit_logs (
         actor_user_id, action, resource_type, resource_id, context
       ) VALUES ($1, 'match.updated', 'MATCH', $2, $3::jsonb)`,
      [userId, matchId, JSON.stringify({ changedFields: Object.keys(input) })],
    );
    await client.query("COMMIT");
    const match = await findMatchWithClient(client, matchId, userId);
    if (match === null) throw new Error("Updated match disappeared");
    return { kind: "success", match };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function respondToMatchInvitation(
  invitationId: string,
  userId: string,
  decision: "ACCEPTED" | "DECLINED",
): Promise<RespondToMatchInvitationResult> {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query<{
      id: string;
      match_id: string;
      match_participant_id: string;
      invited_by_user_id: string;
      status_code: MatchInvitationStatus;
    }>(
      `SELECT id, match_id, match_participant_id, invited_by_user_id,
              status_code
       FROM match_participant_invitations
       WHERE id = $1 AND invited_user_id = $2
       FOR UPDATE`,
      [invitationId, userId],
    );
    const invitation = found.rows[0];
    if (!invitation) {
      return rollback(client, { kind: "invitation_not_found" } as const);
    }
    if (invitation.status_code !== "PENDING") {
      return rollback(client, {
        kind: "already_responded",
        status: invitation.status_code,
      } as const);
    }

    if (decision === "ACCEPTED") {
      await client.query(
        `UPDATE match_participants
         SET user_id = $1, guest_name = NULL
         WHERE id = $2`,
        [userId, invitation.match_participant_id],
      );
      await client.query(
        `INSERT INTO match_user_preferences (
           match_id, user_id, visibility_code
         ) VALUES ($1, $2, 'PRIVATE')
         ON CONFLICT (match_id, user_id) DO NOTHING`,
        [invitation.match_id, userId],
      );
    }
    await client.query(
      `UPDATE match_participant_invitations
       SET status_code = $1, responded_at = clock_timestamp(),
           updated_at = clock_timestamp()
       WHERE id = $2`,
      [decision, invitationId],
    );
    await client.query(
      `UPDATE notifications
       SET read_at = COALESCE(read_at, clock_timestamp())
       WHERE recipient_user_id = $1
         AND type_code = 'MATCH_INVITATION_RECEIVED'
         AND resource_id = $2`,
      [userId, invitationId],
    );
    await client.query(
      `INSERT INTO notifications (
         recipient_user_id, actor_user_id, type_code,
         resource_type, resource_id, dedupe_key
       ) VALUES ($1, $2, $3, 'MATCH_INVITATION', $4, $5)
       ON CONFLICT (recipient_user_id, dedupe_key)
         WHERE dedupe_key IS NOT NULL
       DO NOTHING`,
      [
        invitation.invited_by_user_id,
        userId,
        decision === "ACCEPTED"
          ? "MATCH_INVITATION_ACCEPTED"
          : "MATCH_INVITATION_DECLINED",
        invitationId,
        `match-invitation-response:${invitationId}`,
      ],
    );
    await client.query(
      `INSERT INTO audit_logs (
         actor_user_id, action, resource_type, resource_id, context
       ) VALUES ($1, $2, 'MATCH_INVITATION', $3, $4::jsonb)`,
      [
        userId,
        decision === "ACCEPTED"
          ? "match.invitation.accepted"
          : "match.invitation.declined",
        invitationId,
        JSON.stringify({ matchId: invitation.match_id }),
      ],
    );
    await client.query("COMMIT");
    return {
      kind: "success",
      response: { invitationId, status: decision },
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
