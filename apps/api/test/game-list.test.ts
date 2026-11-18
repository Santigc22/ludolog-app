import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer, type Server } from "node:http";

import {
  ErrorResponseSchema,
  GameListResponseSchema,
  GameTaxonomyOptionsResponseSchema,
  RegisterResponseSchema,
} from "@ludoteca/contracts";
import { afterAll, beforeAll, expect, test } from "vitest";

import { app } from "../src/app.js";
import { apiConfig } from "../src/config/environment.js";
import {
  closeDatabase,
  databasePool,
} from "../src/infrastructure/database/index.js";

let baseUrl: string;
let server: Server;
let ownerId: string;
let outsiderId: string;
let sessionCookie: string;
let insertedGameIds: string[] = [];
let insertedMechanicId: string;
let insertedCategoryId: string;
let privateMechanicId: string;
let hiddenCategoryId: string;
let listToken: string;
let collectionId: string;
let copyId: string;

beforeAll(async () => {
  server = createServer(app);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();

  if (address === null || typeof address === "string") {
    throw new Error("Expected an ephemeral TCP address");
  }

  baseUrl = `http://127.0.0.1:${address.port}`;
  const suffix = randomUUID().slice(0, 8);
  listToken = suffix;
  const registration = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: "POST",
    headers: {
      origin: apiConfig.webOrigin,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      email: `game-list-owner-${suffix}@example.com`,
      username: `game_list_owner_${suffix}`,
      password: "a sufficiently long game listing password",
    }),
  });
  const registered = RegisterResponseSchema.parse(await registration.json());
  ownerId = registered.user.id;
  sessionCookie =
    (registration.headers.get("set-cookie") ?? "").split(";", 1)[0] ?? "";

  const outsider = await databasePool.query<{ id: string }>(
    `INSERT INTO users (email, username, password_hash, status_code)
     VALUES ($1, $2, $3, 'ACTIVE') RETURNING id`,
    [
      `game-list-outsider-${suffix}@example.com`,
      `game_list_outsider_${suffix}`,
      "test-password-hash",
    ],
  );
  outsiderId = outsider.rows[0]?.id ?? "";

  const inserted = await databasePool.query<{ id: string }>(
    `INSERT INTO games (
       name, publication_year, min_players, max_players,
       classification_code, visibility_code, moderation_status_code,
       created_by_user_id, created_at, updated_at, archived_at
     ) VALUES
       ('Alpha Public ' || $3, 2010, 2, 4, 'OFFICIAL', 'PUBLIC', 'APPROVED', NULL,
        '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z', NULL),
       ('Newest Public ' || $3, 2020, 1, 5, 'COMMUNITY', 'PUBLIC', 'APPROVED', $1,
        '2026-03-01T00:00:00Z', '2026-03-01T00:00:00Z', NULL),
       ('My Private Prototype ' || $3, NULL, 1, 2, 'PRIVATE', 'PRIVATE', 'DRAFT', $1,
        '2026-02-01T00:00:00Z', '2026-02-01T00:00:00Z', NULL),
       ('Other Private Prototype ' || $3, NULL, 1, 2, 'PRIVATE', 'PRIVATE', 'DRAFT', $2,
        '2026-04-01T00:00:00Z', '2026-04-01T00:00:00Z', NULL),
       ('Archived Public ' || $3, 2025, 2, 4, 'OFFICIAL', 'PUBLIC', 'ARCHIVED', NULL,
        '2026-05-01T00:00:00Z', '2026-05-01T00:00:00Z', '2026-06-01T00:00:00Z'),
       ('100% Fun ' || $3, 2015, 2, 6, 'OFFICIAL', 'PUBLIC', 'APPROVED', NULL,
        '2026-02-15T00:00:00Z', '2026-02-15T00:00:00Z', NULL)
     RETURNING id`,
    [ownerId, outsiderId, listToken],
  );
  insertedGameIds = inserted.rows.map(({ id }) => id);

  const collection = await databasePool.query<{ id: string }>(
    `INSERT INTO collections (
       type_code, status_code, name, visibility_code, created_by_user_id
     ) VALUES ('PERSONAL', 'ACTIVE', $1, 'PRIVATE', $2)
     RETURNING id`,
    [`Owned games ${listToken}`, ownerId],
  );
  collectionId = collection.rows[0]!.id;
  await databasePool.query(
    `INSERT INTO collection_members (collection_id, user_id, role_code)
     VALUES ($1, $2, 'OWNER')`,
    [collectionId, ownerId],
  );
  const copy = await databasePool.query<{ id: string }>(
    `INSERT INTO copies (
       game_id, current_collection_id, lifecycle_code, condition_code,
       created_by_user_id
     ) VALUES ($1, $2, 'ACTIVE', 'GOOD', $3)
     RETURNING id`,
    [insertedGameIds[0], collectionId, ownerId],
  );
  copyId = copy.rows[0]!.id;
  await databasePool.query(
    `INSERT INTO copy_collection_history (
       copy_id, collection_id, changed_by_user_id
     ) VALUES ($1, $2, $3)`,
    [copyId, collectionId, ownerId],
  );

  const mechanic = await databasePool.query<{ id: string }>(
    `INSERT INTO mechanics (name) VALUES ($1) RETURNING id`,
    [`Strategy ${listToken}`],
  );
  insertedMechanicId = mechanic.rows[0]!.id;
  await databasePool.query(
    `INSERT INTO game_mechanics (game_id, mechanic_id)
     VALUES ($1, $3), ($2, $3)`,
    [insertedGameIds[0], insertedGameIds[5], insertedMechanicId],
  );
  const category = await databasePool.query<{ id: string }>(
    `INSERT INTO categories (name) VALUES ($1) RETURNING id`,
    [`Robots ${listToken}`],
  );
  insertedCategoryId = category.rows[0]!.id;
  await databasePool.query(
    `INSERT INTO game_categories (game_id, category_id)
     VALUES ($1, $3), ($2, $3)`,
    [insertedGameIds[0], insertedGameIds[5], insertedCategoryId],
  );

  const privateMechanic = await databasePool.query<{ id: string }>(
    `INSERT INTO mechanics (name) VALUES ($1) RETURNING id`,
    [`Private mechanic ${listToken}`],
  );
  privateMechanicId = privateMechanic.rows[0]!.id;
  await databasePool.query(
    `INSERT INTO game_mechanics (game_id, mechanic_id) VALUES ($1, $2)`,
    [insertedGameIds[2], privateMechanicId],
  );

  const hiddenCategory = await databasePool.query<{ id: string }>(
    `INSERT INTO categories (name) VALUES ($1) RETURNING id`,
    [`Hidden category ${listToken}`],
  );
  hiddenCategoryId = hiddenCategory.rows[0]!.id;
  await databasePool.query(
    `INSERT INTO game_categories (game_id, category_id) VALUES ($1, $2)`,
    [insertedGameIds[3], hiddenCategoryId],
  );
});

afterAll(async () => {
  await databasePool.query(
    "DELETE FROM copy_collection_history WHERE copy_id = $1",
    [copyId],
  );
  await databasePool.query("DELETE FROM copies WHERE id = $1", [copyId]);
  await databasePool.query("DELETE FROM collections WHERE id = $1", [
    collectionId,
  ]);
  await databasePool.query("DELETE FROM games WHERE id = ANY($1::uuid[])", [
    insertedGameIds,
  ]);
  await databasePool.query("DELETE FROM mechanics WHERE id = $1", [
    insertedMechanicId,
  ]);
  await databasePool.query("DELETE FROM mechanics WHERE id = $1", [
    privateMechanicId,
  ]);
  await databasePool.query("DELETE FROM categories WHERE id = $1", [
    insertedCategoryId,
  ]);
  await databasePool.query("DELETE FROM categories WHERE id = $1", [
    hiddenCategoryId,
  ]);
  await databasePool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [
    [ownerId, outsiderId],
  ]);
  server.close();
  await closeDatabase();
});

async function listGames(query = "", cookie?: string) {
  return fetch(`${baseUrl}/api/v1/games${query}`, {
    headers: {
      origin: apiConfig.webOrigin,
      ...(cookie === undefined ? {} : { cookie }),
    },
  });
}

test("anonymous viewers see only active approved public games", async () => {
  const response = await listGames(`?q=${listToken}`);
  const body = GameListResponseSchema.parse(await response.json());

  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(body.games.map(({ name }) => name)).toEqual([
    `100% Fun ${listToken}`,
    `Alpha Public ${listToken}`,
    `Newest Public ${listToken}`,
  ]);
  expect(body.games.every(({ isOwnedByViewer }) => !isOwnedByViewer)).toBe(
    true,
  );
  expect(body.games.every(({ ownedCopyCount }) => ownedCopyCount === 0)).toBe(
    true,
  );
});

test("authenticated viewers additionally see only their private games", async () => {
  const response = await listGames(`?q=${listToken}`, sessionCookie);
  const body = GameListResponseSchema.parse(await response.json());

  expect(body.games.map(({ name }) => name)).toEqual([
    `100% Fun ${listToken}`,
    `Alpha Public ${listToken}`,
    `My Private Prototype ${listToken}`,
    `Newest Public ${listToken}`,
  ]);
  expect(
    body.games.find(({ name }) => name === `My Private Prototype ${listToken}`),
  ).toMatchObject({
    visibility: "PRIVATE",
    moderationStatus: "DRAFT",
    isOwnedByViewer: true,
  });
  expect(
    body.games.find(({ name }) => name === `Alpha Public ${listToken}`),
  ).toMatchObject({ ownedCopyCount: 1 });
  expect(body.games.map(({ name }) => name)).not.toContain(
    `Other Private Prototype ${listToken}`,
  );
});

test("taxonomy options include public and own terms without leaking private games", async () => {
  const anonymousResponse = await fetch(`${baseUrl}/api/v1/games/taxonomies`, {
    headers: { origin: apiConfig.webOrigin },
  });
  const ownerResponse = await fetch(`${baseUrl}/api/v1/games/taxonomies`, {
    headers: { origin: apiConfig.webOrigin, cookie: sessionCookie },
  });
  const anonymous = GameTaxonomyOptionsResponseSchema.parse(
    await anonymousResponse.json(),
  );
  const owner = GameTaxonomyOptionsResponseSchema.parse(
    await ownerResponse.json(),
  );

  expect(anonymousResponse.status).toBe(200);
  expect(anonymous.mechanics).toContain(`Strategy ${listToken}`);
  expect(anonymous.mechanics).not.toContain(`Private mechanic ${listToken}`);
  expect(owner.mechanics).toContain(`Private mechanic ${listToken}`);
  expect(owner.categories).not.toContain(`Hidden category ${listToken}`);
});

test("search is case-insensitive and treats wildcard characters literally", async () => {
  const regular = GameListResponseSchema.parse(
    await (await listGames("?q=ALPHA")).json(),
  );
  const literal = GameListResponseSchema.parse(
    await (await listGames("?q=%25")).json(),
  );

  expect(regular.games.map(({ name }) => name)).toEqual([
    `Alpha Public ${listToken}`,
  ]);
  expect(literal.games.map(({ name }) => name)).toEqual([
    `100% Fun ${listToken}`,
  ]);
});

test("filters a single supported player count and exact recorded ranges", async () => {
  const supportsExactlyFour = GameListResponseSchema.parse(
    await (
      await listGames(
        `?q=${listToken}&mechanic=STRATEGY&category=robot&minPlayers=4`,
      )
    ).json(),
  );
  const exactRecordedRange = GameListResponseSchema.parse(
    await (
      await listGames(
        `?q=${listToken}&mechanic=STRATEGY&minPlayers=2&maxPlayers=4`,
      )
    ).json(),
  );
  const missingExactRange = GameListResponseSchema.parse(
    await (
      await listGames(
        `?q=${listToken}&mechanic=STRATEGY&minPlayers=1&maxPlayers=4`,
      )
    ).json(),
  );
  const supportsExactlyFive = GameListResponseSchema.parse(
    await (
      await listGames(`?q=${listToken}&mechanic=strategy&minPlayers=5`)
    ).json(),
  );
  const supportsExactlyOne = GameListResponseSchema.parse(
    await (await listGames(`?q=${listToken}&minPlayers=1`)).json(),
  );
  const supportsExactlyThreeFromUpperField = GameListResponseSchema.parse(
    await (await listGames(`?q=${listToken}&maxPlayers=3`)).json(),
  );

  expect(supportsExactlyFour.games.map(({ name }) => name)).toEqual([
    `100% Fun ${listToken}`,
    `Alpha Public ${listToken}`,
  ]);
  expect(exactRecordedRange.games.map(({ name }) => name)).toEqual([
    `Alpha Public ${listToken}`,
  ]);
  expect(exactRecordedRange.games[0]?.mechanics).toEqual([
    `Strategy ${listToken}`,
  ]);
  expect(exactRecordedRange.games[0]?.categories).toEqual([
    `Robots ${listToken}`,
  ]);
  expect(missingExactRange.games).toEqual([]);
  expect(supportsExactlyFive.games.map(({ name }) => name)).toEqual([
    `100% Fun ${listToken}`,
  ]);
  expect(supportsExactlyOne.games.map(({ name }) => name)).toEqual([
    `Newest Public ${listToken}`,
  ]);
  expect(
    supportsExactlyThreeFromUpperField.games.map(({ name }) => name),
  ).toEqual([
    `100% Fun ${listToken}`,
    `Alpha Public ${listToken}`,
    `Newest Public ${listToken}`,
  ]);
});

test("supports deterministic sorting and pagination", async () => {
  const newest = GameListResponseSchema.parse(
    await (
      await listGames(
        `?q=${listToken}&sort=newest&page=1&pageSize=2`,
        sessionCookie,
      )
    ).json(),
  );
  const byYear = GameListResponseSchema.parse(
    await (
      await listGames(
        `?q=${listToken}&sort=publicationYear&page=2&pageSize=2`,
        sessionCookie,
      )
    ).json(),
  );

  expect(newest.games.map(({ name }) => name)).toEqual([
    `Newest Public ${listToken}`,
    `100% Fun ${listToken}`,
  ]);
  expect(newest.pagination).toEqual({
    page: 1,
    pageSize: 2,
    totalItems: 4,
    totalPages: 2,
  });
  expect(byYear.games.map(({ name }) => name)).toEqual([
    `Alpha Public ${listToken}`,
    `My Private Prototype ${listToken}`,
  ]);
});

test("rejects unknown and out-of-range query parameters", async () => {
  for (const query of [
    "?sort=popular",
    "?page=0",
    "?pageSize=101",
    "?q=%20%20",
    "?minPlayers=6&maxPlayers=4",
    "?unknown=value",
  ]) {
    const response = await listGames(query);
    const body = ErrorResponseSchema.parse(await response.json());

    expect(response.status).toBe(400);
    expect(body.error.code).toBe("VALIDATION_ERROR");
  }
});
