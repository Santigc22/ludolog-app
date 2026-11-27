import {
  CollectionDetailResponseSchema,
  CollectionListResponseSchema,
  CreateCollectionRequestSchema,
  CreateCollectionResponseSchema,
  UpdateCollectionRequestSchema,
  CollectionSharingResponseSchema,
  CollectionInvitationMutationResponseSchema,
  CollectionMembershipMutationResponseSchema,
  PublicCollectionGameListResponseSchema,
  InviteCollectionMemberRequestSchema,
  UpdateCollectionMemberRequestSchema,
  type CreateCollectionRequest,
  type UpdateCollectionRequest,
  type InviteCollectionMemberRequest,
  type UpdateCollectionMemberRequest,
} from "@ludoteca/contracts";

import { apiFetch, readBrowserCookie } from "./client";

function csrfHeaders() {
  return { "x-csrf-token": readBrowserCookie("XSRF-TOKEN") ?? "" };
}

export function listCollections(options?: {
  page?: number;
  pageSize?: number;
  includeArchived?: boolean;
}) {
  const query = new URLSearchParams({
    page: String(options?.page ?? 1),
    pageSize: String(options?.pageSize ?? 20),
    includeArchived: String(options?.includeArchived ?? false),
  });

  return apiFetch(`collections?${query}`, CollectionListResponseSchema, {
    cache: "no-store",
  });
}

export function createCollection(input: CreateCollectionRequest) {
  const body = CreateCollectionRequestSchema.parse(input);

  return apiFetch("collections", CreateCollectionResponseSchema, {
    method: "POST",
    headers: { "content-type": "application/json", ...csrfHeaders() },
    body: JSON.stringify(body),
  });
}

export function getCollection(collectionId: string) {
  return apiFetch(
    `collections/${encodeURIComponent(collectionId)}`,
    CollectionDetailResponseSchema,
    { cache: "no-store" },
  );
}

export function listPublicCollectionGames(
  collectionId: string,
  options?: { page?: number; pageSize?: number; q?: string },
) {
  const query = new URLSearchParams({
    page: String(options?.page ?? 1),
    pageSize: String(options?.pageSize ?? 24),
  });
  if (options?.q?.trim()) query.set("q", options.q.trim());
  return apiFetch(
    `collections/${encodeURIComponent(collectionId)}/public-games?${query}`,
    PublicCollectionGameListResponseSchema,
    { cache: "no-store" },
  );
}

export function updateCollection(
  collectionId: string,
  input: UpdateCollectionRequest,
) {
  const body = UpdateCollectionRequestSchema.parse(input);

  return apiFetch(
    `collections/${encodeURIComponent(collectionId)}`,
    CollectionDetailResponseSchema,
    {
      method: "PATCH",
      headers: { "content-type": "application/json", ...csrfHeaders() },
      body: JSON.stringify(body),
    },
  );
}

export function archiveCollection(collectionId: string) {
  return apiFetch(
    `collections/${encodeURIComponent(collectionId)}/archive`,
    CollectionDetailResponseSchema,
    { method: "POST", headers: csrfHeaders() },
  );
}

export function getCollectionSharing(collectionId: string) {
  return apiFetch(
    `collections/${encodeURIComponent(collectionId)}/sharing`,
    CollectionSharingResponseSchema,
    { cache: "no-store" },
  );
}

export function inviteCollectionMember(
  collectionId: string,
  input: InviteCollectionMemberRequest,
) {
  const body = InviteCollectionMemberRequestSchema.parse(input);
  return apiFetch(
    `collections/${encodeURIComponent(collectionId)}/sharing/invitations`,
    CollectionInvitationMutationResponseSchema,
    {
      method: "POST",
      headers: { "content-type": "application/json", ...csrfHeaders() },
      body: JSON.stringify(body),
    },
  );
}

export function cancelCollectionInvitation(
  collectionId: string,
  invitationId: string,
) {
  return apiFetch(
    `collections/${encodeURIComponent(collectionId)}/sharing/invitations/${encodeURIComponent(invitationId)}`,
    CollectionInvitationMutationResponseSchema,
    { method: "DELETE", headers: csrfHeaders() },
  );
}

export function updateCollectionMemberRole(
  collectionId: string,
  memberUserId: string,
  input: UpdateCollectionMemberRequest,
) {
  const body = UpdateCollectionMemberRequestSchema.parse(input);
  return apiFetch(
    `collections/${encodeURIComponent(collectionId)}/sharing/members/${encodeURIComponent(memberUserId)}`,
    CollectionMembershipMutationResponseSchema,
    {
      method: "PATCH",
      headers: { "content-type": "application/json", ...csrfHeaders() },
      body: JSON.stringify(body),
    },
  );
}

export function removeCollectionMember(
  collectionId: string,
  memberUserId: string,
) {
  return apiFetch(
    `collections/${encodeURIComponent(collectionId)}/sharing/members/${encodeURIComponent(memberUserId)}`,
    CollectionMembershipMutationResponseSchema,
    { method: "DELETE", headers: csrfHeaders() },
  );
}

export function leaveCollection(collectionId: string) {
  return apiFetch(
    `collections/${encodeURIComponent(collectionId)}/sharing/membership`,
    CollectionMembershipMutationResponseSchema,
    { method: "DELETE", headers: csrfHeaders() },
  );
}

function respondToCollectionInvitation(
  invitationId: string,
  action: "accept" | "decline",
) {
  return apiFetch(
    `collection-invitations/${encodeURIComponent(invitationId)}/${action}`,
    CollectionInvitationMutationResponseSchema,
    { method: "POST", headers: csrfHeaders() },
  );
}

export function acceptCollectionInvitation(invitationId: string) {
  return respondToCollectionInvitation(invitationId, "accept");
}

export function declineCollectionInvitation(invitationId: string) {
  return respondToCollectionInvitation(invitationId, "decline");
}
