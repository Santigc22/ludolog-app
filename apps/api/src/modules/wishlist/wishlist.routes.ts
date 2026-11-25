import { Router } from "express";

import { requireAuth, requireCsrf } from "../../middleware/authentication.js";
import { requireWebOrigin } from "../../middleware/require-web-origin.js";
import {
  addWishlist,
  listWishlist,
  removeWishlist,
} from "./wishlist.controller.js";

export const wishlistRouter = Router();

wishlistRouter.get("/wishlist", requireWebOrigin, requireAuth, listWishlist);
wishlistRouter.options(
  "/wishlist/:gameId",
  requireWebOrigin,
  (_request, response) => {
    response.setHeader("Access-Control-Allow-Methods", "PUT, DELETE");
    response.setHeader("Access-Control-Allow-Headers", "X-CSRF-Token");
    response.sendStatus(204);
  },
);
wishlistRouter.put(
  "/wishlist/:gameId",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  addWishlist,
);
wishlistRouter.delete(
  "/wishlist/:gameId",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  removeWishlist,
);
