import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { SiteNavigation } from "../src/components/layout/site-navigation";
import { ACHIEVEMENTS_CHANGED_EVENT } from "../src/lib/achievements-attention";
import { SESSION_CHANGED_EVENT } from "../src/lib/api/auth";
import {
  FAVORITES_ATTENTION_EVENT,
  favoritesAttentionStorageKey,
} from "../src/lib/favorites-attention";
import {
  WISHLIST_ATTENTION_EVENT,
  wishlistAttentionStorageKey,
} from "../src/lib/wishlist-attention";
import { NOTIFICATIONS_CHANGED_EVENT } from "../src/lib/notifications-attention";

const getCurrentSession = vi.fn();
const getOwnProfile = vi.fn();
const getSocialAttention = vi.fn();
const getNotificationAttention = vi.fn();
const getAchievementAttention = vi.fn();
const logout = vi.fn();
const replace = vi.fn();
let pathname = "/catalogo";

const sessionUser = {
  username: "santi",
  roles: ["USER"],
  profile: { displayName: "Santi", visibility: "PRIVATE" },
};

const ownProfile = {
  userId: "f393aa06-8b03-44c8-b75a-8e15f59aa7b6",
  username: "santi",
  displayName: "Santi",
  bio: null,
  avatarUrl: null,
  avatarMediaId: null,
  locationText: null,
  visibility: "PRIVATE",
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
};

vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ replace }),
}));

vi.mock("../src/lib/api/auth", async (importOriginal) => {
  const original = await importOriginal<typeof import("../src/lib/api/auth")>();
  return {
    ...original,
    getCurrentSession: (...arguments_: unknown[]) =>
      getCurrentSession(...arguments_),
    logout: (...arguments_: unknown[]) => logout(...arguments_),
  };
});

vi.mock("../src/lib/api/profile", () => ({
  getOwnProfile: (...arguments_: unknown[]) => getOwnProfile(...arguments_),
}));

vi.mock("../src/lib/api/social", () => ({
  getSocialAttention: (...arguments_: unknown[]) =>
    getSocialAttention(...arguments_),
}));

vi.mock("../src/lib/api/notifications", () => ({
  getNotificationAttention: (...arguments_: unknown[]) =>
    getNotificationAttention(...arguments_),
}));

vi.mock("../src/lib/api/achievements", () => ({
  getAchievementAttention: (...arguments_: unknown[]) =>
    getAchievementAttention(...arguments_),
}));

describe("SiteNavigation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    pathname = "/catalogo";
    getOwnProfile.mockResolvedValue({ profile: ownProfile });
    getSocialAttention.mockResolvedValue({ unseenIncomingRequestCount: 0 });
    getNotificationAttention.mockResolvedValue({ unreadCount: 0 });
    getAchievementAttention.mockResolvedValue({ unseenCount: 0 });
    logout.mockResolvedValue({ loggedOut: true });
  });

  test("hides access while checking and for an authenticated user", async () => {
    let resolveSession: ((value: unknown) => void) | undefined;
    getCurrentSession.mockReturnValue(
      new Promise((resolve) => {
        resolveSession = resolve;
      }),
    );
    render(<SiteNavigation />);

    expect(screen.queryByRole("link", { name: "Acceder" })).toBeNull();
    await act(async () => resolveSession?.({ user: sessionUser }));
    expect(screen.queryByRole("link", { name: "Acceder" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Moderación" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Abrir menú de usuario" }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: "Mi perfil" })).toBeNull();
    expect(screen.getByRole("link", { name: "Partidas" })).toHaveAttribute(
      "href",
      "/partidas",
    );
    expect(
      screen.getByRole("link", { name: "Calendario de juegos" }),
    ).toHaveAttribute("href", "/calendario");
  });

  test("shows access to an anonymous visitor", async () => {
    getCurrentSession.mockRejectedValue(new Error("no session"));
    render(<SiteNavigation />);

    expect(
      await screen.findByRole("link", { name: "Acceder" }),
    ).toHaveAttribute("href", "/acceso");
    expect(screen.queryByRole("link", { name: "Moderación" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Partidas" })).toBeNull();
    expect(
      screen.queryByRole("link", { name: "Calendario de juegos" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Abrir menú de usuario" }),
    ).toBeNull();
  });

  test.each(["MODERATOR", "ADMIN"] as const)(
    "shows moderation to the %s role",
    async (role) => {
      getCurrentSession.mockResolvedValue({
        user: { ...sessionUser, roles: [role] },
      });
      render(<SiteNavigation />);

      expect(
        await screen.findByRole("link", { name: "Moderación" }),
      ).toHaveAttribute("href", "/moderacion");
      expect(screen.queryByRole("link", { name: "Acceder" })).toBeNull();
    },
  );

  test("updates immediately when authentication changes", async () => {
    getCurrentSession
      .mockRejectedValueOnce(new Error("no session"))
      .mockResolvedValue({ user: sessionUser });
    render(<SiteNavigation />);
    await screen.findByRole("link", { name: "Acceder" });

    act(() => window.dispatchEvent(new Event(SESSION_CHANGED_EVENT)));

    await waitFor(() =>
      expect(screen.queryByRole("link", { name: "Acceder" })).toBeNull(),
    );
    expect(getCurrentSession).toHaveBeenCalledTimes(2);
  });

  test("opens an accessible user menu with the avatar and account actions", async () => {
    const avatarMediaId = "3297a863-b2f0-4746-bfec-e76517342f86";
    getCurrentSession.mockResolvedValue({ user: sessionUser });
    getOwnProfile.mockResolvedValue({
      profile: { ...ownProfile, avatarMediaId },
    });
    render(<SiteNavigation />);

    const trigger = await screen.findByRole("button", {
      name: "Abrir menú de usuario",
    });
    await waitFor(() =>
      expect(document.querySelector(".nav-user-avatar-image")).toHaveAttribute(
        "src",
        expect.stringContaining(avatarMediaId),
      ),
    );
    fireEvent.click(trigger);

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Santi", { selector: "strong" })).toBeVisible();
    expect(screen.getByText("@santi")).toBeVisible();
    expect(screen.getByRole("link", { name: "Mi perfil" })).toHaveAttribute(
      "href",
      "/perfil",
    );
    expect(screen.getByRole("link", { name: "Centro social" })).toHaveAttribute(
      "href",
      "/centro-social",
    );
    expect(screen.getByRole("link", { name: "Estadísticas" })).toHaveAttribute(
      "href",
      "/estadisticas",
    );
    expect(screen.getByRole("link", { name: "Logros" })).toHaveAttribute(
      "href",
      "/logros",
    );
    expect(screen.getByRole("link", { name: "Favoritos" })).toHaveAttribute(
      "href",
      "/favoritos",
    );
    expect(
      screen.getByRole("link", { name: "Notificaciones" }),
    ).toHaveAttribute("href", "/notificaciones");
    expect(
      screen.getByRole("link", { name: "Lista de deseos" }),
    ).toHaveAttribute("href", "/lista-de-deseos");
    expect(screen.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
    const menuOptions = document.querySelectorAll(
      ".nav-user-menu-options > a, .nav-user-menu-options > button",
    );
    expect(menuOptions.item(menuOptions.length - 1)).toHaveTextContent(
      "Cerrar sesión",
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("button", { name: "Cerrar sesión" })).toBeNull();
  });

  test("moves favorite attention from the avatar to the menu and clears it in favorites", async () => {
    getCurrentSession.mockResolvedValue({ user: sessionUser });
    const { rerender } = render(<SiteNavigation />);
    const trigger = await screen.findByRole("button", {
      name: /Abrir men/u,
    });

    act(() => window.dispatchEvent(new Event(FAVORITES_ATTENTION_EVENT)));

    expect(
      document.querySelector(".favorites-attention-dot-avatar"),
    ).toBeVisible();
    expect(localStorage.getItem(favoritesAttentionStorageKey("santi"))).toBe(
      "1",
    );

    fireEvent.click(trigger);
    expect(
      document.querySelector(".favorites-attention-dot-avatar"),
    ).toBeNull();
    expect(
      document.querySelector(".favorites-attention-dot-menu"),
    ).toBeVisible();

    pathname = "/favoritos";
    rerender(<SiteNavigation />);
    await waitFor(() =>
      expect(
        document.querySelector(".favorites-attention-dot-menu"),
      ).toBeNull(),
    );
    expect(
      localStorage.getItem(favoritesAttentionStorageKey("santi")),
    ).toBeNull();
  });

  test("moves wishlist attention to its menu option and clears only on entry", async () => {
    getCurrentSession.mockResolvedValue({ user: sessionUser });
    const { rerender } = render(<SiteNavigation />);
    const trigger = await screen.findByRole("button", { name: /Abrir men/u });

    act(() => window.dispatchEvent(new Event(WISHLIST_ATTENTION_EVENT)));

    expect(
      document.querySelector(".favorites-attention-dot-avatar"),
    ).toBeVisible();
    expect(localStorage.getItem(wishlistAttentionStorageKey("santi"))).toBe(
      "1",
    );

    fireEvent.click(trigger);
    expect(
      document.querySelector(".favorites-attention-dot-avatar"),
    ).toBeNull();
    expect(
      document.querySelector(".wishlist-attention-dot-menu"),
    ).toBeVisible();

    pathname = "/lista-de-deseos";
    rerender(<SiteNavigation />);
    await waitFor(() =>
      expect(document.querySelector(".wishlist-attention-dot-menu")).toBeNull(),
    );
    expect(
      localStorage.getItem(wishlistAttentionStorageKey("santi")),
    ).toBeNull();
  });

  test("shows incoming friendship attention on the avatar and social option", async () => {
    getCurrentSession.mockResolvedValue({ user: sessionUser });
    getSocialAttention.mockResolvedValue({ unseenIncomingRequestCount: 2 });
    const { rerender } = render(<SiteNavigation />);
    const trigger = await screen.findByRole("button", { name: /Abrir men/u });

    await waitFor(() =>
      expect(
        document.querySelector(".favorites-attention-dot-avatar"),
      ).toBeVisible(),
    );
    fireEvent.click(trigger);
    expect(document.querySelector(".social-attention-dot-menu")).toBeVisible();

    pathname = "/centro-social";
    rerender(<SiteNavigation />);
    await waitFor(() =>
      expect(document.querySelector(".social-attention-dot-menu")).toBeNull(),
    );
  });

  test("shows unread notification attention and refreshes after changes", async () => {
    getCurrentSession.mockResolvedValue({ user: sessionUser });
    getNotificationAttention.mockResolvedValue({ unreadCount: 2 });
    render(<SiteNavigation />);
    const trigger = await screen.findByRole("button", { name: /Abrir men/u });

    await waitFor(() =>
      expect(
        document.querySelector(".favorites-attention-dot-avatar"),
      ).toBeVisible(),
    );
    fireEvent.click(trigger);
    expect(
      document.querySelector(".notifications-attention-dot-menu"),
    ).toBeVisible();

    getNotificationAttention.mockResolvedValue({ unreadCount: 0 });
    act(() => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT)));
    await waitFor(() =>
      expect(
        document.querySelector(".notifications-attention-dot-menu"),
      ).toBeNull(),
    );
  });

  test("shows unseen achievement attention and clears it on the achievements page", async () => {
    getCurrentSession.mockResolvedValue({ user: sessionUser });
    getAchievementAttention.mockResolvedValue({ unseenCount: 3 });
    const { rerender } = render(<SiteNavigation />);
    const trigger = await screen.findByRole("button", { name: /Abrir men/u });

    await waitFor(() =>
      expect(
        document.querySelector(".favorites-attention-dot-avatar"),
      ).toBeVisible(),
    );
    fireEvent.click(trigger);
    expect(
      document.querySelector(".achievements-attention-dot-menu"),
    ).toBeVisible();

    getAchievementAttention.mockResolvedValue({ unseenCount: 0 });
    act(() => window.dispatchEvent(new Event(ACHIEVEMENTS_CHANGED_EVENT)));
    await waitFor(() =>
      expect(
        document.querySelector(".achievements-attention-dot-menu"),
      ).toBeNull(),
    );

    getAchievementAttention.mockResolvedValue({ unseenCount: 3 });
    pathname = "/logros";
    rerender(<SiteNavigation />);
    await waitFor(() =>
      expect(
        document.querySelector(".achievements-attention-dot-menu"),
      ).toBeNull(),
    );
  });

  test("closes the session from the user menu and returns home", async () => {
    getCurrentSession.mockResolvedValue({ user: sessionUser });
    render(<SiteNavigation />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Abrir menú de usuario" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));

    await waitFor(() => expect(logout).toHaveBeenCalledOnce());
    expect(replace).toHaveBeenCalledWith("/");
    expect(await screen.findByRole("link", { name: "Acceder" })).toBeVisible();
  });
});
