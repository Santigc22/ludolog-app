import {
  AchievementAttentionResponseSchema,
  AchievementCatalogResponseSchema,
  AchievementsSeenResponseSchema,
} from "@ludoteca/contracts";

import { apiFetch, readBrowserCookie } from "./client";

export function getAchievements() {
  return apiFetch("achievements", AchievementCatalogResponseSchema, {
    cache: "no-store",
  });
}

export function getAchievementAttention() {
  return apiFetch(
    "achievements/attention",
    AchievementAttentionResponseSchema,
    { cache: "no-store" },
  );
}

export function markAchievementsSeen() {
  return apiFetch("achievements/mark-seen", AchievementsSeenResponseSchema, {
    method: "POST",
    headers: {
      "x-csrf-token": readBrowserCookie("XSRF-TOKEN") ?? "",
    },
  });
}
