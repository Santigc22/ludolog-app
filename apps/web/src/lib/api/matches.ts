import {
  CreateMatchRequestSchema,
  MatchAvailableCopiesResponseSchema,
  MatchListResponseSchema,
  MatchInvitationMutationResponseSchema,
  MatchResponseSchema,
  RateMatchRequestSchema,
  RateMatchResponseSchema,
  UpdateMatchRequestSchema,
  UpdateMatchProfileVisibilityRequestSchema,
  type CreateMatchRequest,
  type MatchListQuery,
  type RateMatchRequest,
  type UpdateMatchRequest,
  type UpdateMatchProfileVisibilityRequest,
} from "@ludoteca/contracts";

import { apiFetch, readBrowserCookie } from "./client";

export function listMatches(options?: Partial<MatchListQuery>) {
  const query = new URLSearchParams({
    page: String(options?.page ?? 1),
    pageSize: String(options?.pageSize ?? 20),
  });
  if (options?.gameId !== undefined) query.set("gameId", options.gameId);
  if (options?.status !== undefined) query.set("status", options.status);
  if (options?.startedFrom !== undefined)
    query.set("startedFrom", options.startedFrom);
  if (options?.startedBefore !== undefined)
    query.set("startedBefore", options.startedBefore);
  return apiFetch(`matches?${query}`, MatchListResponseSchema, {
    cache: "no-store",
  });
}

export function listAvailableMatchCopies(gameId: string) {
  const query = new URLSearchParams({ gameId });
  return apiFetch(
    `matches/available-copies?${query}`,
    MatchAvailableCopiesResponseSchema,
    { cache: "no-store" },
  );
}

export function getMatch(matchId: string) {
  return apiFetch(
    `matches/${encodeURIComponent(matchId)}`,
    MatchResponseSchema,
    { cache: "no-store" },
  );
}

export function createMatch(input: CreateMatchRequest) {
  const body = CreateMatchRequestSchema.parse(input);
  return apiFetch("matches", MatchResponseSchema, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-csrf-token": readBrowserCookie("XSRF-TOKEN") ?? "",
    },
    body: JSON.stringify(body),
  });
}

export function updateMatch(matchId: string, input: UpdateMatchRequest) {
  const body = UpdateMatchRequestSchema.parse(input);
  return apiFetch(
    `matches/${encodeURIComponent(matchId)}`,
    MatchResponseSchema,
    {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        "x-csrf-token": readBrowserCookie("XSRF-TOKEN") ?? "",
      },
      body: JSON.stringify(body),
    },
  );
}

function respondToMatchInvitation(
  invitationId: string,
  action: "accept" | "decline",
) {
  return apiFetch(
    `match-invitations/${encodeURIComponent(invitationId)}/${action}`,
    MatchInvitationMutationResponseSchema,
    {
      method: "POST",
      headers: {
        "x-csrf-token": readBrowserCookie("XSRF-TOKEN") ?? "",
      },
    },
  );
}

export function acceptMatchInvitation(invitationId: string) {
  return respondToMatchInvitation(invitationId, "accept");
}

export function declineMatchInvitation(invitationId: string) {
  return respondToMatchInvitation(invitationId, "decline");
}

export function rateMatch(matchId: string, input: RateMatchRequest) {
  const body = RateMatchRequestSchema.parse(input);
  return apiFetch(
    `matches/${encodeURIComponent(matchId)}/rating`,
    RateMatchResponseSchema,
    {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        "x-csrf-token": readBrowserCookie("XSRF-TOKEN") ?? "",
      },
      body: JSON.stringify(body),
    },
  );
}

export function updateMatchProfileVisibility(
  matchId: string,
  input: UpdateMatchProfileVisibilityRequest,
) {
  const body = UpdateMatchProfileVisibilityRequestSchema.parse(input);
  return apiFetch(
    `matches/${encodeURIComponent(matchId)}/profile-visibility`,
    MatchResponseSchema,
    {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        "x-csrf-token": readBrowserCookie("XSRF-TOKEN") ?? "",
      },
      body: JSON.stringify(body),
    },
  );
}
