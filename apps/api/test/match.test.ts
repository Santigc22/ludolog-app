import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer, type Server } from "node:http";

import {
  ErrorResponseSchema,
  GameDetailResponseSchema,
  MatchAvailableCopiesResponseSchema,
  MatchListResponseSchema,
  MatchResponseSchema,
  RegisterResponseSchema,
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
let ownerId: string;
let ownerCookie: string;
let ownerCsrf: string;
let strangerId: string;
let strangerCookie: string;
let strangerCsrf: string;
let gameId: string;
let collectionId: string;
let copyId: string;
let matchId: string | null = null;
let plannedMatchId: string | null = null;
let strangerMatchId: string | null = null;
const suffix = randomUUID().slice(0, 8);

async function register(label: string) {
  const response = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: "POST",
    headers: {
      origin: apiConfig.webOrigin,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      email: `match-${label}-${suffix}@example.com`,
      username: `match_${label}_${suffix}`,
      password: "a sufficiently long match testing password",
      displayName: label === "owner" ? "Jugadora principal" : undefined,
    }),
  });
  const body = RegisterResponseSchema.parse(await response.json());
  return {
    id: body.user.id,
    cookie: (response.headers.get("set-cookie") ?? "").split(";", 1)[0] ?? "",
    csrf: body.csrfToken,
  };
}

beforeAll(async () => {
  server = createServer(app);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("Expected an ephemeral TCP address");
  }
  baseUrl = `http://127.0.0.1:${address.port}`;

  const owner = await register("owner");
  ownerId = owner.id;
  ownerCookie = owner.cookie;
  ownerCsrf = owner.csrf;
  const stranger = await register("stranger");
  strangerId = stranger.id;
  strangerCookie = stranger.cookie;
  strangerCsrf = stranger.csrf;

  const game = await databasePool.query<{ id: string }>(
    `INSERT INTO games (
       name, min_players, max_players, classification_code,
       visibility_code, moderation_status_code, created_by_user_id
     ) VALUES ($1, 2, 4, 'OFFICIAL', 'PUBLIC', 'APPROVED', $2)
     RETURNING id`,
    [`Match game ${suffix}`, ownerId],
  );
  gameId = game.rows[0]!.id;
  const collection = await databasePool.query<{ id: string }>(
    `INSERT INTO collections (
       type_code, status_code, name, visibility_code, created_by_user_id
     ) VALUES ('PERSONAL', 'ACTIVE', $1, 'PRIVATE', $2)
     RETURNING id`,
    [`Match collection ${suffix}`, ownerId],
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
       alias, created_by_user_id
     ) VALUES ($1, $2, 'ACTIVE', 'GOOD', 'Copia de prueba', $3)
     RETURNING id`,
    [gameId, collectionId, ownerId],
  );
  copyId = copy.rows[0]!.id;
  await databasePool.query(
    `INSERT INTO copy_collection_history (
       copy_id, collection_id, changed_by_user_id
     ) VALUES ($1, $2, $3)`,
    [copyId, collectionId, ownerId],
  );
});

afterAll(async () => {
  if (matchId !== null) {
    await databasePool.query("DELETE FROM audit_logs WHERE resource_id = $1", [
      matchId,
    ]);
    await databasePool.query("DELETE FROM matches WHERE id = $1", [matchId]);
  }
  if (plannedMatchId !== null) {
    await databasePool.query("DELETE FROM audit_logs WHERE resource_id = $1", [
      plannedMatchId,
    ]);
    await databasePool.query("DELETE FROM matches WHERE id = $1", [
      plannedMatchId,
    ]);
  }
  if (strangerMatchId !== null) {
    await databasePool.query("DELETE FROM audit_logs WHERE resource_id = $1", [
      strangerMatchId,
    ]);
    await databasePool.query("DELETE FROM matches WHERE id = $1", [
      strangerMatchId,
    ]);
  }
  await databasePool.query(
    "DELETE FROM copy_collection_history WHERE copy_id = $1",
    [copyId],
  );
  await databasePool.query("DELETE FROM copies WHERE id = $1", [copyId]);
  await databasePool.query("DELETE FROM collections WHERE id = $1", [
    collectionId,
  ]);
  await databasePool.query("DELETE FROM games WHERE id = $1", [gameId]);
  await databasePool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [
    [ownerId, strangerId],
  ]);
  server.close();
  await closeDatabase();
});

function createRequest(participants: unknown[]) {
  return fetch(`${baseUrl}/api/v1/matches`, {
    method: "POST",
    headers: {
      origin: apiConfig.webOrigin,
      "content-type": "application/json",
      cookie: ownerCookie,
      "x-csrf-token": ownerCsrf,
    },
    body: JSON.stringify({
      gameId,
      copyId,
      startedAt: "2026-11-13T18:30:00.000Z",
      durationMinutes: 75,
      location: "Mesa familiar",
      notes: "Primera partida registrada",
      rating: 8.4,
      participants,
    }),
  });
}

test("requires the game's participant range", async () => {
  const response = await createRequest([{ userId: ownerId }]);
  expect(response.status).toBe(400);
  expect(ErrorResponseSchema.parse(await response.json()).error).toMatchObject({
    code: "MATCH_PARTICIPANT_RANGE_INVALID",
    details: { minimum: 2, maximum: 4 },
  });
});

test("rejects a public match that is not completed", async () => {
  const response = await fetch(`${baseUrl}/api/v1/matches`, {
    method: "POST",
    headers: {
      origin: apiConfig.webOrigin,
      "content-type": "application/json",
      cookie: ownerCookie,
      "x-csrf-token": ownerCsrf,
    },
    body: JSON.stringify({
      gameId,
      status: "PLANNED",
      visibility: "PUBLIC",
      startedAt: "2027-01-10T15:00:00.000Z",
      participants: [{ userId: ownerId }, { guestName: "Invitada futura" }],
    }),
  });

  expect(response.status).toBe(400);
  expect(ErrorResponseSchema.parse(await response.json()).error.code).toBe(
    "VALIDATION_ERROR",
  );
});

test("creates a match linked to an accessible copy and collection snapshot", async () => {
  const response = await createRequest([
    { userId: ownerId, outcome: "WIN", score: 42 },
    { guestName: "Invitado", outcome: "LOSS", score: 12 },
  ]);
  const snapshot = await response.clone().json();
  expect(response.status, JSON.stringify(snapshot)).toBe(201);
  const body = MatchResponseSchema.parse(await response.json());
  matchId = body.match.id;

  const automaticAchievements = await databasePool.query<{
    achievement_code: string;
  }>(
    `SELECT achievement_code
     FROM user_achievements
     WHERE user_id = $1
       AND achievement_code IN (
         'MATCHES_LET_THE_GAME_BEGIN',
         'VICTORIES_FIRST_VICTORY'
       )
     ORDER BY achievement_code`,
    [ownerId],
  );
  expect(
    automaticAchievements.rows.map(({ achievement_code }) => achievement_code),
  ).toEqual(["MATCHES_LET_THE_GAME_BEGIN", "VICTORIES_FIRST_VICTORY"]);

  expect(body.match).toMatchObject({
    game: { id: gameId, minPlayers: 2, maxPlayers: 4 },
    copy: { id: copyId, alias: "Copia de prueba" },
    collection: { id: collectionId, name: `Match collection ${suffix}` },
    status: "COMPLETED",
    visibility: "PRIVATE",
    durationMinutes: 75,
    location: "Mesa familiar",
    canEdit: true,
    participants: [
      {
        userId: ownerId,
        displayName: "Jugadora principal",
        outcome: "WIN",
        score: 42,
      },
      {
        guestName: "Invitado",
        displayName: "Invitado",
        outcome: "LOSS",
        score: 12,
      },
    ],
  });

  const audit = await databasePool.query<{ action: string }>(
    "SELECT action FROM audit_logs WHERE resource_id = $1",
    [matchId],
  );
  expect(audit.rows.map(({ action }) => action)).toContain("match.created");
});

test("keeps one personal rating per game and calculates the global average", async () => {
  const strangerResponse = await fetch(`${baseUrl}/api/v1/matches`, {
    method: "POST",
    headers: {
      origin: apiConfig.webOrigin,
      "content-type": "application/json",
      cookie: strangerCookie,
      "x-csrf-token": strangerCsrf,
    },
    body: JSON.stringify({
      gameId,
      startedAt: "2026-11-14T18:30:00.000Z",
      rating: 6.8,
      participants: [
        { userId: strangerId, outcome: "WIN" },
        { guestName: "Otra persona", outcome: "LOSS" },
      ],
    }),
  });
  expect(strangerResponse.status).toBe(201);
  strangerMatchId = MatchResponseSchema.parse(await strangerResponse.json())
    .match.id;

  const firstDetail = await fetch(`${baseUrl}/api/v1/games/${gameId}`, {
    headers: { origin: apiConfig.webOrigin, cookie: ownerCookie },
  });
  expect(firstDetail.status).toBe(200);
  expect(
    GameDetailResponseSchema.parse(await firstDetail.json()).game,
  ).toMatchObject({
    viewerRating: 8.4,
    globalRating: 7.6,
    globalRatingCount: 2,
  });

  const updateResponse = await fetch(`${baseUrl}/api/v1/matches/${matchId}`, {
    method: "PATCH",
    headers: {
      origin: apiConfig.webOrigin,
      "content-type": "application/json",
      cookie: ownerCookie,
      "x-csrf-token": ownerCsrf,
    },
    body: JSON.stringify({ rating: 9.2 }),
  });
  expect(updateResponse.status).toBe(200);

  const updatedDetail = await fetch(`${baseUrl}/api/v1/games/${gameId}`, {
    headers: { origin: apiConfig.webOrigin, cookie: ownerCookie },
  });
  expect(
    GameDetailResponseSchema.parse(await updatedDetail.json()).game,
  ).toMatchObject({
    viewerRating: 9.2,
    globalRating: 8,
    globalRatingCount: 2,
  });

  const removeResponse = await fetch(`${baseUrl}/api/v1/matches/${matchId}`, {
    method: "PATCH",
    headers: {
      origin: apiConfig.webOrigin,
      "content-type": "application/json",
      cookie: ownerCookie,
      "x-csrf-token": ownerCsrf,
    },
    body: JSON.stringify({ rating: null }),
  });
  expect(removeResponse.status).toBe(200);

  const removedDetail = await fetch(`${baseUrl}/api/v1/games/${gameId}`, {
    headers: { origin: apiConfig.webOrigin, cookie: ownerCookie },
  });
  expect(
    GameDetailResponseSchema.parse(await removedDetail.json()).game,
  ).toMatchObject({
    viewerRating: null,
    globalRating: 6.8,
    globalRatingCount: 1,
  });
});

test("lists active accessible copies and lets the owner link or unlink one", async () => {
  const availableResponse = await fetch(
    `${baseUrl}/api/v1/matches/available-copies?${new URLSearchParams({ gameId })}`,
    { headers: { origin: apiConfig.webOrigin, cookie: ownerCookie } },
  );
  expect(availableResponse.status).toBe(200);
  const available = MatchAvailableCopiesResponseSchema.parse(
    await availableResponse.json(),
  );
  expect(available.copies).toContainEqual(
    expect.objectContaining({
      id: copyId,
      alias: "Copia de prueba",
      gameId,
      collectionId,
      collectionName: `Match collection ${suffix}`,
    }),
  );

  const hiddenResponse = await fetch(
    `${baseUrl}/api/v1/matches/available-copies?${new URLSearchParams({ gameId })}`,
    { headers: { origin: apiConfig.webOrigin, cookie: strangerCookie } },
  );
  expect(hiddenResponse.status).toBe(200);
  expect(
    MatchAvailableCopiesResponseSchema.parse(await hiddenResponse.json())
      .copies,
  ).toEqual([]);

  const unlinkResponse = await fetch(`${baseUrl}/api/v1/matches/${matchId}`, {
    method: "PATCH",
    headers: {
      origin: apiConfig.webOrigin,
      "content-type": "application/json",
      cookie: ownerCookie,
      "x-csrf-token": ownerCsrf,
    },
    body: JSON.stringify({ copyId: null }),
  });
  expect(unlinkResponse.status).toBe(200);
  expect(
    MatchResponseSchema.parse(await unlinkResponse.json()).match,
  ).toMatchObject({ copy: null, collection: null });

  const relinkResponse = await fetch(`${baseUrl}/api/v1/matches/${matchId}`, {
    method: "PATCH",
    headers: {
      origin: apiConfig.webOrigin,
      "content-type": "application/json",
      cookie: ownerCookie,
      "x-csrf-token": ownerCsrf,
    },
    body: JSON.stringify({ copyId }),
  });
  expect(relinkResponse.status).toBe(200);
  expect(
    MatchResponseSchema.parse(await relinkResponse.json()).match,
  ).toMatchObject({
    copy: { id: copyId },
    collection: { id: collectionId },
  });
});

test("creates a future planned match and later records its result", async () => {
  const plannedResponse = await fetch(`${baseUrl}/api/v1/matches`, {
    method: "POST",
    headers: {
      origin: apiConfig.webOrigin,
      "content-type": "application/json",
      cookie: ownerCookie,
      "x-csrf-token": ownerCsrf,
    },
    body: JSON.stringify({
      gameId,
      status: "PLANNED",
      startedAt: "2027-01-10T15:00:00.000Z",
      location: "Casa de la anfitriona",
      participants: [{ userId: ownerId }, { guestName: "Invitada futura" }],
    }),
  });
  const plannedSnapshot = await plannedResponse.clone().json();
  expect(plannedResponse.status, JSON.stringify(plannedSnapshot)).toBe(201);
  const planned = MatchResponseSchema.parse(await plannedResponse.json()).match;
  plannedMatchId = planned.id;
  expect(planned).toMatchObject({
    status: "PLANNED",
    visibility: "PRIVATE",
    participants: [
      { outcome: "NO_RESULT", score: null },
      { outcome: "NO_RESULT", score: null },
    ],
  });

  const invalidVisibilityResponse = await fetch(
    `${baseUrl}/api/v1/matches/${planned.id}`,
    {
      method: "PATCH",
      headers: {
        origin: apiConfig.webOrigin,
        "content-type": "application/json",
        cookie: ownerCookie,
        "x-csrf-token": ownerCsrf,
      },
      body: JSON.stringify({ visibility: "PUBLIC" }),
    },
  );
  expect(invalidVisibilityResponse.status).toBe(400);
  expect(
    ErrorResponseSchema.parse(await invalidVisibilityResponse.json()).error
      .code,
  ).toBe("MATCH_VISIBILITY_NOT_ALLOWED");

  const invalidPersonalVisibilityResponse = await fetch(
    `${baseUrl}/api/v1/matches/${planned.id}/profile-visibility`,
    {
      method: "PUT",
      headers: {
        origin: apiConfig.webOrigin,
        "content-type": "application/json",
        cookie: ownerCookie,
        "x-csrf-token": ownerCsrf,
      },
      body: JSON.stringify({ visibility: "PUBLIC" }),
    },
  );
  expect(invalidPersonalVisibilityResponse.status).toBe(400);
  expect(
    ErrorResponseSchema.parse(await invalidPersonalVisibilityResponse.json())
      .error.code,
  ).toBe("MATCH_VISIBILITY_NOT_ALLOWED");
  await expect(
    databasePool.query(
      `UPDATE match_user_preferences
       SET visibility_code = 'PUBLIC'
       WHERE match_id = $1 AND user_id = $2`,
      [planned.id, ownerId],
    ),
  ).rejects.toThrow();

  const completedResponse = await fetch(
    `${baseUrl}/api/v1/matches/${planned.id}`,
    {
      method: "PATCH",
      headers: {
        origin: apiConfig.webOrigin,
        "content-type": "application/json",
        cookie: ownerCookie,
        "x-csrf-token": ownerCsrf,
      },
      body: JSON.stringify({
        status: "COMPLETED",
        visibility: "PUBLIC",
        durationMinutes: 90,
        participants: [
          { userId: ownerId, outcome: "WIN", score: 20 },
          { guestName: "Invitada futura", outcome: "LOSS", score: 12 },
        ],
      }),
    },
  );
  const completedSnapshot = await completedResponse.clone().json();
  expect(completedResponse.status, JSON.stringify(completedSnapshot)).toBe(200);
  expect(
    MatchResponseSchema.parse(await completedResponse.json()).match,
  ).toMatchObject({
    status: "COMPLETED",
    visibility: "PUBLIC",
    durationMinutes: 90,
    participants: [
      { outcome: "WIN", score: 20 },
      { outcome: "LOSS", score: 12 },
    ],
  });

  const incompleteResponse = await fetch(
    `${baseUrl}/api/v1/matches/${planned.id}`,
    {
      method: "PATCH",
      headers: {
        origin: apiConfig.webOrigin,
        "content-type": "application/json",
        cookie: ownerCookie,
        "x-csrf-token": ownerCsrf,
      },
      body: JSON.stringify({
        status: "INCOMPLETE",
        participants: [
          { userId: ownerId, outcome: "NO_RESULT", score: 20 },
          {
            guestName: "Invitada futura",
            outcome: "NO_RESULT",
            score: 12,
          },
        ],
      }),
    },
  );
  expect(incompleteResponse.status).toBe(200);
  expect(
    MatchResponseSchema.parse(await incompleteResponse.json()).match,
  ).toMatchObject({ status: "INCOMPLETE", visibility: "PRIVATE" });
});

test("lists and updates the owner's match without exposing it to another user", async () => {
  const listResponse = await fetch(
    `${baseUrl}/api/v1/matches?page=1&pageSize=20`,
    {
      headers: { origin: apiConfig.webOrigin, cookie: ownerCookie },
    },
  );
  const list = MatchListResponseSchema.parse(await listResponse.json());
  expect(list.matches.map(({ id }) => id)).toContain(matchId);

  const matchingDateResponse = await fetch(
    `${baseUrl}/api/v1/matches?${new URLSearchParams({
      page: "1",
      pageSize: "20",
      startedFrom: "2026-11-13T00:00:00.000Z",
      startedBefore: "2026-11-14T00:00:00.000Z",
    })}`,
    { headers: { origin: apiConfig.webOrigin, cookie: ownerCookie } },
  );
  const matchingDate = MatchListResponseSchema.parse(
    await matchingDateResponse.json(),
  );
  expect(matchingDate.matches.map(({ id }) => id)).toContain(matchId);

  const emptyDateResponse = await fetch(
    `${baseUrl}/api/v1/matches?${new URLSearchParams({
      page: "1",
      pageSize: "20",
      startedFrom: "2026-11-14T00:00:00.000Z",
      startedBefore: "2026-11-15T00:00:00.000Z",
    })}`,
    { headers: { origin: apiConfig.webOrigin, cookie: ownerCookie } },
  );
  const emptyDate = MatchListResponseSchema.parse(
    await emptyDateResponse.json(),
  );
  expect(emptyDate.matches.map(({ id }) => id)).not.toContain(matchId);

  const hidden = await fetch(`${baseUrl}/api/v1/matches/${matchId}`, {
    headers: { origin: apiConfig.webOrigin, cookie: strangerCookie },
  });
  expect(hidden.status).toBe(404);

  const hiddenVisibilityUpdate = await fetch(
    `${baseUrl}/api/v1/matches/${matchId}/profile-visibility`,
    {
      method: "PUT",
      headers: {
        origin: apiConfig.webOrigin,
        "content-type": "application/json",
        cookie: strangerCookie,
        "x-csrf-token": strangerCsrf,
      },
      body: JSON.stringify({ visibility: "PUBLIC" }),
    },
  );
  expect(hiddenVisibilityUpdate.status).toBe(404);

  const updatedResponse = await fetch(`${baseUrl}/api/v1/matches/${matchId}`, {
    method: "PATCH",
    headers: {
      origin: apiConfig.webOrigin,
      "content-type": "application/json",
      cookie: ownerCookie,
      "x-csrf-token": ownerCsrf,
    },
    body: JSON.stringify({
      status: "INCOMPLETE",
      notes: "Terminó antes de tiempo",
      participants: [
        { userId: ownerId, outcome: "NO_RESULT", score: 25 },
        { guestName: "Invitado", outcome: "NO_RESULT", score: 20 },
      ],
    }),
  });
  const updated = MatchResponseSchema.parse(await updatedResponse.json());
  expect(updated.match).toMatchObject({
    status: "INCOMPLETE",
    notes: "Terminó antes de tiempo",
    participants: [
      { outcome: "NO_RESULT", score: 25 },
      { outcome: "NO_RESULT", score: 20 },
    ],
  });
});
