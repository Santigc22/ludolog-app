import { Router } from "express";

import { requireAuth, requireCsrf } from "../../middleware/authentication.js";
import { requireWebOrigin } from "../../middleware/require-web-origin.js";
import {
  listFavorites,
  listMostPlayedFavorites,
  listTopRatedFavorites,
  markFavorite,
  unmarkFavorite,
} from "./favorite.controller.js";

export const favoriteRouter = Router();

favoriteRouter.get("/favorites", requireWebOrigin, requireAuth, listFavorites);
favoriteRouter.get(
  "/favorites/most-played",
  requireWebOrigin,
  requireAuth,
  listMostPlayedFavorites,
);
favoriteRouter.get(
  "/favorites/top-rated",
  requireWebOrigin,
  requireAuth,
  listTopRatedFavorites,
);
favoriteRouter.options(
  "/favorites/:gameId",
  requireWebOrigin,
  (_request, response) => {
    response.setHeader("Access-Control-Allow-Methods", "PUT, DELETE");
    response.setHeader("Access-Control-Allow-Headers", "X-CSRF-Token");
    response.sendStatus(204);
  },
);
favoriteRouter.put(
  "/favorites/:gameId",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  markFavorite,
);
favoriteRouter.delete(
  "/favorites/:gameId",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  unmarkFavorite,
);
