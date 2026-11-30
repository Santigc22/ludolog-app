import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer, type Server } from "node:http";

import {
  AllNotificationsReadResponseSchema,
  FriendRequestsSeenResponseSchema,
  FriendshipMutationResponseSchema,
  NotificationAttentionResponseSchema,
  NotificationListResponseSchema,
  NotificationReadResponseSchema,
  RegisterResponseSchema,
  SocialAttentionResponseSchema,
  SocialOverviewResponseSchema,
  SocialUserSearchResponseSchema,
} from "@ludoteca/contracts";
import { afterAll, beforeAll, expect, test } from "vitest";

import { app } from "../src/app.js";
import { apiConfig } from "../src/config/environment.js";
import {
  closeDatabase,
  databasePool,
} from "../src/infrastructure/database/index.js";
import { findReadableMedia } from "../src/modules/media/media.repository.js";

type TestUser = Readonly<{
  id: string;
  username: string;
  cookie: string;
  csrf: string;
}>;

let server: Server;
let baseUrl: string;
const users: TestUser[] = [];
const suffix = randomUUID().slice(0, 8);
const avatarMediaId = randomUUID();

async function register(label: string): Promise<TestUser> {
  const response = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: "POST",
    headers: {
      origin: apiConfig.webOrigin,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      email: `social-${label}-${suffix}@example.com`,
      username: `social_${label}_${suffix}`,
      displayName: `Social ${label}`,
      password: "a sufficiently long social testing password",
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

function readHeaders(user: TestUser) {
  return { origin: apiConfig.webOrigin, cookie: user.cookie };
}

function writeHeaders(user: TestUser) {
  return {
    ...readHeaders(user),
    "content-type": "application/json",
    "x-csrf-token": user.csrf,
  };
}

beforeAll(async () => {
  server = createServer(app);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error();
  baseUrl = `http://127.0.0.1:${address.port}`;
  users.push(
    await register("alice"),
    await register("bob"),
    await register("carol"),
  );
  await databasePool.query(
    `INSERT INTO media_assets (
       id, purpose_code, primary_object_key, thumbnail_object_key,
       mime_type, byte_size, width, height, checksum_sha256,
       created_by_user_id
     ) VALUES ($1, 'USER_AVATAR', $2, $3, 'image/webp', 10, 64, 64, $4, $5)`,
    [
      avatarMediaId,
      `social/${suffix}/avatar.webp`,
      `social/${suffix}/avatar-thumbnail.webp`,
      "a".repeat(64),
      users[1]!.id,
    ],
  );
  await databasePool.query(
    "UPDATE profiles SET avatar_media_id = $1 WHERE user_id = $2",
    [avatarMediaId, users[1]!.id],
  );
});

afterAll(async () => {
  await databasePool.query("DELETE FROM media_assets WHERE id = $1", [
    avatarMediaId,
  ]);
  await databasePool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [
    users.map(({ id }) => id),
  ]);
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  await closeDatabase();
});

test("searches users and completes a friend request flow", async () => {
  const [alice, bob] = users as [TestUser, TestUser, TestUser];
  const searchResponse = await fetch(
    `${baseUrl}/api/v1/social/users?q=${encodeURIComponent(bob.username.slice(0, 12))}`,
    { headers: readHeaders(alice) },
  );
  const search = SocialUserSearchResponseSchema.parse(
    await searchResponse.json(),
  );
  expect(search.users).toContainEqual(
    expect.objectContaining({
      id: bob.id,
      relation: "NONE",
      avatarMediaId: null,
    }),
  );

  const sentResponse = await fetch(`${baseUrl}/api/v1/social/friend-requests`, {
    method: "POST",
    headers: writeHeaders(alice),
    body: JSON.stringify({ targetUserId: bob.id }),
  });
  expect(sentResponse.status).toBe(201);
  const sent = FriendshipMutationResponseSchema.parse(
    await sentResponse.json(),
  );
  expect(sent.relation).toBe("OUTGOING_PENDING");

  const notificationListResponse = await fetch(
    `${baseUrl}/api/v1/notifications?page=1&pageSize=20&unreadOnly=false`,
    { headers: readHeaders(bob) },
  );
  const notificationList = NotificationListResponseSchema.parse(
    await notificationListResponse.json(),
  );
  expect(notificationList.unreadCount).toBe(1);
  expect(notificationList.notifications[0]).toEqual(
    expect.objectContaining({
      type: "FRIEND_REQUEST_RECEIVED",
      resourceId: sent.relationshipId,
      actionPending: true,
      readAt: null,
    }),
  );

  const attentionResponse = await fetch(`${baseUrl}/api/v1/social/attention`, {
    headers: readHeaders(bob),
  });
  expect(
    SocialAttentionResponseSchema.parse(await attentionResponse.json()),
  ).toEqual({ unseenIncomingRequestCount: 1 });

  const bobOverviewResponse = await fetch(`${baseUrl}/api/v1/social`, {
    headers: readHeaders(bob),
  });
  const bobOverview = SocialOverviewResponseSchema.parse(
    await bobOverviewResponse.json(),
  );
  expect(bobOverview.incomingRequests[0]).toEqual(
    expect.objectContaining({
      relationshipId: sent.relationshipId,
      user: expect.objectContaining({ id: alice.id }),
    }),
  );

  const seenResponse = await fetch(
    `${baseUrl}/api/v1/social/friend-requests/mark-seen`,
    { method: "POST", headers: writeHeaders(bob) },
  );
  expect(
    FriendRequestsSeenResponseSchema.parse(await seenResponse.json()),
  ).toEqual({ markedSeen: true });

  const acceptedResponse = await fetch(
    `${baseUrl}/api/v1/social/friend-requests/${sent.relationshipId}/accept`,
    { method: "POST", headers: writeHeaders(bob) },
  );
  expect(
    FriendshipMutationResponseSchema.parse(await acceptedResponse.json()),
  ).toEqual({ relationshipId: sent.relationshipId, relation: "FRIEND" });

  const socialAchievements = await databasePool.query<{
    user_id: string;
    achievement_count: number;
  }>(
    `SELECT user_id, COUNT(*)::integer AS achievement_count
     FROM user_achievements
     WHERE user_id = ANY($1::uuid[])
       AND achievement_code = 'SOCIAL_SHARED_TABLE'
     GROUP BY user_id`,
    [[alice.id, bob.id]],
  );
  expect(
    new Map(
      socialAchievements.rows.map(({ user_id, achievement_count }) => [
        user_id,
        achievement_count,
      ]),
    ),
  ).toEqual(
    new Map([
      [alice.id, 1],
      [bob.id, 1],
    ]),
  );

  const aliceNotificationsResponse = await fetch(
    `${baseUrl}/api/v1/notifications?page=1&pageSize=20&unreadOnly=true`,
    { headers: readHeaders(alice) },
  );
  const aliceNotifications = NotificationListResponseSchema.parse(
    await aliceNotificationsResponse.json(),
  );
  expect(aliceNotifications.notifications[0]).toEqual(
    expect.objectContaining({
      type: "FRIEND_REQUEST_ACCEPTED",
      actor: expect.objectContaining({ id: bob.id }),
      readAt: null,
    }),
  );
  const acceptedNotificationId = aliceNotifications.notifications[0]!.id;
  const readResponse = await fetch(
    `${baseUrl}/api/v1/notifications/${acceptedNotificationId}/read`,
    { method: "POST", headers: writeHeaders(alice) },
  );
  expect(
    NotificationReadResponseSchema.parse(await readResponse.json()),
  ).toEqual({ notificationId: acceptedNotificationId, read: true });
  await databasePool.query(
    `INSERT INTO notifications (
       recipient_user_id, actor_user_id, type_code, resource_type, resource_id
     ) VALUES ($1, $2, 'FRIEND_REQUEST_ACCEPTED', 'FRIENDSHIP', $3)`,
    [alice.id, bob.id, sent.relationshipId],
  );
  const readAllResponse = await fetch(
    `${baseUrl}/api/v1/notifications/read-all`,
    { method: "POST", headers: writeHeaders(alice) },
  );
  expect(
    AllNotificationsReadResponseSchema.parse(await readAllResponse.json()),
  ).toEqual({ markedCount: 1 });
  const notificationAttentionResponse = await fetch(
    `${baseUrl}/api/v1/notifications/attention`,
    { headers: readHeaders(alice) },
  );
  expect(
    NotificationAttentionResponseSchema.parse(
      await notificationAttentionResponse.json(),
    ),
  ).toEqual({ unreadCount: 0 });

  for (const user of [alice, bob]) {
    const response = await fetch(`${baseUrl}/api/v1/social`, {
      headers: readHeaders(user),
    });
    const overview = SocialOverviewResponseSchema.parse(await response.json());
    expect(overview.friends).toHaveLength(1);
    if (user.id === alice.id) {
      expect(overview.friends[0]?.user.avatarMediaId).toBe(avatarMediaId);
    }
  }
  expect((await findReadableMedia(avatarMediaId, alice.id))?.is_allowed).toBe(
    true,
  );

  const removedResponse = await fetch(
    `${baseUrl}/api/v1/social/friends/${sent.relationshipId}`,
    { method: "DELETE", headers: writeHeaders(alice) },
  );
  expect(
    FriendshipMutationResponseSchema.parse(await removedResponse.json()),
  ).toEqual({ relationshipId: sent.relationshipId, relation: "NONE" });
});

test("allows outgoing cancellation and incoming rejection", async () => {
  const [alice, , carol] = users as [TestUser, TestUser, TestUser];
  const send = async (sender: TestUser, receiver: TestUser) => {
    const response = await fetch(`${baseUrl}/api/v1/social/friend-requests`, {
      method: "POST",
      headers: writeHeaders(sender),
      body: JSON.stringify({ targetUserId: receiver.id }),
    });
    return FriendshipMutationResponseSchema.parse(await response.json());
  };

  const outgoing = await send(alice, carol);
  const cancelledResponse = await fetch(
    `${baseUrl}/api/v1/social/friend-requests/${outgoing.relationshipId}`,
    { method: "DELETE", headers: writeHeaders(alice) },
  );
  expect(
    FriendshipMutationResponseSchema.parse(await cancelledResponse.json())
      .relation,
  ).toBe("NONE");

  const incoming = await send(carol, alice);
  const rejectedResponse = await fetch(
    `${baseUrl}/api/v1/social/friend-requests/${incoming.relationshipId}/reject`,
    { method: "POST", headers: writeHeaders(alice) },
  );
  expect(
    FriendshipMutationResponseSchema.parse(await rejectedResponse.json())
      .relation,
  ).toBe("NONE");
});
