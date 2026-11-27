import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import { SocialCenterWorkspace } from "../src/components/social/social-center-workspace";

const getCurrentSession = vi.fn();
const getSocialOverview = vi.fn();
const markFriendRequestsSeen = vi.fn();
const searchSocialUsers = vi.fn();
const sendFriendRequest = vi.fn();
const acceptFriendRequest = vi.fn();
const rejectFriendRequest = vi.fn();
const cancelFriendRequest = vi.fn();
const removeFriend = vi.fn();

vi.mock("../src/lib/api/auth", () => ({
  getCurrentSession: (...arguments_: unknown[]) =>
    getCurrentSession(...arguments_),
}));

vi.mock("../src/lib/api/social", () => ({
  getSocialOverview: (...arguments_: unknown[]) =>
    getSocialOverview(...arguments_),
  markFriendRequestsSeen: (...arguments_: unknown[]) =>
    markFriendRequestsSeen(...arguments_),
  searchSocialUsers: (...arguments_: unknown[]) =>
    searchSocialUsers(...arguments_),
  sendFriendRequest: (...arguments_: unknown[]) =>
    sendFriendRequest(...arguments_),
  acceptFriendRequest: (...arguments_: unknown[]) =>
    acceptFriendRequest(...arguments_),
  rejectFriendRequest: (...arguments_: unknown[]) =>
    rejectFriendRequest(...arguments_),
  cancelFriendRequest: (...arguments_: unknown[]) =>
    cancelFriendRequest(...arguments_),
  removeFriend: (...arguments_: unknown[]) => removeFriend(...arguments_),
}));

const relationshipId = "90aa225e-3e7a-4297-9874-bfa47684b466";
const pepita = {
  id: "4a430e29-0b67-407f-a3bd-3c29001fc87c",
  username: "pepita",
  displayName: "Pepita Jugona",
  avatarMediaId: null,
};
const emptyOverview = {
  friends: [],
  incomingRequests: [],
  outgoingRequests: [],
  unseenIncomingRequestCount: 0,
};

beforeEach(() => {
  vi.clearAllMocks();
  getCurrentSession.mockResolvedValue({ user: { id: "current-user" } });
  getSocialOverview.mockResolvedValue(emptyOverview);
  markFriendRequestsSeen.mockResolvedValue({ markedSeen: true });
  searchSocialUsers.mockResolvedValue({
    users: [
      {
        ...pepita,
        relation: "NONE",
        relationshipId: null,
        canViewProfile: true,
      },
    ],
  });
  sendFriendRequest.mockResolvedValue({
    relationshipId,
    relation: "OUTGOING_PENDING",
  });
  acceptFriendRequest.mockResolvedValue({
    relationshipId,
    relation: "FRIEND",
  });
});

test("shows received requests, marks them seen and accepts one", async () => {
  getSocialOverview
    .mockResolvedValueOnce({
      ...emptyOverview,
      incomingRequests: [
        {
          relationshipId,
          user: pepita,
          createdAt: "2026-11-24T15:00:00.000Z",
        },
      ],
      unseenIncomingRequestCount: 1,
    })
    .mockResolvedValueOnce({
      ...emptyOverview,
      friends: [
        {
          relationshipId,
          user: pepita,
          friendsSince: "2026-11-24T16:00:00.000Z",
        },
      ],
    });

  render(<SocialCenterWorkspace />);

  expect(
    await screen.findByRole("heading", { name: "Centro social" }),
  ).toBeVisible();
  await waitFor(() => expect(markFriendRequestsSeen).toHaveBeenCalledOnce());
  fireEvent.click(screen.getByRole("tab", { name: "Solicitudes (1)" }));
  expect(screen.getByText("@pepita")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Aceptar" }));

  await waitFor(() =>
    expect(acceptFriendRequest).toHaveBeenCalledWith(relationshipId),
  );
  expect(
    await screen.findByText("Ahora tú y @pepita son amigos."),
  ).toBeVisible();
});

test("searches from two characters and sends a friend request", async () => {
  render(<SocialCenterWorkspace />);
  await screen.findByRole("heading", { name: "Centro social" });
  fireEvent.click(screen.getByRole("tab", { name: "Buscar usuarios" }));
  const search = screen.getByLabelText("Buscar por usuario o nombre visible");
  fireEvent.change(search, { target: { value: "p" } });
  expect(searchSocialUsers).not.toHaveBeenCalled();
  fireEvent.change(search, { target: { value: "pe" } });

  await waitFor(() => expect(searchSocialUsers).toHaveBeenCalledWith("pe"));
  expect(
    await screen.findByRole("link", { name: "Ver perfil" }),
  ).toHaveAttribute("href", "/usuarios/pepita");
  fireEvent.click(
    await screen.findByRole("button", { name: "Enviar solicitud" }),
  );
  await waitFor(() =>
    expect(sendFriendRequest).toHaveBeenCalledWith(pepita.id),
  );
});

test("falls back to the user's initial when an avatar cannot load", async () => {
  searchSocialUsers.mockResolvedValueOnce({
    users: [
      {
        ...pepita,
        avatarMediaId: "147c67da-c424-454c-a8e9-8f32ef066cd9",
        relation: "NONE",
        relationshipId: null,
        canViewProfile: true,
      },
    ],
  });
  render(<SocialCenterWorkspace />);
  await screen.findByRole("heading", { name: "Centro social" });
  fireEvent.click(screen.getByRole("tab", { name: "Buscar usuarios" }));
  fireEvent.change(
    screen.getByLabelText("Buscar por usuario o nombre visible"),
    { target: { value: "pe" } },
  );

  await waitFor(() =>
    expect(document.querySelector(".social-user-avatar-image")).not.toBeNull(),
  );
  fireEvent.error(document.querySelector(".social-user-avatar-image")!);
  expect(
    screen.getByText("P", { selector: ".social-user-avatar-placeholder" }),
  ).toBeVisible();
});

test("explains when a stranger's profile is private", async () => {
  searchSocialUsers.mockResolvedValueOnce({
    users: [
      {
        ...pepita,
        relation: "NONE",
        relationshipId: null,
        canViewProfile: false,
      },
    ],
  });
  render(<SocialCenterWorkspace />);
  await screen.findByRole("heading", { name: "Centro social" });
  fireEvent.click(screen.getByRole("tab", { name: "Buscar usuarios" }));
  fireEvent.change(
    screen.getByLabelText("Buscar por usuario o nombre visible"),
    { target: { value: "pe" } },
  );

  expect(
    await screen.findByRole("button", { name: "Perfil privado" }),
  ).toBeDisabled();
  expect(screen.queryByRole("link", { name: "Ver perfil" })).toBeNull();
});
