import type {
  NormalizedUpdateOwnProfileRequest,
  OwnProfileResponse,
  PublicProfileCollectionListResponse,
  PublicProfileCollectionQuery,
  PublicProfileMatchDetailResponse,
  PublicProfileResponse,
  PublicProfileMatchListResponse,
  PublicProfileMatchQuery,
} from "@ludoteca/contracts";

import { ApplicationError } from "../../errors/application-error.js";
import {
  findOwnProfile,
  findPublicProfileCollections,
  findPublicProfileForViewer,
  findPublicProfileMatchDetail,
  findPublicProfileMatches,
  updateOwnProfile,
} from "./profile.repository.js";

function missingProfile(): ApplicationError {
  return new ApplicationError({
    code: "PROFILE_NOT_FOUND",
    message: "The profile does not exist.",
    statusCode: 404,
  });
}

export async function getProfileForUser(
  userId: string,
): Promise<OwnProfileResponse> {
  const profile = await findOwnProfile(userId);

  if (profile === null) {
    throw missingProfile();
  }

  return { profile };
}

export async function getVisibleProfileForUser(
  username: string,
  viewerUserId: string,
): Promise<PublicProfileResponse> {
  const profile = await findPublicProfileForViewer(username, viewerUserId);
  if (profile === null) throw missingProfile();
  return { profile };
}

export async function getVisibleProfileMatchesForUser(
  username: string,
  viewerUserId: string,
  query: PublicProfileMatchQuery,
): Promise<PublicProfileMatchListResponse> {
  const profile = await findPublicProfileForViewer(username, viewerUserId);
  if (profile === null) throw missingProfile();
  return findPublicProfileMatches(profile.userId, query);
}

export async function getVisibleProfileCollectionsForUser(
  username: string,
  viewerUserId: string,
  query: PublicProfileCollectionQuery,
): Promise<PublicProfileCollectionListResponse> {
  const profile = await findPublicProfileForViewer(username, viewerUserId);
  if (profile === null) throw missingProfile();
  return findPublicProfileCollections(profile.userId, query);
}

export async function getVisibleProfileMatchDetailForUser(
  username: string,
  matchId: string,
  viewerUserId: string,
): Promise<PublicProfileMatchDetailResponse> {
  const profile = await findPublicProfileForViewer(username, viewerUserId);
  if (profile === null) throw missingProfile();
  const match = await findPublicProfileMatchDetail(
    profile.userId,
    viewerUserId,
    matchId,
  );
  if (match === null) {
    throw new ApplicationError({
      code: "PUBLIC_MATCH_NOT_FOUND",
      message: "The public match does not exist.",
      statusCode: 404,
    });
  }
  return { match };
}

export async function updateProfileForUser(
  userId: string,
  input: NormalizedUpdateOwnProfileRequest,
): Promise<OwnProfileResponse> {
  const profile = await updateOwnProfile(userId, input);

  if (profile === null) {
    throw missingProfile();
  }

  return { profile };
}
