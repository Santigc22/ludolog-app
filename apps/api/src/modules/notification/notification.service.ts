import type {
  AllNotificationsReadResponse,
  NotificationAttentionResponse,
  NotificationListQuery,
  NotificationListResponse,
  NotificationReadResponse,
} from "@ludoteca/contracts";

import { ApplicationError } from "../../errors/application-error.js";
import {
  findNotificationAttention,
  findNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "./notification.repository.js";

export const listNotificationsForUser = (
  userId: string,
  query: NotificationListQuery,
): Promise<NotificationListResponse> => findNotifications(userId, query);

export const getNotificationAttention = (
  userId: string,
): Promise<NotificationAttentionResponse> => findNotificationAttention(userId);

export async function readNotification(
  userId: string,
  notificationId: string,
): Promise<NotificationReadResponse> {
  const result = await markNotificationRead(userId, notificationId);
  if (!result) {
    throw new ApplicationError({
      code: "NOTIFICATION_NOT_FOUND",
      message: "The notification does not exist.",
      statusCode: 404,
    });
  }
  return result;
}

export const readAllNotifications = (
  userId: string,
): Promise<AllNotificationsReadResponse> => markAllNotificationsRead(userId);
