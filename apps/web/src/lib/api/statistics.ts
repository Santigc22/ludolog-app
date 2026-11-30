import {
  PersonalStatisticsActivityResponseSchema,
  PersonalStatisticsGameTableResponseSchema,
  PersonalStatisticsMostPlayedResponseSchema,
  PersonalStatisticsSummaryResponseSchema,
} from "@ludoteca/contracts";

import { apiFetch } from "./client";

export function getPersonalStatisticsSummary() {
  return apiFetch(
    "statistics/summary",
    PersonalStatisticsSummaryResponseSchema,
    { cache: "no-store" },
  );
}

export function getPersonalStatisticsActivity() {
  return apiFetch(
    "statistics/activity",
    PersonalStatisticsActivityResponseSchema,
    { cache: "no-store" },
  );
}

export function getPersonalStatisticsMostPlayed() {
  return apiFetch(
    "statistics/most-played",
    PersonalStatisticsMostPlayedResponseSchema,
    { cache: "no-store" },
  );
}

export function getPersonalStatisticsByGame(page = 1, pageSize = 10) {
  const query = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  return apiFetch(
    `statistics/games?${query}`,
    PersonalStatisticsGameTableResponseSchema,
    { cache: "no-store" },
  );
}

function publicStatisticsPath(username: string, resource: string): string {
  return `profiles/${encodeURIComponent(username)}/statistics/${resource}`;
}

export function getPublicStatisticsSummary(username: string) {
  return apiFetch(
    publicStatisticsPath(username, "summary"),
    PersonalStatisticsSummaryResponseSchema,
    { cache: "no-store" },
  );
}

export function getPublicStatisticsActivity(username: string) {
  return apiFetch(
    publicStatisticsPath(username, "activity"),
    PersonalStatisticsActivityResponseSchema,
    { cache: "no-store" },
  );
}

export function getPublicStatisticsMostPlayed(username: string) {
  return apiFetch(
    publicStatisticsPath(username, "most-played"),
    PersonalStatisticsMostPlayedResponseSchema,
    { cache: "no-store" },
  );
}

export function getPublicStatisticsByGame(
  username: string,
  page = 1,
  pageSize = 10,
) {
  const query = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  return apiFetch(
    `${publicStatisticsPath(username, "games")}?${query}`,
    PersonalStatisticsGameTableResponseSchema,
    { cache: "no-store" },
  );
}
