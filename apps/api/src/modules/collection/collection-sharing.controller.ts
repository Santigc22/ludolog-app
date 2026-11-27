import {
  CollectionIdParamsSchema,
  CollectionInvitationParamsSchema,
  CollectionMemberParamsSchema,
  InviteCollectionMemberRequestSchema,
  UpdateCollectionMemberRequestSchema,
  type CollectionIdParams,
  type CollectionInvitationMutationResponse,
  type CollectionInvitationParams,
  type CollectionMemberParams,
  type CollectionMembershipMutationResponse,
  type CollectionSharingResponse,
  type ErrorResponse,
} from "@ludoteca/contracts";
import type { RequestHandler } from "express";

import { ApplicationError } from "../../errors/application-error.js";
import {
  cancelCollectionInvitationForUser,
  getCollectionSharingForUser,
  inviteCollectionMemberForUser,
  leaveCollectionForUser,
  removeCollectionMemberForUser,
  respondToCollectionInvitationForUser,
  updateCollectionMemberForUser,
} from "./collection-sharing.service.js";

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

function validationError(details?: Record<string, unknown>): never {
  throw new ApplicationError({
    code: "VALIDATION_ERROR",
    message: "The request is invalid.",
    statusCode: 400,
    ...(details ? { details } : {}),
  });
}

export const getCollectionSharing: RequestHandler<
  CollectionIdParams,
  CollectionSharingResponse | ErrorResponse
> = async (request, response) => {
  const params = CollectionIdParamsSchema.safeParse(request.params);
  if (!params.success) validationError();
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(
      await getCollectionSharingForUser(
        params.data.collectionId,
        userId(request),
      ),
    );
};

export const inviteCollectionMemberController: RequestHandler<
  CollectionIdParams,
  CollectionInvitationMutationResponse | ErrorResponse
> = async (request, response) => {
  const params = CollectionIdParamsSchema.safeParse(request.params);
  const body = InviteCollectionMemberRequestSchema.safeParse(request.body);
  if (!params.success || !body.success) validationError();
  response.setHeader("Cache-Control", "no-store");
  response
    .status(201)
    .json(
      await inviteCollectionMemberForUser(
        params.data.collectionId,
        userId(request),
        body.data.userId,
        body.data.role,
      ),
    );
};

function respondController(
  decision: "ACCEPTED" | "DECLINED",
): RequestHandler<
  CollectionInvitationParams,
  CollectionInvitationMutationResponse | ErrorResponse
> {
  return async (request, response) => {
    const params = CollectionInvitationParamsSchema.safeParse(request.params);
    if (!params.success) validationError();
    response.setHeader("Cache-Control", "no-store");
    response
      .status(200)
      .json(
        await respondToCollectionInvitationForUser(
          params.data.invitationId,
          userId(request),
          decision,
        ),
      );
  };
}

export const acceptCollectionInvitation = respondController("ACCEPTED");
export const declineCollectionInvitation = respondController("DECLINED");

export const cancelCollectionInvitationController: RequestHandler<
  CollectionIdParams & CollectionInvitationParams,
  CollectionInvitationMutationResponse | ErrorResponse
> = async (request, response) => {
  const collection = CollectionIdParamsSchema.safeParse(request.params);
  const invitation = CollectionInvitationParamsSchema.safeParse(request.params);
  if (!collection.success || !invitation.success) validationError();
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(
      await cancelCollectionInvitationForUser(
        collection.data.collectionId,
        invitation.data.invitationId,
        userId(request),
      ),
    );
};

export const updateCollectionMemberController: RequestHandler<
  CollectionMemberParams,
  CollectionMembershipMutationResponse | ErrorResponse
> = async (request, response) => {
  const params = CollectionMemberParamsSchema.safeParse(request.params);
  const body = UpdateCollectionMemberRequestSchema.safeParse(request.body);
  if (!params.success || !body.success) validationError();
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(
      await updateCollectionMemberForUser(
        params.data.collectionId,
        params.data.memberUserId,
        userId(request),
        body.data.role,
      ),
    );
};

export const removeCollectionMemberController: RequestHandler<
  CollectionMemberParams,
  CollectionMembershipMutationResponse | ErrorResponse
> = async (request, response) => {
  const params = CollectionMemberParamsSchema.safeParse(request.params);
  if (!params.success) validationError();
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(
      await removeCollectionMemberForUser(
        params.data.collectionId,
        params.data.memberUserId,
        userId(request),
      ),
    );
};

export const leaveCollectionController: RequestHandler<
  CollectionIdParams,
  CollectionMembershipMutationResponse | ErrorResponse
> = async (request, response) => {
  const params = CollectionIdParamsSchema.safeParse(request.params);
  if (!params.success) validationError();
  response.setHeader("Cache-Control", "no-store");
  response
    .status(200)
    .json(
      await leaveCollectionForUser(params.data.collectionId, userId(request)),
    );
};
