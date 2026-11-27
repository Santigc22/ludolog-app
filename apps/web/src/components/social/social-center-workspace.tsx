"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import type {
  FriendRequest,
  SocialFriend,
  SocialOverviewResponse,
  SocialUserSearchResult,
  SocialUserSummary,
} from "@ludoteca/contracts";

import { ManagedImage } from "../media/managed-image";
import { getCurrentSession } from "../../lib/api/auth";
import { ApiRequestError } from "../../lib/api/client";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  getSocialOverview,
  markFriendRequestsSeen,
  rejectFriendRequest,
  removeFriend,
  searchSocialUsers,
  sendFriendRequest,
} from "../../lib/api/social";

type ViewState = "loading" | "ready" | "anonymous" | "error";
type Tab = "friends" | "requests" | "search";
type Message = Readonly<{ kind: "success" | "error"; text: string }>;

const emptyOverview: SocialOverviewResponse = {
  friends: [],
  incomingRequests: [],
  outgoingRequests: [],
  unseenIncomingRequestCount: 0,
};

function userLabel(user: SocialUserSummary) {
  return user.displayName?.trim() || user.username;
}

function SocialAvatar({ user }: { user: SocialUserSummary }) {
  const fallback = (
    <span className="social-user-avatar-placeholder" aria-hidden="true">
      {userLabel(user).charAt(0).toLocaleUpperCase("es")}
    </span>
  );

  return user.avatarMediaId ? (
    <ManagedImage
      mediaId={user.avatarMediaId}
      variant="thumbnail"
      alt=""
      width={56}
      height={56}
      className="social-user-avatar-image"
      fallback={fallback}
    />
  ) : (
    fallback
  );
}

function UserIdentity({ user }: { user: SocialUserSummary }) {
  return (
    <div className="social-user-identity">
      <span className="social-user-avatar">
        <SocialAvatar user={user} />
      </span>
      <span>
        <strong>{userLabel(user)}</strong>
        <small>@{user.username}</small>
      </span>
    </div>
  );
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium",
  }).format(new Date(value));
}

export function SocialCenterWorkspace() {
  const searchRequest = useRef(0);
  const [viewState, setViewState] = useState<ViewState>("loading");
  const [tab, setTab] = useState<Tab>("friends");
  const [overview, setOverview] =
    useState<SocialOverviewResponse>(emptyOverview);
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SocialUserSearchResult[]>(
    [],
  );
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [message, setMessage] = useState<Message | null>(null);

  async function refreshOverview() {
    const response = await getSocialOverview();
    setOverview(response);
  }

  async function refreshSearch() {
    const normalized = query.trim();
    if (normalized.length < 2) return;
    const response = await searchSocialUsers(normalized);
    setSearchResults(response.users);
  }

  useEffect(() => {
    let active = true;
    void getCurrentSession()
      .then(async () => {
        const response = await getSocialOverview();
        if (!active) return;
        setOverview(response);
        setViewState("ready");
        void markFriendRequestsSeen().catch(() => undefined);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setViewState(
          error instanceof ApiRequestError && error.status === 401
            ? "anonymous"
            : "error",
        );
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (tab !== "search") return;
    const normalized = query.trim();
    const request = ++searchRequest.current;
    if (normalized.length < 2) return;
    queueMicrotask(() => {
      if (request !== searchRequest.current) return;
      setSearchLoading(true);
      setSearchError(false);
    });
    const timeout = window.setTimeout(() => {
      void searchSocialUsers(normalized)
        .then(({ users }) => {
          if (request === searchRequest.current) setSearchResults(users);
        })
        .catch(() => {
          if (request === searchRequest.current) setSearchError(true);
        })
        .finally(() => {
          if (request === searchRequest.current) setSearchLoading(false);
        });
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [query, tab]);

  async function runAction(
    id: string,
    action: () => Promise<unknown>,
    successText: string,
  ) {
    setPendingId(id);
    setMessage(null);
    try {
      await action();
      await Promise.all([refreshOverview(), refreshSearch()]);
      setMessage({ kind: "success", text: successText });
    } catch {
      setMessage({
        kind: "error",
        text: "No pudimos completar la acción. Inténtalo nuevamente.",
      });
    } finally {
      setPendingId(null);
    }
  }

  if (viewState === "loading") {
    return <p className="collection-state">Preparando tu Centro social…</p>;
  }
  if (viewState === "anonymous") {
    return (
      <section className="collection-empty">
        <h1>Inicia sesión para acceder al Centro social</h1>
        <Link className="primary-action link-action" href="/acceso">
          Ir al acceso
        </Link>
      </section>
    );
  }
  if (viewState === "error") {
    return <p className="error-message">No pudimos cargar tu Centro social.</p>;
  }

  return (
    <section className="social-workspace" aria-labelledby="social-title">
      <header className="collection-heading">
        <div>
          <div className="eyebrow">Tu comunidad jugona</div>
          <h1 id="social-title">Centro social</h1>
          <p className="lead">
            Encuentra otros usuarios y crea tu lista de amistades para compartir
            partidas más adelante.
          </p>
        </div>
      </header>

      <div className="favorites-tabs" role="tablist" aria-label="Centro social">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "friends"}
          onClick={() => setTab("friends")}
        >
          Amigos ({overview.friends.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "requests"}
          onClick={() => setTab("requests")}
        >
          Solicitudes ({overview.incomingRequests.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "search"}
          onClick={() => setTab("search")}
        >
          Buscar usuarios
        </button>
      </div>

      {message ? (
        <p
          className={
            message.kind === "success" ? "success-message" : "error-message"
          }
          role="status"
        >
          {message.text}
        </p>
      ) : null}

      {tab === "friends" ? (
        overview.friends.length === 0 ? (
          <div className="collection-empty">
            <h2>Tu lista de amigos está vacía</h2>
            <p className="lead">
              Busca a otros usuarios y envíales una solicitud de amistad.
            </p>
            <button
              className="secondary-action"
              type="button"
              onClick={() => setTab("search")}
            >
              Buscar usuarios
            </button>
          </div>
        ) : (
          <div className="social-user-grid">
            {overview.friends.map((friend: SocialFriend) => (
              <article className="social-user-card" key={friend.relationshipId}>
                <UserIdentity user={friend.user} />
                <p>Amigos desde {dateLabel(friend.friendsSince)}</p>
                <div className="social-card-actions">
                  <Link
                    className="secondary-action link-action"
                    href={`/usuarios/${encodeURIComponent(friend.user.username)}`}
                  >
                    Ver perfil
                  </Link>
                  <button
                    className="text-filter-action social-danger-action"
                    type="button"
                    disabled={pendingId === friend.relationshipId}
                    onClick={() =>
                      void runAction(
                        friend.relationshipId,
                        () => removeFriend(friend.relationshipId),
                        `Eliminaste a @${friend.user.username} de tus amigos.`,
                      )
                    }
                  >
                    Eliminar amistad
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      ) : null}

      {tab === "requests" ? (
        <div className="social-request-sections">
          <section aria-labelledby="incoming-requests-title">
            <h2 id="incoming-requests-title">Solicitudes recibidas</h2>
            {overview.incomingRequests.length === 0 ? (
              <p className="collection-state">
                No tienes solicitudes pendientes.
              </p>
            ) : (
              <div className="social-user-grid">
                {overview.incomingRequests.map((request: FriendRequest) => (
                  <article
                    className="social-user-card"
                    key={request.relationshipId}
                  >
                    <UserIdentity user={request.user} />
                    <p>Recibida el {dateLabel(request.createdAt)}</p>
                    <div className="social-card-actions">
                      <button
                        className="primary-action"
                        type="button"
                        disabled={pendingId === request.relationshipId}
                        onClick={() =>
                          void runAction(
                            request.relationshipId,
                            () => acceptFriendRequest(request.relationshipId),
                            `Ahora tú y @${request.user.username} son amigos.`,
                          )
                        }
                      >
                        Aceptar
                      </button>
                      <button
                        className="secondary-action"
                        type="button"
                        disabled={pendingId === request.relationshipId}
                        onClick={() =>
                          void runAction(
                            request.relationshipId,
                            () => rejectFriendRequest(request.relationshipId),
                            "Solicitud rechazada.",
                          )
                        }
                      >
                        Rechazar
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="outgoing-requests-title">
            <h2 id="outgoing-requests-title">Solicitudes enviadas</h2>
            {overview.outgoingRequests.length === 0 ? (
              <p className="collection-state">
                No tienes solicitudes enviadas.
              </p>
            ) : (
              <div className="social-user-grid">
                {overview.outgoingRequests.map((request: FriendRequest) => (
                  <article
                    className="social-user-card"
                    key={request.relationshipId}
                  >
                    <UserIdentity user={request.user} />
                    <p>Enviada el {dateLabel(request.createdAt)}</p>
                    <button
                      className="secondary-action"
                      type="button"
                      disabled={pendingId === request.relationshipId}
                      onClick={() =>
                        void runAction(
                          request.relationshipId,
                          () => cancelFriendRequest(request.relationshipId),
                          "Solicitud cancelada.",
                        )
                      }
                    >
                      Cancelar solicitud
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {tab === "search" ? (
        <div className="social-search-panel">
          <label>
            Buscar por usuario o nombre visible
            <input
              type="search"
              value={query}
              placeholder="Escribe al menos dos caracteres"
              autoComplete="off"
              onChange={(event) => {
                const value = event.target.value;
                setQuery(value);
                if (value.trim().length < 2) {
                  searchRequest.current += 1;
                  setSearchResults([]);
                  setSearchLoading(false);
                  setSearchError(false);
                }
              }}
            />
          </label>
          {query.trim().length < 2 ? (
            <p className="collection-state">
              Escribe al menos dos caracteres para buscar.
            </p>
          ) : null}
          {searchLoading ? (
            <p className="collection-state">Buscando usuarios…</p>
          ) : null}
          {searchError ? (
            <p className="error-message" role="alert">
              No pudimos realizar la búsqueda.
            </p>
          ) : null}
          {!searchLoading &&
          !searchError &&
          query.trim().length >= 2 &&
          searchResults.length === 0 ? (
            <div className="collection-empty">
              <h2>No encontramos usuarios</h2>
              <p className="lead">Prueba con otro nombre de usuario.</p>
            </div>
          ) : null}
          {!searchLoading && searchResults.length > 0 ? (
            <div className="social-user-grid">
              {searchResults.map((result) => (
                <article className="social-user-card" key={result.id}>
                  <UserIdentity user={result} />
                  {result.canViewProfile ? (
                    <Link
                      className="secondary-action link-action"
                      href={`/usuarios/${encodeURIComponent(result.username)}`}
                    >
                      Ver perfil
                    </Link>
                  ) : (
                    <button
                      className="secondary-action"
                      type="button"
                      disabled
                      title="Solo sus amigos pueden consultar este perfil"
                    >
                      Perfil privado
                    </button>
                  )}
                  {result.relation === "NONE" ? (
                    <button
                      className="primary-action"
                      type="button"
                      disabled={pendingId === result.id}
                      onClick={() =>
                        void runAction(
                          result.id,
                          () => sendFriendRequest(result.id),
                          `Solicitud enviada a @${result.username}.`,
                        )
                      }
                    >
                      Enviar solicitud
                    </button>
                  ) : null}
                  {result.relation === "OUTGOING_PENDING" ? (
                    <div className="social-search-status">
                      <span>Solicitud enviada</span>
                      <button
                        className="text-filter-action"
                        type="button"
                        disabled={pendingId === result.relationshipId}
                        onClick={() =>
                          void runAction(
                            result.relationshipId!,
                            () => cancelFriendRequest(result.relationshipId!),
                            "Solicitud cancelada.",
                          )
                        }
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : null}
                  {result.relation === "INCOMING_PENDING" ? (
                    <div className="social-card-actions">
                      <button
                        className="primary-action"
                        type="button"
                        disabled={pendingId === result.relationshipId}
                        onClick={() =>
                          void runAction(
                            result.relationshipId!,
                            () => acceptFriendRequest(result.relationshipId!),
                            `Ahora tú y @${result.username} son amigos.`,
                          )
                        }
                      >
                        Aceptar solicitud
                      </button>
                      <button
                        className="secondary-action"
                        type="button"
                        disabled={pendingId === result.relationshipId}
                        onClick={() =>
                          void runAction(
                            result.relationshipId!,
                            () => rejectFriendRequest(result.relationshipId!),
                            "Solicitud rechazada.",
                          )
                        }
                      >
                        Rechazar
                      </button>
                    </div>
                  ) : null}
                  {result.relation === "FRIEND" ? (
                    <span className="social-friend-badge">Ya son amigos</span>
                  ) : null}
                </article>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
