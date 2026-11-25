import type {
  GameSummary,
  WishlistGameListResponse,
} from "@ludoteca/contracts";

import { databasePool } from "../../infrastructure/database/index.js";

type WishlistGameRow = Readonly<{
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

export type AddWishlistResult =
  | Readonly<{ kind: "success" }>
  | Readonly<{ kind: "game_not_found" }>
  | Readonly<{ kind: "game_already_owned" }>;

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

const ownedGameCondition = `EXISTS (
  SELECT 1
  FROM copies
  INNER JOIN collections
    ON collections.id = copies.current_collection_id
   AND collections.status_code = 'ACTIVE'
  INNER JOIN collection_members
    ON collection_members.collection_id = collections.id
   AND collection_members.user_id = $1
  WHERE copies.game_id = games.id
    AND copies.lifecycle_code = 'ACTIVE'
)`;

const gameColumns = `games.id, games.name, games.description,
  games.publication_year, games.min_players, games.max_players,
  games.cover_media_id, games.min_duration_minutes,
  games.max_duration_minutes, games.min_age, games.max_age,
  games.complexity, games.classification_code, games.visibility_code,
  games.moderation_status_code,
  COALESCE(games.created_by_user_id = $1, false) AS is_owned_by_viewer,
  0::integer AS owned_copy_count,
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

function mapGame(row: WishlistGameRow): GameSummary {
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

export async function addWishlistGame(
  userId: string,
  gameId: string,
): Promise<AddWishlistResult> {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext($1::text), hashtext($2::text))",
      [userId, gameId],
    );
    const game = await client.query<{ visible: boolean; owned: boolean }>(
      `SELECT ${visibleGameCondition} AS visible, ${ownedGameCondition} AS owned
       FROM games
       WHERE games.id = $2`,
      [userId, gameId],
    );
    const state = game.rows[0];
    if (state?.visible !== true) {
      await client.query("ROLLBACK");
      return { kind: "game_not_found" };
    }
    if (state.owned) {
      await client.query("ROLLBACK");
      return { kind: "game_already_owned" };
    }
    await client.query(
      `INSERT INTO user_game_wishlist (user_id, game_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [userId, gameId],
    );
    await client.query("COMMIT");
    return { kind: "success" };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function removeWishlistGame(userId: string, gameId: string) {
  await databasePool.query(
    `DELETE FROM user_game_wishlist WHERE user_id = $1 AND game_id = $2`,
    [userId, gameId],
  );
}

export async function findWishlistGames(
  userId: string,
): Promise<WishlistGameListResponse> {
  const result = await databasePool.query<WishlistGameRow>(
    `SELECT ${gameColumns}
     FROM user_game_wishlist
     INNER JOIN games ON games.id = user_game_wishlist.game_id
     WHERE user_game_wishlist.user_id = $1
       AND ${visibleGameCondition}
       AND NOT ${ownedGameCondition}
     ORDER BY user_game_wishlist.created_at DESC, games.id DESC`,
    [userId],
  );
  return { games: result.rows.map(mapGame) };
}
