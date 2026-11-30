import { render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import { PublicProfileWorkspace } from "../src/components/profile/public-profile-workspace";
import { PublicProfileMatchDetailWorkspace } from "../src/components/profile/public-profile-match-detail";
import { PublicProfileCollectionDirectory } from "../src/components/profile/public-profile-collection-directory";
import { PublicStatisticsWorkspace } from "../src/components/statistics/public-statistics-workspace";
import { ApiRequestError } from "../src/lib/api/client";

const getPublicProfile = vi.fn();
const listPublicProfileMatches = vi.fn();
const listPublicProfileCollections = vi.fn();
const getPublicProfileMatchDetail = vi.fn();
const getPublicStatisticsSummary = vi.fn();
const getPublicStatisticsMostPlayed = vi.fn();
const getPublicStatisticsActivity = vi.fn();
const getPublicStatisticsByGame = vi.fn();

vi.mock("../src/lib/api/profile", () => ({
  getPublicProfile: (...arguments_: unknown[]) =>
    getPublicProfile(...arguments_),
  listPublicProfileMatches: (...arguments_: unknown[]) =>
    listPublicProfileMatches(...arguments_),
  listPublicProfileCollections: (...arguments_: unknown[]) =>
    listPublicProfileCollections(...arguments_),
  getPublicProfileMatchDetail: (...arguments_: unknown[]) =>
    getPublicProfileMatchDetail(...arguments_),
}));
vi.mock("../src/lib/api/statistics", () => ({
  getPublicStatisticsSummary: (...arguments_: unknown[]) =>
    getPublicStatisticsSummary(...arguments_),
  getPublicStatisticsMostPlayed: (...arguments_: unknown[]) =>
    getPublicStatisticsMostPlayed(...arguments_),
  getPublicStatisticsActivity: (...arguments_: unknown[]) =>
    getPublicStatisticsActivity(...arguments_),
  getPublicStatisticsByGame: (...arguments_: unknown[]) =>
    getPublicStatisticsByGame(...arguments_),
}));

const profile = {
  userId: "4e145b05-1f8c-4b3f-a535-3c474bb55e95",
  username: "laura",
  displayName: "Laura",
  bio: "Eurogames y cooperativos",
  avatarMediaId: null,
  locationText: "Bogotá",
  visibility: "PUBLIC" as const,
  isFriend: false,
  publicCollectionCount: 1,
  collections: [
    {
      id: "3297a863-b2f0-4746-bfec-e76517342f86",
      name: "Juegos de casa",
      description: "Nuestra estantería familiar",
      copyCount: 8,
      updatedAt: "2026-11-25T20:00:00.000Z",
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  getPublicProfile.mockResolvedValue({ profile });
  listPublicProfileMatches.mockResolvedValue({
    matches: [],
    pagination: { page: 1, pageSize: 3, totalItems: 0, totalPages: 0 },
  });
  listPublicProfileCollections.mockResolvedValue({
    collections: profile.collections,
    pagination: { page: 1, pageSize: 12, totalItems: 1, totalPages: 1 },
  });
  getPublicStatisticsSummary.mockResolvedValue({
    summary: {
      friendCount: 6,
      completedMatchCount: 4,
      uniqueGameCount: 2,
      winCount: 2,
      winRate: 50,
      matchesWithResultCount: 4,
      totalMinutes: 180,
      matchesWithDurationCount: 4,
    },
  });
  getPublicStatisticsMostPlayed.mockResolvedValue({
    games: [
      {
        gameId: "4e145b05-1f8c-4b3f-a535-3c474bb55e95",
        name: "Azul",
        coverMediaId: null,
        playCount: 3,
      },
    ],
  });
  getPublicStatisticsActivity.mockResolvedValue({
    months: Array.from({ length: 12 }, (_, index) => ({
      month: index === 0 ? "2025-12" : `2026-${String(index).padStart(2, "0")}`,
      matchCount: index === 11 ? 4 : 0,
      uniqueGameCount: index === 11 ? 2 : 0,
      totalMinutes: index === 11 ? 180 : 0,
      matchesWithDurationCount: index === 11 ? 4 : 0,
    })),
  });
  getPublicStatisticsByGame.mockResolvedValue({
    games: [
      {
        gameId: "4e145b05-1f8c-4b3f-a535-3c474bb55e95",
        name: "Azul",
        coverMediaId: null,
        matchCount: 3,
        winCount: 2,
        lossCount: 1,
        drawCount: 0,
        matchesWithResultCount: 3,
        winRate: 66.7,
        totalMinutes: 150,
        matchesWithDurationCount: 3,
      },
    ],
    pagination: { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 },
  });
});

test("shows the public identity and only the collections returned by the API", async () => {
  render(<PublicProfileWorkspace username="laura" />);

  expect(await screen.findByRole("heading", { name: "Laura" })).toBeVisible();
  expect(screen.getByText("@laura")).toBeVisible();
  expect(screen.getByText("Eurogames y cooperativos")).toBeVisible();
  expect(
    screen.getByRole("link", { name: "Ver ludotecas (1)" }),
  ).toHaveAttribute("href", "#ludotecas-publicas");
  expect(screen.getByRole("link", { name: "Ver colección" })).toHaveAttribute(
    "href",
    `/ludotecas/${profile.collections[0]!.id}`,
  );
  expect(screen.getByText("8 copias")).toBeVisible();
  expect(
    await screen.findByRole("heading", { name: "Partidas públicas" }),
  ).toBeVisible();
  expect(
    screen.getByRole("heading", { name: "Estadísticas públicas" }),
  ).toBeVisible();
  expect(
    screen.getByRole("link", { name: "Ver todas las estadísticas públicas" }),
  ).toHaveAttribute("href", "/usuarios/laura/estadisticas");
});

test("shows the safe public match summary without private match details", async () => {
  listPublicProfileMatches.mockResolvedValue({
    matches: [
      {
        id: "930a9d0e-b4f4-4299-bcd1-e51be4d85c13",
        game: {
          id: "4e145b05-1f8c-4b3f-a535-3c474bb55e95",
          name: "Sky Team",
          coverMediaId: null,
        },
        startedAt: "2026-11-20T18:00:00.000Z",
        durationMinutes: 25,
        profileOwnerOutcome: "WIN",
        profileOwnerScore: 10,
        participantCount: 2,
      },
    ],
    pagination: { page: 1, pageSize: 3, totalItems: 1, totalPages: 1 },
  });

  render(<PublicProfileWorkspace username="laura" />);

  expect(await screen.findByRole("link", { name: "Sky Team" })).toHaveAttribute(
    "href",
    "/catalogo/4e145b05-1f8c-4b3f-a535-3c474bb55e95",
  );
  expect(screen.getByRole("link", { name: "Ver detalle" })).toHaveAttribute(
    "href",
    "/usuarios/laura/partidas/930a9d0e-b4f4-4299-bcd1-e51be4d85c13",
  );
  expect(listPublicProfileMatches).toHaveBeenCalledWith("laura", {
    page: 1,
    pageSize: 3,
  });
  expect(screen.getByText("Victoria · 10")).toBeVisible();
  expect(screen.getByText("2 participantes · 25 minutos")).toBeVisible();
  expect(screen.queryByText("Casa de Laura")).not.toBeInTheDocument();
  expect(screen.queryByText("Notas privadas")).not.toBeInTheDocument();
});

test("links to dedicated directories when the profile has more than three items", async () => {
  getPublicProfile.mockResolvedValue({
    profile: { ...profile, publicCollectionCount: 4 },
  });
  listPublicProfileMatches.mockResolvedValue({
    matches: [],
    pagination: { page: 1, pageSize: 3, totalItems: 8, totalPages: 3 },
  });

  render(<PublicProfileWorkspace username="laura" />);

  expect(
    await screen.findByRole("link", { name: "Ver ludotecas (4)" }),
  ).toHaveAttribute("href", "/usuarios/laura/ludotecas");
  expect(
    screen.getByRole("link", { name: "Ver todas las ludotecas (4)" }),
  ).toHaveAttribute("href", "/usuarios/laura/ludotecas");
  expect(
    await screen.findByRole("link", { name: "Ver todas las partidas (8)" }),
  ).toHaveAttribute("href", "/usuarios/laura/partidas");
});

test("explains an inaccessible private profile without revealing data", async () => {
  getPublicProfile.mockRejectedValue(
    new ApiRequestError(404, "PROFILE_NOT_FOUND"),
  );
  render(<PublicProfileWorkspace username="laura" />);

  expect(
    await screen.findByRole("heading", {
      name: "Este perfil no está disponible",
    }),
  ).toBeVisible();
  expect(screen.queryByText("Eurogames y cooperativos")).toBeNull();
});

test("renders the dedicated collection directory", async () => {
  render(<PublicProfileCollectionDirectory username="laura" />);

  expect(
    await screen.findByRole("heading", {
      name: "Ludotecas públicas de @laura",
    }),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "Ver colección" })).toHaveAttribute(
    "href",
    `/ludotecas/${profile.collections[0]!.id}`,
  );
  expect(listPublicProfileCollections).toHaveBeenCalledWith("laura", {
    page: 1,
    pageSize: 12,
  });
});

test("renders the dedicated public statistics view", async () => {
  render(<PublicStatisticsWorkspace username="laura" />);

  expect(
    await screen.findByRole("heading", { name: "Estadísticas públicas" }),
  ).toBeVisible();
  expect(
    screen.getByText("Resumen público de @laura en LudoLog."),
  ).toBeVisible();
  expect(
    screen.getByRole("heading", { name: "Actividad mensual" }),
  ).toBeVisible();
  expect(
    screen.getByRole("heading", { name: "Estadísticas por juego" }),
  ).toBeVisible();
  expect(screen.getByText("66,7 %")).toBeVisible();
  expect(getPublicStatisticsByGame).toHaveBeenCalledWith("laura", 1, 10);
});

test("renders consent-aware identities in the public match detail", async () => {
  getPublicProfileMatchDetail.mockResolvedValue({
    match: {
      id: "930a9d0e-b4f4-4299-bcd1-e51be4d85c13",
      game: {
        id: "4e145b05-1f8c-4b3f-a535-3c474bb55e95",
        name: "Sky Team",
        coverMediaId: null,
      },
      editionName: null,
      startedAt: "2026-11-20T18:00:00.000Z",
      durationMinutes: 25,
      location: null,
      notes: null,
      creatorDetailsVisible: false,
      participants: [
        {
          seatOrder: 1,
          identity: "PROFILE",
          displayName: "Laura",
          username: "laura",
          outcome: "WIN",
          score: 10,
        },
        {
          seatOrder: 2,
          identity: "PRIVATE",
          displayName: "Participante privado",
          username: null,
          outcome: "LOSS",
          score: 4,
        },
        {
          seatOrder: 3,
          identity: "GUEST",
          displayName: "Invitado",
          username: null,
          outcome: "LOSS",
          score: null,
        },
      ],
    },
  });

  render(
    <PublicProfileMatchDetailWorkspace
      username="laura"
      matchId="930a9d0e-b4f4-4299-bcd1-e51be4d85c13"
    />,
  );

  expect(
    await screen.findByRole("heading", { name: "Sky Team" }),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "Laura · @laura" })).toHaveAttribute(
    "href",
    "/usuarios/laura",
  );
  expect(screen.getByText("Participante privado")).toBeVisible();
  expect(screen.getByText("Invitado")).toBeVisible();
  expect(
    screen.getByText(
      "Las notas pertenecen al creador de la partida y permanecen privadas.",
    ),
  ).toBeVisible();
});
