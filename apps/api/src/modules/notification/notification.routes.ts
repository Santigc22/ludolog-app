import { Router } from "express";

import { requireAuth, requireCsrf } from "../../middleware/authentication.js";
import { requireWebOrigin } from "../../middleware/require-web-origin.js";
import {
  listNotifications,
  markAllNotificationsReadController,
  markNotificationReadController,
  notificationAttention,
} from "./notification.controller.js";

export const notificationRouter = Router();

notificationRouter.options(
  "/notifications/{*path}",
  requireWebOrigin,
  (_request, response) => {
    response.setHeader("Access-Control-Allow-Methods", "GET, POST");
    response.setHeader("Access-Control-Allow-Headers", "X-CSRF-Token");
    response.sendStatus(204);
  },
);
notificationRouter.get(
  "/notifications",
  requireWebOrigin,
  requireAuth,
  listNotifications,
);
notificationRouter.get(
  "/notifications/attention",
  requireWebOrigin,
  requireAuth,
  notificationAttention,
);
notificationRouter.post(
  "/notifications/read-all",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  markAllNotificationsReadController,
);
notificationRouter.post(
  "/notifications/:notificationId/read",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  markNotificationReadController,
);
