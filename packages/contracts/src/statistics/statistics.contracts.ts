import { z } from "zod";

import {
  PaginationMetaSchema,
  PaginationQuerySchema,
} from "../common/pagination.contracts.js";

export const PersonalStatisticsSummarySchema = z.object({
  friendCount: z.number().int().nonnegative(),
  completedMatchCount: z.number().int().nonnegative(),
  uniqueGameCount: z.number().int().nonnegative(),
  winCount: z.number().int().nonnegative(),
  winRate: z.number().min(0).max(100).nullable(),
  matchesWithResultCount: z.number().int().nonnegative(),
  totalMinutes: z.number().int().nonnegative(),
  matchesWithDurationCount: z.number().int().nonnegative(),
});

export const PersonalStatisticsSummaryResponseSchema = z.object({
  summary: PersonalStatisticsSummarySchema,
});

export const PersonalStatisticsMonthSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  matchCount: z.number().int().nonnegative(),
  uniqueGameCount: z.number().int().nonnegative(),
  totalMinutes: z.number().int().nonnegative(),
  matchesWithDurationCount: z.number().int().nonnegative(),
});

export const PersonalStatisticsActivityResponseSchema = z.object({
  months: z.array(PersonalStatisticsMonthSchema).length(12),
});

export const PersonalStatisticsGameRankingEntrySchema = z.object({
  gameId: z.uuid(),
  name: z.string().min(1).max(240),
  coverMediaId: z.uuid().nullable(),
  playCount: z.number().int().positive(),
});

export const PersonalStatisticsMostPlayedResponseSchema = z.object({
  games: z.array(PersonalStatisticsGameRankingEntrySchema).max(5),
});

export const PersonalStatisticsGameTableQuerySchema =
  PaginationQuerySchema.extend({
    pageSize: z.coerce.number().int().min(1).max(50).default(10),
  }).strict();

export const PersonalStatisticsGameRowSchema = z.object({
  gameId: z.uuid(),
  name: z.string().min(1).max(240),
  coverMediaId: z.uuid().nullable(),
  matchCount: z.number().int().positive(),
  winCount: z.number().int().nonnegative(),
  lossCount: z.number().int().nonnegative(),
  drawCount: z.number().int().nonnegative(),
  matchesWithResultCount: z.number().int().nonnegative(),
  winRate: z.number().min(0).max(100).nullable(),
  totalMinutes: z.number().int().nonnegative(),
  matchesWithDurationCount: z.number().int().nonnegative(),
});

export const PersonalStatisticsGameTableResponseSchema = z.object({
  games: z.array(PersonalStatisticsGameRowSchema),
  pagination: PaginationMetaSchema,
});

export type PersonalStatisticsSummary = z.infer<
  typeof PersonalStatisticsSummarySchema
>;
export type PersonalStatisticsSummaryResponse = z.infer<
  typeof PersonalStatisticsSummaryResponseSchema
>;
export type PersonalStatisticsMonth = z.infer<
  typeof PersonalStatisticsMonthSchema
>;
export type PersonalStatisticsActivityResponse = z.infer<
  typeof PersonalStatisticsActivityResponseSchema
>;
export type PersonalStatisticsGameRankingEntry = z.infer<
  typeof PersonalStatisticsGameRankingEntrySchema
>;
export type PersonalStatisticsMostPlayedResponse = z.infer<
  typeof PersonalStatisticsMostPlayedResponseSchema
>;
export type PersonalStatisticsGameTableQuery = z.infer<
  typeof PersonalStatisticsGameTableQuerySchema
>;
export type PersonalStatisticsGameRow = z.infer<
  typeof PersonalStatisticsGameRowSchema
>;
export type PersonalStatisticsGameTableResponse = z.infer<
  typeof PersonalStatisticsGameTableResponseSchema
>;
