import type {
  WishlistGameListResponse,
  WishlistGameResponse,
} from "@ludoteca/contracts";

import { ApplicationError } from "../../errors/application-error.js";
import {
  addWishlistGame,
  findWishlistGames,
  removeWishlistGame,
} from "./wishlist.repository.js";

export function listWishlistForUser(
  userId: string,
): Promise<WishlistGameListResponse> {
  return findWishlistGames(userId);
}

export async function addWishlistGameForUser(
  userId: string,
  gameId: string,
): Promise<WishlistGameResponse> {
  const result = await addWishlistGame(userId, gameId);
  if (result.kind === "game_not_found") {
    throw new ApplicationError({
      code: "GAME_NOT_FOUND",
      message: "The game does not exist.",
      statusCode: 404,
    });
  }
  if (result.kind === "game_already_owned") {
    throw new ApplicationError({
      code: "WISHLIST_GAME_ALREADY_OWNED",
      message:
        "A game already present in your collections cannot be wishlisted.",
      statusCode: 409,
    });
  }
  return { gameId, isWishlisted: true };
}

export async function removeWishlistGameForUser(
  userId: string,
  gameId: string,
): Promise<WishlistGameResponse> {
  await removeWishlistGame(userId, gameId);
  return { gameId, isWishlisted: false };
}
