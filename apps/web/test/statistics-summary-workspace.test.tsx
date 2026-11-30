import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import { StatisticsSummaryWorkspace } from "../src/components/statistics/statistics-summary-workspace";
import { ApiRequestError } from "../src/lib/api/client";

const getPersonalStatisticsSummary = vi.fn();
const getPersonalStatisticsActivity = vi.fn();
const getPersonalStatisticsMostPlayed = vi.fn();
const getPersonalStatisticsByGame = vi.fn();

vi.mock("../src/lib/api/statistics", () => ({
  getPersonalStatisticsActivity: (...arguments_: unknown[]) =>
    getPersonalStatisticsActivity(...arguments_),
  getPersonalStatisticsMostPlayed: (...arguments_: unknown[]) =>
    getPersonalStatisticsMostPlayed(...arguments_),
  getPersonalStatisticsByGame: (...arguments_: unknown[]) =>
    getPersonalStatisticsByGame(...arguments_),
  getPersonalStatisticsSummary: (...arguments_: unknown[]) =>
    getPersonalStatisticsSummary(...arguments_),
}));

beforeEach(() => {
  vi.clearAllMocks();
  getPersonalStatisticsSummary.mockResolvedValue({
    summary: {
      friendCount: 8,
      completedMatchCount: 25,
      uniqueGameCount: 11,
      winCount: 10,
      winRate: 43.5,
      matchesWithResultCount: 23,
      totalMinutes: 755,
      matchesWithDurationCount: 20,
    },
  });
  getPersonalStatisticsActivity.mockResolvedValue({
    months: Array.from({ length: 12 }, (_, index) => ({
      month: index === 0 ? "2025-12" : `2026-${String(index).padStart(2, "0")}`,
      matchCount: index === 11 ? 6 : index % 3,
      uniqueGameCount: index === 11 ? 4 : index % 2,
      totalMinutes: index === 11 ? 375 : index * 20,
      matchesWithDurationCount: index === 11 ? 5 : index % 3,
    })),
  });
  getPersonalStatisticsMostPlayed.mockResolvedValue({
    games: [
      {
        gameId: "00000000-0000-4000-8000-000000000001",
        name: "Azul",
        coverMediaId: null,
        playCount: 8,
      },
      {
        gameId: "00000000-0000-4000-8000-000000000002",
        name: "Sky Team",
        coverMediaId: null,
        playCount: 5,
      },
    ],
  });
  getPersonalStatisticsByGame
    .mockResolvedValueOnce({
      games: [
        {
          gameId: "00000000-0000-4000-8000-000000000001",
          name: "Azul",
          coverMediaId: null,
          matchCount: 8,
          winCount: 4,
          lossCount: 2,
          drawCount: 1,
          matchesWithResultCount: 7,
          winRate: 57.1,
          totalMinutes: 360,
          matchesWithDurationCount: 6,
        },
      ],
      pagination: {
        page: 1,
        pageSize: 10,
        totalItems: 11,
        totalPages: 2,
      },
    })
    .mockResolvedValue({
      games: [
        {
          gameId: "00000000-0000-4000-8000-000000000002",
          name: "Sky Team",
          coverMediaId: null,
          matchCount: 5,
          winCount: 3,
          lossCount: 2,
          drawCount: 0,
          matchesWithResultCount: 5,
          winRate: 60,
          totalMinutes: 150,
          matchesWithDurationCount: 5,
        },
      ],
      pagination: {
        page: 2,
        pageSize: 10,
        totalItems: 11,
        totalPages: 2,
      },
    });
});

test("shows the six personal summary cards with calculation context", async () => {
  render(<StatisticsSummaryWorkspace />);

  expect(
    await screen.findByRole("heading", { name: "Estadísticas" }),
  ).toBeVisible();
  for (const title of [
    "Amigos en LudoLog",
    "Partidas jugadas",
    "Juegos jugados",
    "Partidas ganadas",
    "Porcentaje de victoria",
    "Tiempo jugado",
  ]) {
    expect(screen.getByRole("heading", { name: title })).toBeVisible();
  }
  expect(screen.getByText("43,5 %")).toBeVisible();
  expect(screen.getByText("23 partidas con resultado")).toBeVisible();
  expect(screen.getByText("12 h 35 min")).toBeVisible();
  expect(
    screen.getByText("20 de 25 partidas con duración registrada"),
  ).toBeVisible();
  expect(
    screen.getByRole("heading", { name: "Actividad mensual" }),
  ).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Noviembre de 2026: 6 partidas" }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(
    screen.getByRole("heading", { name: "Noviembre de 2026" }),
  ).toBeVisible();
  expect(screen.getByText("6 h 15 min")).toBeVisible();

  fireEvent.click(
    screen.getByRole("button", { name: "Octubre de 2026: 1 partida" }),
  );
  expect(
    screen.getByRole("heading", { name: "Octubre de 2026" }),
  ).toBeVisible();
  expect(screen.getByText("3 h 20 min")).toBeVisible();

  expect(
    screen.getByRole("heading", { name: "Los cinco juegos más jugados" }),
  ).toBeVisible();
  expect(screen.getAllByText("Azul")[0]).toBeVisible();
  expect(screen.getAllByText("Sky Team")[0]).toBeVisible();
  expect(screen.getByText("32,0 % de tus partidas")).toBeVisible();
  expect(screen.getByText("20,0 % de tus partidas")).toBeVisible();
  expect(
    screen
      .getAllByRole("link", { name: /Azul/ })
      .some(
        (link) =>
          link.getAttribute("href") ===
          "/partidas?historyGameId=00000000-0000-4000-8000-000000000001",
      ),
  ).toBe(true);

  expect(
    screen.getByRole("heading", { name: "Estadísticas por juego" }),
  ).toBeVisible();
  expect(screen.getByRole("columnheader", { name: "Victorias" })).toBeVisible();
  expect(screen.getByText("57,1 %")).toBeVisible();
  expect(screen.getByText("6 h")).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
  await waitFor(() =>
    expect(getPersonalStatisticsByGame).toHaveBeenLastCalledWith(2, 10),
  );
  expect(await screen.findByText("60,0 %")).toBeVisible();
  expect(screen.getByText("2 h 30 min")).toBeVisible();
});

test("offers access when the statistics endpoint reports an anonymous user", async () => {
  getPersonalStatisticsSummary.mockRejectedValue(
    new ApiRequestError(401, "AUTHENTICATION_REQUIRED"),
  );
  render(<StatisticsSummaryWorkspace />);

  expect(
    await screen.findByRole("heading", {
      name: "Inicia sesión para ver tus estadísticas",
    }),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "Ir al acceso" })).toHaveAttribute(
    "href",
    "/acceso",
  );
});
