import {
  GameIdParamsSchema,
  type ErrorResponse,
  type GameIdParams,
  type WishlistGameListResponse,
  type WishlistGameResponse,
} from "@ludoteca/contracts";
import type { RequestHandler } from "express";

import { ApplicationError } from "../../errors/application-error.js";
import {
  addWishlistGameForUser,
  listWishlistForUser,
  removeWishlistGameForUser,
} from "./wishlist.service.js";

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

function gameId(value: unknown) {
  const parsed = GameIdParamsSchema.safeParse(value);
  if (!parsed.success) {
    throw new ApplicationError({
      code: "VALIDATION_ERROR",
      message: "The route parameters are invalid.",
      statusCode: 400,
      details: { fields: parsed.error.flatten().fieldErrors },
    });
  }
  return parsed.data.gameId;
}

export const listWishlist: RequestHandler<
  Record<string, never>,
  WishlistGameListResponse | ErrorResponse
> = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(await listWishlistForUser(userId(request)));
};

export const addWishlist: RequestHandler<
  GameIdParams,
  WishlistGameResponse | ErrorResponse
> = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(
      await addWishlistGameForUser(userId(request), gameId(request.params)),
    );
};

export const removeWishlist: RequestHandler<
  GameIdParams,
  WishlistGameResponse | ErrorResponse
> = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(
      await removeWishlistGameForUser(userId(request), gameId(request.params)),
    );
};
