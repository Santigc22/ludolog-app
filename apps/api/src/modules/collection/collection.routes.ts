import { Router } from "express";

import {
  optionalAuth,
  requireAuth,
  requireCsrf,
} from "../../middleware/authentication.js";
import { requirePermission } from "../../middleware/authorization.js";
import { requireWebOrigin } from "../../middleware/require-web-origin.js";
import {
  archiveCollection,
  createCollection,
  getCollection,
  listPublicCollectionGames,
  listCollections,
  updateCollection,
} from "./collection.controller.js";
import {
  acceptCollectionInvitation,
  cancelCollectionInvitationController,
  declineCollectionInvitation,
  getCollectionSharing,
  inviteCollectionMemberController,
  leaveCollectionController,
  removeCollectionMemberController,
  updateCollectionMemberController,
} from "./collection-sharing.controller.js";

export const collectionRouter = Router();

collectionRouter.options(
  "/collections",
  requireWebOrigin,
  (_request, response) => {
    response.setHeader("Access-Control-Allow-Methods", "GET, POST");
    response.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, X-CSRF-Token",
    );
    response.sendStatus(204);
  },
);

collectionRouter.get(
  "/collections",
  requireWebOrigin,
  requireAuth,
  listCollections,
);

collectionRouter.options(
  "/collections/:collectionId",
  requireWebOrigin,
  (_request, response) => {
    response.setHeader("Access-Control-Allow-Methods", "GET, PATCH, POST");
    response.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, X-CSRF-Token",
    );
    response.sendStatus(204);
  },
);

collectionRouter.get(
  "/collections/:collectionId",
  requireWebOrigin,
  optionalAuth,
  getCollection,
);

collectionRouter.get(
  "/collections/:collectionId/public-games",
  requireWebOrigin,
  listPublicCollectionGames,
);

collectionRouter.patch(
  "/collections/:collectionId",
  requireWebOrigin,
  requireAuth,
  requirePermission("collection.update"),
  requireCsrf,
  updateCollection,
);

collectionRouter.options(
  "/collections/:collectionId/archive",
  requireWebOrigin,
  (_request, response) => {
    response.setHeader("Access-Control-Allow-Methods", "POST");
    response.setHeader("Access-Control-Allow-Headers", "X-CSRF-Token");
    response.sendStatus(204);
  },
);

collectionRouter.post(
  "/collections/:collectionId/archive",
  requireWebOrigin,
  requireAuth,
  requirePermission("collection.archive"),
  requireCsrf,
  archiveCollection,
);

collectionRouter.post(
  "/collections",
  requireWebOrigin,
  requireAuth,
  requirePermission("collection.create"),
  requireCsrf,
  createCollection,
);

collectionRouter.options(
  [
    "/collections/:collectionId/sharing",
    "/collections/:collectionId/sharing/{*path}",
    "/collection-invitations/:invitationId/:action",
  ],
  requireWebOrigin,
  (_request, response) => {
    response.setHeader(
      "Access-Control-Allow-Methods",
      "GET, POST, PATCH, DELETE",
    );
    response.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, X-CSRF-Token",
    );
    response.sendStatus(204);
  },
);
collectionRouter.get(
  "/collections/:collectionId/sharing",
  requireWebOrigin,
  requireAuth,
  getCollectionSharing,
);
collectionRouter.post(
  "/collections/:collectionId/sharing/invitations",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  inviteCollectionMemberController,
);
collectionRouter.delete(
  "/collections/:collectionId/sharing/invitations/:invitationId",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  cancelCollectionInvitationController,
);
collectionRouter.patch(
  "/collections/:collectionId/sharing/members/:memberUserId",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  updateCollectionMemberController,
);
collectionRouter.delete(
  "/collections/:collectionId/sharing/members/:memberUserId",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  removeCollectionMemberController,
);
collectionRouter.delete(
  "/collections/:collectionId/sharing/membership",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  leaveCollectionController,
);
collectionRouter.post(
  "/collection-invitations/:invitationId/accept",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  acceptCollectionInvitation,
);
collectionRouter.post(
  "/collection-invitations/:invitationId/decline",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  declineCollectionInvitation,
);
