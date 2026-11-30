import {
  PublicProfileCollectionQuerySchema,
  PublicProfileMatchParamsSchema,
  PublicProfileParamsSchema,
  PublicProfileMatchQuerySchema,
  UpdateOwnProfileRequestSchema,
  type ErrorResponse,
  type OwnProfileResponse,
  type PublicProfileCollectionListResponse,
  type PublicProfileMatchDetailResponse,
  type PublicProfileMatchParams,
  type PublicProfileParams,
  type PublicProfileResponse,
  type PublicProfileMatchListResponse,
} from "@ludoteca/contracts";
import type { RequestHandler } from "express";

import { ApplicationError } from "../../errors/application-error.js";
import {
  getProfileForUser,
  getVisibleProfileCollectionsForUser,
  getVisibleProfileMatchDetailForUser,
  getVisibleProfileForUser,
  getVisibleProfileMatchesForUser,
  updateProfileForUser,
} from "./profile.service.js";

function authenticatedUserId(request: Express.Request): string {
  if (request.auth === undefined) {
    throw new ApplicationError({
      code: "AUTHENTICATION_REQUIRED",
      message: "Authentication is required.",
      statusCode: 401,
    });
  }

  return request.auth.userId;
}

export const getOwnProfile: RequestHandler<
  Record<string, never>,
  OwnProfileResponse | ErrorResponse
> = async (request, response) => {
  const result = await getProfileForUser(authenticatedUserId(request));

  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(result);
};

export const getPublicProfile: RequestHandler<
  PublicProfileParams,
  PublicProfileResponse | ErrorResponse
> = async (request, response) => {
  const params = PublicProfileParamsSchema.safeParse(request.params);
  if (!params.success) {
    throw new ApplicationError({
      code: "VALIDATION_ERROR",
      message: "The route parameters are invalid.",
      statusCode: 400,
      details: { fields: params.error.flatten().fieldErrors },
    });
  }
  const result = await getVisibleProfileForUser(
    params.data.username,
    authenticatedUserId(request),
  );
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(result);
};

export const getPublicProfileMatches: RequestHandler<
  PublicProfileParams,
  PublicProfileMatchListResponse | ErrorResponse
> = async (request, response) => {
  const params = PublicProfileParamsSchema.safeParse(request.params);
  const query = PublicProfileMatchQuerySchema.safeParse(request.query);
  if (!params.success || !query.success) {
    throw new ApplicationError({
      code: "VALIDATION_ERROR",
      message: "The request is invalid.",
      statusCode: 400,
    });
  }
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(
      await getVisibleProfileMatchesForUser(
        params.data.username,
        authenticatedUserId(request),
        query.data,
      ),
    );
};

export const getPublicProfileCollections: RequestHandler<
  PublicProfileParams,
  PublicProfileCollectionListResponse | ErrorResponse
> = async (request, response) => {
  const params = PublicProfileParamsSchema.safeParse(request.params);
  const query = PublicProfileCollectionQuerySchema.safeParse(request.query);
  if (!params.success || !query.success) {
    throw new ApplicationError({
      code: "VALIDATION_ERROR",
      message: "The request is invalid.",
      statusCode: 400,
    });
  }
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(
      await getVisibleProfileCollectionsForUser(
        params.data.username,
        authenticatedUserId(request),
        query.data,
      ),
    );
};

export const getPublicProfileMatchDetail: RequestHandler<
  PublicProfileMatchParams,
  PublicProfileMatchDetailResponse | ErrorResponse
> = async (request, response) => {
  const params = PublicProfileMatchParamsSchema.safeParse(request.params);
  if (!params.success) {
    throw new ApplicationError({
      code: "VALIDATION_ERROR",
      message: "The route parameters are invalid.",
      statusCode: 400,
    });
  }
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(
      await getVisibleProfileMatchDetailForUser(
        params.data.username,
        params.data.matchId,
        authenticatedUserId(request),
      ),
    );
};

export const patchOwnProfile: RequestHandler<
  Record<string, never>,
  OwnProfileResponse | ErrorResponse
> = async (request, response) => {
  const parsed = UpdateOwnProfileRequestSchema.safeParse(request.body);

  if (!parsed.success) {
    throw new ApplicationError({
      code: "VALIDATION_ERROR",
      message: "The request body is invalid.",
      statusCode: 400,
      details: { fields: parsed.error.flatten().fieldErrors },
    });
  }

  const result = await updateProfileForUser(
    authenticatedUserId(request),
    parsed.data,
  );

  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(result);
};
