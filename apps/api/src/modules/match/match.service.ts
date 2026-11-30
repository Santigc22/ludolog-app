import type {
  MatchAvailableCopiesResponse,
  MatchListQuery,
  MatchListResponse,
  MatchInvitationMutationResponse,
  RateMatchResponse,
  MatchResponse,
  NormalizedCreateMatchRequest,
  NormalizedUpdateMatchRequest,
  UpdateMatchProfileVisibilityRequest,
} from "@ludoteca/contracts";

import { ApplicationError } from "../../errors/application-error.js";
import {
  refreshAchievementsAfterMatchChange,
  refreshAchievementsAfterUserChange,
} from "../achievement/achievement.service.js";
import {
  createMatch,
  findAvailableCopiesForMatch,
  findMatch,
  findMatches,
  respondToMatchInvitation,
  rateAccessibleMatch,
  updateAccessibleMatchProfileVisibility,
  updateMatch,
} from "./match.repository.js";

function creationError(
  result: Exclude<Awaited<ReturnType<typeof createMatch>>, { kind: "success" }>,
): never {
  const errors = {
    game_not_found: ["GAME_NOT_FOUND", "The game is not visible.", 404],
    edition_not_found: [
      "GAME_EDITION_NOT_FOUND",
      "The edition is not available for this game.",
      400,
    ],
    copy_not_found: [
      "COPY_NOT_FOUND",
      "The copy is not accessible for this match.",
      404,
    ],
    copy_edition_mismatch: [
      "COPY_EDITION_MISMATCH",
      "The selected edition does not belong to the copy.",
      400,
    ],
    participant_user_not_found: [
      "MATCH_PARTICIPANT_NOT_FOUND",
      "A registered participant does not exist.",
      400,
    ],
    rating_not_allowed: [
      "MATCH_RATING_NOT_ALLOWED",
      "Only completed matches can update a game rating.",
      400,
    ],
    visibility_not_allowed: [
      "MATCH_VISIBILITY_NOT_ALLOWED",
      "Only completed matches can be public.",
      400,
    ],
  } as const;
  if (result.kind === "participant_range") {
    throw new ApplicationError({
      code: "MATCH_PARTICIPANT_RANGE_INVALID",
      message: `The game requires between ${result.minimum} and ${result.maximum} participants.`,
      statusCode: 400,
      details: { minimum: result.minimum, maximum: result.maximum },
    });
  }
  const [code, message, statusCode] = errors[result.kind];
  throw new ApplicationError({ code, message, statusCode });
}

export async function respondToMatchInvitationForUser(
  invitationId: string,
  userId: string,
  decision: "ACCEPTED" | "DECLINED",
): Promise<MatchInvitationMutationResponse> {
  const result = await respondToMatchInvitation(invitationId, userId, decision);
  if (result.kind === "success") {
    if (decision === "ACCEPTED") {
      await refreshAchievementsAfterUserChange(userId);
    }
    return result.response;
  }
  if (result.kind === "invitation_not_found") {
    throw new ApplicationError({
      code: "MATCH_INVITATION_NOT_FOUND",
      message: "The match invitation does not exist.",
      statusCode: 404,
    });
  }
  throw new ApplicationError({
    code: "MATCH_INVITATION_ALREADY_RESPONDED",
    message: "The match invitation was already answered.",
    statusCode: 409,
    details: { status: result.status },
  });
}

export async function rateMatchForUser(
  matchId: string,
  userId: string,
  rating: number | null,
): Promise<RateMatchResponse> {
  const result = await rateAccessibleMatch(matchId, userId, rating);
  if (result.kind === "success") return result.response;
  if (result.kind === "match_not_found") {
    throw new ApplicationError({
      code: "MATCH_NOT_FOUND",
      message: "The match does not exist.",
      statusCode: 404,
    });
  }
  throw new ApplicationError({
    code: "MATCH_RATING_NOT_ALLOWED",
    message: "Only a completed match can be used to rate its game.",
    statusCode: 400,
  });
}

export async function updateMatchProfileVisibilityForUser(
  matchId: string,
  userId: string,
  input: UpdateMatchProfileVisibilityRequest,
): Promise<MatchResponse> {
  const result = await updateAccessibleMatchProfileVisibility(
    matchId,
    userId,
    input.visibility,
  );
  if (result.kind === "success") return { match: result.match };
  if (result.kind === "match_not_found") {
    throw new ApplicationError({
      code: "MATCH_NOT_FOUND",
      message: "The match does not exist.",
      statusCode: 404,
    });
  }
  throw new ApplicationError({
    code: "MATCH_VISIBILITY_NOT_ALLOWED",
    message: "Only completed matches can be shown on a profile.",
    statusCode: 400,
  });
}

export async function createMatchForUser(
  userId: string,
  input: NormalizedCreateMatchRequest,
): Promise<MatchResponse> {
  const result = await createMatch(userId, input);
  if (result.kind !== "success") return creationError(result);
  await refreshAchievementsAfterMatchChange(result.match.id);
  return { match: result.match };
}

export function listMatchesForUser(
  userId: string,
  query: MatchListQuery,
): Promise<MatchListResponse> {
  return findMatches(userId, query);
}

export function listAvailableMatchCopiesForUser(
  userId: string,
  gameId: string,
): Promise<MatchAvailableCopiesResponse> {
  return findAvailableCopiesForMatch(userId, gameId);
}

export async function getMatchForUser(
  matchId: string,
  userId: string,
): Promise<MatchResponse> {
  const match = await findMatch(matchId, userId);
  if (match === null) {
    throw new ApplicationError({
      code: "MATCH_NOT_FOUND",
      message: "The match does not exist.",
      statusCode: 404,
    });
  }
  return { match };
}

export async function updateMatchForUser(
  matchId: string,
  userId: string,
  input: NormalizedUpdateMatchRequest,
): Promise<MatchResponse> {
  const result = await updateMatch(matchId, userId, input);
  if (result.kind === "success") {
    await refreshAchievementsAfterMatchChange(matchId);
    return { match: result.match };
  }
  if (result.kind === "match_not_found") {
    throw new ApplicationError({
      code: "MATCH_NOT_FOUND",
      message: "The match does not exist.",
      statusCode: 404,
    });
  }
  if (result.kind === "copy_not_found") {
    throw new ApplicationError({
      code: "COPY_NOT_FOUND",
      message: "The copy is not active or accessible for this match.",
      statusCode: 404,
    });
  }
  if (result.kind === "participant_range") {
    throw new ApplicationError({
      code: "MATCH_PARTICIPANT_RANGE_INVALID",
      message: `The game requires between ${result.minimum} and ${result.maximum} participants.`,
      statusCode: 400,
      details: { minimum: result.minimum, maximum: result.maximum },
    });
  }
  if (result.kind === "participant_user_not_found") {
    throw new ApplicationError({
      code: "MATCH_PARTICIPANT_NOT_FOUND",
      message: "A registered participant does not exist.",
      statusCode: 400,
    });
  }
  if (result.kind === "rating_not_allowed") {
    throw new ApplicationError({
      code: "MATCH_RATING_NOT_ALLOWED",
      message: "Only completed matches can update a game rating.",
      statusCode: 400,
    });
  }
  if (result.kind === "visibility_not_allowed") {
    throw new ApplicationError({
      code: "MATCH_VISIBILITY_NOT_ALLOWED",
      message: "Only completed matches can be public.",
      statusCode: 400,
    });
  }
  throw new ApplicationError({
    code: "MATCH_FINAL_OUTCOME_NOT_ALLOWED",
    message:
      "Planned, incomplete or cancelled matches cannot have final outcomes; planned matches cannot have scores.",
    statusCode: 400,
  });
}
