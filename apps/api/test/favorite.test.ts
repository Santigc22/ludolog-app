import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer, type Server } from "node:http";

import {
  FavoriteGameListResponseSchema,
  FavoriteGameResponseSchema,
  MostPlayedFavoritesResponseSchema,
  RegisterResponseSchema,
  TopRatedFavoritesResponseSchema,
} from "@ludoteca/contracts";
import { afterAll, beforeAll, expect, test } from "vitest";

import { app } from "../src/app.js";
import { apiConfig } from "../src/config/environment.js";
import {
  closeDatabase,
  databasePool,
} from "../src/infrastructure/database/index.js";

let server: Server;
let baseUrl: string;
let userId: string;
let cookie: string;
let csrf: string;
let collectionId: string;
let gameIds: string[] = [];
const suffix = randomUUID().slice(0, 8);

beforeAll(async () => {
  server = createServer(app);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error();
  baseUrl = `http://127.0.0.1:${address.port}`;

  const registration = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: "POST",
    headers: {
      origin: apiConfig.webOrigin,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      email: `favorite-${suffix}@example.com`,
      username: `favorite_${suffix}`,
      password: "a sufficiently long favorite testing password",
    }),
  });
  const registered = RegisterResponseSchema.parse(await registration.json());
  userId = registered.user.id;
  csrf = registered.csrfToken;
  cookie =
    (registration.headers.get("set-cookie") ?? "").split(";", 1)[0] ?? "";

  const games = await databasePool.query<{ id: string }>(
    `INSERT INTO games (
       name, min_players, max_players, classification_code,
       visibility_code, moderation_status_code
     ) VALUES
       ($1, 2, 4, 'OFFICIAL', 'PUBLIC', 'APPROVED'),
       ($2, 1, 5, 'OFFICIAL', 'PUBLIC', 'APPROVED')
     RETURNING id`,
    [`Favorite Azul ${suffix}`, `Favorite Catan ${suffix}`],
  );
  gameIds = games.rows.map(({ id }) => id);

  const collection = await databasePool.query<{ id: string }>(
    `INSERT INTO collections (
       type_code, status_code, name, visibility_code, created_by_user_id
     ) VALUES ('PERSONAL', 'ACTIVE', $1, 'PRIVATE', $2) RETURNING id`,
    [`Favorite collection ${suffix}`, userId],
  );
  collectionId = collection.rows[0]!.id;
  await databasePool.query(
    `INSERT INTO collection_members (collection_id, user_id, role_code)
     VALUES ($1, $2, 'OWNER')`,
    [collectionId, userId],
  );
  await databasePool.query(
    `INSERT INTO copies (
       game_id, current_collection_id, lifecycle_code, condition_code,
       created_by_user_id
     ) VALUES ($1, $2, 'ACTIVE', 'GOOD', $3)`,
    [gameIds[0], collectionId, userId],
  );
  for (const [gameId, count] of [
    [gameIds[0]!, 2],
    [gameIds[1]!, 3],
  ] as const) {
    for (let index = 0; index < count; index += 1) {
      await databasePool.query(
        `INSERT INTO matches (
           game_id, created_by_user_id, status_code, visibility_code,
           started_at
         ) VALUES ($1, $2, 'COMPLETED', 'PRIVATE', CURRENT_TIMESTAMP)`,
        [gameId, userId],
      );
    }
  }
  await databasePool.query(
    `INSERT INTO matches (
       game_id, created_by_user_id, status_code, visibility_code, started_at
     ) VALUES ($1, $2, 'INCOMPLETE', 'PRIVATE', CURRENT_TIMESTAMP)`,
    [gameIds[1], userId],
  );
  await databasePool.query(
    `INSERT INTO user_game_ratings (user_id, game_id, rating)
     VALUES ($1, $2, 9.6), ($1, $3, 8.4)`,
    [userId, gameIds[0], gameIds[1]],
  );
});

afterAll(async () => {
  await databasePool.query(
    "DELETE FROM matches WHERE created_by_user_id = $1",
    [userId],
  );
  await databasePool.query(
    "DELETE FROM copies WHERE current_collection_id = $1",
    [collectionId],
  );
  await databasePool.query("DELETE FROM collections WHERE id = $1", [
    collectionId,
  ]);
  await databasePool.query("DELETE FROM games WHERE id = ANY($1::uuid[])", [
    gameIds,
  ]);
  await databasePool.query("DELETE FROM users WHERE id = $1", [userId]);
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  await closeDatabase();
});

const headers = () => ({
  origin: apiConfig.webOrigin,
  cookie,
  "x-csrf-token": csrf,
});

test("marks, lists and removes an explicit favorite", async () => {
  const markedResponse = await fetch(
    `${baseUrl}/api/v1/favorites/${gameIds[0]}`,
    {
      method: "PUT",
      headers: headers(),
    },
  );
  expect(markedResponse.status).toBe(200);
  expect(FavoriteGameResponseSchema.parse(await markedResponse.json())).toEqual(
    {
      gameId: gameIds[0],
      isFavorite: true,
    },
  );

  const listResponse = await fetch(`${baseUrl}/api/v1/favorites`, {
    headers: { origin: apiConfig.webOrigin, cookie },
  });
  const listed = FavoriteGameListResponseSchema.parse(
    await listResponse.json(),
  );
  expect(listed.games.map(({ id }) => id)).toContain(gameIds[0]);

  const removedResponse = await fetch(
    `${baseUrl}/api/v1/favorites/${gameIds[0]}`,
    { method: "DELETE", headers: headers() },
  );
  expect(
    FavoriteGameResponseSchema.parse(await removedResponse.json()),
  ).toEqual({
    gameId: gameIds[0],
    isFavorite: false,
  });
});

test("ranks completed matches and optionally limits them to the library", async () => {
  const allResponse = await fetch(
    `${baseUrl}/api/v1/favorites/most-played?libraryOnly=false`,
    { headers: { origin: apiConfig.webOrigin, cookie } },
  );
  const all = MostPlayedFavoritesResponseSchema.parse(await allResponse.json());
  expect(all.games.map(({ game, playCount }) => [game.id, playCount])).toEqual([
    [gameIds[1], 3],
    [gameIds[0], 2],
  ]);

  const libraryResponse = await fetch(
    `${baseUrl}/api/v1/favorites/most-played?libraryOnly=true`,
    { headers: { origin: apiConfig.webOrigin, cookie } },
  );
  const library = MostPlayedFavoritesResponseSchema.parse(
    await libraryResponse.json(),
  );
  expect(
    library.games.map(({ game, playCount }) => [game.id, playCount]),
  ).toEqual([[gameIds[0], 2]]);
});

test("ranks personal ratings and recalculates the top for library games", async () => {
  const allResponse = await fetch(
    `${baseUrl}/api/v1/favorites/top-rated?libraryOnly=false`,
    { headers: { origin: apiConfig.webOrigin, cookie } },
  );
  const all = TopRatedFavoritesResponseSchema.parse(await allResponse.json());
  expect(
    all.games.map(({ game, playCount }) => [
      game.id,
      game.viewerRating,
      playCount,
    ]),
  ).toEqual([
    [gameIds[0], 9.6, 2],
    [gameIds[1], 8.4, 3],
  ]);

  const libraryResponse = await fetch(
    `${baseUrl}/api/v1/favorites/top-rated?libraryOnly=true`,
    { headers: { origin: apiConfig.webOrigin, cookie } },
  );
  const library = TopRatedFavoritesResponseSchema.parse(
    await libraryResponse.json(),
  );
  expect(
    library.games.map(({ game, playCount }) => [
      game.id,
      game.viewerRating,
      playCount,
    ]),
  ).toEqual([[gameIds[0], 9.6, 2]]);
});
