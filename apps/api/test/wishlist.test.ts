import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer, type Server } from "node:http";

import {
  CreateCopyResponseSchema,
  ErrorResponseSchema,
  RegisterResponseSchema,
  WishlistGameListResponseSchema,
  WishlistGameResponseSchema,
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
let ownedGameId: string;
let wantedGameId: string;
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
      email: `wishlist-${suffix}@example.com`,
      username: `wishlist_${suffix}`,
      password: "a sufficiently long wishlist testing password",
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
    [`Owned wishlist game ${suffix}`, `Wanted wishlist game ${suffix}`],
  );
  [ownedGameId, wantedGameId] = games.rows.map(({ id }) => id) as [
    string,
    string,
  ];

  const collection = await databasePool.query<{ id: string }>(
    `INSERT INTO collections (
       type_code, status_code, name, visibility_code, created_by_user_id
     ) VALUES ('PERSONAL', 'ACTIVE', $1, 'PRIVATE', $2) RETURNING id`,
    [`Wishlist collection ${suffix}`, userId],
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
    [ownedGameId, collectionId, userId],
  );
});

afterAll(async () => {
  await databasePool.query(
    `DELETE FROM copy_collection_history
     WHERE copy_id IN (SELECT id FROM copies WHERE current_collection_id = $1)`,
    [collectionId],
  );
  await databasePool.query(
    "DELETE FROM copies WHERE current_collection_id = $1",
    [collectionId],
  );
  await databasePool.query("DELETE FROM collections WHERE id = $1", [
    collectionId,
  ]);
  await databasePool.query("DELETE FROM games WHERE id = ANY($1::uuid[])", [
    [ownedGameId, wantedGameId],
  ]);
  await databasePool.query("DELETE FROM audit_logs WHERE actor_user_id = $1", [
    userId,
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

test("adds and removes an unowned game from the wishlist", async () => {
  const addedResponse = await fetch(
    `${baseUrl}/api/v1/wishlist/${wantedGameId}`,
    { method: "PUT", headers: headers() },
  );
  expect(addedResponse.status).toBe(200);
  expect(WishlistGameResponseSchema.parse(await addedResponse.json())).toEqual({
    gameId: wantedGameId,
    isWishlisted: true,
  });

  const listResponse = await fetch(`${baseUrl}/api/v1/wishlist`, {
    headers: { origin: apiConfig.webOrigin, cookie },
  });
  const list = WishlistGameListResponseSchema.parse(await listResponse.json());
  expect(list.games.map(({ id }) => id)).toEqual([wantedGameId]);

  const removedResponse = await fetch(
    `${baseUrl}/api/v1/wishlist/${wantedGameId}`,
    { method: "DELETE", headers: headers() },
  );
  expect(
    WishlistGameResponseSchema.parse(await removedResponse.json()),
  ).toEqual({
    gameId: wantedGameId,
    isWishlisted: false,
  });
});

test("rejects owned games and removes a wish when a copy is registered", async () => {
  const ownedResponse = await fetch(
    `${baseUrl}/api/v1/wishlist/${ownedGameId}`,
    { method: "PUT", headers: headers() },
  );
  expect(ownedResponse.status).toBe(409);
  expect(ErrorResponseSchema.parse(await ownedResponse.json()).error.code).toBe(
    "WISHLIST_GAME_ALREADY_OWNED",
  );

  await fetch(`${baseUrl}/api/v1/wishlist/${wantedGameId}`, {
    method: "PUT",
    headers: headers(),
  });
  const copyResponse = await fetch(
    `${baseUrl}/api/v1/collections/${collectionId}/copies`,
    {
      method: "POST",
      headers: { ...headers(), "content-type": "application/json" },
      body: JSON.stringify({ gameId: wantedGameId }),
    },
  );
  expect(copyResponse.status).toBe(201);
  CreateCopyResponseSchema.parse(await copyResponse.json());

  const listResponse = await fetch(`${baseUrl}/api/v1/wishlist`, {
    headers: { origin: apiConfig.webOrigin, cookie },
  });
  expect(
    WishlistGameListResponseSchema.parse(await listResponse.json()).games,
  ).toEqual([]);

  const readdResponse = await fetch(
    `${baseUrl}/api/v1/wishlist/${wantedGameId}`,
    { method: "PUT", headers: headers() },
  );
  expect(readdResponse.status).toBe(409);
});
