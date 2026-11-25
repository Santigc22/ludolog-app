import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import { FavoritesWorkspace } from "../src/components/favorites/favorites-workspace";

const getCurrentSession = vi.fn();
const listFavoriteGames = vi.fn();
const listMostPlayedFavorites = vi.fn();
const listTopRatedFavorites = vi.fn();
const markGameAsFavorite = vi.fn();
const unmarkGameAsFavorite = vi.fn();

vi.mock("../src/lib/api/auth", () => ({
  getCurrentSession: (...arguments_: unknown[]) =>
    getCurrentSession(...arguments_),
}));
vi.mock("../src/lib/api/favorites", () => ({
  listFavoriteGames: (...arguments_: unknown[]) =>
    listFavoriteGames(...arguments_),
  listMostPlayedFavorites: (...arguments_: unknown[]) =>
    listMostPlayedFavorites(...arguments_),
  listTopRatedFavorites: (...arguments_: unknown[]) =>
    listTopRatedFavorites(...arguments_),
  markGameAsFavorite: (...arguments_: unknown[]) =>
    markGameAsFavorite(...arguments_),
  unmarkGameAsFavorite: (...arguments_: unknown[]) =>
    unmarkGameAsFavorite(...arguments_),
}));

const game = {
  id: "7f23ee38-31b5-45ec-ab1c-c1906bb1e456",
  name: "Azul",
  description: "Diseña un palacio con azulejos.",
  publicationYear: 2017,
  minPlayers: 2,
  maxPlayers: 4,
  mechanics: ["Colocación de losetas"],
  categories: ["Abstracto"],
  coverMediaId: null,
  minDurationMinutes: 30,
  maxDurationMinutes: 45,
  minAge: 8,
  maxAge: null,
  complexity: 1.8,
  classification: "OFFICIAL" as const,
  visibility: "PUBLIC" as const,
  moderationStatus: "APPROVED" as const,
  isOwnedByViewer: false,
  ownedCopyCount: 1,
  globalRating: 7.8,
  globalRatingCount: 18,
  viewerRating: 9.4,
  createdAt: "2026-09-21T20:00:00.000Z",
  updatedAt: "2026-09-21T20:00:00.000Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  getCurrentSession.mockResolvedValue({ user: { id: "user" } });
  listFavoriteGames.mockResolvedValue({ games: [game] });
  listMostPlayedFavorites.mockResolvedValue({
    games: [{ game, playCount: 7 }],
  });
  listTopRatedFavorites.mockResolvedValue({
    games: [{ game, playCount: 7 }],
  });
  markGameAsFavorite.mockResolvedValue({ gameId: game.id, isFavorite: true });
  unmarkGameAsFavorite.mockResolvedValue({
    gameId: game.id,
    isFavorite: false,
  });
});

test("shows manually marked favorites and can remove them", async () => {
  render(<FavoritesWorkspace />);

  expect(await screen.findByRole("heading", { name: "Azul" })).toBeVisible();
  fireEvent.click(
    screen.getByRole("button", { name: "Quitar de favoritos: Azul" }),
  );

  await waitFor(() =>
    expect(unmarkGameAsFavorite).toHaveBeenCalledWith(game.id),
  );
  expect(
    await screen.findByRole("heading", {
      name: "Aún no marcaste juegos favoritos",
    }),
  ).toBeVisible();
});

test("shows the play ranking and filters it to the user's libraries", async () => {
  render(<FavoritesWorkspace />);
  await screen.findByRole("heading", { name: "Azul" });

  fireEvent.click(screen.getByRole("tab", { name: "Favoritos por jugadas" }));
  expect(screen.getByText("7 partidas")).toBeVisible();
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Solo juegos de mis ludotecas" }),
  );

  await waitFor(() =>
    expect(listMostPlayedFavorites).toHaveBeenLastCalledWith(true),
  );
  expect(listTopRatedFavorites).toHaveBeenLastCalledWith(true);
});

test("shows personal and global ratings in the top-rated ranking", async () => {
  render(<FavoritesWorkspace />);
  await screen.findByRole("heading", { name: "Azul" });

  fireEvent.click(screen.getByRole("tab", { name: "Mejor calificados" }));

  expect(screen.getByText("★ Tu rating: 9,4/10")).toBeVisible();
  expect(screen.getByText("Global: 7,8/10 · 18 valoraciones")).toBeVisible();
  expect(screen.getByText("7 partidas")).toBeVisible();
});
