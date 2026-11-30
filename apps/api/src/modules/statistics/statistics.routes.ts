import { Router } from "express";

import { requireAuth } from "../../middleware/authentication.js";
import { requireWebOrigin } from "../../middleware/require-web-origin.js";
import {
  personalStatisticsActivity,
  personalStatisticsByGame,
  personalStatisticsMostPlayed,
  personalStatisticsSummary,
  publicStatisticsActivity,
  publicStatisticsByGame,
  publicStatisticsMostPlayed,
  publicStatisticsSummary,
} from "./statistics.controller.js";

export const statisticsRouter = Router();

statisticsRouter.get(
  "/statistics/summary",
  requireWebOrigin,
  requireAuth,
  personalStatisticsSummary,
);
statisticsRouter.get(
  "/statistics/activity",
  requireWebOrigin,
  requireAuth,
  personalStatisticsActivity,
);
statisticsRouter.get(
  "/statistics/most-played",
  requireWebOrigin,
  requireAuth,
  personalStatisticsMostPlayed,
);
statisticsRouter.get(
  "/statistics/games",
  requireWebOrigin,
  requireAuth,
  personalStatisticsByGame,
);
statisticsRouter.get(
  "/profiles/:username/statistics/summary",
  requireWebOrigin,
  requireAuth,
  publicStatisticsSummary,
);
statisticsRouter.get(
  "/profiles/:username/statistics/activity",
  requireWebOrigin,
  requireAuth,
  publicStatisticsActivity,
);
statisticsRouter.get(
  "/profiles/:username/statistics/most-played",
  requireWebOrigin,
  requireAuth,
  publicStatisticsMostPlayed,
);
statisticsRouter.get(
  "/profiles/:username/statistics/games",
  requireWebOrigin,
  requireAuth,
  publicStatisticsByGame,
);
