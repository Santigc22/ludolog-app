import type {
  FavoriteGameListResponse,
  FavoriteGameResponse,
  MostPlayedFavoritesResponse,
  TopRatedFavoritesResponse,
} from "@ludoteca/contracts";

import { ApplicationError } from "../../errors/application-error.js";
import {
  addFavorite,
  findFavoriteGames,
  findMostPlayedFavorites,
  findTopRatedFavorites,
  removeFavorite,
} from "./favorite.repository.js";

export async function listFavoritesForUser(
  userId: string,
): Promise<FavoriteGameListResponse> {
  return findFavoriteGames(userId);
}

export async function markFavoriteForUser(
  userId: string,
  gameId: string,
): Promise<FavoriteGameResponse> {
  if (!(await addFavorite(userId, gameId))) {
    throw new ApplicationError({
      code: "GAME_NOT_FOUND",
      message: "The game does not exist.",
      statusCode: 404,
    });
  }
  return { gameId, isFavorite: true };
}

export async function unmarkFavoriteForUser(
  userId: string,
  gameId: string,
): Promise<FavoriteGameResponse> {
  await removeFavorite(userId, gameId);
  return { gameId, isFavorite: false };
}

export async function listMostPlayedFavoritesForUser(
  userId: string,
  libraryOnly: boolean,
): Promise<MostPlayedFavoritesResponse> {
  return { games: await findMostPlayedFavorites(userId, libraryOnly) };
}

export async function listTopRatedFavoritesForUser(
  userId: string,
  libraryOnly: boolean,
): Promise<TopRatedFavoritesResponse> {
  return { games: await findTopRatedFavorites(userId, libraryOnly) };
}
