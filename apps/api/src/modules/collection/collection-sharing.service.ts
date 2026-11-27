import type {
  CollectionInvitationMutationResponse,
  CollectionMembershipMutationResponse,
  CollectionShareRole,
  CollectionSharingResponse,
} from "@ludoteca/contracts";

import { ApplicationError } from "../../errors/application-error.js";
import {
  cancelCollectionInvitation,
  findCollectionSharing,
  inviteCollectionMember,
  leaveCollection,
  removeCollectionMember,
  respondToCollectionInvitation,
  updateCollectionMemberRole,
  type CollectionSharingResult,
} from "./collection-sharing.repository.js";

function sharingError<T>(
  result: Exclude<CollectionSharingResult<T>, { kind: "success" }>,
): never {
  const errors = {
    not_found: [
      "COLLECTION_SHARING_NOT_FOUND",
      "The collection, member or invitation does not exist.",
      404,
    ],
    role_denied: [
      "COLLECTION_ROLE_DENIED",
      "Only the collection owner can manage sharing.",
      403,
    ],
    archived: [
      "COLLECTION_ARCHIVED",
      "An archived collection cannot change its sharing settings.",
      409,
    ],
    friend_not_found: [
      "COLLECTION_INVITEE_NOT_FRIEND",
      "Only an active friend can be invited.",
      400,
    ],
    already_member: [
      "COLLECTION_MEMBER_EXISTS",
      "The user is already a collection member.",
      409,
    ],
    invitation_pending: [
      "COLLECTION_INVITATION_PENDING",
      "The user already has a pending invitation.",
      409,
    ],
    owner_protected: [
      "COLLECTION_OWNER_PROTECTED",
      "The owner membership cannot be changed or removed.",
      409,
    ],
    already_responded: [
      "COLLECTION_INVITATION_RESPONDED",
      "The invitation was already answered.",
      409,
    ],
  } as const;
  const [code, message, statusCode] = errors[result.kind];
  throw new ApplicationError({ code, message, statusCode });
}

export async function getCollectionSharingForUser(
  collectionId: string,
  userId: string,
): Promise<CollectionSharingResponse> {
  const result = await findCollectionSharing(collectionId, userId);
  return result.kind === "success" ? result.value : sharingError(result);
}

export async function inviteCollectionMemberForUser(
  collectionId: string,
  actorUserId: string,
  invitedUserId: string,
  role: CollectionShareRole,
): Promise<CollectionInvitationMutationResponse> {
  const result = await inviteCollectionMember(
    collectionId,
    actorUserId,
    invitedUserId,
    role,
  );
  return result.kind === "success" ? result.value : sharingError(result);
}

export async function respondToCollectionInvitationForUser(
  invitationId: string,
  userId: string,
  decision: "ACCEPTED" | "DECLINED",
): Promise<CollectionInvitationMutationResponse> {
  const result = await respondToCollectionInvitation(
    invitationId,
    userId,
    decision,
  );
  return result.kind === "success" ? result.value : sharingError(result);
}

export async function cancelCollectionInvitationForUser(
  collectionId: string,
  invitationId: string,
  userId: string,
): Promise<CollectionInvitationMutationResponse> {
  const result = await cancelCollectionInvitation(
    collectionId,
    invitationId,
    userId,
  );
  return result.kind === "success" ? result.value : sharingError(result);
}

export async function updateCollectionMemberForUser(
  collectionId: string,
  memberUserId: string,
  userId: string,
  role: CollectionShareRole,
): Promise<CollectionMembershipMutationResponse> {
  const result = await updateCollectionMemberRole(
    collectionId,
    memberUserId,
    userId,
    role,
  );
  return result.kind === "success" ? result.value : sharingError(result);
}

export async function removeCollectionMemberForUser(
  collectionId: string,
  memberUserId: string,
  userId: string,
): Promise<CollectionMembershipMutationResponse> {
  const result = await removeCollectionMember(
    collectionId,
    memberUserId,
    userId,
  );
  return result.kind === "success" ? result.value : sharingError(result);
}

export async function leaveCollectionForUser(
  collectionId: string,
  userId: string,
): Promise<CollectionMembershipMutationResponse> {
  const result = await leaveCollection(collectionId, userId);
  return result.kind === "success" ? result.value : sharingError(result);
}
