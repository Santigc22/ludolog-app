import type {
  FavoriteGameListResponse,
  GameSummary,
  MostPlayedFavorite,
  TopRatedFavorite,
} from "@ludoteca/contracts";

import { databasePool } from "../../infrastructure/database/index.js";

type FavoriteGameRow = Readonly<{
  id: string;
  name: string;
  description: string | null;
  publication_year: number | null;
  min_players: number;
  max_players: number;
  mechanics: string[];
  categories: string[];
  cover_media_id: string | null;
  min_duration_minutes: number | null;
  max_duration_minutes: number | null;
  min_age: number | null;
  max_age: number | null;
  complexity: string | null;
  classification_code: GameSummary["classification"];
  visibility_code: GameSummary["visibility"];
  moderation_status_code: GameSummary["moderationStatus"];
  is_owned_by_viewer: boolean;
  owned_copy_count: number;
  global_rating: string | null;
  global_rating_count: number;
  viewer_rating: string | null;
  created_at: Date;
  updated_at: Date;
}>;

type MostPlayedRow = FavoriteGameRow & Readonly<{ play_count: number }>;
type TopRatedRow = FavoriteGameRow & Readonly<{ play_count: number }>;

const visibleGameCondition = `(
  (
    games.visibility_code = 'PUBLIC'
    AND games.classification_code IN ('OFFICIAL', 'COMMUNITY')
    AND games.moderation_status_code = 'APPROVED'
  ) OR (
    games.visibility_code = 'PRIVATE'
    AND games.classification_code = 'PRIVATE'
    AND games.created_by_user_id = $1
    AND games.moderation_status_code <> 'ARCHIVED'
  )
) AND games.archived_at IS NULL`;

const gameColumns = `games.id, games.name, games.description,
  games.publication_year, games.min_players, games.max_players,
  games.cover_media_id, games.min_duration_minutes,
  games.max_duration_minutes, games.min_age, games.max_age,
  games.complexity, games.classification_code, games.visibility_code,
  games.moderation_status_code,
  COALESCE(games.created_by_user_id = $1, false) AS is_owned_by_viewer,
  COALESCE((
    SELECT COUNT(*)::integer
    FROM copies
    INNER JOIN collections
      ON collections.id = copies.current_collection_id
     AND collections.status_code = 'ACTIVE'
    INNER JOIN collection_members
      ON collection_members.collection_id = collections.id
     AND collection_members.user_id = $1
    WHERE copies.game_id = games.id
      AND copies.lifecycle_code = 'ACTIVE'
  ), 0) AS owned_copy_count,
  CASE WHEN games.visibility_code = 'PUBLIC' THEN (
    SELECT ROUND(AVG(user_game_ratings.rating), 1)
    FROM user_game_ratings
    WHERE user_game_ratings.game_id = games.id
  ) ELSE NULL END AS global_rating,
  CASE WHEN games.visibility_code = 'PUBLIC' THEN (
    SELECT COUNT(*)::integer
    FROM user_game_ratings
    WHERE user_game_ratings.game_id = games.id
  ) ELSE 0 END AS global_rating_count,
  (
    SELECT user_game_ratings.rating
    FROM user_game_ratings
    WHERE user_game_ratings.game_id = games.id
      AND user_game_ratings.user_id = $1
  ) AS viewer_rating,
  ARRAY(
    SELECT mechanics.name
    FROM game_mechanics
    INNER JOIN mechanics ON mechanics.id = game_mechanics.mechanic_id
    WHERE game_mechanics.game_id = games.id
    ORDER BY lower(mechanics.name), mechanics.id
  ) AS mechanics,
  ARRAY(
    SELECT categories.name
    FROM game_categories
    INNER JOIN categories ON categories.id = game_categories.category_id
    WHERE game_categories.game_id = games.id
    ORDER BY lower(categories.name), categories.id
  ) AS categories,
  games.created_at, games.updated_at`;

function mapGame(row: FavoriteGameRow): GameSummary {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    publicationYear: row.publication_year,
    minPlayers: row.min_players,
    maxPlayers: row.max_players,
    mechanics: row.mechanics,
    categories: row.categories,
    coverMediaId: row.cover_media_id,
    minDurationMinutes: row.min_duration_minutes,
    maxDurationMinutes: row.max_duration_minutes,
    minAge: row.min_age,
    maxAge: row.max_age,
    complexity: row.complexity === null ? null : Number(row.complexity),
    classification: row.classification_code,
    visibility: row.visibility_code,
    moderationStatus: row.moderation_status_code,
    isOwnedByViewer: row.is_owned_by_viewer,
    ownedCopyCount: row.owned_copy_count,
    globalRating: row.global_rating === null ? null : Number(row.global_rating),
    globalRatingCount: row.global_rating_count,
    viewerRating: row.viewer_rating === null ? null : Number(row.viewer_rating),
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function addFavorite(
  userId: string,
  gameId: string,
): Promise<boolean> {
  const result = await databasePool.query<{ found: boolean }>(
    `WITH visible_game AS (
       SELECT games.id
       FROM games
       WHERE games.id = $2 AND ${visibleGameCondition}
     ), inserted AS (
       INSERT INTO user_game_favorites (user_id, game_id)
       SELECT $1, visible_game.id FROM visible_game
       ON CONFLICT DO NOTHING
     )
     SELECT EXISTS (SELECT 1 FROM visible_game) AS found`,
    [userId, gameId],
  );
  return result.rows[0]?.found ?? false;
}

export async function removeFavorite(
  userId: string,
  gameId: string,
): Promise<void> {
  await databasePool.query(
    `DELETE FROM user_game_favorites WHERE user_id = $1 AND game_id = $2`,
    [userId, gameId],
  );
}

export async function findFavoriteGames(
  userId: string,
): Promise<FavoriteGameListResponse> {
  const result = await databasePool.query<FavoriteGameRow>(
    `SELECT ${gameColumns}
     FROM user_game_favorites
     INNER JOIN games ON games.id = user_game_favorites.game_id
     WHERE user_game_favorites.user_id = $1
       AND ${visibleGameCondition}
     ORDER BY user_game_favorites.created_at DESC, games.id DESC`,
    [userId],
  );
  return { games: result.rows.map(mapGame) };
}

export async function findMostPlayedFavorites(
  userId: string,
  libraryOnly: boolean,
): Promise<MostPlayedFavorite[]> {
  const result = await databasePool.query<MostPlayedRow>(
    `SELECT ${gameColumns}, COUNT(matches.id)::integer AS play_count
     FROM matches
     INNER JOIN games ON games.id = matches.game_id
     WHERE (
       matches.created_by_user_id = $1 OR EXISTS (
         SELECT 1 FROM match_participant_invitations
         WHERE match_participant_invitations.match_id = matches.id
           AND match_participant_invitations.invited_user_id = $1
           AND match_participant_invitations.status_code = 'ACCEPTED'
       )
     )
       AND matches.status_code = 'COMPLETED'
       AND ${visibleGameCondition}
       AND (
         $2::boolean = false OR EXISTS (
           SELECT 1
           FROM copies AS library_copies
           INNER JOIN collections AS library_collections
             ON library_collections.id = library_copies.current_collection_id
            AND library_collections.status_code = 'ACTIVE'
           INNER JOIN collection_members AS library_members
             ON library_members.collection_id = library_collections.id
            AND library_members.user_id = $1
           WHERE library_copies.game_id = games.id
             AND library_copies.lifecycle_code = 'ACTIVE'
         )
       )
     GROUP BY games.id
     ORDER BY play_count DESC, lower(games.name), games.id
     LIMIT 10`,
    [userId, libraryOnly],
  );
  return result.rows.map((row) => ({
    game: mapGame(row),
    playCount: row.play_count,
  }));
}

export async function findTopRatedFavorites(
  userId: string,
  libraryOnly: boolean,
): Promise<TopRatedFavorite[]> {
  const result = await databasePool.query<TopRatedRow>(
    `SELECT ${gameColumns}, (
       SELECT COUNT(*)::integer
       FROM matches AS rating_matches
       WHERE (
         rating_matches.created_by_user_id = $1 OR EXISTS (
           SELECT 1 FROM match_participant_invitations
           WHERE match_participant_invitations.match_id = rating_matches.id
             AND match_participant_invitations.invited_user_id = $1
             AND match_participant_invitations.status_code = 'ACCEPTED'
         )
       )
         AND rating_matches.game_id = games.id
         AND rating_matches.status_code = 'COMPLETED'
     ) AS play_count
     FROM user_game_ratings
     INNER JOIN games ON games.id = user_game_ratings.game_id
     WHERE user_game_ratings.user_id = $1
       AND ${visibleGameCondition}
       AND (
         $2::boolean = false OR EXISTS (
           SELECT 1
           FROM copies AS library_copies
           INNER JOIN collections AS library_collections
             ON library_collections.id = library_copies.current_collection_id
            AND library_collections.status_code = 'ACTIVE'
           INNER JOIN collection_members AS library_members
             ON library_members.collection_id = library_collections.id
            AND library_members.user_id = $1
           WHERE library_copies.game_id = games.id
             AND library_copies.lifecycle_code = 'ACTIVE'
         )
       )
     ORDER BY user_game_ratings.rating DESC, play_count DESC,
              lower(games.name), games.id
     LIMIT 10`,
    [userId, libraryOnly],
  );
  return result.rows.map((row) => ({
    game: mapGame(row),
    playCount: row.play_count,
  }));
}
