import {
  WishlistGameListResponseSchema,
  WishlistGameResponseSchema,
} from "@ludoteca/contracts";

import { apiFetch, readBrowserCookie } from "./client";

function writeOptions(method: "PUT" | "DELETE") {
  return {
    method,
    headers: { "x-csrf-token": readBrowserCookie("XSRF-TOKEN") ?? "" },
  } as const;
}

export function listWishlistGames() {
  return apiFetch("wishlist", WishlistGameListResponseSchema, {
    cache: "no-store",
  });
}

export function addGameToWishlist(gameId: string) {
  return apiFetch(
    `wishlist/${encodeURIComponent(gameId)}`,
    WishlistGameResponseSchema,
    writeOptions("PUT"),
  );
}

export function removeGameFromWishlist(gameId: string) {
  return apiFetch(
    `wishlist/${encodeURIComponent(gameId)}`,
    WishlistGameResponseSchema,
    writeOptions("DELETE"),
  );
}
