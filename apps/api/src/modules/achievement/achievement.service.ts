import type {
  AchievementAttentionResponse,
  AchievementCatalogResponse,
  AchievementsSeenResponse,
} from "@ludoteca/contracts";

import { logger } from "../../infrastructure/logging/logger.js";
import {
  evaluateAchievementUnlocksForUser,
  evaluateAndFindAchievements,
  findAchievementAttention,
  findCollectionAchievementUserIds,
  findFriendshipAchievementUserIds,
  findMatchAchievementUserIds,
  markAchievementsSeen,
} from "./achievement.repository.js";

export async function listAchievementsForUser(
  userId: string,
): Promise<AchievementCatalogResponse> {
  return evaluateAndFindAchievements(userId, true);
}

export async function getAchievementAttentionForUser(
  userId: string,
): Promise<AchievementAttentionResponse> {
  await evaluateAchievementUnlocksForUser(userId);
  return { unseenCount: await findAchievementAttention(userId) };
}

export async function markAchievementsSeenForUser(
  userId: string,
): Promise<AchievementsSeenResponse> {
  await markAchievementsSeen(userId);
  return { markedSeen: true };
}

async function refreshUsersSafely(
  loadUserIds: () => Promise<string[]>,
  source: "COLLECTION" | "MATCH" | "FRIENDSHIP" | "USER",
  resourceId: string,
): Promise<void> {
  try {
    for (const userId of new Set(await loadUserIds())) {
      await evaluateAchievementUnlocksForUser(userId);
    }
  } catch (error) {
    logger.error("achievement_automatic_refresh_failed", {
      source,
      resourceId,
      error,
    });
  }
}

export async function refreshAchievementsAfterCollectionChange(
  collectionId: string,
): Promise<void> {
  await refreshUsersSafely(
    () => findCollectionAchievementUserIds(collectionId),
    "COLLECTION",
    collectionId,
  );
}

export async function refreshAchievementsAfterMatchChange(
  matchId: string,
): Promise<void> {
  await refreshUsersSafely(
    () => findMatchAchievementUserIds(matchId),
    "MATCH",
    matchId,
  );
}

export async function refreshAchievementsAfterFriendshipChange(
  relationshipId: string,
): Promise<void> {
  await refreshUsersSafely(
    () => findFriendshipAchievementUserIds(relationshipId),
    "FRIENDSHIP",
    relationshipId,
  );
}

export async function refreshAchievementsAfterUserChange(
  userId: string,
): Promise<void> {
  await refreshUsersSafely(() => Promise.resolve([userId]), "USER", userId);
}
