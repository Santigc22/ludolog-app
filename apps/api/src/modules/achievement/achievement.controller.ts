import type {
  AchievementAttentionResponse,
  AchievementCatalogResponse,
  AchievementsSeenResponse,
  ErrorResponse,
} from "@ludoteca/contracts";
import type { RequestHandler } from "express";

import { ApplicationError } from "../../errors/application-error.js";
import {
  getAchievementAttentionForUser,
  listAchievementsForUser,
  markAchievementsSeenForUser,
} from "./achievement.service.js";

function userId(request: Express.Request): string {
  if (!request.auth) {
    throw new ApplicationError({
      code: "AUTHENTICATION_REQUIRED",
      message: "Authentication is required.",
      statusCode: 401,
    });
  }
  return request.auth.userId;
}

export const listAchievements: RequestHandler<
  Record<string, never>,
  AchievementCatalogResponse | ErrorResponse
> = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(await listAchievementsForUser(userId(request)));
};

export const achievementAttention: RequestHandler<
  Record<string, never>,
  AchievementAttentionResponse | ErrorResponse
> = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(await getAchievementAttentionForUser(userId(request)));
};

export const markAchievementUnlocksSeen: RequestHandler<
  Record<string, never>,
  AchievementsSeenResponse | ErrorResponse
> = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(await markAchievementsSeenForUser(userId(request)));
};
