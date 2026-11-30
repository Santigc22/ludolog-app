import { Router } from "express";

import { requireAuth, requireCsrf } from "../../middleware/authentication.js";
import { requirePermission } from "../../middleware/authorization.js";
import { requireWebOrigin } from "../../middleware/require-web-origin.js";
import {
  createMatch,
  acceptMatchInvitation,
  declineMatchInvitation,
  getMatch,
  listAvailableMatchCopies,
  listMatches,
  rateMatch,
  updateMatchProfileVisibility,
  updateMatch,
} from "./match.controller.js";

export const matchRouter = Router();

matchRouter.options("/matches", requireWebOrigin, (_request, response) => {
  response.setHeader("Access-Control-Allow-Methods", "GET, POST");
  response.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, X-CSRF-Token",
  );
  response.sendStatus(204);
});
matchRouter.get("/matches", requireWebOrigin, requireAuth, listMatches);
matchRouter.get(
  "/matches/available-copies",
  requireWebOrigin,
  requireAuth,
  listAvailableMatchCopies,
);
matchRouter.post(
  "/matches",
  requireWebOrigin,
  requireAuth,
  requirePermission("match.create"),
  requireCsrf,
  createMatch,
);

matchRouter.options(
  "/matches/:matchId",
  requireWebOrigin,
  (_request, response) => {
    response.setHeader("Access-Control-Allow-Methods", "GET, PATCH");
    response.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, X-CSRF-Token",
    );
    response.sendStatus(204);
  },
);
matchRouter.get("/matches/:matchId", requireWebOrigin, requireAuth, getMatch);
matchRouter.patch(
  "/matches/:matchId",
  requireWebOrigin,
  requireAuth,
  requirePermission("match.update"),
  requireCsrf,
  updateMatch,
);

matchRouter.options(
  "/matches/:matchId/rating",
  requireWebOrigin,
  (_request, response) => {
    response.setHeader("Access-Control-Allow-Methods", "PUT");
    response.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, X-CSRF-Token",
    );
    response.sendStatus(204);
  },
);
matchRouter.put(
  "/matches/:matchId/rating",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  rateMatch,
);

matchRouter.options(
  "/matches/:matchId/profile-visibility",
  requireWebOrigin,
  (_request, response) => {
    response.setHeader("Access-Control-Allow-Methods", "PUT");
    response.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, X-CSRF-Token",
    );
    response.sendStatus(204);
  },
);
matchRouter.put(
  "/matches/:matchId/profile-visibility",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  updateMatchProfileVisibility,
);

matchRouter.post(
  "/match-invitations/:invitationId/accept",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  acceptMatchInvitation,
);
matchRouter.post(
  "/match-invitations/:invitationId/decline",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  declineMatchInvitation,
);
matchRouter.options(
  "/match-invitations/:invitationId/:action",
  requireWebOrigin,
  (_request, response) => {
    response.setHeader("Access-Control-Allow-Methods", "POST");
    response.setHeader("Access-Control-Allow-Headers", "X-CSRF-Token");
    response.sendStatus(204);
  },
);
