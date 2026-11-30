import type {
  ErrorResponse,
  PersonalStatisticsActivityResponse,
  PersonalStatisticsGameTableResponse,
  PersonalStatisticsMostPlayedResponse,
  PersonalStatisticsSummaryResponse,
  PublicProfileParams,
} from "@ludoteca/contracts";
import {
  PersonalStatisticsGameTableQuerySchema,
  PublicProfileParamsSchema,
} from "@ludoteca/contracts";
import type { RequestHandler } from "express";

import { ApplicationError } from "../../errors/application-error.js";
import {
  getPersonalStatisticsActivity,
  getPersonalStatisticsByGame,
  getPersonalStatisticsMostPlayed,
  getPersonalStatisticsSummary,
  getPublicStatisticsActivity,
  getPublicStatisticsByGame,
  getPublicStatisticsMostPlayed,
  getPublicStatisticsSummary,
} from "./statistics.service.js";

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

function username(value: unknown): string {
  const params = PublicProfileParamsSchema.safeParse(value);
  if (!params.success) {
    throw new ApplicationError({
      code: "VALIDATION_ERROR",
      message: "The route parameters are invalid.",
      statusCode: 400,
      details: { fields: params.error.flatten().fieldErrors },
    });
  }
  return params.data.username;
}

export const personalStatisticsSummary: RequestHandler<
  Record<string, never>,
  PersonalStatisticsSummaryResponse | ErrorResponse
> = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(await getPersonalStatisticsSummary(userId(request)));
};

export const personalStatisticsActivity: RequestHandler<
  Record<string, never>,
  PersonalStatisticsActivityResponse | ErrorResponse
> = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(await getPersonalStatisticsActivity(userId(request)));
};

export const personalStatisticsMostPlayed: RequestHandler<
  Record<string, never>,
  PersonalStatisticsMostPlayedResponse | ErrorResponse
> = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(await getPersonalStatisticsMostPlayed(userId(request)));
};

export const personalStatisticsByGame: RequestHandler<
  Record<string, never>,
  PersonalStatisticsGameTableResponse | ErrorResponse
> = async (request, response) => {
  const query = PersonalStatisticsGameTableQuerySchema.safeParse(request.query);
  if (!query.success) {
    throw new ApplicationError({
      code: "VALIDATION_ERROR",
      message: "The query parameters are invalid.",
      statusCode: 400,
      details: { fields: query.error.flatten().fieldErrors },
    });
  }
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(await getPersonalStatisticsByGame(userId(request), query.data));
};

export const publicStatisticsSummary: RequestHandler<
  PublicProfileParams,
  PersonalStatisticsSummaryResponse | ErrorResponse
> = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(
      await getPublicStatisticsSummary(
        username(request.params),
        userId(request),
      ),
    );
};

export const publicStatisticsActivity: RequestHandler<
  PublicProfileParams,
  PersonalStatisticsActivityResponse | ErrorResponse
> = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(
      await getPublicStatisticsActivity(
        username(request.params),
        userId(request),
      ),
    );
};

export const publicStatisticsMostPlayed: RequestHandler<
  PublicProfileParams,
  PersonalStatisticsMostPlayedResponse | ErrorResponse
> = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(
      await getPublicStatisticsMostPlayed(
        username(request.params),
        userId(request),
      ),
    );
};

export const publicStatisticsByGame: RequestHandler<
  PublicProfileParams,
  PersonalStatisticsGameTableResponse | ErrorResponse
> = async (request, response) => {
  const query = PersonalStatisticsGameTableQuerySchema.safeParse(request.query);
  if (!query.success) {
    throw new ApplicationError({
      code: "VALIDATION_ERROR",
      message: "The query parameters are invalid.",
      statusCode: 400,
      details: { fields: query.error.flatten().fieldErrors },
    });
  }
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(
      await getPublicStatisticsByGame(
        username(request.params),
        userId(request),
        query.data,
      ),
    );
};
