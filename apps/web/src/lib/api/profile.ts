import {
  OwnProfileResponseSchema,
  PublicProfileResponseSchema,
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
