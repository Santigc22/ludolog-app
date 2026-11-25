import { z } from "zod";

import { GameSummarySchema } from "../game/game.contracts.js";

export const FavoriteGameListResponseSchema = z.object({
  games: z.array(GameSummarySchema),
});

export const FavoriteGameResponseSchema = z.object({
  gameId: z.uuid(),
  isFavorite: z.boolean(),
});

export const MostPlayedFavoritesQuerySchema = z
  .object({
    libraryOnly: z
      .enum(["true", "false"])
      .optional()
      .default("false")
      .transform((value) => value === "true"),
  })
  .strict();

export const MostPlayedFavoriteSchema = z.object({
  game: GameSummarySchema,
  playCount: z.number().int().positive(),
});

export const MostPlayedFavoritesResponseSchema = z.object({
  games: z.array(MostPlayedFavoriteSchema).max(10),
});

export const TopRatedFavoritesQuerySchema = z
  .object({
    libraryOnly: z
      .enum(["true", "false"])
      .optional()
      .default("false")
      .transform((value) => value === "true"),
  })
  .strict();

export const TopRatedFavoriteSchema = z.object({
  game: GameSummarySchema,
  playCount: z.number().int().nonnegative(),
});

export const TopRatedFavoritesResponseSchema = z.object({
  games: z.array(TopRatedFavoriteSchema).max(10),
});

export type FavoriteGameListResponse = z.infer<
  typeof FavoriteGameListResponseSchema
>;
export type FavoriteGameResponse = z.infer<typeof FavoriteGameResponseSchema>;
export type MostPlayedFavoritesQuery = z.output<
  typeof MostPlayedFavoritesQuerySchema
>;
export type MostPlayedFavorite = z.infer<typeof MostPlayedFavoriteSchema>;
export type MostPlayedFavoritesResponse = z.infer<
  typeof MostPlayedFavoritesResponseSchema
>;
export type TopRatedFavoritesQuery = z.output<
  typeof TopRatedFavoritesQuerySchema
>;
export type TopRatedFavorite = z.infer<typeof TopRatedFavoriteSchema>;
export type TopRatedFavoritesResponse = z.infer<
  typeof TopRatedFavoritesResponseSchema
>;
