import { Router } from "express";

import { requireAuth, requireCsrf } from "../../middleware/authentication.js";
import { requireWebOrigin } from "../../middleware/require-web-origin.js";
import {
  achievementAttention,
  listAchievements,
  markAchievementUnlocksSeen,
} from "./achievement.controller.js";

export const achievementRouter = Router();

achievementRouter.get(
  "/achievements",
  requireWebOrigin,
  requireAuth,
  listAchievements,
);
achievementRouter.get(
  "/achievements/attention",
  requireWebOrigin,
  requireAuth,
  achievementAttention,
);
achievementRouter.post(
  "/achievements/mark-seen",
  requireWebOrigin,
  requireAuth,
  requireCsrf,
  markAchievementUnlocksSeen,
);
