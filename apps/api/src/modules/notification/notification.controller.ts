import {
  NotificationIdParamsSchema,
  NotificationListQuerySchema,
  type AllNotificationsReadResponse,
  type ErrorResponse,
  type NotificationAttentionResponse,
  type NotificationIdParams,
  type NotificationListResponse,
  type NotificationReadResponse,
} from "@ludoteca/contracts";
import type { RequestHandler } from "express";

import { ApplicationError } from "../../errors/application-error.js";
import {
  getNotificationAttention,
  listNotificationsForUser,
  readAllNotifications,
  readNotification,
} from "./notification.service.js";

function userId(request: Express.Request) {
  if (!request.auth) {
    throw new ApplicationError({
      code: "AUTHENTICATION_REQUIRED",
      message: "Authentication is required.",
      statusCode: 401,
    });
  }
  return request.auth.userId;
}

export const listNotifications: RequestHandler<
  Record<string, never>,
  NotificationListResponse | ErrorResponse
> = async (request, response) => {
  const query = NotificationListQuerySchema.safeParse(request.query);
  if (!query.success) {
    throw new ApplicationError({
      code: "VALIDATION_ERROR",
      message: "The query parameters are invalid.",
      statusCode: 400,
      details: { fields: query.error.flatten().fieldErrors },
    });
  }
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(await listNotificationsForUser(userId(request), query.data));
};

export const notificationAttention: RequestHandler<
  Record<string, never>,
  NotificationAttentionResponse | ErrorResponse
> = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(await getNotificationAttention(userId(request)));
};

export const markNotificationReadController: RequestHandler<
  NotificationIdParams,
  NotificationReadResponse | ErrorResponse
> = async (request, response) => {
  const params = NotificationIdParamsSchema.safeParse(request.params);
  if (!params.success) {
    throw new ApplicationError({
      code: "VALIDATION_ERROR",
      message: "The route parameters are invalid.",
      statusCode: 400,
    });
  }
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(await readNotification(userId(request), params.data.notificationId));
};

export const markAllNotificationsReadController: RequestHandler<
  Record<string, never>,
  AllNotificationsReadResponse | ErrorResponse
> = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(await readAllNotifications(userId(request)));
};
