import type {
  PersonalStatisticsGameRow,
  PersonalStatisticsGameRankingEntry,
  PersonalStatisticsGameTableQuery,
  PersonalStatisticsGameTableResponse,
  PersonalStatisticsMonth,
  PersonalStatisticsSummary,
} from "@ludoteca/contracts";

import { databasePool } from "../../infrastructure/database/index.js";

type MatchStatisticsRow = Readonly<{
  completed_match_count: number;
  unique_game_count: number;
  win_count: number;
  matches_with_result_count: number;
  total_minutes: string;
  matches_with_duration_count: number;
}>;

type MonthlyActivityRow = Readonly<{
  month: string;
  match_count: number;
  unique_game_count: number;
  total_minutes: string;
  matches_with_duration_count: number;
}>;

type MostPlayedGameRow = Readonly<{
  game_id: string;
  name: string;
  cover_media_id: string | null;
  play_count: number;
}>;

type GameStatisticsRow = Readonly<{
  game_id: string;
  name: string;
  cover_media_id: string | null;
  match_count: number;
  win_count: number;
  loss_count: number;
  draw_count: number;
  matches_with_result_count: number;
  total_minutes: string;
  matches_with_duration_count: number;
}>;

function publicPreferenceJoin(publicOnly: boolean): string {
  return publicOnly
    ? `INNER JOIN match_user_preferences
         ON match_user_preferences.match_id = matches.id
        AND match_user_preferences.user_id = $1
        AND match_user_preferences.visibility_code = 'PUBLIC'`
    : "";
}

function readableCoverCondition(publicOnly: boolean): string {
  const publicGame = `(games.visibility_code = 'PUBLIC'
    AND games.moderation_status_code = 'APPROVED')`;
  return publicOnly
    ? publicGame
    : `(${publicGame} OR games.created_by_user_id = $1)`;
}

export async function findPersonalStatisticsSummary(
  userId: string,
  publicOnly = false,
): Promise<PersonalStatisticsSummary> {
  const [friendResult, matchResult] = await Promise.all([
    databasePool.query<{ friend_count: number }>(
      `SELECT COUNT(*)::integer AS friend_count
       FROM friendships
       INNER JOIN users AS friends
         ON friends.id = CASE
           WHEN friendships.requester_user_id = $1
             THEN friendships.addressee_user_id
           ELSE friendships.requester_user_id
         END
       WHERE friendships.status_code = 'ACCEPTED'
         AND $1 IN (
           friendships.requester_user_id,
           friendships.addressee_user_id
         )
         AND friends.status_code = 'ACTIVE'`,
      [userId],
    ),
    databasePool.query<MatchStatisticsRow>(
      `SELECT COUNT(*)::integer AS completed_match_count,
              COUNT(DISTINCT matches.game_id)::integer AS unique_game_count,
              (COUNT(*) FILTER (
                WHERE match_participants.outcome_type_code = 'WIN'
              ))::integer AS win_count,
              (COUNT(*) FILTER (
                WHERE match_participants.outcome_type_code IN (
                  'WIN', 'LOSS', 'DRAW'
                )
              ))::integer AS matches_with_result_count,
              COALESCE(SUM(matches.duration_minutes), 0)::bigint
                AS total_minutes,
              (COUNT(*) FILTER (
                WHERE matches.duration_minutes IS NOT NULL
              ))::integer AS matches_with_duration_count
       FROM match_participants
       INNER JOIN matches ON matches.id = match_participants.match_id
       ${publicPreferenceJoin(publicOnly)}
       WHERE match_participants.user_id = $1
         AND matches.status_code = 'COMPLETED'`,
      [userId],
    ),
  ]);

  const matches = matchResult.rows[0]!;
  const winRate =
    matches.matches_with_result_count === 0
      ? null
      : Math.round(
          (matches.win_count / matches.matches_with_result_count) * 1_000,
        ) / 10;

  return {
    friendCount: friendResult.rows[0]?.friend_count ?? 0,
    completedMatchCount: matches.completed_match_count,
    uniqueGameCount: matches.unique_game_count,
    winCount: matches.win_count,
    winRate,
    matchesWithResultCount: matches.matches_with_result_count,
    totalMinutes: Number(matches.total_minutes),
    matchesWithDurationCount: matches.matches_with_duration_count,
  };
}

export async function findPersonalStatisticsActivity(
  userId: string,
  publicOnly = false,
): Promise<PersonalStatisticsMonth[]> {
  const result = await databasePool.query<MonthlyActivityRow>(
    `WITH months AS (
       SELECT generate_series(
         date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
           - INTERVAL '11 months',
         date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
         INTERVAL '1 month'
       ) AS month_start
     ), user_matches AS (
       SELECT matches.id, matches.game_id, matches.started_at,
              matches.duration_minutes
       FROM match_participants
       INNER JOIN matches ON matches.id = match_participants.match_id
       ${publicPreferenceJoin(publicOnly)}
       WHERE match_participants.user_id = $1
         AND matches.status_code = 'COMPLETED'
     )
     SELECT to_char(months.month_start, 'YYYY-MM') AS month,
            COUNT(user_matches.id)::integer AS match_count,
            COUNT(DISTINCT user_matches.game_id)::integer
              AS unique_game_count,
            COALESCE(SUM(user_matches.duration_minutes), 0)::bigint
              AS total_minutes,
            (COUNT(user_matches.id) FILTER (
              WHERE user_matches.duration_minutes IS NOT NULL
            ))::integer AS matches_with_duration_count
     FROM months
     LEFT JOIN user_matches
       ON user_matches.started_at >= months.month_start AT TIME ZONE 'UTC'
      AND user_matches.started_at <
        (months.month_start + INTERVAL '1 month') AT TIME ZONE 'UTC'
     GROUP BY months.month_start
     ORDER BY months.month_start`,
    [userId],
  );

  return result.rows.map((row) => ({
    month: row.month,
    matchCount: row.match_count,
    uniqueGameCount: row.unique_game_count,
    totalMinutes: Number(row.total_minutes),
    matchesWithDurationCount: row.matches_with_duration_count,
  }));
}

export async function findPersonalStatisticsMostPlayed(
  userId: string,
  publicOnly = false,
): Promise<PersonalStatisticsGameRankingEntry[]> {
  const result = await databasePool.query<MostPlayedGameRow>(
    `SELECT games.id AS game_id, games.name,
            CASE
              WHEN ${readableCoverCondition(publicOnly)}
                THEN games.cover_media_id
              ELSE NULL
            END AS cover_media_id,
            COUNT(matches.id)::integer AS play_count
     FROM match_participants
     INNER JOIN matches ON matches.id = match_participants.match_id
     ${publicPreferenceJoin(publicOnly)}
     INNER JOIN games ON games.id = matches.game_id
     WHERE match_participants.user_id = $1
       AND matches.status_code = 'COMPLETED'
     GROUP BY games.id
     ORDER BY play_count DESC, MAX(matches.started_at) DESC,
              lower(games.name), games.id
     LIMIT 5`,
    [userId],
  );

  return result.rows.map((row) => ({
    gameId: row.game_id,
    name: row.name,
    coverMediaId: row.cover_media_id,
    playCount: row.play_count,
  }));
}

export async function findPersonalStatisticsByGame(
  userId: string,
  query: PersonalStatisticsGameTableQuery,
  publicOnly = false,
): Promise<PersonalStatisticsGameTableResponse> {
  const offset = (query.page - 1) * query.pageSize;
  const [countResult, gamesResult] = await Promise.all([
    databasePool.query<{ total_items: number }>(
      `SELECT COUNT(DISTINCT matches.game_id)::integer AS total_items
       FROM match_participants
       INNER JOIN matches ON matches.id = match_participants.match_id
       ${publicPreferenceJoin(publicOnly)}
       WHERE match_participants.user_id = $1
         AND matches.status_code = 'COMPLETED'`,
      [userId],
    ),
    databasePool.query<GameStatisticsRow>(
      `SELECT games.id AS game_id, games.name,
              CASE
                WHEN ${readableCoverCondition(publicOnly)}
                  THEN games.cover_media_id
                ELSE NULL
              END AS cover_media_id,
              COUNT(matches.id)::integer AS match_count,
              (COUNT(*) FILTER (
                WHERE match_participants.outcome_type_code = 'WIN'
              ))::integer AS win_count,
              (COUNT(*) FILTER (
                WHERE match_participants.outcome_type_code = 'LOSS'
              ))::integer AS loss_count,
              (COUNT(*) FILTER (
                WHERE match_participants.outcome_type_code = 'DRAW'
              ))::integer AS draw_count,
              (COUNT(*) FILTER (
                WHERE match_participants.outcome_type_code IN (
                  'WIN', 'LOSS', 'DRAW'
                )
              ))::integer AS matches_with_result_count,
              COALESCE(SUM(matches.duration_minutes), 0)::bigint
                AS total_minutes,
              (COUNT(*) FILTER (
                WHERE matches.duration_minutes IS NOT NULL
              ))::integer AS matches_with_duration_count
       FROM match_participants
       INNER JOIN matches ON matches.id = match_participants.match_id
       ${publicPreferenceJoin(publicOnly)}
       INNER JOIN games ON games.id = matches.game_id
       WHERE match_participants.user_id = $1
         AND matches.status_code = 'COMPLETED'
       GROUP BY games.id
       ORDER BY match_count DESC, MAX(matches.started_at) DESC,
                lower(games.name), games.id
       LIMIT $2 OFFSET $3`,
      [userId, query.pageSize, offset],
    ),
  ]);

  const games: PersonalStatisticsGameRow[] = gamesResult.rows.map((row) => ({
    gameId: row.game_id,
    name: row.name,
    coverMediaId: row.cover_media_id,
    matchCount: row.match_count,
    winCount: row.win_count,
    lossCount: row.loss_count,
    drawCount: row.draw_count,
    matchesWithResultCount: row.matches_with_result_count,
    winRate:
      row.matches_with_result_count === 0
        ? null
        : Math.round((row.win_count / row.matches_with_result_count) * 1_000) /
          10,
    totalMinutes: Number(row.total_minutes),
    matchesWithDurationCount: row.matches_with_duration_count,
  }));
  const totalItems = countResult.rows[0]?.total_items ?? 0;

  return {
    games,
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
      totalPages: Math.ceil(totalItems / query.pageSize),
    },
  };
}
