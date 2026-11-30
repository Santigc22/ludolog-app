import { render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import { AchievementsWorkspace } from "../src/components/achievements/achievements-workspace";
import { ApiRequestError } from "../src/lib/api/client";

const getAchievements = vi.fn();

vi.mock("../src/lib/api/achievements", () => ({
  getAchievements: (...arguments_: unknown[]) => getAchievements(...arguments_),
}));

beforeEach(() => {
  vi.clearAllMocks();
  getAchievements.mockResolvedValue({
    achievements: [
      {
        code: "COLLECTION_FIRST_PIECE",
        category: "COLLECTION",
        metric: "OWNED_DISTINCT_GAMES",
        name: "Primera pieza",
        description: "Añadiste tu primer juego a una ludoteca.",
        badgeKey: "collection-tier-01",
        threshold: 1,
        progress: 12,
        progressPercentage: 100,
        unlocked: true,
        unlockedAt: "2026-11-29T12:00:00.000Z",
      },
      {
        code: "MATCHES_WARMING_UP",
        category: "MATCHES",
        metric: "COMPLETED_MATCHES",
        name: "Calentando motores",
        description: "Completaste 10 partidas.",
        badgeKey: "matches-tier-02",
        threshold: 10,
        progress: 8,
        progressPercentage: 80,
        unlocked: false,
        unlockedAt: null,
      },
      {
        code: "VICTORIES_GOOD_STREAK",
        category: "VICTORIES",
        metric: "WINS",
        name: "Buena racha",
        description: "Alcanzaste 10 victorias.",
        badgeKey: "victories-tier-02",
        threshold: 10,
        progress: 3,
        progressPercentage: 30,
        unlocked: false,
        unlockedAt: null,
      },
      {
        code: "SOCIAL_GAME_GROUP",
        category: "SOCIAL",
        metric: "ACCEPTED_FRIENDS",
        name: "Grupo de juego",
        description: "Reuniste 5 amigos.",
        badgeKey: "social-tier-02",
        threshold: 5,
        progress: 2,
        progressPercentage: 40,
        unlocked: false,
        unlockedAt: null,
      },
    ],
    summary: {
      totalCount: 4,
      unlockedCount: 1,
      progressPercentage: 25,
    },
  });
});

test("shows achievement summary, category shortcuts, badges and progress", async () => {
  render(<AchievementsWorkspace />);

  expect(
    await screen.findByRole("heading", { name: "Logros e insignias" }),
  ).toBeVisible();
  expect(
    screen.getByRole("heading", { name: "1 de 4 insignias" }),
  ).toBeVisible();
  expect(screen.getByText("25%")).toBeVisible();
  expect(
    screen.getByText("Calentando motores", { selector: "strong" }),
  ).toBeVisible();
  expect(screen.getByText(/80% completado · faltan 2/)).toBeVisible();
  expect(
    screen.getByRole("heading", { name: "Cómo se calcula tu progreso" }),
  ).toBeVisible();
  for (const rule of [
    "Títulos diferentes",
    "Propiedad activa",
    "Partidas completadas",
    "Victoria confirmada",
    "Amistades aceptadas",
    "Desbloqueo permanente",
  ]) {
    expect(screen.getByText(rule)).toBeVisible();
  }

  for (const category of ["Partidas", "Victorias", "Comunidad"]) {
    expect(
      screen.getByRole("link", {
        name: `${category}: 0 de 1 desbloqueados`,
      }),
    ).toBeVisible();
    expect(screen.getByRole("heading", { name: category })).toBeVisible();
  }
  expect(
    screen.getByRole("link", {
      name: "Colección: 1 de 1 desbloqueados",
    }),
  ).toBeVisible();
  expect(screen.getByRole("heading", { name: "Colección" })).toBeVisible();
  expect(screen.getByRole("heading", { name: "Primera pieza" })).toBeVisible();
  expect(screen.getByText("Conseguido")).toBeVisible();
  expect(screen.getByText("1 de 1")).toBeVisible();
  expect(
    screen.getByRole("progressbar", { name: "Progreso de Primera pieza" }),
  ).toHaveAttribute("aria-valuenow", "100");
  expect(
    screen.getByRole("progressbar", {
      name: "Progreso de Calentando motores",
    }),
  ).toHaveAttribute("aria-valuenow", "80");
});

test("offers access when achievements are requested without a session", async () => {
  getAchievements.mockRejectedValue(
    new ApiRequestError(401, "AUTHENTICATION_REQUIRED"),
  );
  render(<AchievementsWorkspace />);

  expect(
    await screen.findByRole("heading", {
      name: "Inicia sesión para ver tus logros",
    }),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "Ir al acceso" })).toHaveAttribute(
    "href",
    "/acceso",
  );
});

test("shows a stable error message when achievements cannot be loaded", async () => {
  getAchievements.mockRejectedValue(new Error("network unavailable"));
  render(<AchievementsWorkspace />);

  expect(
    await screen.findByText("No pudimos cargar tus logros."),
  ).toBeVisible();
});
