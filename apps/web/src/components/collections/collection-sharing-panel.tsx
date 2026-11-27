"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import type {
  CollectionDetail,
  CollectionShareRole,
  CollectionSharingResponse,
  SocialFriend,
  SocialUserSummary,
} from "@ludoteca/contracts";

import { ManagedImage } from "../media/managed-image";
import {
  cancelCollectionInvitation,
  getCollectionSharing,
  inviteCollectionMember,
  leaveCollection,
  removeCollectionMember,
  updateCollectionMemberRole,
} from "../../lib/api/collections";
import { getSocialOverview } from "../../lib/api/social";

type Message = { kind: "success" | "error"; text: string };

const roleLabels = {
  OWNER: "Propietario",
  MANAGER: "Gestor",
  MEMBER: "Miembro",
  VIEWER: "Lector",
} as const;

function userLabel(user: SocialUserSummary) {
  return user.displayName?.trim() || user.username;
}

function Avatar({ user }: { user: SocialUserSummary }) {
  const label = userLabel(user);
  const fallback = (
    <span className="collection-member-avatar-placeholder" aria-hidden="true">
      {label.charAt(0).toLocaleUpperCase("es")}
    </span>
  );
  return user.avatarMediaId ? (
    <ManagedImage
      mediaId={user.avatarMediaId}
      variant="thumbnail"
      alt=""
      width={44}
      height={44}
      className="collection-member-avatar-image"
      fallback={fallback}
    />
  ) : (
    fallback
  );
}

export function CollectionSharingPanel({
  collection,
}: {
  collection: CollectionDetail;
}) {
  const router = useRouter();
  const [sharing, setSharing] = useState<CollectionSharingResponse | null>(
    null,
  );
  const [friends, setFriends] = useState<SocialFriend[]>([]);
  const [selectedFriendId, setSelectedFriendId] = useState("");
  const [inviteRole, setInviteRole] = useState<CollectionShareRole>("VIEWER");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  async function load() {
    const response = await getCollectionSharing(collection.id);
    setSharing(response);
  }

  useEffect(() => {
    let active = true;
    void Promise.all([getCollectionSharing(collection.id), getSocialOverview()])
      .then(([sharingResponse, social]) => {
        if (!active) return;
        setSharing(sharingResponse);
        setFriends(social.friends);
      })
      .catch(() => {
        if (active) {
          setMessage({
            kind: "error",
            text: "No pudimos cargar los miembros de esta ludoteca.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [collection.id]);

  const availableFriends = useMemo(() => {
    const unavailable = new Set([
      ...(sharing?.members.map(({ user }) => user.id) ?? []),
      ...(sharing?.pendingInvitations.map(({ user }) => user.id) ?? []),
    ]);
    return friends.filter(({ user }) => !unavailable.has(user.id));
  }, [friends, sharing]);

  async function runMutation(
    action: () => Promise<unknown>,
    successMessage: string,
  ) {
    setPending(true);
    setMessage(null);
    try {
      await action();
      await load();
      setMessage({ kind: "success", text: successMessage });
    } catch {
      setMessage({
        kind: "error",
        text: "No pudimos completar el cambio de acceso.",
      });
    } finally {
      setPending(false);
    }
  }

  async function sendInvitation() {
    if (!selectedFriendId) return;
    await runMutation(
      () =>
        inviteCollectionMember(collection.id, {
          userId: selectedFriendId,
          role: inviteRole,
        }),
      "La invitación fue enviada.",
    );
    setSelectedFriendId("");
  }

  async function leave() {
    if (!window.confirm("¿Quieres salir de esta ludoteca compartida?")) return;
    setPending(true);
    setMessage(null);
    try {
      await leaveCollection(collection.id);
      router.push("/ludotecas");
    } catch {
      setMessage({
        kind: "error",
        text: "No pudimos retirar tu membresía.",
      });
      setPending(false);
    }
  }

  if (!sharing) {
    return (
      <section className="collection-sharing-panel" aria-busy="true">
        <div className="eyebrow">Acceso compartido</div>
        <h2>Preparando miembros…</h2>
        {message ? <p className="error-message">{message.text}</p> : null}
      </section>
    );
  }

  return (
    <section
      className="collection-sharing-panel"
      aria-labelledby="collection-sharing-title"
    >
      <header>
        <div>
          <div className="eyebrow">Acceso compartido</div>
          <h2 id="collection-sharing-title">Miembros de la ludoteca</h2>
          <p>
            Los gestores administran juegos y copias. Los lectores pueden
            consultar toda la ludoteca, incluso si es privada.
          </p>
        </div>
        {sharing.viewerRole !== "OWNER" ? (
          <button
            className="danger-action"
            type="button"
            disabled={pending}
            onClick={() => void leave()}
          >
            Salir de la ludoteca
          </button>
        ) : null}
      </header>

      {sharing.canManageMembers && collection.status === "ACTIVE" ? (
        <div className="collection-invite-form">
          <label>
            Amigo
            <select
              value={selectedFriendId}
              onChange={(event) => setSelectedFriendId(event.target.value)}
            >
              <option value="">
                {availableFriends.length === 0
                  ? "No hay amistades disponibles"
                  : "Selecciona una amistad"}
              </option>
              {availableFriends.map(({ user }) => (
                <option key={user.id} value={user.id}>
                  {userLabel(user)} (@{user.username})
                </option>
              ))}
            </select>
          </label>
          <label>
            Rol inicial
            <select
              value={inviteRole}
              onChange={(event) =>
                setInviteRole(event.target.value as CollectionShareRole)
              }
            >
              <option value="VIEWER">Lector</option>
              <option value="MANAGER">Gestor</option>
            </select>
          </label>
          <button
            className="primary-action"
            type="button"
            disabled={pending || !selectedFriendId}
            onClick={() => void sendInvitation()}
          >
            Invitar
          </button>
        </div>
      ) : null}

      <div className="collection-member-list">
        {sharing.members.map((member) => (
          <article className="collection-member-card" key={member.user.id}>
            <span className="collection-member-avatar">
              <Avatar user={member.user} />
            </span>
            <div>
              <strong>{userLabel(member.user)}</strong>
              <small>@{member.user.username}</small>
            </div>
            {sharing.canManageMembers && member.role !== "OWNER" ? (
              <label>
                <span className="sr-only">Rol de {userLabel(member.user)}</span>
                <select
                  value={member.role === "MANAGER" ? "MANAGER" : "VIEWER"}
                  disabled={pending || collection.status !== "ACTIVE"}
                  onChange={(event) =>
                    void runMutation(
                      () =>
                        updateCollectionMemberRole(
                          collection.id,
                          member.user.id,
                          {
                            role: event.target.value as CollectionShareRole,
                          },
                        ),
                      "El rol del miembro fue actualizado.",
                    )
                  }
                >
                  <option value="VIEWER">Lector</option>
                  <option value="MANAGER">Gestor</option>
                </select>
              </label>
            ) : (
              <span className="collection-member-role">
                {roleLabels[member.role]}
              </span>
            )}
            {sharing.canManageMembers && member.role !== "OWNER" ? (
              <button
                className="text-filter-action"
                type="button"
                disabled={pending}
                onClick={() => {
                  if (
                    window.confirm(
                      `¿Retirar a ${userLabel(member.user)} de la ludoteca?`,
                    )
                  ) {
                    void runMutation(
                      () =>
                        removeCollectionMember(collection.id, member.user.id),
                      "El miembro fue retirado.",
                    );
                  }
                }}
              >
                Retirar
              </button>
            ) : null}
          </article>
        ))}
      </div>

      {sharing.canManageMembers && sharing.pendingInvitations.length > 0 ? (
        <div className="collection-pending-invitations">
          <h3>Invitaciones pendientes</h3>
          {sharing.pendingInvitations.map((invitation) => (
            <div key={invitation.id}>
              <span>
                {userLabel(invitation.user)} · {roleLabels[invitation.role]}
              </span>
              <button
                className="text-filter-action"
                type="button"
                disabled={pending}
                onClick={() =>
                  void runMutation(
                    () =>
                      cancelCollectionInvitation(collection.id, invitation.id),
                    "La invitación fue cancelada.",
                  )
                }
              >
                Cancelar invitación
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {message ? (
        <p
          className={
            message.kind === "success" ? "success-message" : "error-message"
          }
          role={message.kind === "success" ? "status" : "alert"}
        >
          {message.text}
        </p>
      ) : null}
    </section>
  );
}
