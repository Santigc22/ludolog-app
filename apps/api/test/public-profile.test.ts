import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer, type Server } from "node:http";

import {
  ErrorResponseSchema,
  PublicCollectionGameListResponseSchema,
  PublicProfileResponseSchema,
  RegisterResponseSchema,
  SocialUserSearchResponseSchema,
} from "@ludoteca/contracts";
import { afterAll, beforeAll, expect, test } from "vitest";

import { app } from "../src/app.js";
import { apiConfig } from "../src/config/environment.js";
import {
  closeDatabase,
  databasePool,
} from "../src/infrastructure/database/index.js";

type Identity = Readonly<{
  id: string;
  email: string;
  username: string;
  cookie: string;
}>;

let server: Server;
let baseUrl: string;
let owner: Identity;
let viewer: Identity;
let publicCollectionId: string;
let privateCollectionId: string;
let publicGameId: string;
let privateGameId: string;
const suffix = randomUUID().slice(0, 8);

async function register(label: string): Promise<Identity> {
  const email = `public-profile-${label}-${suffix}@example.com`;
  const username = `profile_${label}_${suffix}`;
  const response = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: "POST",
    headers: {
      origin: apiConfig.webOrigin,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      email,
      username,
      displayName: label === "owner" ? "Laura pública" : "Pepito",
      password: "a sufficiently long public profile password",
    }),
  });
  const body = RegisterResponseSchema.parse(await response.json());
  return {
    id: body.user.id,
    email,
    username,
    cookie: (response.headers.get("set-cookie") ?? "").split(";", 1)[0]!,
  };
}

function headers(identity: Identity) {
  return { origin: apiConfig.webOrigin, cookie: identity.cookie };
}

beforeAll(async () => {
  server = createServer(app);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error();
  baseUrl = `http://127.0.0.1:${address.port}`;
  owner = await register("owner");
  viewer = await register("viewer");

  await databasePool.query(
    `UPDATE profiles
     SET visibility_code = 'PUBLIC', bio = 'Me gustan los cooperativos',
         location_text = 'Bogotá'
     WHERE user_id = $1`,
    [owner.id],
  );
  const collections = await databasePool.query<{
    id: string;
    visibility_code: "PUBLIC" | "PRIVATE";
  }>(
    `INSERT INTO collections (
       type_code, status_code, name, description, visibility_code,
       created_by_user_id
     ) VALUES
       ('PERSONAL', 'ACTIVE', 'Estantería pública', 'Visible', 'PUBLIC', $1),
       ('PERSONAL', 'ACTIVE', 'Estantería secreta', 'Oculta', 'PRIVATE', $1)
     RETURNING id, visibility_code`,
    [owner.id],
  );
  publicCollectionId = collections.rows.find(
    ({ visibility_code }) => visibility_code === "PUBLIC",
  )!.id;
  privateCollectionId = collections.rows.find(
    ({ visibility_code }) => visibility_code === "PRIVATE",
  )!.id;
  await databasePool.query(
    `INSERT INTO collection_members (collection_id, user_id, role_code)
     VALUES ($1, $3, 'OWNER'), ($2, $3, 'OWNER')`,
    [publicCollectionId, privateCollectionId, owner.id],
  );

  const games = await databasePool.query<{
    id: string;
    visibility_code: "PUBLIC" | "PRIVATE";
  }>(
    `INSERT INTO games (
       name, min_players, max_players, classification_code,
       visibility_code, moderation_status_code, created_by_user_id
     ) VALUES
       ('Juego visible ${suffix}', 2, 4, 'OFFICIAL', 'PUBLIC', 'APPROVED', NULL),
       ('Juego privado ${suffix}', 1, 2, 'PRIVATE', 'PRIVATE', 'DRAFT', $1)
     RETURNING id, visibility_code`,
    [owner.id],
  );
  publicGameId = games.rows.find(
    ({ visibility_code }) => visibility_code === "PUBLIC",
  )!.id;
  privateGameId = games.rows.find(
    ({ visibility_code }) => visibility_code === "PRIVATE",
  )!.id;
  await databasePool.query(
    `INSERT INTO copies (
       game_id, current_collection_id, lifecycle_code, condition_code,
       alias, notes, created_by_user_id
     ) VALUES
       ($1, $3, 'ACTIVE', 'GOOD', 'Alias secreto', 'Precio y nota privada', $4),
       ($1, $3, 'ACTIVE', 'LIKE_NEW', NULL, NULL, $4),
       ($2, $3, 'ACTIVE', 'GOOD', NULL, 'Juego privado', $4)`,
    [publicGameId, privateGameId, publicCollectionId, owner.id],
  );
});

afterAll(async () => {
  await databasePool.query(
    "DELETE FROM copies WHERE game_id = ANY($1::uuid[])",
    [[publicGameId, privateGameId]],
  );
  await databasePool.query(
    "DELETE FROM collections WHERE id = ANY($1::uuid[])",
    [[publicCollectionId, privateCollectionId]],
  );
  await databasePool.query("DELETE FROM games WHERE id = ANY($1::uuid[])", [
    [publicGameId, privateGameId],
  ]);
  await databasePool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [
    [owner.id, viewer.id],
  ]);
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  await closeDatabase();
});

test("shows only public collections on a visible profile", async () => {
  const response = await fetch(`${baseUrl}/api/v1/profiles/${owner.username}`, {
    headers: headers(viewer),
  });
  const body = PublicProfileResponseSchema.parse(await response.json());

  expect(response.status).toBe(200);
  expect(body.profile).toMatchObject({
    username: owner.username,
    visibility: "PUBLIC",
    isFriend: false,
    bio: "Me gustan los cooperativos",
  });
  expect(body.profile.collections).toEqual([
    expect.objectContaining({
      id: publicCollectionId,
      name: "Estantería pública",
      copyCount: 2,
    }),
  ]);
  expect(body.profile.collections).not.toContainEqual(
    expect.objectContaining({ id: privateCollectionId }),
  );
});

test("exposes an aggregated public game list without private copy data", async () => {
  const response = await fetch(
    `${baseUrl}/api/v1/collections/${publicCollectionId}/public-games?page=1&pageSize=20`,
    { headers: { origin: apiConfig.webOrigin } },
  );
  const raw = await response.json();
  const body = PublicCollectionGameListResponseSchema.parse(raw);

  expect(response.status).toBe(200);
  expect(body.games).toEqual([
    expect.objectContaining({
      gameId: publicGameId,
      name: `Juego visible ${suffix}`,
      copyCount: 2,
    }),
  ]);
  expect(JSON.stringify(raw)).not.toContain("Alias secreto");
  expect(JSON.stringify(raw)).not.toContain("Precio y nota privada");
  expect(JSON.stringify(raw)).not.toContain(`Juego privado ${suffix}`);

  const privateResponse = await fetch(
    `${baseUrl}/api/v1/collections/${privateCollectionId}/public-games?page=1&pageSize=20`,
    { headers: { origin: apiConfig.webOrigin } },
  );
  expect(privateResponse.status).toBe(404);
});

test("keeps a private profile closed to strangers but open to friends", async () => {
  await databasePool.query(
    "UPDATE profiles SET visibility_code = 'PRIVATE' WHERE user_id = $1",
    [owner.id],
  );

  const searchBefore = await fetch(
    `${baseUrl}/api/v1/social/users?q=${encodeURIComponent(owner.username)}`,
    { headers: headers(viewer) },
  );
  expect(
    SocialUserSearchResponseSchema.parse(await searchBefore.json()).users[0],
  ).toMatchObject({
    id: owner.id,
    relation: "NONE",
    canViewProfile: false,
  });
  const denied = await fetch(`${baseUrl}/api/v1/profiles/${owner.username}`, {
    headers: headers(viewer),
  });
  expect(denied.status).toBe(404);
  expect(ErrorResponseSchema.parse(await denied.json()).error.code).toBe(
    "PROFILE_NOT_FOUND",
  );

  await databasePool.query(
    `INSERT INTO friendships (
       requester_user_id, addressee_user_id, status_code, accepted_at
     ) VALUES ($1, $2, 'ACCEPTED', clock_timestamp())`,
    [viewer.id, owner.id],
  );
  const searchAfter = await fetch(
    `${baseUrl}/api/v1/social/users?q=${encodeURIComponent(owner.username)}`,
    { headers: headers(viewer) },
  );
  expect(
    SocialUserSearchResponseSchema.parse(await searchAfter.json()).users[0],
  ).toMatchObject({
    id: owner.id,
    relation: "FRIEND",
    canViewProfile: true,
  });
  const allowed = await fetch(`${baseUrl}/api/v1/profiles/${owner.username}`, {
    headers: headers(viewer),
  });
  const profile = PublicProfileResponseSchema.parse(await allowed.json());
  expect(allowed.status).toBe(200);
  expect(profile.profile).toMatchObject({
    visibility: "PRIVATE",
    isFriend: true,
  });
  expect(profile.profile.collections.map(({ id }) => id)).toEqual([
    publicCollectionId,
  ]);
});
