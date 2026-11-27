"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import type {
  Notification as AppNotification,
  NotificationListResponse,
  SocialUserSummary,
} from "@ludoteca/contracts";

import { Pagination } from "../layout/pagination";
import { ManagedImage } from "../media/managed-image";
import { getCurrentSession } from "../../lib/api/auth";
import { ApiRequestError } from "../../lib/api/client";
import {
  acceptCollectionInvitation,
  declineCollectionInvitation,
} from "../../lib/api/collections";
import {
  acceptMatchInvitation,
  declineMatchInvitation,
} from "../../lib/api/matches";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../../lib/api/notifications";
import { announceNotificationsChanged } from "../../lib/notifications-attention";

type ViewState = "loading" | "ready" | "anonymous" | "error";
type Filter = "all" | "unread";
type Message = { kind: "success" | "error"; text: string };

const emptyResponse: NotificationListResponse = {
  notifications: [],
  unreadCount: 0,
  pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
};

function actorLabel(actor: SocialUserSummary | null) {
  return actor?.displayName?.trim() || actor?.username || "Un usuario";
}

function NotificationAvatar({ actor }: { actor: SocialUserSummary | null }) {
  const label = actorLabel(actor);
  const fallback = (
    <span className="notification-avatar-placeholder" aria-hidden="true">
      {label.charAt(0).toLocaleUpperCase("es")}
    </span>
  );
  return actor?.avatarMediaId ? (
    <ManagedImage
      mediaId={actor.avatarMediaId}
      variant="thumbnail"
      alt=""
      width={52}
      height={52}
      className="notification-avatar-image"
      fallback={fallback}
    />
  ) : (
    fallback
  );
}

function notificationContent(notification: AppNotification) {
  const actor = actorLabel(notification.actor);
  if (notification.type === "FRIEND_REQUEST_RECEIVED") {
    return {
      title: "Nueva solicitud de amistad",
      description: `${actor} quiere agregarte como amigo.`,
      target: "/centro-social",
      action: notification.actionPending
        ? "Revisar solicitud"
        : "Ver Centro social",
    };
  }
  if (notification.type === "MATCH_INVITATION_RECEIVED") {
    const game = notification.matchInvitation?.gameName ?? "una partida";
    return {
      title: `Invitación a ${game}`,
      description: `${actor} te invitó a participar. Acepta para incorporarla a tu historial y calendario.`,
      target: "/partidas",
      action: "Ver partidas",
    };
  }
  if (notification.type === "MATCH_INVITATION_ACCEPTED") {
    return {
      title: "Invitación de partida aceptada",
      description: `${actor} aceptó participar en ${notification.matchInvitation?.gameName ?? "tu partida"}.`,
      target: "/partidas",
      action: "Ver partida",
    };
  }
  if (notification.type === "MATCH_INVITATION_DECLINED") {
    return {
      title: "Invitación de partida rechazada",
      description: `${actor} rechazó la invitación a ${notification.matchInvitation?.gameName ?? "tu partida"}. La partida se conserva en tu historial.`,
      target: "/partidas",
      action: "Ver partidas",
    };
  }
  if (notification.type === "COLLECTION_INVITATION_RECEIVED") {
    const collection =
      notification.collectionInvitation?.collectionName ?? "una ludoteca";
    const role =
      notification.collectionInvitation?.role === "MANAGER"
        ? "gestor"
        : "lector";
    return {
      title: `Invitación a ${collection}`,
      description: `${actor} te invitó a compartir esta ludoteca con el rol de ${role}.`,
      target: "/ludotecas",
      action: "Ver ludotecas",
    };
  }
  if (notification.type === "COLLECTION_INVITATION_ACCEPTED") {
    return {
      title: "Invitación de ludoteca aceptada",
      description: `${actor} aceptó unirse a ${notification.collectionInvitation?.collectionName ?? "tu ludoteca"}.`,
      target: notification.collectionInvitation
        ? `/ludotecas/${notification.collectionInvitation.collectionId}`
        : "/ludotecas",
      action: "Ver ludoteca",
    };
  }
  if (notification.type === "COLLECTION_INVITATION_DECLINED") {
    return {
      title: "Invitación de ludoteca rechazada",
      description: `${actor} rechazó la invitación a ${notification.collectionInvitation?.collectionName ?? "tu ludoteca"}.`,
      target: "/ludotecas",
      action: "Ver ludotecas",
    };
  }
  return {
    title: "Solicitud de amistad aceptada",
    description: `${actor} aceptó tu solicitud de amistad.`,
    target: "/centro-social",
    action: "Ver amistad",
  };
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function matchInvitationSummary(notification: AppNotification) {
  const invitation = notification.matchInvitation;
  if (!invitation) return null;
  const outcome = {
    WIN: "Victoria",
    LOSS: "Derrota",
    DRAW: "Empate",
    NO_RESULT: "Sin resultado",
  }[invitation.outcome];
  return `${dateLabel(invitation.startedAt)} · ${outcome}${
    invitation.score === null ? "" : ` · ${invitation.score} puntos`
  }`;
}

export function NotificationsWorkspace() {
  const router = useRouter();
  const [viewState, setViewState] = useState<ViewState>("loading");
  const [response, setResponse] =
    useState<NotificationListResponse>(emptyResponse);
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(1);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [message, setMessage] = useState<Message | null>(null);

  async function load(nextPage = page, nextFilter = filter) {
    const result = await listNotifications({
      page: nextPage,
      pageSize: 20,
      unreadOnly: nextFilter === "unread",
    });
    setResponse(result);
  }

  useEffect(() => {
    let active = true;
    void getCurrentSession()
      .then(async () => {
        const result = await listNotifications({
          page: 1,
          pageSize: 20,
          unreadOnly: false,
        });
        if (!active) return;
        setResponse(result);
        setViewState("ready");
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

  async function changeFilter(next: Filter) {
    setFilter(next);
    setPage(1);
    setMessage(null);
    try {
      await load(1, next);
    } catch {
      setMessage({
        kind: "error",
        text: "No pudimos actualizar las notificaciones.",
      });
    }
  }

  async function readOne(notification: AppNotification) {
    if (notification.readAt) return;
    setPendingId(notification.id);
    setMessage(null);
    try {
      await markNotificationRead(notification.id);
      await load();
      announceNotificationsChanged();
    } catch {
      setMessage({
        kind: "error",
        text: "No pudimos marcar la notificación como leída.",
      });
    } finally {
      setPendingId(null);
    }
  }

  async function openNotification(notification: AppNotification) {
    await readOne(notification);
    router.push(notificationContent(notification).target);
  }

  async function readAll() {
    setPendingId("all");
    setMessage(null);
    try {
      await markAllNotificationsRead();
      await load();
      announceNotificationsChanged();
    } catch {
      setMessage({
        kind: "error",
        text: "No pudimos marcar todas las notificaciones como leídas.",
      });
    } finally {
      setPendingId(null);
    }
  }

  async function respondToInvitation(
    notification: AppNotification,
    decision: "accept" | "decline",
  ) {
    if (!notification.resourceId) return;
    setPendingId(notification.id);
    setMessage(null);
    try {
      const isCollectionInvitation =
        notification.type === "COLLECTION_INVITATION_RECEIVED";
      if (isCollectionInvitation && decision === "accept") {
        await acceptCollectionInvitation(notification.resourceId);
      } else if (isCollectionInvitation) {
        await declineCollectionInvitation(notification.resourceId);
      } else if (decision === "accept") {
        await acceptMatchInvitation(notification.resourceId);
      } else {
        await declineMatchInvitation(notification.resourceId);
      }
      await load();
      announceNotificationsChanged();
      setMessage({
        kind: "success",
        text: isCollectionInvitation
          ? decision === "accept"
            ? "La ludoteca ya aparece entre tus ludotecas."
            : "Rechazaste la invitación a la ludoteca."
          : decision === "accept"
            ? "La partida ya forma parte de tu historial."
            : "Rechazaste la invitación; la partida del creador se conserva.",
      });
    } catch {
      setMessage({
        kind: "error",
        text: "No pudimos responder la invitación.",
      });
    } finally {
      setPendingId(null);
    }
  }

  if (viewState === "loading") {
    return <p className="collection-state">Preparando tus notificaciones…</p>;
  }
  if (viewState === "anonymous") {
    return (
      <section className="collection-empty">
        <h1>Inicia sesión para ver tus notificaciones</h1>
        <Link className="primary-action link-action" href="/acceso">
          Ir al acceso
        </Link>
      </section>
    );
  }
  if (viewState === "error") {
    return (
      <p className="error-message">No pudimos cargar tus notificaciones.</p>
    );
  }

  return (
    <section
      className="notifications-workspace"
      aria-labelledby="notifications-title"
    >
      <header className="collection-heading">
        <div>
          <div className="eyebrow">Novedades de Ludolog</div>
          <h1 id="notifications-title">Notificaciones</h1>
          <p className="lead">
            Revisa solicitudes, invitaciones y eventos importantes de tu cuenta.
          </p>
        </div>
        {response.unreadCount > 0 ? (
          <button
            className="secondary-action"
            type="button"
            disabled={pendingId === "all"}
            onClick={() => void readAll()}
          >
            Marcar todas como leídas
          </button>
        ) : null}
      </header>

      <div
        className="favorites-tabs"
        role="tablist"
        aria-label="Notificaciones"
      >
        <button
          type="button"
          role="tab"
          aria-selected={filter === "all"}
          onClick={() => void changeFilter("all")}
        >
          Todas
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={filter === "unread"}
          onClick={() => void changeFilter("unread")}
        >
          Sin leer ({response.unreadCount})
        </button>
      </div>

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

      {response.notifications.length === 0 ? (
        <div className="collection-empty">
          <h2>
            {filter === "unread"
              ? "Estás al día"
              : "Aún no tienes notificaciones"}
          </h2>
          <p className="lead">
            {filter === "unread"
              ? "No quedan novedades pendientes por revisar."
              : "Aquí aparecerán los eventos importantes de Ludolog."}
          </p>
        </div>
      ) : (
        <div className="notification-list">
          {response.notifications.map((notification) => {
            const content = notificationContent(notification);
            return (
              <article
                className={`notification-card${notification.readAt ? "" : " notification-card-unread"}`}
                key={notification.id}
              >
                <span className="notification-avatar">
                  <NotificationAvatar actor={notification.actor} />
                </span>
                <div className="notification-content">
                  <div>
                    <h2>{content.title}</h2>
                    {!notification.readAt ? <span>Nuevo</span> : null}
                  </div>
                  <p>{content.description}</p>
                  {notification.matchInvitation ? (
                    <p className="notification-match-context">
                      {matchInvitationSummary(notification)}
                    </p>
                  ) : null}
                  {notification.collectionInvitation ? (
                    <p className="notification-match-context">
                      Rol ofrecido:{" "}
                      {notification.collectionInvitation.role === "MANAGER"
                        ? "Gestor"
                        : "Lector"}
                    </p>
                  ) : null}
                  <small>{dateLabel(notification.createdAt)}</small>
                </div>
                <div className="notification-actions">
                  {(notification.type === "MATCH_INVITATION_RECEIVED" ||
                    notification.type === "COLLECTION_INVITATION_RECEIVED") &&
                  notification.actionPending ? (
                    <>
                      <button
                        className="primary-action"
                        type="button"
                        disabled={pendingId === notification.id}
                        onClick={() =>
                          void respondToInvitation(notification, "accept")
                        }
                      >
                        Aceptar
                      </button>
                      <button
                        className="danger-action"
                        type="button"
                        disabled={pendingId === notification.id}
                        onClick={() =>
                          void respondToInvitation(notification, "decline")
                        }
                      >
                        Rechazar
                      </button>
                    </>
                  ) : (
                    <button
                      className="primary-action"
                      type="button"
                      disabled={pendingId === notification.id}
                      onClick={() => void openNotification(notification)}
                    >
                      {content.action}
                    </button>
                  )}
                  {!notification.readAt ? (
                    <button
                      className="text-filter-action"
                      type="button"
                      disabled={pendingId === notification.id}
                      onClick={() => void readOne(notification)}
                    >
                      Marcar como leída
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Pagination
        currentPage={response.pagination.page}
        totalPages={response.pagination.totalPages}
        ariaLabel="Páginas de notificaciones"
        onPageChange={(nextPage) => {
          setPage(nextPage);
          void load(nextPage).catch(() =>
            setMessage({
              kind: "error",
              text: "No pudimos cambiar de página.",
            }),
          );
        }}
      />
    </section>
  );
}
