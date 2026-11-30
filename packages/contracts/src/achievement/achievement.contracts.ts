import { z } from "zod";

export const AchievementCategorySchema = z.enum([
  "COLLECTION",
  "MATCHES",
  "VICTORIES",
  "SOCIAL",
]);

export const AchievementMetricSchema = z.enum([
  "OWNED_DISTINCT_GAMES",
  "COMPLETED_MATCHES",
  "WINS",
  "ACCEPTED_FRIENDS",
]);

export const AchievementSchema = z.object({
  code: z.string().min(1).max(80),
  category: AchievementCategorySchema,
  metric: AchievementMetricSchema,
  name: z.string().min(1).max(140),
  description: z.string().min(1).max(400),
  badgeKey: z.string().min(1).max(100),
  threshold: z.number().int().positive(),
  progress: z.number().int().nonnegative(),
  progressPercentage: z.number().int().min(0).max(100),
  unlocked: z.boolean(),
  unlockedAt: z.iso.datetime().nullable(),
});

export const AchievementCatalogResponseSchema = z.object({
  achievements: z.array(AchievementSchema),
  summary: z.object({
    totalCount: z.number().int().nonnegative(),
    unlockedCount: z.number().int().nonnegative(),
    progressPercentage: z.number().int().min(0).max(100),
  }),
});

export const AchievementAttentionResponseSchema = z.object({
  unseenCount: z.number().int().nonnegative(),
});

export const AchievementsSeenResponseSchema = z.object({
  markedSeen: z.literal(true),
});

export type AchievementCategory = z.infer<typeof AchievementCategorySchema>;
export type AchievementMetric = z.infer<typeof AchievementMetricSchema>;
export type Achievement = z.infer<typeof AchievementSchema>;
export type AchievementCatalogResponse = z.infer<
  typeof AchievementCatalogResponseSchema
>;
export type AchievementAttentionResponse = z.infer<
  typeof AchievementAttentionResponseSchema
>;
export type AchievementsSeenResponse = z.infer<
  typeof AchievementsSeenResponseSchema
>;
