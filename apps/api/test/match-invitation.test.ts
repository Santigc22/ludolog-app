import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer, type Server } from "node:http";

import {
  ErrorResponseSchema,
  MatchInvitationMutationResponseSchema,
  MatchListResponseSchema,
  MatchResponseSchema,
  NotificationListResponseSchema,
  PublicProfileMatchListResponseSchema,
  PublicProfileMatchDetailResponseSchema,
  RateMatchResponseSchema,
  RegisterResponseSchema,
} from "@ludoteca/contracts";
import { afterAll, beforeAll, expect, test } from "vitest";

import { app } from "../src/app.js";
import { apiConfig } from "../src/config/environment.js";
import {
  closeDatabase,
  databasePool,
} from "../src/infrastructure/database/index.js";

type TestUser = Readonly<{
  id: string;
  username: string;
  cookie: string;
  csrf: string;
}>;

let server: Server;
let baseUrl: string;
let creator: TestUser;
let friend: TestUser;
let gameId: string;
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
      email: `match-invite-${label}-${suffix}@example.com`,
      username: `match_invite_${label}_${suffix}`,
      displayName: `Invitación ${label}`,
      password: "a sufficiently long invitation testing password",
    }),
  });
  const body = RegisterResponseSchema.parse(await response.json());
  return {
    id: body.user.id,
    username: body.user.username,
    cookie: (response.headers.get("set-cookie") ?? "").split(";", 1)[0]!,
    csrf: body.csrfToken,
  };
}

function headers(user: TestUser, write = false) {
  return {
    origin: apiConfig.webOrigin,
    cookie: user.cookie,
    ...(write
      ? {
          "content-type": "application/json",
          "x-csrf-token": user.csrf,
        }
      : {}),
  };
}

async function createInvitationMatch() {
  const response = await fetch(`${baseUrl}/api/v1/matches`, {
    method: "POST",
    headers: headers(creator, true),
    body: JSON.stringify({
      gameId,
      startedAt: "2026-11-25T19:00:00.000Z",
      location: "Casa de la creadora",
      notes: "Noche de prueba con información compartida",
      participants: [
        { userId: creator.id, outcome: "WIN", score: 10 },
        { invitedUserId: friend.id, outcome: "LOSS", score: 4 },
        { guestName: "Nombre local privado", outcome: "LOSS", score: 2 },
      ],
    }),
  });
  expect(response.status).toBe(201);
  const match = MatchResponseSchema.parse(await response.json()).match;
  matchIds.push(match.id);
  const invitedParticipant = match.participants.find(
    ({ invitedUserId }) => invitedUserId === friend.id,
  );
  expect(invitedParticipant).toMatchObject({
    userId: null,
    invitedUserId: friend.id,
    invitationStatus: "PENDING",
  });
  return match;
}

beforeAll(async () => {
  server = createServer(app);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error();
  baseUrl = `http://127.0.0.1:${address.port}`;
  creator = await register("creator");
  friend = await register("friend");
  await databasePool.query(
    `INSERT INTO friendships (
       requester_user_id, addressee_user_id, status_code, accepted_at
     ) VALUES ($1, $2, 'ACCEPTED', clock_timestamp())`,
    [creator.id, friend.id],
  );
  const game = await databasePool.query<{ id: string }>(
    `INSERT INTO games (
       name, min_players, max_players, classification_code,
       visibility_code, moderation_status_code, created_by_user_id
     ) VALUES ($1, 2, 4, 'OFFICIAL', 'PUBLIC', 'APPROVED', $2)
     RETURNING id`,
    [`Invitation game ${suffix}`, creator.id],
  );
  gameId = game.rows[0]!.id;
});

afterAll(async () => {
  await databasePool.query("DELETE FROM matches WHERE id = ANY($1::uuid[])", [
    matchIds,
  ]);
  await databasePool.query("DELETE FROM games WHERE id = $1", [gameId]);
  await databasePool.query(
    "DELETE FROM audit_logs WHERE actor_user_id = ANY($1::uuid[])",
    [[creator.id, friend.id]],
  );
  await databasePool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [
    [creator.id, friend.id],
  ]);
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  await closeDatabase();
});

test("accepts a friend invitation and exposes one shared read-only match", async () => {
  const created = await createInvitationMatch();

  const beforeResponse = await fetch(
    `${baseUrl}/api/v1/matches?page=1&pageSize=20`,
    { headers: headers(friend) },
  );
  expect(
    MatchListResponseSchema.parse(await beforeResponse.json()).matches,
  ).toHaveLength(0);

  const notificationsResponse = await fetch(
    `${baseUrl}/api/v1/notifications?page=1&pageSize=20&unreadOnly=false`,
    { headers: headers(friend) },
  );
  const invitationNotification = NotificationListResponseSchema.parse(
    await notificationsResponse.json(),
  ).notifications.find(({ type }) => type === "MATCH_INVITATION_RECEIVED");
  expect(invitationNotification).toMatchObject({
    actionPending: true,
    matchInvitation: {
      gameId,
      gameName: `Invitation game ${suffix}`,
      invitationStatus: "PENDING",
      outcome: "LOSS",
      score: 4,
    },
  });

  const acceptResponse = await fetch(
    `${baseUrl}/api/v1/match-invitations/${invitationNotification!.resourceId}/accept`,
    { method: "POST", headers: headers(friend, true) },
  );
  expect(acceptResponse.status).toBe(200);
  expect(
    MatchInvitationMutationResponseSchema.parse(await acceptResponse.json()),
  ).toMatchObject({ status: "ACCEPTED" });

  const ratingResponse = await fetch(
    `${baseUrl}/api/v1/matches/${created.id}/rating`,
    {
      method: "PUT",
      headers: headers(friend, true),
      body: JSON.stringify({ rating: 8.7 }),
    },
  );
  expect(ratingResponse.status).toBe(200);
  expect(RateMatchResponseSchema.parse(await ratingResponse.json())).toEqual({
    gameId,
    rating: 8.7,
  });

  const afterResponse = await fetch(
    `${baseUrl}/api/v1/matches?page=1&pageSize=20`,
    { headers: headers(friend) },
  );
  const shared = MatchListResponseSchema.parse(
    await afterResponse.json(),
  ).matches;
  expect(shared).toHaveLength(1);
  expect(shared[0]).toMatchObject({
    id: created.id,
    canEdit: false,
    visibility: "PRIVATE",
    viewerRating: 8.7,
  });
  expect(shared[0]!.participants).toContainEqual(
    expect.objectContaining({
      userId: friend.id,
      invitedUserId: friend.id,
      invitationStatus: "ACCEPTED",
    }),
  );

  const hiddenFromFriendProfile = await fetch(
    `${baseUrl}/api/v1/profiles/${friend.username}/matches`,
    { headers: headers(creator) },
  );
  expect(
    PublicProfileMatchListResponseSchema.parse(
      await hiddenFromFriendProfile.json(),
    ).matches,
  ).toEqual([]);

  const shareForFriend = await fetch(
    `${baseUrl}/api/v1/matches/${created.id}/profile-visibility`,
    {
      method: "PUT",
      headers: headers(friend, true),
      body: JSON.stringify({ visibility: "PUBLIC" }),
    },
  );
  expect(shareForFriend.status).toBe(200);
  expect(
    MatchResponseSchema.parse(await shareForFriend.json()).match,
  ).toMatchObject({ canEdit: false, visibility: "PUBLIC" });

  const shownOnFriendProfile = await fetch(
    `${baseUrl}/api/v1/profiles/${friend.username}/matches`,
    { headers: headers(creator) },
  );
  expect(
    PublicProfileMatchListResponseSchema.parse(
      await shownOnFriendProfile.json(),
    ).matches,
  ).toEqual([
    expect.objectContaining({
      id: created.id,
      profileOwnerOutcome: "LOSS",
      profileOwnerScore: 4,
    }),
  ]);

  const creatorProfileBeforeSharing = await fetch(
    `${baseUrl}/api/v1/profiles/${creator.username}/matches`,
    { headers: headers(friend) },
  );
  expect(
    PublicProfileMatchListResponseSchema.parse(
      await creatorProfileBeforeSharing.json(),
    ).matches,
  ).toEqual([]);
  const shareForCreator = await fetch(
    `${baseUrl}/api/v1/matches/${created.id}/profile-visibility`,
    {
      method: "PUT",
      headers: headers(creator, true),
      body: JSON.stringify({ visibility: "PUBLIC" }),
    },
  );
  expect(shareForCreator.status).toBe(200);
  const shownOnCreatorProfile = await fetch(
    `${baseUrl}/api/v1/profiles/${creator.username}/matches`,
    { headers: headers(friend) },
  );
  expect(
    PublicProfileMatchListResponseSchema.parse(
      await shownOnCreatorProfile.json(),
    ).matches,
  ).toEqual([expect.objectContaining({ id: created.id })]);

  const friendDetailResponse = await fetch(
    `${baseUrl}/api/v1/profiles/${friend.username}/matches/${created.id}`,
    { headers: headers(creator) },
  );
  expect(friendDetailResponse.status).toBe(200);
  const friendDetail = PublicProfileMatchDetailResponseSchema.parse(
    await friendDetailResponse.json(),
  ).match;
  expect(friendDetail).toMatchObject({
    creatorDetailsVisible: false,
    location: null,
    notes: null,
  });
  expect(friendDetail.participants).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        identity: "PROFILE",
        username: creator.username,
      }),
      expect.objectContaining({
        identity: "PROFILE",
        username: friend.username,
      }),
      expect.objectContaining({
        identity: "GUEST",
        displayName: "Invitado",
        username: null,
      }),
    ]),
  );
  expect(JSON.stringify(friendDetail)).not.toContain("Nombre local privado");

  const creatorDetailResponse = await fetch(
    `${baseUrl}/api/v1/profiles/${creator.username}/matches/${created.id}`,
    { headers: headers(friend) },
  );
  const creatorDetail = PublicProfileMatchDetailResponseSchema.parse(
    await creatorDetailResponse.json(),
  ).match;
  expect(creatorDetail).toMatchObject({
    creatorDetailsVisible: true,
    location: "Casa de la creadora",
    notes: "Noche de prueba con información compartida",
  });

  const hideForCreator = await fetch(
    `${baseUrl}/api/v1/matches/${created.id}/profile-visibility`,
    {
      method: "PUT",
      headers: headers(creator, true),
      body: JSON.stringify({ visibility: "PRIVATE" }),
    },
  );
  expect(hideForCreator.status).toBe(200);
  const friendDetailAfterCreatorHides = await fetch(
    `${baseUrl}/api/v1/profiles/${friend.username}/matches/${created.id}`,
    { headers: headers(creator) },
  );
  const privateCreatorParticipant =
    PublicProfileMatchDetailResponseSchema.parse(
      await friendDetailAfterCreatorHides.json(),
    ).match.participants.find(({ seatOrder }) => seatOrder === 1);
  expect(privateCreatorParticipant).toMatchObject({
    identity: "PRIVATE",
    displayName: "Participante privado",
    username: null,
  });
  const creatorProfileAfterHiding = await fetch(
    `${baseUrl}/api/v1/profiles/${creator.username}/matches`,
    { headers: headers(friend) },
  );
  expect(
    PublicProfileMatchListResponseSchema.parse(
      await creatorProfileAfterHiding.json(),
    ).matches,
  ).toEqual([]);
  const friendProfileStillShared = await fetch(
    `${baseUrl}/api/v1/profiles/${friend.username}/matches`,
    { headers: headers(creator) },
  );
  expect(
    PublicProfileMatchListResponseSchema.parse(
      await friendProfileStillShared.json(),
    ).matches,
  ).toEqual([expect.objectContaining({ id: created.id })]);

  const ownerParticipant = created.participants.find(
    ({ userId }) => userId === creator.id,
  )!;
  const friendParticipant = shared[0]!.participants.find(
    ({ invitedUserId }) => invitedUserId === friend.id,
  )!;
  const editResponse = await fetch(`${baseUrl}/api/v1/matches/${created.id}`, {
    method: "PATCH",
    headers: headers(creator, true),
    body: JSON.stringify({
      participants: [
        {
          participantId: ownerParticipant.id,
          userId: creator.id,
          outcome: "WIN",
          score: 11,
        },
        {
          participantId: friendParticipant.id,
          invitedUserId: friend.id,
          outcome: "LOSS",
          score: 5,
        },
      ],
    }),
  });
  expect(editResponse.status).toBe(200);
  const editedMatch = MatchResponseSchema.parse(
    await editResponse.json(),
  ).match;
  expect(editedMatch.participants).toContainEqual(
    expect.objectContaining({
      userId: friend.id,
      invitedUserId: friend.id,
      invitationStatus: "ACCEPTED",
      score: 5,
    }),
  );

  const forbiddenEdit = await fetch(`${baseUrl}/api/v1/matches/${created.id}`, {
    method: "PATCH",
    headers: headers(friend, true),
    body: JSON.stringify({ notes: "No debo poder editar" }),
  });
  expect(forbiddenEdit.status).toBe(404);
  expect(ErrorResponseSchema.parse(await forbiddenEdit.json()).error.code).toBe(
    "MATCH_NOT_FOUND",
  );

  const ownerAfterEdit = editedMatch.participants.find(
    ({ userId }) => userId === creator.id,
  )!;
  const friendAfterEdit = editedMatch.participants.find(
    ({ invitedUserId }) => invitedUserId === friend.id,
  )!;
  const markIncomplete = await fetch(
    `${baseUrl}/api/v1/matches/${created.id}`,
    {
      method: "PATCH",
      headers: headers(creator, true),
      body: JSON.stringify({
        status: "INCOMPLETE",
        participants: [
          {
            participantId: ownerAfterEdit.id,
            userId: creator.id,
            outcome: "NO_RESULT",
            score: 11,
          },
          {
            participantId: friendAfterEdit.id,
            invitedUserId: friend.id,
            outcome: "NO_RESULT",
            score: 5,
          },
        ],
      }),
    },
  );
  expect(markIncomplete.status).toBe(200);
  const friendAfterIncomplete = await fetch(
    `${baseUrl}/api/v1/matches/${created.id}`,
    { headers: headers(friend) },
  );
  expect(
    MatchResponseSchema.parse(await friendAfterIncomplete.json()).match,
  ).toMatchObject({ status: "INCOMPLETE", visibility: "PRIVATE" });
  const friendProfileAfterIncomplete = await fetch(
    `${baseUrl}/api/v1/profiles/${friend.username}/matches`,
    { headers: headers(creator) },
  );
  expect(
    PublicProfileMatchListResponseSchema.parse(
      await friendProfileAfterIncomplete.json(),
    ).matches,
  ).toEqual([]);
});

test("declining keeps the creator's match without adding it to the invitee", async () => {
  const created = await createInvitationMatch();
  const notificationsResponse = await fetch(
    `${baseUrl}/api/v1/notifications?page=1&pageSize=20&unreadOnly=true`,
    { headers: headers(friend) },
  );
  const pending = NotificationListResponseSchema.parse(
    await notificationsResponse.json(),
  ).notifications.find(
    ({ type, matchInvitation }) =>
      type === "MATCH_INVITATION_RECEIVED" &&
      matchInvitation?.invitationStatus === "PENDING",
  );
  const declineResponse = await fetch(
    `${baseUrl}/api/v1/match-invitations/${pending!.resourceId}/decline`,
    { method: "POST", headers: headers(friend, true) },
  );
  expect(declineResponse.status).toBe(200);

  const friendMatchesResponse = await fetch(
    `${baseUrl}/api/v1/matches?page=1&pageSize=20`,
    { headers: headers(friend) },
  );
  const friendMatches = MatchListResponseSchema.parse(
    await friendMatchesResponse.json(),
  ).matches;
  expect(friendMatches.map(({ id }) => id)).not.toContain(created.id);

  const creatorMatchResponse = await fetch(
    `${baseUrl}/api/v1/matches/${created.id}`,
    { headers: headers(creator) },
  );
  const creatorMatch = MatchResponseSchema.parse(
    await creatorMatchResponse.json(),
  ).match;
  expect(creatorMatch.participants).toContainEqual(
    expect.objectContaining({
      userId: null,
      invitedUserId: friend.id,
      invitationStatus: "DECLINED",
    }),
  );
});
