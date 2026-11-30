import type {
  FriendRequestsSeenResponse,
  FriendshipMutationResponse,
  SocialAttentionResponse,
  SocialOverviewResponse,
  SocialUserSearchResponse,
} from "@ludoteca/contracts";

import { ApplicationError } from "../../errors/application-error.js";
import { refreshAchievementsAfterFriendshipChange } from "../achievement/achievement.service.js";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  createFriendRequest,
  findSocialAttention,
  findSocialOverview,
  findSocialUsers,
  markIncomingFriendRequestsSeen,
  rejectFriendRequest,
  removeFriendship,
} from "./social.repository.js";

export const getSocialOverview = (
  userId: string,
): Promise<SocialOverviewResponse> => findSocialOverview(userId);

export const getSocialAttention = (
  userId: string,
): Promise<SocialAttentionResponse> => findSocialAttention(userId);

export async function searchSocialUsers(
  userId: string,
  search: string,
): Promise<SocialUserSearchResponse> {
  return { users: await findSocialUsers(userId, search) };
}

export async function sendFriendRequest(
  userId: string,
  targetUserId: string,
): Promise<FriendshipMutationResponse> {
  const result = await createFriendRequest(userId, targetUserId);
  if (result.kind === "user_not_found") {
    throw new ApplicationError({
      code: "SOCIAL_USER_NOT_FOUND",
      message: "The user does not exist.",
      statusCode: 404,
    });
  }
  if (result.kind === "self_request") {
    throw new ApplicationError({
      code: "FRIEND_REQUEST_SELF_NOT_ALLOWED",
      message: "You cannot send a friend request to yourself.",
      statusCode: 400,
    });
  }
  return result.response;
}

async function requiredRelationship(
  response: FriendshipMutationResponse | null,
) {
  if (response) return response;
  throw new ApplicationError({
    code: "FRIENDSHIP_NOT_FOUND",
    message: "The friendship or request does not exist.",
    statusCode: 404,
  });
}

export async function acceptRequest(
  userId: string,
  relationshipId: string,
): Promise<FriendshipMutationResponse> {
  const response = await requiredRelationship(
    await acceptFriendRequest(userId, relationshipId),
  );
  await refreshAchievementsAfterFriendshipChange(relationshipId);
  return response;
}

export const rejectRequest = (userId: string, relationshipId: string) =>
  rejectFriendRequest(userId, relationshipId).then(requiredRelationship);

export const cancelRequest = (userId: string, relationshipId: string) =>
  cancelFriendRequest(userId, relationshipId).then(requiredRelationship);

export const removeFriend = (userId: string, relationshipId: string) =>
  removeFriendship(userId, relationshipId).then(requiredRelationship);

export async function markRequestsSeen(
  userId: string,
): Promise<FriendRequestsSeenResponse> {
  await markIncomingFriendRequestsSeen(userId);
  return { markedSeen: true };
}
