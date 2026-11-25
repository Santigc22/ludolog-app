import {
  GameIdParamsSchema,
  MostPlayedFavoritesQuerySchema,
  TopRatedFavoritesQuerySchema,
  type ErrorResponse,
  type FavoriteGameListResponse,
  type FavoriteGameResponse,
  type GameIdParams,
  type MostPlayedFavoritesResponse,
  type TopRatedFavoritesResponse,
} from "@ludoteca/contracts";
import type { RequestHandler } from "express";

import { ApplicationError } from "../../errors/application-error.js";
import {
  listFavoritesForUser,
  listMostPlayedFavoritesForUser,
  listTopRatedFavoritesForUser,
  markFavoriteForUser,
  unmarkFavoriteForUser,
} from "./favorite.service.js";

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

export const listFavorites: RequestHandler<
  Record<string, never>,
  FavoriteGameListResponse | ErrorResponse
> = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(await listFavoritesForUser(userId(request)));
};

export const listMostPlayedFavorites: RequestHandler<
  Record<string, never>,
  MostPlayedFavoritesResponse | ErrorResponse
> = async (request, response) => {
  const query = MostPlayedFavoritesQuerySchema.safeParse(request.query);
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
    .json(
      await listMostPlayedFavoritesForUser(
        userId(request),
        query.data.libraryOnly,
      ),
    );
};

export const listTopRatedFavorites: RequestHandler<
  Record<string, never>,
  TopRatedFavoritesResponse | ErrorResponse
> = async (request, response) => {
  const query = TopRatedFavoritesQuerySchema.safeParse(request.query);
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
    .json(
      await listTopRatedFavoritesForUser(
        userId(request),
        query.data.libraryOnly,
      ),
    );
};

function gameId(value: unknown): string {
  const params = GameIdParamsSchema.safeParse(value);
  if (!params.success) {
    throw new ApplicationError({
      code: "VALIDATION_ERROR",
      message: "The route parameters are invalid.",
      statusCode: 400,
      details: { fields: params.error.flatten().fieldErrors },
    });
  }
  return params.data.gameId;
}

export const markFavorite: RequestHandler<
  GameIdParams,
  FavoriteGameResponse | ErrorResponse
> = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(await markFavoriteForUser(userId(request), gameId(request.params)));
};

export const unmarkFavorite: RequestHandler<
  GameIdParams,
  FavoriteGameResponse | ErrorResponse
> = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(await unmarkFavoriteForUser(userId(request), gameId(request.params)));
};
