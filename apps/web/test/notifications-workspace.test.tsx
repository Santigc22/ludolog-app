import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import { NotificationsWorkspace } from "../src/components/notifications/notifications-workspace";

const getCurrentSession = vi.fn();
const listNotifications = vi.fn();
const markNotificationRead = vi.fn();
const markAllNotificationsRead = vi.fn();
const acceptMatchInvitation = vi.fn();
const declineMatchInvitation = vi.fn();
const acceptCollectionInvitation = vi.fn();
const declineCollectionInvitation = vi.fn();
const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));
vi.mock("../src/lib/api/auth", () => ({
  getCurrentSession: (...arguments_: unknown[]) =>
    getCurrentSession(...arguments_),
}));
vi.mock("../src/lib/api/notifications", () => ({
  listNotifications: (...arguments_: unknown[]) =>
    listNotifications(...arguments_),
  markNotificationRead: (...arguments_: unknown[]) =>
    markNotificationRead(...arguments_),
  markAllNotificationsRead: (...arguments_: unknown[]) =>
    markAllNotificationsRead(...arguments_),
}));
vi.mock("../src/lib/api/matches", () => ({
  acceptMatchInvitation: (...arguments_: unknown[]) =>
    acceptMatchInvitation(...arguments_),
  declineMatchInvitation: (...arguments_: unknown[]) =>
    declineMatchInvitation(...arguments_),
}));
vi.mock("../src/lib/api/collections", () => ({
  acceptCollectionInvitation: (...arguments_: unknown[]) =>
    acceptCollectionInvitation(...arguments_),
  declineCollectionInvitation: (...arguments_: unknown[]) =>
    declineCollectionInvitation(...arguments_),
}));

const notificationId = "ba2c1407-780d-4179-84ef-aa771a38eb7d";
const notification = {
  id: notificationId,
  type: "FRIEND_REQUEST_RECEIVED" as const,
  actor: {
    id: "c3e6cdcf-c890-4179-bf79-babfc056a926",
    username: "pepita",
    displayName: "Pepita",
    avatarMediaId: null,
  },
  resourceType: "FRIENDSHIP",
  resourceId: "11cb7474-19a1-4aef-8f27-977989c6139c",
  actionPending: true,
  matchInvitation: null,
  collectionInvitation: null,
  readAt: null,
  createdAt: "2026-11-25T15:00:00.000Z",
};

function response(read = false) {
  return {
    notifications: [
      read
        ? {
            ...notification,
            actionPending: false,
            readAt: "2026-11-25T15:05:00.000Z",
          }
        : notification,
    ],
    unreadCount: read ? 0 : 1,
    pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  getCurrentSession.mockResolvedValue({ user: { id: "current-user" } });
  listNotifications.mockResolvedValue(response());
  markNotificationRead.mockResolvedValue({ notificationId, read: true });
  markAllNotificationsRead.mockResolvedValue({ markedCount: 1 });
  acceptMatchInvitation.mockResolvedValue({
    invitationId: "f99459a8-f818-4218-bc05-f38af55364ed",
    status: "ACCEPTED",
  });
  declineMatchInvitation.mockResolvedValue({
    invitationId: "f99459a8-f818-4218-bc05-f38af55364ed",
    status: "DECLINED",
  });
  acceptCollectionInvitation.mockResolvedValue({
    invitationId: "2d2a77c8-4ad6-4a91-90ca-620628aff6b6",
    status: "ACCEPTED",
  });
  declineCollectionInvitation.mockResolvedValue({
    invitationId: "2d2a77c8-4ad6-4a91-90ca-620628aff6b6",
    status: "DECLINED",
  });
});

test("accepts a collection invitation directly from the notification", async () => {
  const invitationId = "2d2a77c8-4ad6-4a91-90ca-620628aff6b6";
  const invitation = {
    ...notification,
    id: "5e1db2f8-e765-4da2-95a9-c22da1798568",
    type: "COLLECTION_INVITATION_RECEIVED" as const,
    resourceType: "COLLECTION_INVITATION",
    resourceId: invitationId,
    actionPending: true,
    collectionInvitation: {
      collectionId: "c8f97210-5c21-409a-9256-c00766ebd0a2",
      collectionName: "Juegos de casa",
      role: "VIEWER" as const,
      invitationStatus: "PENDING" as const,
    },
  };
  listNotifications
    .mockResolvedValueOnce({
      notifications: [invitation],
      unreadCount: 1,
      pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
    })
    .mockResolvedValueOnce({
      notifications: [],
      unreadCount: 0,
      pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
    });

  render(<NotificationsWorkspace />);
  expect(
    await screen.findByRole("heading", { name: "Invitación a Juegos de casa" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Aceptar" }));

  await waitFor(() =>
    expect(acceptCollectionInvitation).toHaveBeenCalledWith(invitationId),
  );
  expect(
    screen.getByText("La ludoteca ya aparece entre tus ludotecas."),
  ).toBeVisible();
});

test("accepts a match invitation directly from the notification", async () => {
  const invitationId = "f99459a8-f818-4218-bc05-f38af55364ed";
  const invitation = {
    ...notification,
    id: "174b14a2-9f44-4097-923d-6e4286cbb9ba",
    type: "MATCH_INVITATION_RECEIVED" as const,
    resourceType: "MATCH_INVITATION",
    resourceId: invitationId,
    matchInvitation: {
      gameId: "db24f7d0-df9a-409a-ae90-8747fe44a43c",
      gameName: "Sky Team",
      startedAt: "2026-11-28T18:00:00.000Z",
      matchStatus: "PLANNED" as const,
      outcome: "NO_RESULT" as const,
      score: null,
      invitationStatus: "PENDING" as const,
    },
  };
  listNotifications
    .mockResolvedValueOnce({
      notifications: [invitation],
      unreadCount: 1,
      pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
    })
    .mockResolvedValueOnce({
      notifications: [],
      unreadCount: 0,
      pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
    });

  render(<NotificationsWorkspace />);
  expect(
    await screen.findByRole("heading", { name: "Invitación a Sky Team" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Aceptar" }));

  await waitFor(() =>
    expect(acceptMatchInvitation).toHaveBeenCalledWith(invitationId),
  );
  expect(
    screen.getByText("La partida ya forma parte de tu historial."),
  ).toBeVisible();
});

test("shows unread notifications and opens the related module", async () => {
  listNotifications
    .mockResolvedValueOnce(response())
    .mockResolvedValueOnce(response(true));
  render(<NotificationsWorkspace />);

  expect(
    await screen.findByRole("heading", { name: "Nueva solicitud de amistad" }),
  ).toBeVisible();
  expect(screen.getByText("Pepita quiere agregarte como amigo.")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Revisar solicitud" }));

  await waitFor(() =>
    expect(markNotificationRead).toHaveBeenCalledWith(notificationId),
  );
  expect(push).toHaveBeenCalledWith("/centro-social");
});

test("marks all notifications as read", async () => {
  listNotifications
    .mockResolvedValueOnce(response())
    .mockResolvedValueOnce(response(true));
  render(<NotificationsWorkspace />);

  fireEvent.click(
    await screen.findByRole("button", { name: "Marcar todas como leídas" }),
  );

  await waitFor(() => expect(markAllNotificationsRead).toHaveBeenCalledOnce());
  expect(screen.queryByText("Nuevo")).toBeNull();
});
