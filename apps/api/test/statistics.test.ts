import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer, type Server } from "node:http";

import {
  PersonalStatisticsActivityResponseSchema,
  PersonalStatisticsGameTableResponseSchema,
  PersonalStatisticsMostPlayedResponseSchema,
  PersonalStatisticsSummaryResponseSchema,
  RegisterResponseSchema,
} from "@ludoteca/contracts";
import { afterAll, beforeAll, expect, test } from "vitest";

import { app } from "../src/app.js";
import { apiConfig } from "../src/config/environment.js";
import {
  closeDatabase,
  databasePool,
} from "../src/infrastructure/database/index.js";

type TestUser = Readonly<{ id: string; cookie: string }>;

let server: Server;
let baseUrl: string;
let player: TestUser;
let friend: TestUser;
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
      email: `statistics-${label}-${suffix}@example.com`,
      username: `stats_${label}_${suffix}`,
      password: "a sufficiently long statistics testing password",
    }),
  });
  const body = RegisterResponseSchema.parse(await response.json());
  return {
    id: body.user.id,
    cookie: (response.headers.get("set-cookie") ?? "").split(";", 1)[0]!,
  };
}

async function addMatch(input: {
  gameId: string;
  creatorId: string;
  participantId: string;
  status: "COMPLETED" | "INCOMPLETE";
  outcome: "WIN" | "LOSS" | "DRAW" | "NO_RESULT";
  duration: number | null;
}) {
  const match = await databasePool.query<{ id: string }>(
    `INSERT INTO matches (
       game_id, created_by_user_id, status_code, started_at,
       duration_minutes
     ) VALUES ($1, $2, $3, clock_timestamp(), $4)
     RETURNING id`,
    [input.gameId, input.creatorId, input.status, input.duration],
  );
  const matchId = match.rows[0]!.id;
  matchIds.push(matchId);
  await databasePool.query(
    `INSERT INTO match_participants (
       match_id, user_id, display_name_snapshot, seat_order,
       outcome_type_code
     ) VALUES ($1, $2, 'Jugador de estadísticas', 1, $3)`,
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
  await databasePool.query(
    `INSERT INTO friendships (
       requester_user_id, addressee_user_id, status_code, accepted_at
     ) VALUES ($1, $2, 'ACCEPTED', clock_timestamp())`,
    [player.id, friend.id],
  );
  const games = await databasePool.query<{ id: string }>(
    `INSERT INTO games (
       name, min_players, max_players, classification_code,
       visibility_code, moderation_status_code, created_by_user_id
     ) VALUES
       ($1, 1, 4, 'OFFICIAL', 'PUBLIC', 'APPROVED', $3),
       ($2, 2, 5, 'OFFICIAL', 'PUBLIC', 'APPROVED', $3)
     RETURNING id`,
    [`Statistics one ${suffix}`, `Statistics two ${suffix}`, player.id],
  );
  gameIds = games.rows.map(({ id }) => id);

  await addMatch({
    gameId: gameIds[0]!,
    creatorId: player.id,
    participantId: player.id,
    status: "COMPLETED",
    outcome: "WIN",
    duration: 60,
  });
  await addMatch({
    gameId: gameIds[1]!,
    creatorId: friend.id,
    participantId: player.id,
    status: "COMPLETED",
    outcome: "LOSS",
    duration: null,
  });
  await addMatch({
    gameId: gameIds[0]!,
    creatorId: player.id,
    participantId: player.id,
    status: "COMPLETED",
    outcome: "NO_RESULT",
    duration: 30,
  });
  await addMatch({
    gameId: gameIds[0]!,
    creatorId: player.id,
    participantId: player.id,
    status: "INCOMPLETE",
    outcome: "WIN",
    duration: 20,
  });
  await addMatch({
    gameId: gameIds[1]!,
    creatorId: player.id,
    participantId: friend.id,
    status: "COMPLETED",
    outcome: "WIN",
    duration: 10,
  });
});

afterAll(async () => {
  await databasePool.query("DELETE FROM matches WHERE id = ANY($1::uuid[])", [
    matchIds,
  ]);
  await databasePool.query("DELETE FROM games WHERE id = ANY($1::uuid[])", [
    gameIds,
  ]);
  await databasePool.query(
    "DELETE FROM friendships WHERE $1 IN (requester_user_id, addressee_user_id)",
    [player.id],
  );
  await databasePool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [
    [player.id, friend.id],
  ]);
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  await closeDatabase();
});

test("requires authentication for the personal statistics summary", async () => {
  const response = await fetch(`${baseUrl}/api/v1/statistics/summary`, {
    headers: { origin: apiConfig.webOrigin },
  });
  expect(response.status).toBe(401);

  const activityResponse = await fetch(
    `${baseUrl}/api/v1/statistics/activity`,
    { headers: { origin: apiConfig.webOrigin } },
  );
  expect(activityResponse.status).toBe(401);

  const rankingResponse = await fetch(
    `${baseUrl}/api/v1/statistics/most-played`,
    { headers: { origin: apiConfig.webOrigin } },
  );
  expect(rankingResponse.status).toBe(401);

  const gameTableResponse = await fetch(`${baseUrl}/api/v1/statistics/games`, {
    headers: { origin: apiConfig.webOrigin },
  });
  expect(gameTableResponse.status).toBe(401);
});

test("returns twelve calendar months and aggregates the current month", async () => {
  const response = await fetch(`${baseUrl}/api/v1/statistics/activity`, {
    headers: { origin: apiConfig.webOrigin, cookie: player.cookie },
  });
  expect(response.status).toBe(200);
  const body = PersonalStatisticsActivityResponseSchema.parse(
    await response.json(),
  );
  expect(body.months).toHaveLength(12);
  expect(body.months.at(-1)).toEqual({
    month: new Date().toISOString().slice(0, 7),
    matchCount: 3,
    uniqueGameCount: 2,
    totalMinutes: 90,
    matchesWithDurationCount: 2,
  });
});

test("ranks the five most played games using participant history", async () => {
  const response = await fetch(`${baseUrl}/api/v1/statistics/most-played`, {
    headers: { origin: apiConfig.webOrigin, cookie: player.cookie },
  });
  expect(response.status).toBe(200);
  const body = PersonalStatisticsMostPlayedResponseSchema.parse(
    await response.json(),
  );
  expect(body.games).toEqual([
    {
      gameId: gameIds[0],
      name: `Statistics one ${suffix}`,
      coverMediaId: null,
      playCount: 2,
    },
    {
      gameId: gameIds[1],
      name: `Statistics two ${suffix}`,
      coverMediaId: null,
      playCount: 1,
    },
  ]);
});

test("paginates outcome and time statistics for every played game", async () => {
  const firstResponse = await fetch(
    `${baseUrl}/api/v1/statistics/games?page=1&pageSize=1`,
    { headers: { origin: apiConfig.webOrigin, cookie: player.cookie } },
  );
  expect(firstResponse.status).toBe(200);
  const first = PersonalStatisticsGameTableResponseSchema.parse(
    await firstResponse.json(),
  );
  expect(first.pagination).toEqual({
    page: 1,
    pageSize: 1,
    totalItems: 2,
    totalPages: 2,
  });
  expect(first.games).toEqual([
    {
      gameId: gameIds[0],
      name: `Statistics one ${suffix}`,
      coverMediaId: null,
      matchCount: 2,
      winCount: 1,
      lossCount: 0,
      drawCount: 0,
      matchesWithResultCount: 1,
      winRate: 100,
      totalMinutes: 90,
      matchesWithDurationCount: 2,
    },
  ]);

  const secondResponse = await fetch(
    `${baseUrl}/api/v1/statistics/games?page=2&pageSize=1`,
    { headers: { origin: apiConfig.webOrigin, cookie: player.cookie } },
  );
  const second = PersonalStatisticsGameTableResponseSchema.parse(
    await secondResponse.json(),
  );
  expect(second.games[0]).toMatchObject({
    gameId: gameIds[1],
    matchCount: 1,
    winCount: 0,
    lossCount: 1,
    drawCount: 0,
    winRate: 0,
    totalMinutes: 0,
    matchesWithDurationCount: 0,
  });
});

test("counts only completed matches where the user is a participant", async () => {
  const response = await fetch(`${baseUrl}/api/v1/statistics/summary`, {
    headers: { origin: apiConfig.webOrigin, cookie: player.cookie },
  });
  expect(response.status).toBe(200);
  const body = PersonalStatisticsSummaryResponseSchema.parse(
    await response.json(),
  );
  expect(body.summary).toEqual({
    friendCount: 1,
    completedMatchCount: 3,
    uniqueGameCount: 2,
    winCount: 1,
    winRate: 50,
    matchesWithResultCount: 2,
    totalMinutes: 90,
    matchesWithDurationCount: 2,
  });
});
