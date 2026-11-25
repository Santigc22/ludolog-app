import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { WishlistWorkspace } from "../src/components/wishlist/wishlist-workspace";

const getCurrentSession = vi.fn();
const listWishlistGames = vi.fn();
const removeGameFromWishlist = vi.fn();

vi.mock("../src/lib/api/auth", () => ({
  getCurrentSession: (...arguments_: unknown[]) =>
    getCurrentSession(...arguments_),
}));

vi.mock("../src/lib/api/wishlist", () => ({
  listWishlistGames: (...arguments_: unknown[]) =>
    listWishlistGames(...arguments_),
  addGameToWishlist: vi.fn(),
  removeGameFromWishlist: (...arguments_: unknown[]) =>
    removeGameFromWishlist(...arguments_),
}));

const game = {
  id: "7f23ee38-31b5-45ec-ab1c-c1906bb1e456",
  name: "Harmonies",
  description: "Construye paisajes para los animales.",
  publicationYear: 2024,
  minPlayers: 1,
  maxPlayers: 4,
  mechanics: ["Colocación de losetas"],
  categories: ["Animales"],
  coverMediaId: null,
  minDurationMinutes: 30,
  maxDurationMinutes: 45,
  minAge: 10,
  maxAge: null,
  complexity: 1.9,
  classification: "OFFICIAL" as const,
  visibility: "PUBLIC" as const,
  moderationStatus: "APPROVED" as const,
  isOwnedByViewer: false,
  ownedCopyCount: 0,
  createdAt: "2026-09-21T20:00:00.000Z",
  updatedAt: "2026-09-21T20:00:00.000Z",
};

describe("WishlistWorkspace", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCurrentSession.mockResolvedValue({ user: { roles: ["USER"] } });
    listWishlistGames.mockResolvedValue({ games: [game] });
    removeGameFromWishlist.mockResolvedValue({
      gameId: game.id,
      isWishlisted: false,
    });
  });

  test("shows wished games and removes them from the view", async () => {
    render(<WishlistWorkspace />);

    expect(await screen.findByText("Harmonies")).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Quitar de la lista de deseos: Harmonies",
      }),
    );

    await waitFor(() =>
      expect(removeGameFromWishlist).toHaveBeenCalledWith(game.id),
    );
    expect(screen.queryByText("Harmonies")).toBeNull();
    expect(screen.getByText("Tu lista de deseos está vacía")).toBeVisible();
  });
});
