import { Router } from "express";

import { requireAuth, requireCsrf } from "../../middleware/authentication.js";
import { requireWebOrigin } from "../../middleware/require-web-origin.js";
import {
  acceptRequestController,
  cancelRequestController,
  createRequest,
  markRequestsSeenController,
  rejectRequestController,
  removeFriendController,
  socialAttention,
  socialOverview,
  socialUserSearch,
} from "./social.controller.js";

export const socialRouter = Router();

socialRouter.options(
  "/social/*path",
  requireWebOrigin,
  (_request, response) => {
    response.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE");
    response.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, X-CSRF-Token",
    );
    response.sendStatus(204);
  },
);
socialRouter.get("/social", requireWebOrigin, requireAuth, socialOverview);
socialRouter.get(
  "/social/attention",
  requireWebOrigin,
  requireAuth,
  socialAttention,
);
socialRouter.get(
  "/social/users",
  requireWebOrigin,
  requireAuth,
  socialUserSearch,
);
socialRouter.post(
  "/social/friend-requests",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  createRequest,
);
socialRouter.post(
  "/social/friend-requests/mark-seen",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  markRequestsSeenController,
);
socialRouter.post(
  "/social/friend-requests/:relationshipId/accept",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  acceptRequestController,
);
socialRouter.post(
  "/social/friend-requests/:relationshipId/reject",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  rejectRequestController,
);
socialRouter.delete(
  "/social/friend-requests/:relationshipId",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  cancelRequestController,
);
socialRouter.delete(
  "/social/friends/:relationshipId",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  removeFriendController,
);
