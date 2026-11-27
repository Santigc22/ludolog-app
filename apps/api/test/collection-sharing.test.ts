import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer, type Server } from "node:http";

import {
  CollectionInvitationMutationResponseSchema,
  CollectionListResponseSchema,
  CollectionMembershipMutationResponseSchema,
  CollectionSharingResponseSchema,
  ErrorResponseSchema,
  NotificationListResponseSchema,
  RegisterResponseSchema,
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
  cookie: string;
  csrf: string;
}>;

let server: Server;
let baseUrl: string;
let owner: Identity;
let reader: Identity;
let outsider: Identity;
let collectionId: string;
const suffix = randomUUID().slice(0, 8);

async function register(label: string): Promise<Identity> {
  const email = `sharing-${label}-${suffix}@example.com`;
  const response = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: "POST",
    headers: {
      origin: apiConfig.webOrigin,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      email,
      username: `sharing_${label}_${suffix}`,
      displayName: `Sharing ${label}`,
      password: "a sufficiently long sharing password",
    }),
  });
  const body = RegisterResponseSchema.parse(await response.json());
  return {
    id: body.user.id,
    email,
    cookie: (response.headers.get("set-cookie") ?? "").split(";", 1)[0]!,
    csrf: body.csrfToken,
  };
}

function readHeaders(identity: Identity) {
  return { origin: apiConfig.webOrigin, cookie: identity.cookie };
}

function writeHeaders(identity: Identity) {
  return {
    ...readHeaders(identity),
    "content-type": "application/json",
    "x-csrf-token": identity.csrf,
  };
}

beforeAll(async () => {
  server = createServer(app);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error();
  baseUrl = `http://127.0.0.1:${address.port}`;

  owner = await register("owner");
  reader = await register("reader");
  outsider = await register("outsider");

  await databasePool.query(
    `INSERT INTO friendships (
       requester_user_id, addressee_user_id, status_code, accepted_at
     ) VALUES ($1, $2, 'ACCEPTED', clock_timestamp())`,
    [owner.id, reader.id],
  );
  const collection = await databasePool.query<{ id: string }>(
    `INSERT INTO collections (
       type_code, status_code, name, visibility_code, created_by_user_id
     ) VALUES ('PERSONAL', 'ACTIVE', $1, 'PRIVATE', $2)
     RETURNING id`,
    [`Shared shelf ${suffix}`, owner.id],
  );
  collectionId = collection.rows[0]!.id;
  await databasePool.query(
    `INSERT INTO collection_members (collection_id, user_id, role_code)
     VALUES ($1, $2, 'OWNER')`,
    [collectionId, owner.id],
  );
});

afterAll(async () => {
  await databasePool.query("DELETE FROM collections WHERE id = $1", [
    collectionId,
  ]);
  await databasePool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [
    [owner.id, reader.id, outsider.id],
  ]);
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  await closeDatabase();
});

test("only lets the owner invite an accepted friend", async () => {
  const outsiderResponse = await fetch(
    `${baseUrl}/api/v1/collections/${collectionId}/sharing/invitations`,
    {
      method: "POST",
      headers: writeHeaders(owner),
      body: JSON.stringify({ userId: outsider.id, role: "VIEWER" }),
    },
  );
  const nonOwnerResponse = await fetch(
    `${baseUrl}/api/v1/collections/${collectionId}/sharing/invitations`,
    {
      method: "POST",
      headers: writeHeaders(reader),
      body: JSON.stringify({ userId: owner.id, role: "VIEWER" }),
    },
  );

  expect(outsiderResponse.status).toBe(400);
  expect(
    ErrorResponseSchema.parse(await outsiderResponse.json()).error.code,
  ).toBe("COLLECTION_INVITEE_NOT_FRIEND");
  expect(nonOwnerResponse.status).toBe(404);
});

test("invites a reader through notifications and grants read-only membership", async () => {
  const inviteResponse = await fetch(
    `${baseUrl}/api/v1/collections/${collectionId}/sharing/invitations`,
    {
      method: "POST",
      headers: writeHeaders(owner),
      body: JSON.stringify({ userId: reader.id, role: "VIEWER" }),
    },
  );
  const invitation = CollectionInvitationMutationResponseSchema.parse(
    await inviteResponse.json(),
  );
  expect(inviteResponse.status).toBe(201);
  expect(invitation.status).toBe("PENDING");

  const notificationsResponse = await fetch(
    `${baseUrl}/api/v1/notifications?page=1&pageSize=20&unreadOnly=true`,
    { headers: readHeaders(reader) },
  );
  const notifications = NotificationListResponseSchema.parse(
    await notificationsResponse.json(),
  );
  expect(notifications.notifications[0]).toMatchObject({
    type: "COLLECTION_INVITATION_RECEIVED",
    resourceId: invitation.invitationId,
    actionPending: true,
    collectionInvitation: {
      collectionId,
      role: "VIEWER",
      invitationStatus: "PENDING",
    },
  });

  const acceptResponse = await fetch(
    `${baseUrl}/api/v1/collection-invitations/${invitation.invitationId}/accept`,
    { method: "POST", headers: writeHeaders(reader) },
  );
  expect(
    CollectionInvitationMutationResponseSchema.parse(
      await acceptResponse.json(),
    ),
  ).toEqual({ invitationId: invitation.invitationId, status: "ACCEPTED" });

  const listResponse = await fetch(
    `${baseUrl}/api/v1/collections?page=1&pageSize=20`,
    { headers: readHeaders(reader) },
  );
  const list = CollectionListResponseSchema.parse(await listResponse.json());
  expect(list.collections).toContainEqual(
    expect.objectContaining({ id: collectionId, effectiveRole: "VIEWER" }),
  );

  const sharingResponse = await fetch(
    `${baseUrl}/api/v1/collections/${collectionId}/sharing`,
    { headers: readHeaders(reader) },
  );
  const sharing = CollectionSharingResponseSchema.parse(
    await sharingResponse.json(),
  );
  expect(sharing).toMatchObject({
    viewerRole: "VIEWER",
    canManageMembers: false,
    pendingInvitations: [],
  });
  expect(sharing.members).toHaveLength(2);

  const editResponse = await fetch(
    `${baseUrl}/api/v1/collections/${collectionId}`,
    {
      method: "PATCH",
      headers: writeHeaders(reader),
      body: JSON.stringify({ name: "Reader cannot rename" }),
    },
  );
  expect(editResponse.status).toBe(403);
});

test("lets the owner promote a reader to manager and the member leave", async () => {
  const promoteResponse = await fetch(
    `${baseUrl}/api/v1/collections/${collectionId}/sharing/members/${reader.id}`,
    {
      method: "PATCH",
      headers: writeHeaders(owner),
      body: JSON.stringify({ role: "MANAGER" }),
    },
  );
  expect(
    CollectionMembershipMutationResponseSchema.parse(
      await promoteResponse.json(),
    ),
  ).toMatchObject({
    collectionId,
    userId: reader.id,
    membership: "ACTIVE",
    role: "MANAGER",
  });

  const editResponse = await fetch(
    `${baseUrl}/api/v1/collections/${collectionId}`,
    {
      method: "PATCH",
      headers: writeHeaders(reader),
      body: JSON.stringify({ description: "Managed by an invited friend" }),
    },
  );
  expect(editResponse.status).toBe(200);

  const leaveResponse = await fetch(
    `${baseUrl}/api/v1/collections/${collectionId}/sharing/membership`,
    { method: "DELETE", headers: writeHeaders(reader) },
  );
  expect(
    CollectionMembershipMutationResponseSchema.parse(
      await leaveResponse.json(),
    ),
  ).toMatchObject({
    collectionId,
    userId: reader.id,
    membership: "LEFT",
    role: null,
  });

  const listResponse = await fetch(
    `${baseUrl}/api/v1/collections?page=1&pageSize=20`,
    { headers: readHeaders(reader) },
  );
  const list = CollectionListResponseSchema.parse(await listResponse.json());
  expect(list.collections).not.toContainEqual(
    expect.objectContaining({ id: collectionId }),
  );
});
