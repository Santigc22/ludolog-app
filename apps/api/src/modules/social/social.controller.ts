import {
  RelationshipIdParamsSchema,
  SendFriendRequestSchema,
  SocialUserSearchQuerySchema,
  type ErrorResponse,
  type FriendRequestsSeenResponse,
  type FriendshipMutationResponse,
  type RelationshipIdParams,
  type SocialAttentionResponse,
  type SocialOverviewResponse,
  type SocialUserSearchResponse,
} from "@ludoteca/contracts";
import type { RequestHandler } from "express";

import { ApplicationError } from "../../errors/application-error.js";
import {
  acceptRequest,
  cancelRequest,
  getSocialAttention,
  getSocialOverview,
  markRequestsSeen,
  rejectRequest,
  removeFriend,
  searchSocialUsers,
  sendFriendRequest,
} from "./social.service.js";

function userId(request: Express.Request) {
  if (!request.auth) {
    throw new ApplicationError({
      code: "AUTHENTICATION_REQUIRED",
      message: "Authentication is required.",
      statusCode: 401,
    });
  }
  return request.auth.userId;
}

function relationshipId(value: unknown) {
  const parsed = RelationshipIdParamsSchema.safeParse(value);
  if (!parsed.success) {
    throw new ApplicationError({
      code: "VALIDATION_ERROR",
      message: "The route parameters are invalid.",
      statusCode: 400,
      details: { fields: parsed.error.flatten().fieldErrors },
    });
  }
  return parsed.data.relationshipId;
}

export const socialOverview: RequestHandler<
  Record<string, never>,
  SocialOverviewResponse | ErrorResponse
> = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(await getSocialOverview(userId(request)));
};

export const socialAttention: RequestHandler<
  Record<string, never>,
  SocialAttentionResponse | ErrorResponse
> = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(await getSocialAttention(userId(request)));
};

export const socialUserSearch: RequestHandler<
  Record<string, never>,
  SocialUserSearchResponse | ErrorResponse
> = async (request, response) => {
  const query = SocialUserSearchQuerySchema.safeParse(request.query);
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
    .json(await searchSocialUsers(userId(request), query.data.q));
};

export const createRequest: RequestHandler<
  Record<string, never>,
  FriendshipMutationResponse | ErrorResponse
> = async (request, response) => {
  const input = SendFriendRequestSchema.safeParse(request.body);
  if (!input.success) {
    throw new ApplicationError({
      code: "VALIDATION_ERROR",
      message: "The request body is invalid.",
      statusCode: 400,
      details: { fields: input.error.flatten().fieldErrors },
    });
  }
  response.setHeader("Cache-Control", "no-store");
  response
    .status(201)
    .json(await sendFriendRequest(userId(request), input.data.targetUserId));
};

function relationshipAction(
  action: (
    userId: string,
    relationshipId: string,
  ) => Promise<FriendshipMutationResponse>,
): RequestHandler<
  RelationshipIdParams,
  FriendshipMutationResponse | ErrorResponse
> {
  return async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response
      .status(200)
      .json(await action(userId(request), relationshipId(request.params)));
  };
}

export const acceptRequestController = relationshipAction(acceptRequest);
export const rejectRequestController = relationshipAction(rejectRequest);
export const cancelRequestController = relationshipAction(cancelRequest);
export const removeFriendController = relationshipAction(removeFriend);

export const markRequestsSeenController: RequestHandler<
  Record<string, never>,
  FriendRequestsSeenResponse | ErrorResponse
> = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json(await markRequestsSeen(userId(request)));
};
