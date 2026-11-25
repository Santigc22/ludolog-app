import {
  FriendRequestsSeenResponseSchema,
  FriendshipMutationResponseSchema,
  SocialAttentionResponseSchema,
  SocialOverviewResponseSchema,
  SocialUserSearchResponseSchema,
} from "@ludoteca/contracts";

import { apiFetch, readBrowserCookie } from "./client";

function writeOptions(method: "POST" | "DELETE", body?: unknown) {
  return {
    method,
    headers: {
      "content-type": "application/json",
      "x-csrf-token": readBrowserCookie("XSRF-TOKEN") ?? "",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  } as const;
}

export function getSocialOverview() {
  return apiFetch("social", SocialOverviewResponseSchema, {
    cache: "no-store",
  });
}

export function getSocialAttention() {
  return apiFetch("social/attention", SocialAttentionResponseSchema, {
    cache: "no-store",
  });
}

export function searchSocialUsers(query: string) {
  return apiFetch(
    `social/users?q=${encodeURIComponent(query)}`,
    SocialUserSearchResponseSchema,
    { cache: "no-store" },
  );
}

export function sendFriendRequest(targetUserId: string) {
  return apiFetch(
    "social/friend-requests",
    FriendshipMutationResponseSchema,
    writeOptions("POST", { targetUserId }),
  );
}

export function acceptFriendRequest(relationshipId: string) {
  return apiFetch(
    `social/friend-requests/${encodeURIComponent(relationshipId)}/accept`,
    FriendshipMutationResponseSchema,
    writeOptions("POST"),
  );
}

export function rejectFriendRequest(relationshipId: string) {
  return apiFetch(
    `social/friend-requests/${encodeURIComponent(relationshipId)}/reject`,
    FriendshipMutationResponseSchema,
    writeOptions("POST"),
  );
}

export function cancelFriendRequest(relationshipId: string) {
  return apiFetch(
    `social/friend-requests/${encodeURIComponent(relationshipId)}`,
    FriendshipMutationResponseSchema,
    writeOptions("DELETE"),
  );
}

export function removeFriend(relationshipId: string) {
  return apiFetch(
    `social/friends/${encodeURIComponent(relationshipId)}`,
    FriendshipMutationResponseSchema,
    writeOptions("DELETE"),
  );
}

export function markFriendRequestsSeen() {
  return apiFetch(
    "social/friend-requests/mark-seen",
    FriendRequestsSeenResponseSchema,
    writeOptions("POST"),
  );
}
