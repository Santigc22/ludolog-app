import {
  OwnProfileResponseSchema,
  PublicProfileCollectionListResponseSchema,
  PublicProfileMatchDetailResponseSchema,
  PublicProfileResponseSchema,
  PublicProfileMatchListResponseSchema,
  UpdateOwnProfileRequestSchema,
  type UpdateOwnProfileRequest,
} from "@ludoteca/contracts";

import { apiFetch, readBrowserCookie } from "./client";
import { notifySessionChanged } from "./auth";

export function getOwnProfile() {
  return apiFetch("profiles/me", OwnProfileResponseSchema, {
    cache: "no-store",
  });
}

export function getPublicProfile(username: string) {
  return apiFetch(
    `profiles/${encodeURIComponent(username)}`,
    PublicProfileResponseSchema,
    { cache: "no-store" },
  );
}

export function listPublicProfileMatches(
  username: string,
  options?: { page?: number; pageSize?: number },
) {
  const query = new URLSearchParams({
    page: String(options?.page ?? 1),
    pageSize: String(options?.pageSize ?? 6),
  });
  return apiFetch(
    `profiles/${encodeURIComponent(username)}/matches?${query}`,
    PublicProfileMatchListResponseSchema,
    { cache: "no-store" },
  );
}

export function listPublicProfileCollections(
  username: string,
  options?: { page?: number; pageSize?: number },
) {
  const query = new URLSearchParams({
    page: String(options?.page ?? 1),
    pageSize: String(options?.pageSize ?? 12),
  });
  return apiFetch(
    `profiles/${encodeURIComponent(username)}/collections?${query}`,
    PublicProfileCollectionListResponseSchema,
    { cache: "no-store" },
  );
}

export function getPublicProfileMatchDetail(username: string, matchId: string) {
  return apiFetch(
    `profiles/${encodeURIComponent(username)}/matches/${encodeURIComponent(matchId)}`,
    PublicProfileMatchDetailResponseSchema,
    { cache: "no-store" },
  );
}

export async function updateOwnProfile(input: UpdateOwnProfileRequest) {
  const body = UpdateOwnProfileRequestSchema.parse(input);

  const response = await apiFetch("profiles/me", OwnProfileResponseSchema, {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      "x-csrf-token": readBrowserCookie("XSRF-TOKEN") ?? "",
    },
    body: JSON.stringify(body),
  });
  notifySessionChanged();
  return response;
}
