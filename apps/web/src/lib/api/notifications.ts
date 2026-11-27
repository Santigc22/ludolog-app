import {
  AllNotificationsReadResponseSchema,
  NotificationAttentionResponseSchema,
  NotificationListResponseSchema,
  NotificationReadResponseSchema,
} from "@ludoteca/contracts";

import { apiFetch, readBrowserCookie } from "./client";

function postOptions() {
  return {
    method: "POST",
    headers: { "x-csrf-token": readBrowserCookie("XSRF-TOKEN") ?? "" },
  } as const;
}

export function listNotifications({
  page = 1,
  pageSize = 20,
  unreadOnly = false,
} = {}) {
  const query = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
    unreadOnly: String(unreadOnly),
  });
  return apiFetch(
    `notifications?${query.toString()}`,
    NotificationListResponseSchema,
    { cache: "no-store" },
  );
}

export function getNotificationAttention() {
  return apiFetch(
    "notifications/attention",
    NotificationAttentionResponseSchema,
    {
      cache: "no-store",
    },
  );
}

export function markNotificationRead(notificationId: string) {
  return apiFetch(
    `notifications/${encodeURIComponent(notificationId)}/read`,
    NotificationReadResponseSchema,
    postOptions(),
  );
}

export function markAllNotificationsRead() {
  return apiFetch(
    "notifications/read-all",
    AllNotificationsReadResponseSchema,
    postOptions(),
  );
}
