import type {
  PersonalStatisticsActivityResponse,
  PersonalStatisticsGameTableQuery,
  PersonalStatisticsGameTableResponse,
  PersonalStatisticsMostPlayedResponse,
  PersonalStatisticsSummaryResponse,
} from "@ludoteca/contracts";

import { ApplicationError } from "../../errors/application-error.js";
import { findVisibleProfileUserIdForViewer } from "../profile/profile.repository.js";
import {
  findPersonalStatisticsActivity,
  findPersonalStatisticsByGame,
  findPersonalStatisticsMostPlayed,
  findPersonalStatisticsSummary,
} from "./statistics.repository.js";

export async function getPersonalStatisticsSummary(
  userId: string,
): Promise<PersonalStatisticsSummaryResponse> {
  return { summary: await findPersonalStatisticsSummary(userId) };
}

export async function getPersonalStatisticsActivity(
  userId: string,
): Promise<PersonalStatisticsActivityResponse> {
  return { months: await findPersonalStatisticsActivity(userId) };
}

export async function getPersonalStatisticsMostPlayed(
  userId: string,
): Promise<PersonalStatisticsMostPlayedResponse> {
  return { games: await findPersonalStatisticsMostPlayed(userId) };
}

export async function getPersonalStatisticsByGame(
  userId: string,
  query: PersonalStatisticsGameTableQuery,
): Promise<PersonalStatisticsGameTableResponse> {
  return findPersonalStatisticsByGame(userId, query);
}

async function visibleProfileUserId(
  username: string,
  viewerUserId: string,
): Promise<string> {
  const profileUserId = await findVisibleProfileUserIdForViewer(
    username,
    viewerUserId,
  );
  if (profileUserId === null) {
    throw new ApplicationError({
      code: "PROFILE_NOT_FOUND",
      message: "The profile does not exist.",
      statusCode: 404,
    });
  }
  return profileUserId;
}

export async function getPublicStatisticsSummary(
  username: string,
  viewerUserId: string,
): Promise<PersonalStatisticsSummaryResponse> {
  const profileUserId = await visibleProfileUserId(username, viewerUserId);
  return {
    summary: await findPersonalStatisticsSummary(profileUserId, true),
  };
}

export async function getPublicStatisticsActivity(
  username: string,
  viewerUserId: string,
): Promise<PersonalStatisticsActivityResponse> {
  const profileUserId = await visibleProfileUserId(username, viewerUserId);
  return {
    months: await findPersonalStatisticsActivity(profileUserId, true),
  };
}

export async function getPublicStatisticsMostPlayed(
  username: string,
  viewerUserId: string,
): Promise<PersonalStatisticsMostPlayedResponse> {
  const profileUserId = await visibleProfileUserId(username, viewerUserId);
  return {
    games: await findPersonalStatisticsMostPlayed(profileUserId, true),
  };
}

export async function getPublicStatisticsByGame(
  username: string,
  viewerUserId: string,
  query: PersonalStatisticsGameTableQuery,
): Promise<PersonalStatisticsGameTableResponse> {
  const profileUserId = await visibleProfileUserId(username, viewerUserId);
  return findPersonalStatisticsByGame(profileUserId, query, true);
}
