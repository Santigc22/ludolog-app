import type {
  Achievement,
  AchievementCatalogResponse,
  AchievementCategory,
  AchievementMetric,
} from "@ludoteca/contracts";
import type { PoolClient } from "pg";

import { databasePool } from "../../infrastructure/database/index.js";

type AchievementMetrics = Record<AchievementMetric, number>;

type MetricRow = Readonly<{
  owned_distinct_games: number;
  completed_matches: number;
  wins: number;
  accepted_friends: number;
}>;

type AchievementRow = Readonly<{
  code: string;
  category_code: AchievementCategory;
  metric_code: AchievementMetric;
  name: string;
  description: string;
  badge_key: string;
  threshold: number;
  progress_at_unlock: number | null;
  unlocked_at: Date | null;
}>;

async function findMetrics(
  client: PoolClient,
  userId: string,
): Promise<AchievementMetrics> {
  const result = await client.query<MetricRow>(
    `SELECT
       (
         SELECT COUNT(DISTINCT copies.game_id)::integer
         FROM copies
         INNER JOIN collections
           ON collections.id = copies.current_collection_id
         INNER JOIN collection_members
           ON collection_members.collection_id = collections.id
         WHERE collection_members.user_id = $1
           AND collection_members.role_code = 'OWNER'
           AND collections.status_code = 'ACTIVE'
           AND copies.lifecycle_code = 'ACTIVE'
       ) AS owned_distinct_games,
       (
         SELECT COUNT(*)::integer
         FROM match_participants
         INNER JOIN matches ON matches.id = match_participants.match_id
         WHERE match_participants.user_id = $1
           AND matches.status_code = 'COMPLETED'
       ) AS completed_matches,
       (
         SELECT COUNT(*)::integer
         FROM match_participants
         INNER JOIN matches ON matches.id = match_participants.match_id
         WHERE match_participants.user_id = $1
           AND matches.status_code = 'COMPLETED'
           AND match_participants.outcome_type_code = 'WIN'
       ) AS wins,
       (
         SELECT COUNT(*)::integer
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
           AND friends.status_code = 'ACTIVE'
       ) AS accepted_friends`,
    [userId],
  );
  const row = result.rows[0]!;
  return {
    OWNED_DISTINCT_GAMES: row.owned_distinct_games,
    COMPLETED_MATCHES: row.completed_matches,
    WINS: row.wins,
    ACCEPTED_FRIENDS: row.accepted_friends,
  };
}

async function persistNewUnlocks(
  client: PoolClient,
  userId: string,
  metrics: AchievementMetrics,
): Promise<number> {
  const result = await client.query(
    `INSERT INTO user_achievements (
       user_id, achievement_code, progress_at_unlock
     )
     SELECT $1, achievement_definitions.code,
            CASE achievement_definitions.metric_code
              WHEN 'OWNED_DISTINCT_GAMES' THEN $2::integer
              WHEN 'COMPLETED_MATCHES' THEN $3::integer
              WHEN 'WINS' THEN $4::integer
              WHEN 'ACCEPTED_FRIENDS' THEN $5::integer
            END
     FROM achievement_definitions
     WHERE achievement_definitions.is_active = true
       AND achievement_definitions.threshold <=
         CASE achievement_definitions.metric_code
           WHEN 'OWNED_DISTINCT_GAMES' THEN $2::integer
           WHEN 'COMPLETED_MATCHES' THEN $3::integer
           WHEN 'WINS' THEN $4::integer
           WHEN 'ACCEPTED_FRIENDS' THEN $5::integer
         END
     ON CONFLICT (user_id, achievement_code) DO NOTHING
     RETURNING achievement_code`,
    [
      userId,
      metrics.OWNED_DISTINCT_GAMES,
      metrics.COMPLETED_MATCHES,
      metrics.WINS,
      metrics.ACCEPTED_FRIENDS,
    ],
  );
  return result.rowCount ?? 0;
}

async function findDefinitions(
  client: PoolClient,
  userId: string,
): Promise<AchievementRow[]> {
  const result = await client.query<AchievementRow>(
    `SELECT achievement_definitions.code,
            achievement_definitions.category_code,
            achievement_definitions.metric_code,
            achievement_definitions.name,
            achievement_definitions.description,
            achievement_definitions.badge_key,
            achievement_definitions.threshold,
            user_achievements.progress_at_unlock,
            user_achievements.unlocked_at
     FROM achievement_definitions
     LEFT JOIN user_achievements
       ON user_achievements.achievement_code = achievement_definitions.code
      AND user_achievements.user_id = $1
     WHERE achievement_definitions.is_active = true
     ORDER BY CASE achievement_definitions.category_code
                WHEN 'COLLECTION' THEN 1
                WHEN 'MATCHES' THEN 2
                WHEN 'VICTORIES' THEN 3
                WHEN 'SOCIAL' THEN 4
              END,
              achievement_definitions.sort_order,
              achievement_definitions.code`,
    [userId],
  );
  return result.rows;
}

function mapAchievement(
  row: AchievementRow,
  metrics: AchievementMetrics,
): Achievement {
  const progress = Math.max(
    metrics[row.metric_code],
    row.progress_at_unlock ?? 0,
  );
  return {
    code: row.code,
    category: row.category_code,
    metric: row.metric_code,
    name: row.name,
    description: row.description,
    badgeKey: row.badge_key,
    threshold: row.threshold,
    progress,
    progressPercentage: Math.min(
      100,
      Math.floor((progress / row.threshold) * 100),
    ),
    unlocked: row.unlocked_at !== null,
    unlockedAt: row.unlocked_at?.toISOString() ?? null,
  };
}

export async function evaluateAndFindAchievements(
  userId: string,
  acknowledgeDisplayed = false,
): Promise<AchievementCatalogResponse> {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const metrics = await findMetrics(client, userId);
    await persistNewUnlocks(client, userId, metrics);
    const rows = await findDefinitions(client, userId);
    const achievements = rows.map((row) => mapAchievement(row, metrics));
    if (acknowledgeDisplayed) {
      const displayedUnlockCodes = rows
        .filter(({ unlocked_at }) => unlocked_at !== null)
        .map(({ code }) => code);
      if (displayedUnlockCodes.length > 0) {
        await client.query(
          `UPDATE user_achievements
           SET seen_at = clock_timestamp()
           WHERE user_id = $1
             AND achievement_code = ANY($2::varchar[])
             AND seen_at IS NULL`,
          [userId, displayedUnlockCodes],
        );
      }
    }
    await client.query("COMMIT");

    const unlockedCount = achievements.filter(
      (achievement) => achievement.unlocked,
    ).length;
    return {
      achievements,
      summary: {
        totalCount: achievements.length,
        unlockedCount,
        progressPercentage:
          achievements.length === 0
            ? 0
            : Math.floor((unlockedCount / achievements.length) * 100),
      },
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function evaluateAchievementUnlocksForUser(
  userId: string,
): Promise<number> {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const metrics = await findMetrics(client, userId);
    const unlockedCount = await persistNewUnlocks(client, userId, metrics);
    await client.query("COMMIT");
    return unlockedCount;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function findAchievementAttention(
  userId: string,
): Promise<number> {
  const result = await databasePool.query<{ unseen_count: number }>(
    `SELECT COUNT(*)::integer AS unseen_count
     FROM user_achievements
     WHERE user_id = $1 AND seen_at IS NULL`,
    [userId],
  );
  return result.rows[0]?.unseen_count ?? 0;
}

export async function markAchievementsSeen(userId: string): Promise<void> {
  await databasePool.query(
    `UPDATE user_achievements
     SET seen_at = clock_timestamp()
     WHERE user_id = $1 AND seen_at IS NULL`,
    [userId],
  );
}

export async function findCollectionAchievementUserIds(
  collectionId: string,
): Promise<string[]> {
  const result = await databasePool.query<{ user_id: string }>(
    `SELECT collection_members.user_id
     FROM collection_members
     INNER JOIN users ON users.id = collection_members.user_id
     WHERE collection_members.collection_id = $1
       AND collection_members.role_code = 'OWNER'
       AND users.status_code = 'ACTIVE'`,
    [collectionId],
  );
  return result.rows.map(({ user_id }) => user_id);
}

export async function findMatchAchievementUserIds(
  matchId: string,
): Promise<string[]> {
  const result = await databasePool.query<{ user_id: string }>(
    `SELECT DISTINCT match_participants.user_id
     FROM match_participants
     INNER JOIN users ON users.id = match_participants.user_id
     WHERE match_participants.match_id = $1
       AND match_participants.user_id IS NOT NULL
       AND users.status_code = 'ACTIVE'`,
    [matchId],
  );
  return result.rows.map(({ user_id }) => user_id);
}

export async function findFriendshipAchievementUserIds(
  relationshipId: string,
): Promise<string[]> {
  const result = await databasePool.query<{
    requester_user_id: string;
    addressee_user_id: string;
  }>(
    `SELECT requester_user_id, addressee_user_id
     FROM friendships
     WHERE id = $1 AND status_code = 'ACCEPTED'`,
    [relationshipId],
  );
  const relationship = result.rows[0];
  return relationship
    ? [relationship.requester_user_id, relationship.addressee_user_id]
    : [];
}
