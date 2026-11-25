import {
  FavoriteGameListResponseSchema,
  FavoriteGameResponseSchema,
  MostPlayedFavoritesResponseSchema,
  TopRatedFavoritesResponseSchema,
} from "@ludoteca/contracts";

import { apiFetch, readBrowserCookie } from "./client";

function writeOptions(method: "PUT" | "DELETE") {
  return {
    method,
    headers: { "x-csrf-token": readBrowserCookie("XSRF-TOKEN") ?? "" },
  } as const;
}

export function listFavoriteGames() {
  return apiFetch("favorites", FavoriteGameListResponseSchema, {
    cache: "no-store",
  });
}

export function listMostPlayedFavorites(libraryOnly = false) {
  return apiFetch(
    `favorites/most-played?libraryOnly=${String(libraryOnly)}`,
    MostPlayedFavoritesResponseSchema,
    { cache: "no-store" },
  );
}

export function listTopRatedFavorites(libraryOnly = false) {
  return apiFetch(
    `favorites/top-rated?libraryOnly=${String(libraryOnly)}`,
    TopRatedFavoritesResponseSchema,
    { cache: "no-store" },
  );
}

export function markGameAsFavorite(gameId: string) {
  return apiFetch(
    `favorites/${encodeURIComponent(gameId)}`,
    FavoriteGameResponseSchema,
    writeOptions("PUT"),
  );
}

export function unmarkGameAsFavorite(gameId: string) {
  return apiFetch(
    `favorites/${encodeURIComponent(gameId)}`,
    FavoriteGameResponseSchema,
    writeOptions("DELETE"),
  );
}
