import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer, type Server } from "node:http";

import {
  AchievementAttentionResponseSchema,
  AchievementCatalogResponseSchema,
  AchievementsSeenResponseSchema,
  RegisterResponseSchema,
} from "@ludoteca/contracts";
import { afterAll, beforeAll, expect, test } from "vitest";

import { app } from "../src/app.js";
import { apiConfig } from "../src/config/environment.js";
import {
  closeDatabase,
  databasePool,
} from "../src/infrastructure/database/index.js";

type TestUser = Readonly<{ id: string; cookie: string; csrf: string }>;

let server: Server;
let baseUrl: string;
let player: TestUser;
let friend: TestUser;
let pendingFriend: TestUser;
let suspendedFriend: TestUser;
let collectionId: string;
let archivedCollectionId: string;
let gameIds: string[] = [];
const matchIds: string[] = [];
const suffix = randomUUID().slice(0, 8);

async function register(label: string): Promise<TestUser> {
  const response = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: "POST",
    headers: {
      origin: apiConfig.webOrigin,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      email: `achievements-${label}-${suffix}@example.com`,
      username: `achievement_${label}_${suffix}`,
      password: "a sufficiently long achievements testing password",
    }),
  });
  const body = RegisterResponseSchema.parse(await response.json());
  return {
    id: body.user.id,
    cookie: (response.headers.get("set-cookie") ?? "").split(";", 1)[0]!,
    csrf: body.csrfToken,
  };
}

async function addMatch(input: {
  participantId: string;
  status: "COMPLETED" | "INCOMPLETE";
  outcome: "WIN" | "LOSS";
}) {
  const result = await databasePool.query<{ id: string }>(
    `INSERT INTO matches (
       game_id, created_by_user_id, status_code, started_at
     ) VALUES ($1, $2, $3, clock_timestamp())
     RETURNING id`,
    [gameIds[0], player.id, input.status],
  );
  const matchId = result.rows[0]!.id;
  matchIds.push(matchId);
  await databasePool.query(
    `INSERT INTO match_participants (
       match_id, user_id, display_name_snapshot, seat_order,
       outcome_type_code
     ) VALUES ($1, $2, 'Achievement player', 1, $3)`,
    [matchId, input.participantId, input.outcome],
  );
}

beforeAll(async () => {
  server = createServer(app);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error();
  baseUrl = `http://127.0.0.1:${address.port}`;

  player = await register("player");
  friend = await register("friend");
  pendingFriend = await register("pending-friend");
  suspendedFriend = await register("suspended-friend");

  await databasePool.query(
    `INSERT INTO friendships (
       requester_user_id, addressee_user_id, status_code, accepted_at
     ) VALUES
       ($1, $2, 'ACCEPTED', clock_timestamp()),
       ($1, $3, 'PENDING', NULL),
       ($1, $4, 'ACCEPTED', clock_timestamp())`,
    [player.id, friend.id, pendingFriend.id, suspendedFriend.id],
  );
  await databasePool.query(
    "UPDATE users SET status_code = 'SUSPENDED' WHERE id = $1",
    [suspendedFriend.id],
  );

  const games = await databasePool.query<{ id: string }>(
    `INSERT INTO games (
       name, min_players, max_players, classification_code,
       visibility_code, moderation_status_code, created_by_user_id
     ) VALUES
       ($1, 1, 4, 'OFFICIAL', 'PUBLIC', 'APPROVED', $5),
       ($2, 2, 6, 'OFFICIAL', 'PUBLIC', 'APPROVED', $5),
       ($3, 1, 5, 'OFFICIAL', 'PUBLIC', 'APPROVED', $5),
       ($4, 2, 8, 'OFFICIAL', 'PUBLIC', 'APPROVED', $5)
     RETURNING id`,
    [
      `Achievement one ${suffix}`,
      `Achievement two ${suffix}`,
      `Achievement archived ${suffix}`,
      `Achievement exited ${suffix}`,
      player.id,
    ],
  );
  gameIds = games.rows.map(({ id }) => id);

  const collections = await databasePool.query<{ id: string }>(
    `INSERT INTO collections (
       type_code, status_code, name, visibility_code, created_by_user_id,
       archived_at
     ) VALUES
       ('PERSONAL', 'ACTIVE', $1, 'PRIVATE', $3, NULL),
       ('PERSONAL', 'ARCHIVED', $2, 'PRIVATE', $3, clock_timestamp())
     RETURNING id`,
    [
      `Achievement collection ${suffix}`,
      `Achievement archived collection ${suffix}`,
      player.id,
    ],
  );
  collectionId = collections.rows[0]!.id;
  archivedCollectionId = collections.rows[1]!.id;
  await databasePool.query(
    `INSERT INTO collection_members (collection_id, user_id, role_code)
     VALUES
       ($1, $3, 'OWNER'),
       ($2, $3, 'OWNER'),
       ($1, $4, 'MANAGER')`,
    [collectionId, archivedCollectionId, player.id, friend.id],
  );
  await databasePool.query(
    `INSERT INTO copies (
       game_id, current_collection_id, lifecycle_code, condition_code,
       created_by_user_id, exit_reason_code, exited_at
     ) VALUES
       ($1, $5, 'ACTIVE', 'GOOD', $6, NULL, NULL),
       ($2, $5, 'ACTIVE', 'GOOD', $6, NULL, NULL),
       ($1, $5, 'ACTIVE', 'GOOD', $6, NULL, NULL),
       ($3, $7, 'ACTIVE', 'GOOD', $6, NULL, NULL),
       ($4, NULL, 'EXITED', 'GOOD', $6, 'OTHER', clock_timestamp())`,
    [
      gameIds[0],
      gameIds[1],
      gameIds[2],
      gameIds[3],
      collectionId,
      player.id,
      archivedCollectionId,
    ],
  );

  await addMatch({
    participantId: player.id,
    status: "COMPLETED",
    outcome: "WIN",
  });
  await addMatch({
    participantId: player.id,
    status: "COMPLETED",
    outcome: "LOSS",
  });
  await addMatch({
    participantId: player.id,
    status: "INCOMPLETE",
    outcome: "WIN",
  });
  await addMatch({
    participantId: friend.id,
    status: "COMPLETED",
    outcome: "WIN",
  });
});

afterAll(async () => {
  await databasePool.query("DELETE FROM matches WHERE id = ANY($1::uuid[])", [
    matchIds,
  ]);
  await databasePool.query(
    "DELETE FROM copies WHERE game_id = ANY($1::uuid[])",
    [gameIds],
  );
  await databasePool.query(
    "DELETE FROM collections WHERE id = ANY($1::uuid[])",
    [[collectionId, archivedCollectionId]],
  );
  await databasePool.query("DELETE FROM games WHERE id = ANY($1::uuid[])", [
    gameIds,
  ]);
  await databasePool.query(
    "DELETE FROM friendships WHERE $1 IN (requester_user_id, addressee_user_id)",
    [player.id],
  );
  await databasePool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [
    [player.id, friend.id, pendingFriend.id, suspendedFriend.id],
  ]);
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  await closeDatabase();
});

test("requires authentication to evaluate achievements", async () => {
  const response = await fetch(`${baseUrl}/api/v1/achievements`, {
    headers: { origin: apiConfig.webOrigin },
  });
  expect(response.status).toBe(401);

  const attention = await fetch(`${baseUrl}/api/v1/achievements/attention`, {
    headers: { origin: apiConfig.webOrigin },
  });
  expect(attention.status).toBe(401);
});

test("rejects conflicting active tiers and seen dates before unlock", async () => {
  await expect(
    databasePool.query(
      `INSERT INTO achievement_definitions (
         code, category_code, metric_code, name, description,
         badge_key, threshold, sort_order
       ) VALUES (
         'TEST_DUPLICATE_TIER', 'COLLECTION', 'OWNED_DISTINCT_GAMES',
         'Duplicate tier test', 'Must be rejected.',
         'test-duplicate-tier', 2, 1
       )`,
    ),
  ).rejects.toMatchObject({ code: "23505" });

  await expect(
    databasePool.query(
      `INSERT INTO user_achievements (
         user_id, achievement_code, progress_at_unlock,
         unlocked_at, seen_at
       ) VALUES (
         $1, 'COLLECTION_FIRST_PIECE', 1,
         '2026-11-29T12:00:00.000Z', '2026-11-29T11:59:59.000Z'
       )`,
      [player.id],
    ),
  ).rejects.toMatchObject({ code: "23514" });
});

test("evaluates all metrics retroactively and preserves unlocked progress", async () => {
  const attentionResponses = await Promise.all(
    Array.from({ length: 5 }, () =>
      fetch(`${baseUrl}/api/v1/achievements/attention`, {
        headers: { origin: apiConfig.webOrigin, cookie: player.cookie },
      }),
    ),
  );
  for (const attentionResponse of attentionResponses) {
    expect(attentionResponse.status).toBe(200);
    expect(
      AchievementAttentionResponseSchema.parse(await attentionResponse.json()),
    ).toEqual({ unseenCount: 4 });
  }
  const persistedUnlocks = await databasePool.query<{ count: number }>(
    `SELECT COUNT(*)::integer AS count
     FROM user_achievements
     WHERE user_id = $1`,
    [player.id],
  );
  expect(persistedUnlocks.rows[0]?.count).toBe(4);

  const response = await fetch(`${baseUrl}/api/v1/achievements`, {
    headers: { origin: apiConfig.webOrigin, cookie: player.cookie },
  });
  expect(response.status).toBe(200);
  const first = AchievementCatalogResponseSchema.parse(await response.json());

  const attentionAfterViewing = await fetch(
    `${baseUrl}/api/v1/achievements/attention`,
    { headers: { origin: apiConfig.webOrigin, cookie: player.cookie } },
  );
  expect(
    AchievementAttentionResponseSchema.parse(
      await attentionAfterViewing.json(),
    ),
  ).toEqual({ unseenCount: 0 });

  expect(first.summary).toEqual({
    totalCount: 27,
    unlockedCount: 4,
    progressPercentage: 14,
  });
  expect(
    first.achievements.find(({ code }) => code === "COLLECTION_FIRST_PIECE"),
  ).toMatchObject({ progress: 2, unlocked: true, progressPercentage: 100 });
  expect(
    first.achievements.find(
      ({ code }) => code === "COLLECTION_GREAT_BEGINNING",
    ),
  ).toMatchObject({ progress: 2, unlocked: false, progressPercentage: 20 });
  expect(
    first.achievements.find(
      ({ code }) => code === "MATCHES_LET_THE_GAME_BEGIN",
    ),
  ).toMatchObject({ progress: 2, unlocked: true });
  expect(
    first.achievements.find(({ code }) => code === "VICTORIES_FIRST_VICTORY"),
  ).toMatchObject({ progress: 1, unlocked: true });
  expect(
    first.achievements.find(({ code }) => code === "SOCIAL_SHARED_TABLE"),
  ).toMatchObject({ progress: 1, unlocked: true });

  const managerResponse = await fetch(`${baseUrl}/api/v1/achievements`, {
    headers: { origin: apiConfig.webOrigin, cookie: friend.cookie },
  });
  const managerAchievements = AchievementCatalogResponseSchema.parse(
    await managerResponse.json(),
  );
  expect(
    managerAchievements.achievements.find(
      ({ code }) => code === "COLLECTION_FIRST_PIECE",
    ),
  ).toMatchObject({ progress: 0, unlocked: false });

  const unlockedInitially = new Map(
    first.achievements
      .filter(({ unlocked }) => unlocked)
      .map(({ code, unlockedAt }) => [code, unlockedAt]),
  );
  expect([...unlockedInitially.values()].every(Boolean)).toBe(true);

  const rejectedSeenResponse = await fetch(
    `${baseUrl}/api/v1/achievements/mark-seen`,
    {
      method: "POST",
      headers: {
        origin: apiConfig.webOrigin,
        cookie: player.cookie,
        "x-csrf-token": "invalid-token",
      },
    },
  );
  expect(rejectedSeenResponse.status).toBe(403);

  const seenResponse = await fetch(`${baseUrl}/api/v1/achievements/mark-seen`, {
    method: "POST",
    headers: {
      origin: apiConfig.webOrigin,
      cookie: player.cookie,
      "x-csrf-token": player.csrf,
    },
  });
  expect(seenResponse.status).toBe(200);
  expect(
    AchievementsSeenResponseSchema.parse(await seenResponse.json()),
  ).toEqual({ markedSeen: true });

  const clearedAttention = await fetch(
    `${baseUrl}/api/v1/achievements/attention`,
    { headers: { origin: apiConfig.webOrigin, cookie: player.cookie } },
  );
  expect(
    AchievementAttentionResponseSchema.parse(await clearedAttention.json()),
  ).toEqual({ unseenCount: 0 });

  await databasePool.query("DELETE FROM matches WHERE id = ANY($1::uuid[])", [
    matchIds,
  ]);
  await databasePool.query(
    "DELETE FROM copies WHERE game_id = ANY($1::uuid[])",
    [gameIds],
  );
  await databasePool.query(
    "DELETE FROM friendships WHERE $1 IN (requester_user_id, addressee_user_id)",
    [player.id],
  );

  const secondResponse = await fetch(`${baseUrl}/api/v1/achievements`, {
    headers: { origin: apiConfig.webOrigin, cookie: player.cookie },
  });
  const second = AchievementCatalogResponseSchema.parse(
    await secondResponse.json(),
  );
  expect(second.summary.unlockedCount).toBe(4);
  for (const achievement of second.achievements.filter(
    ({ unlocked }) => unlocked,
  )) {
    expect(achievement.unlockedAt).toBe(
      unlockedInitially.get(achievement.code),
    );
  }
  expect(
    second.achievements.find(({ code }) => code === "COLLECTION_FIRST_PIECE"),
  ).toMatchObject({ progress: 2, unlocked: true });
  expect(
    second.achievements.find(
      ({ code }) => code === "MATCHES_LET_THE_GAME_BEGIN",
    ),
  ).toMatchObject({ progress: 2, unlocked: true });
});
