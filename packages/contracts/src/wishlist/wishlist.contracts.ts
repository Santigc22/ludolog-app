import { z } from "zod";

import { GameSummarySchema } from "../game/game.contracts.js";

export const WishlistGameListResponseSchema = z.object({
  games: z.array(GameSummarySchema),
});

export const WishlistGameResponseSchema = z.object({
  gameId: z.uuid(),
  isWishlisted: z.boolean(),
});

export type WishlistGameListResponse = z.infer<
  typeof WishlistGameListResponseSchema
>;
export type WishlistGameResponse = z.infer<typeof WishlistGameResponseSchema>;
