import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import { MatchWorkspace } from "../src/components/matches/match-workspace";
import { ApiRequestError } from "../src/lib/api/client";

const getCurrentSession = vi.fn();
const listMatches = vi.fn();
const listAvailableMatchCopies = vi.fn();
const createMatch = vi.fn();
const updateMatch = vi.fn();
const rateMatch = vi.fn();
const updateMatchProfileVisibility = vi.fn();
const listGames = vi.fn();
const getGame = vi.fn();
const getCopy = vi.fn();
const getSocialOverview = vi.fn();

vi.mock("../src/lib/api/auth", () => ({
  getCurrentSession: (...arguments_: unknown[]) =>
    getCurrentSession(...arguments_),
}));
vi.mock("../src/lib/api/matches", () => ({
  listMatches: (...arguments_: unknown[]) => listMatches(...arguments_),
  listAvailableMatchCopies: (...arguments_: unknown[]) =>
    listAvailableMatchCopies(...arguments_),
  createMatch: (...arguments_: unknown[]) => createMatch(...arguments_),
  updateMatch: (...arguments_: unknown[]) => updateMatch(...arguments_),
  rateMatch: (...arguments_: unknown[]) => rateMatch(...arguments_),
  updateMatchProfileVisibility: (...arguments_: unknown[]) =>
    updateMatchProfileVisibility(...arguments_),
}));
vi.mock("../src/lib/api/games", () => ({
  listGames: (...arguments_: unknown[]) => listGames(...arguments_),
  getGame: (...arguments_: unknown[]) => getGame(...arguments_),
}));
vi.mock("../src/lib/api/copies", () => ({
  getCopy: (...arguments_: unknown[]) => getCopy(...arguments_),
}));
vi.mock("../src/lib/api/social", () => ({
  getSocialOverview: (...arguments_: unknown[]) =>
    getSocialOverview(...arguments_),
}));

const userId = "f393aa06-8b03-44c8-b75a-8e15f59aa7b6";
const gameId = "4e145b05-1f8c-4b3f-a535-3c474bb55e95";
const copyId = "4099076c-4899-465e-88b9-0471353dc663";
const friendId = "390bd976-cd4f-43a0-a76d-cb0c7b3f146a";
const game = {
  id: gameId,
  name: "Sky Team",
  description: null,
  publicationYear: 2023,
  minPlayers: 2,
  maxPlayers: 2,
  mechanics: ["Cooperativo"],
  categories: ["Aviación"],
  coverMediaId: null,
  minDurationMinutes: 20,
  maxDurationMinutes: 20,
  minAge: 12,
  maxAge: null,
  complexity: 2.3,
  classification: "OFFICIAL" as const,
  visibility: "PUBLIC" as const,
  moderationStatus: "APPROVED" as const,
  isOwnedByViewer: false,
  ownedCopyCount: 0,
  globalRating: null,
  globalRatingCount: 0,
  viewerRating: null,
  canManageCatalog: false,
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
  editions: [],
};

const recordedMatch = {
  id: "930a9d0e-b4f4-4299-bcd1-e51be4d85c13",
  game: {
    id: game.id,
    name: game.name,
    coverMediaId: null,
    minPlayers: 2,
    maxPlayers: 2,
  },
  edition: null,
  copy: null,
  collection: null,
  createdByUserId: userId,
  status: "COMPLETED" as const,
  visibility: "PRIVATE" as const,
  startedAt: "2026-11-13T18:30:00.000Z",
  durationMinutes: 25,
  location: "Casa",
  notes: null,
  viewerRating: null,
  participants: [
    {
      id: "9ea0858b-2e77-4ad6-a1b9-b17e769cc386",
      userId,
      guestName: null,
      displayName: "Santi",
      seatOrder: 1,
      outcome: "WIN" as const,
      score: 10,
    },
    {
      id: "57476c6d-ffda-4a66-8bda-6cc8cb8dbbc2",
      userId: null,
      guestName: "Invitada",
      displayName: "Invitada",
      seatOrder: 2,
      outcome: "LOSS" as const,
      score: 5,
    },
  ],
  createdAt: "2026-11-13T19:00:00.000Z",
  updatedAt: "2026-11-13T19:00:00.000Z",
  canEdit: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  getCurrentSession.mockResolvedValue({
    user: {
      id: userId,
      username: "santi",
      profile: { displayName: "Santi", visibility: "PRIVATE" },
      roles: ["USER"],
    },
  });
  listGames.mockResolvedValue({
    games: [game],
    pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
  });
  getGame.mockResolvedValue({ game });
  listMatches.mockResolvedValue({
    matches: [recordedMatch],
    pagination: { page: 1, pageSize: 12, totalItems: 1, totalPages: 1 },
  });
  listAvailableMatchCopies.mockResolvedValue({ copies: [] });
  createMatch.mockResolvedValue({ match: recordedMatch });
  updateMatch.mockResolvedValue({ match: recordedMatch });
  rateMatch.mockResolvedValue({ gameId, rating: 8.7 });
  updateMatchProfileVisibility.mockImplementation(
    (_matchId: string, input: { visibility: "PRIVATE" | "PUBLIC" }) => ({
      match: { ...recordedMatch, visibility: input.visibility },
    }),
  );
  getSocialOverview.mockResolvedValue({
    friends: [
      {
        relationshipId: "da66e487-69f4-4aeb-a35e-5ee9ad175355",
        user: {
          id: friendId,
          username: "pepita",
          displayName: "Pepita",
          avatarMediaId: null,
        },
        friendsSince: "2026-11-20T12:00:00.000Z",
      },
    ],
    incomingRequests: [],
    outgoingRequests: [],
    unseenIncomingRequestCount: 0,
  });
});

test("rates a game from an accepted read-only match", async () => {
  listMatches.mockResolvedValue({
    matches: [{ ...recordedMatch, canEdit: false }],
    pagination: { page: 1, pageSize: 12, totalItems: 1, totalPages: 1 },
  });
  render(<MatchWorkspace />);

  fireEvent.click(await screen.findByRole("button", { name: "Ver detalle" }));
  fireEvent.change(screen.getByLabelText("Tu rating del juego (opcional)"), {
    target: { value: "8.7" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Guardar calificación" }));

  await waitFor(() =>
    expect(rateMatch).toHaveBeenCalledWith(recordedMatch.id, { rating: 8.7 }),
  );
  expect(screen.getByText("Guardamos tu calificación personal.")).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Editar" }),
  ).not.toBeInTheDocument();
});

test("lets an invited participant decide independently to show the match", async () => {
  const invitedMatch = { ...recordedMatch, canEdit: false };
  listMatches.mockResolvedValue({
    matches: [invitedMatch],
    pagination: { page: 1, pageSize: 12, totalItems: 1, totalPages: 1 },
  });
  updateMatchProfileVisibility.mockResolvedValueOnce({
    match: { ...invitedMatch, visibility: "PUBLIC" },
  });
  render(<MatchWorkspace />);

  fireEvent.click(await screen.findByRole("button", { name: "Ver detalle" }));
  fireEvent.click(screen.getByRole("button", { name: "Mostrar en mi perfil" }));

  await waitFor(() =>
    expect(updateMatchProfileVisibility).toHaveBeenCalledWith(invitedMatch.id, {
      visibility: "PUBLIC",
    }),
  );
  expect(
    await screen.findByText("Esta partida ahora aparece en tu perfil."),
  ).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Ocultar de mi perfil" }),
  ).toBeVisible();
});

test("invites an accepted friend from a participant seat", async () => {
  render(<MatchWorkspace initialGameId={gameId} />);

  await screen.findByText("Sky Team admite 2 participantes.");
  fireEvent.click(screen.getByRole("button", { name: "Añadir invitado" }));
  fireEvent.change(screen.getByLabelText("Vincular amigo (opcional)"), {
    target: { value: friendId },
  });
  fireEvent.submit(
    screen.getByRole("button", { name: "Registrar partida" }).closest("form")!,
  );

  await waitFor(() =>
    expect(createMatch).toHaveBeenCalledWith(
      expect.objectContaining({
        participants: [
          expect.objectContaining({ userId }),
          expect.objectContaining({
            userId: null,
            invitedUserId: friendId,
            guestName: null,
          }),
        ],
      }),
    ),
  );
});

test("navigates directly to a numbered matches page", async () => {
  listMatches.mockResolvedValue({
    matches: [recordedMatch],
    pagination: { page: 1, pageSize: 12, totalItems: 1_200, totalPages: 100 },
  });

  render(<MatchWorkspace />);

  fireEvent.click(
    await screen.findByRole("button", { name: "Ir a la página 4" }),
  );

  await waitFor(() =>
    expect(listMatches).toHaveBeenCalledWith(
      expect.objectContaining({ page: 4, pageSize: 12 }),
    ),
  );
});

test("registers a match from a visible game with the user and a guest", async () => {
  render(<MatchWorkspace initialGameId={gameId} />);

  expect(
    await screen.findByText("Sky Team admite 2 participantes."),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Añadir invitado" }));
  fireEvent.change(screen.getByLabelText("Nombre del invitado"), {
    target: { value: "Invitada" },
  });
  const outcomes = screen.getAllByLabelText("Resultado");
  fireEvent.change(outcomes[0]!, { target: { value: "WIN" } });
  fireEvent.change(outcomes[1]!, { target: { value: "LOSS" } });
  fireEvent.change(screen.getByLabelText(/rating del juego/i), {
    target: { value: "7.6" },
  });
  fireEvent.submit(
    screen.getByRole("button", { name: "Registrar partida" }).closest("form")!,
  );

  await waitFor(() =>
    expect(createMatch).toHaveBeenCalledWith(
      expect.objectContaining({
        gameId,
        status: "COMPLETED",
        visibility: "PRIVATE",
        rating: 7.6,
        participants: [
          expect.objectContaining({ userId, outcome: "WIN" }),
          expect.objectContaining({ guestName: "Invitada", outcome: "LOSS" }),
        ],
      }),
    ),
  );
  expect(await screen.findByText("La partida quedó registrada.")).toBeVisible();
});

test("prefills and updates the user's existing game rating", async () => {
  getGame.mockResolvedValueOnce({
    game: { ...game, viewerRating: 8.4 },
  });
  render(<MatchWorkspace initialGameId={gameId} />);

  const rating = await screen.findByLabelText(/rating del juego/i);
  await waitFor(() => expect(rating).toHaveValue(8.4));
  fireEvent.change(rating, { target: { value: "9.1" } });
  fireEvent.click(screen.getByRole("button", { name: /adir invitado/ }));
  fireEvent.change(screen.getByLabelText("Nombre del invitado"), {
    target: { value: "Invitada" },
  });
  fireEvent.submit(
    screen.getByRole("button", { name: "Registrar partida" }).closest("form")!,
  );

  await waitFor(() =>
    expect(createMatch).toHaveBeenCalledWith(
      expect.objectContaining({ gameId, rating: 9.1 }),
    ),
  );
});

test("synchronizes interactive stars with integer and decimal ratings", async () => {
  render(<MatchWorkspace initialGameId={gameId} />);

  const rating = await screen.findByLabelText(/rating del juego/i);
  fireEvent.click(
    screen.getByRole("button", { name: "Calificar con 5 de 10" }),
  );
  expect(rating).toHaveValue(5);
  expect(
    screen.getByRole("button", { name: "Calificar con 5 de 10" }),
  ).toHaveAttribute("aria-pressed", "true");

  fireEvent.change(rating, { target: { value: "6.7" } });
  const seventhStar = screen.getByRole("button", {
    name: "Calificar con 7 de 10",
  });
  expect(seventhStar.querySelector(".rating-star-fill")).toHaveStyle({
    "--rating-star-fill": "70%",
  });
  expect(
    screen
      .getByRole("button", { name: "Calificar con 8 de 10" })
      .querySelector(".rating-star-fill"),
  ).toHaveStyle({ "--rating-star-fill": "0%" });
});

test("shows the 31-minute easter egg after successfully recording that duration", async () => {
  render(<MatchWorkspace initialGameId={gameId} />);

  await screen.findByText("Sky Team admite 2 participantes.");
  fireEvent.click(screen.getByRole("button", { name: "Añadir invitado" }));
  fireEvent.change(screen.getByLabelText("Nombre del invitado"), {
    target: { value: "Invitada" },
  });
  fireEvent.change(screen.getByLabelText("Duración (minutos)"), {
    target: { value: "31" },
  });
  fireEvent.submit(
    screen.getByRole("button", { name: "Registrar partida" }).closest("form")!,
  );

  await waitFor(() =>
    expect(
      document.querySelector(
        ".thirty-one-minute-easter-egg-character.is-active",
      ),
    ).toBeInTheDocument(),
  );
  expect(createMatch).toHaveBeenCalledWith(
    expect.objectContaining({ durationMinutes: 31 }),
  );
});

test("searches the catalog from two characters before selecting a match game", async () => {
  render(<MatchWorkspace />);

  fireEvent.click(
    await screen.findByRole("button", { name: "Registrar partida" }),
  );
  const gameSearch = screen.getByLabelText("Juego");
  fireEvent.change(gameSearch, { target: { value: "S" } });
  expect(
    screen.getByText("Escribe un carácter más para buscar."),
  ).toBeVisible();
  expect(listGames).not.toHaveBeenCalled();
  fireEvent.change(gameSearch, { target: { value: "Sk" } });

  fireEvent.click(await screen.findByRole("option", { name: /Sky Team/ }));
  expect(listGames).toHaveBeenCalledWith(
    expect.objectContaining({ q: "Sk", page: 1, pageSize: 12 }),
  );
  expect(
    await screen.findByText("Sky Team admite 2 participantes."),
  ).toBeVisible();
});

test("creates a planned match without outcomes or scores", async () => {
  render(<MatchWorkspace initialGameId={gameId} />);
  await screen.findByText("Sky Team admite 2 participantes.");
  fireEvent.click(screen.getByRole("button", { name: "Añadir invitado" }));
  fireEvent.change(screen.getByLabelText("Nombre del invitado"), {
    target: { value: "Invitada futura" },
  });
  const form = screen
    .getByRole("button", { name: "Registrar partida" })
    .closest("form")!;
  const outcomes = within(form).getAllByLabelText("Resultado");
  const scores = within(form).getAllByLabelText("Puntuación");
  fireEvent.change(outcomes[0]!, { target: { value: "WIN" } });
  fireEvent.change(scores[0]!, { target: { value: "15" } });
  fireEvent.change(within(form).getByLabelText("Fecha y hora"), {
    target: { value: "2027-01-10T10:00" },
  });
  fireEvent.change(within(form).getByLabelText("Estado"), {
    target: { value: "PLANNED" },
  });

  const visibility = within(form).getByRole("combobox", {
    name: /Mostrar en mi perfil/,
  });
  expect(visibility).toBeDisabled();
  expect(visibility).toHaveValue("PRIVATE");
  expect(outcomes[0]).toBeDisabled();
  expect(outcomes[0]).toHaveValue("NO_RESULT");
  expect(scores[0]).toBeDisabled();
  expect(scores[0]).toHaveValue(null);
  expect(screen.getByLabelText(/rating del juego/i)).toBeDisabled();
  fireEvent.submit(form);

  await waitFor(() =>
    expect(createMatch).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "PLANNED",
        visibility: "PRIVATE",
        startedAt: new Date("2027-01-10T10:00").toISOString(),
        participants: [
          expect.objectContaining({ outcome: "NO_RESULT", score: null }),
          expect.objectContaining({ outcome: "NO_RESULT", score: null }),
        ],
      }),
    ),
  );
});

test("opens calendar planning with the selected date and planned state", async () => {
  render(<MatchWorkspace initialPlannedDate="2027-01-10" />);

  const heading = await screen.findByRole("heading", {
    name: "Planear partida",
  });
  const form = heading.closest("form")!;
  expect(within(form).getByLabelText("Fecha y hora")).toHaveValue(
    "2027-01-10T18:00",
  );
  expect(within(form).getByLabelText(/^Estado/)).toHaveValue("PLANNED");
  expect(
    within(form).getByRole("button", { name: "Guardar planificación" }),
  ).toBeVisible();
});

test("fills every participant field up to the game's maximum", async () => {
  getGame.mockResolvedValueOnce({
    game: {
      ...game,
      maxPlayers: 18,
    },
  });
  render(<MatchWorkspace initialGameId={gameId} />);

  const complete = await screen.findByRole("button", {
    name: "Completar hasta 18 participantes",
  });
  fireEvent.click(screen.getByRole("button", { name: "Añadir invitado" }));
  fireEvent.click(complete);

  expect(screen.getAllByLabelText("Nombre del invitado")).toHaveLength(17);
  expect(screen.getAllByLabelText("Resultado")).toHaveLength(18);
  expect(
    screen.queryByRole("button", {
      name: "Completar hasta 18 participantes",
    }),
  ).not.toBeInTheDocument();
});

test("releases the game selector after registering from a collection copy", async () => {
  getCopy.mockResolvedValueOnce({
    copy: {
      id: copyId,
      gameEditionId: null,
      currentCollectionId: "d3aa6f94-c096-486b-9104-e26eb265a7c0",
      alias: "Sky Team de casa",
      edition: null,
      collectionHistory: [],
      game: {
        id: game.id,
        name: game.name,
      },
    },
  });

  render(<MatchWorkspace initialGameId={gameId} initialCopyId={copyId} />);

  expect(
    await screen.findByText(/La copia de origen quedó preseleccionada/),
  ).toBeInTheDocument();
  expect(screen.getByLabelText(/^Juego/)).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Añadir invitado" }));
  fireEvent.change(screen.getByLabelText("Nombre del invitado"), {
    target: { value: "Invitada" },
  });
  fireEvent.submit(
    screen.getByRole("button", { name: "Registrar partida" }).closest("form")!,
  );

  await waitFor(() =>
    expect(createMatch).toHaveBeenCalledWith(
      expect.objectContaining({ copyId, gameId }),
    ),
  );
  expect(await screen.findByText("La partida quedó registrada.")).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Registrar partida" }));

  const gameSelector = screen.getByLabelText(/^Juego/);
  expect(gameSelector).toBeEnabled();
  expect(gameSelector).toHaveValue("");
  expect(
    screen.getByText("No necesitas tener una copia para registrar la partida."),
  ).toBeVisible();
});

test("selects one of several owned copies when creating a match", async () => {
  const secondCopyId = "4099076c-4899-465e-88b9-0471353dc664";
  listAvailableMatchCopies.mockResolvedValueOnce({
    copies: [
      {
        id: copyId,
        alias: "Copia familiar",
        gameId,
        gameEditionId: null,
        editionName: null,
        collectionId: "d3aa6f94-c096-486b-9104-e26eb265a7c0",
        collectionName: "Ludoteca familiar",
      },
      {
        id: secondCopyId,
        alias: "Copia de viaje",
        gameId,
        gameEditionId: null,
        editionName: null,
        collectionId: "d3aa6f94-c096-486b-9104-e26eb265a7c1",
        collectionName: "Juegos personales",
      },
    ],
  });
  render(<MatchWorkspace initialGameId={gameId} />);

  const copySelector = await screen.findByLabelText(/^Copia utilizada/);
  await waitFor(() => expect(copySelector).toBeEnabled());
  expect(
    screen.getByRole("option", { name: /Copia 1.*Copia familiar/ }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("option", { name: /Copia 2.*Copia de viaje/ }),
  ).toBeInTheDocument();
  fireEvent.change(copySelector, { target: { value: secondCopyId } });
  expect(screen.getByText(/Se vinculará con Juegos personales/)).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "Añadir invitado" }));
  fireEvent.change(screen.getByLabelText("Nombre del invitado"), {
    target: { value: "Invitada" },
  });
  fireEvent.submit(
    screen.getByRole("button", { name: "Registrar partida" }).closest("form")!,
  );

  await waitFor(() =>
    expect(createMatch).toHaveBeenCalledWith(
      expect.objectContaining({ gameId, copyId: secondCopyId }),
    ),
  );
});

test("links and unlinks an owned copy while editing a match", async () => {
  listAvailableMatchCopies.mockResolvedValue({
    copies: [
      {
        id: copyId,
        alias: "Sky Team de casa",
        gameId,
        gameEditionId: null,
        editionName: null,
        collectionId: "d3aa6f94-c096-486b-9104-e26eb265a7c0",
        collectionName: "Ludoteca familiar",
      },
    ],
  });
  const firstRender = render(<MatchWorkspace />);
  fireEvent.click(await screen.findByRole("button", { name: "Editar" }));

  const copySelector = await screen.findByLabelText(/^Copia utilizada/);
  await waitFor(() => expect(copySelector).toBeEnabled());
  fireEvent.change(copySelector, { target: { value: copyId } });
  fireEvent.submit(
    screen.getByRole("button", { name: "Guardar cambios" }).closest("form")!,
  );
  await waitFor(() =>
    expect(updateMatch).toHaveBeenCalledWith(
      recordedMatch.id,
      expect.objectContaining({ copyId }),
    ),
  );
  firstRender.unmount();

  const linkedMatch = {
    ...recordedMatch,
    copy: { id: copyId, alias: "Sky Team de casa" },
    collection: {
      id: "d3aa6f94-c096-486b-9104-e26eb265a7c0",
      name: "Ludoteca familiar",
    },
  };
  listMatches.mockResolvedValueOnce({
    matches: [linkedMatch],
    pagination: { page: 1, pageSize: 12, totalItems: 1, totalPages: 1 },
  });
  updateMatch.mockClear();
  render(<MatchWorkspace />);
  await screen.findByText(/Copia: Sky Team de casa/);
  fireEvent.click(screen.getByRole("button", { name: "Editar" }));
  const linkedSelector = await screen.findByLabelText(/^Copia utilizada/);
  await waitFor(() => expect(linkedSelector).toBeEnabled());
  fireEvent.change(linkedSelector, { target: { value: "" } });
  fireEvent.submit(
    screen.getByRole("button", { name: "Guardar cambios" }).closest("form")!,
  );
  await waitFor(() =>
    expect(updateMatch).toHaveBeenCalledWith(
      linkedMatch.id,
      expect.objectContaining({ copyId: null }),
    ),
  );
});

test("shows the history and keeps anonymous visitors out of it", async () => {
  const authenticated = render(<MatchWorkspace />);
  expect(await screen.findByText("Historial de partidas")).toBeVisible();
  expect(await screen.findByText("Santi")).toBeVisible();
  expect(screen.getByText("Invitada")).toBeVisible();
  expect(screen.getByRole("link", { name: "Sky Team" })).toHaveAttribute(
    "href",
    `/catalogo/${gameId}`,
  );
  authenticated.unmount();

  getCurrentSession.mockRejectedValueOnce(
    new ApiRequestError(401, "AUTHENTICATION_REQUIRED"),
  );
  render(<MatchWorkspace />);
  expect(
    await screen.findByText("Inicia sesión para registrar partidas"),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "Iniciar sesión" })).toHaveAttribute(
    "href",
    "/acceso",
  );
});

test("filters match history by a complete local date without asking for a time", async () => {
  render(<MatchWorkspace />);
  await screen.findByText("Historial de partidas");

  fireEvent.change(screen.getByLabelText("Fecha"), {
    target: { value: "2026-11-13" },
  });

  const start = new Date(2026, 10, 13);
  const end = new Date(2026, 10, 14);
  await waitFor(() =>
    expect(listMatches).toHaveBeenCalledWith(
      expect.objectContaining({
        page: 1,
        startedFrom: start.toISOString(),
        startedBefore: end.toISOString(),
      }),
    ),
  );
  expect(screen.getByRole("button", { name: "Limpiar fecha" })).toBeVisible();
});

test("opens and clears an exclusive match history for one game", async () => {
  render(<MatchWorkspace initialHistoryGameId={gameId} />);

  expect(
    await screen.findByRole("heading", { name: "Historial de Sky Team" }),
  ).toBeVisible();
  await waitFor(() =>
    expect(listMatches).toHaveBeenCalledWith(
      expect.objectContaining({ gameId, page: 1 }),
    ),
  );
  expect(
    screen.queryByRole("heading", { name: "Registrar partida" }),
  ).not.toBeInTheDocument();

  fireEvent.click(
    screen.getByRole("button", { name: "Ver todas las partidas" }),
  );

  await waitFor(() =>
    expect(listMatches).toHaveBeenLastCalledWith(
      expect.objectContaining({ gameId: undefined, page: 1 }),
    ),
  );
  expect(
    screen.getByRole("heading", { name: "Historial de partidas" }),
  ).toBeVisible();
});

test("opens a completed game history with the visual summary date range", async () => {
  render(
    <MatchWorkspace
      initialHistoryGameId={gameId}
      initialStatusFilter="COMPLETED"
      initialRangeStart="2026-11-01"
      initialRangeEnd="2026-11-30"
    />,
  );

  expect(await screen.findByText(/Mostrando partidas entre/)).toHaveTextContent(
    "2026-11-01 y 2026-11-30",
  );
  expect(screen.getByLabelText("Estado")).toHaveValue("COMPLETED");
  await waitFor(() =>
    expect(listMatches).toHaveBeenCalledWith(
      expect.objectContaining({
        gameId,
        status: "COMPLETED",
        startedFrom: new Date(2026, 10, 1).toISOString(),
        startedBefore: new Date(2026, 11, 1).toISOString(),
      }),
    ),
  );

  const callsBeforeClearing = listMatches.mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: "Quitar rango" }));
  await waitFor(() =>
    expect(listMatches.mock.calls.length).toBeGreaterThan(callsBeforeClearing),
  );
  const clearedOptions = listMatches.mock.lastCall?.[0];
  expect(clearedOptions).not.toHaveProperty("startedFrom");
  expect(clearedOptions).not.toHaveProperty("startedBefore");
});

test("distinguishes match outcomes by color", async () => {
  listMatches.mockResolvedValueOnce({
    matches: [
      {
        ...recordedMatch,
        participants: [
          ...recordedMatch.participants,
          {
            id: "4c124486-54d8-4889-a51b-36dc7a94833e",
            userId: null,
            guestName: "Empatada",
            displayName: "Empatada",
            seatOrder: 3,
            outcome: "DRAW" as const,
            score: 7,
          },
        ],
      },
    ],
    pagination: { page: 1, pageSize: 12, totalItems: 1, totalPages: 1 },
  });

  render(<MatchWorkspace />);

  expect(await screen.findByText("Victoria · 10")).toHaveClass(
    "match-outcome-win",
  );
  expect(screen.getByText("Derrota · 5")).toHaveClass("match-outcome-loss");
  expect(screen.getByText("Empate · 7")).toHaveClass("match-outcome-draw");
});

test("turns a planned match into a completed result", async () => {
  const plannedMatch = {
    ...recordedMatch,
    id: "ed26fd0c-0371-4939-8686-5cfdb12ebdb0",
    status: "PLANNED" as const,
    startedAt: "2027-01-10T15:00:00.000Z",
    durationMinutes: null,
    participants: recordedMatch.participants.map((participant) => ({
      ...participant,
      outcome: "NO_RESULT" as const,
      score: null,
    })),
  };
  listMatches.mockResolvedValueOnce({
    matches: [plannedMatch],
    pagination: { page: 1, pageSize: 12, totalItems: 1, totalPages: 1 },
  });
  updateMatch.mockResolvedValueOnce({ match: recordedMatch });

  render(<MatchWorkspace />);

  expect(await screen.findByText("Planeada")).toHaveClass(
    "match-status-planned",
  );
  expect(screen.getByRole("option", { name: "Planeadas" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Registrar resultado" }));

  const heading = await screen.findByRole("heading", {
    name: "Registrar resultado de Sky Team",
  });
  const form = heading.closest("form")!;
  expect(within(form).getByLabelText(/^Estado/)).toHaveValue("COMPLETED");
  expect(within(form).getByLabelText(/^Estado/)).toBeDisabled();
  const visibility = within(form).getByRole("combobox", {
    name: /Mostrar en mi perfil/,
  });
  expect(visibility).toBeEnabled();
  fireEvent.change(visibility, {
    target: { value: "PUBLIC" },
  });
  const outcomes = within(form).getAllByLabelText("Resultado");
  const scores = within(form).getAllByLabelText("Puntuación");
  fireEvent.change(outcomes[0]!, { target: { value: "WIN" } });
  fireEvent.change(outcomes[1]!, { target: { value: "LOSS" } });
  fireEvent.change(scores[0]!, { target: { value: "20" } });
  fireEvent.change(scores[1]!, { target: { value: "12" } });
  fireEvent.submit(
    within(form).getByRole("button", { name: "Guardar resultado" }),
  );

  await waitFor(() =>
    expect(updateMatch).toHaveBeenCalledWith(
      plannedMatch.id,
      expect.objectContaining({
        status: "COMPLETED",
        visibility: "PUBLIC",
        participants: [
          expect.objectContaining({ outcome: "WIN", score: 20 }),
          expect.objectContaining({ outcome: "LOSS", score: 12 }),
        ],
      }),
    ),
  );
  expect(
    await screen.findByText("El resultado quedó registrado."),
  ).toBeVisible();
});

test("forces a public completed match back to private when its status changes", async () => {
  const publicMatch = {
    ...recordedMatch,
    visibility: "PUBLIC" as const,
  };
  listMatches.mockResolvedValueOnce({
    matches: [publicMatch],
    pagination: { page: 1, pageSize: 12, totalItems: 1, totalPages: 1 },
  });

  render(<MatchWorkspace />);

  fireEvent.click(await screen.findByRole("button", { name: "Editar" }));
  const heading = await screen.findByRole("heading", {
    name: "Editar Sky Team",
  });
  const form = heading.closest("form")!;
  const visibility = within(form).getByRole("combobox", {
    name: /Mostrar en mi perfil/,
  });
  expect(visibility).toHaveValue("PUBLIC");

  fireEvent.change(within(form).getByLabelText(/^Estado/), {
    target: { value: "INCOMPLETE" },
  });
  expect(visibility).toBeDisabled();
  expect(visibility).toHaveValue("PRIVATE");
  fireEvent.submit(form);

  await waitFor(() =>
    expect(updateMatch).toHaveBeenCalledWith(
      publicMatch.id,
      expect.objectContaining({
        status: "INCOMPLETE",
        visibility: "PRIVATE",
      }),
    ),
  );
  expect(
    await screen.findByText("La partida quedó actualizada y pasó a privada."),
  ).toBeVisible();
});

test("keeps crowded match cards compact and shows every detail in a modal", async () => {
  const extraParticipants = [
    {
      id: "4c124486-54d8-4889-a51b-36dc7a94833e",
      userId: null,
      guestName: "Tercera",
      displayName: "Tercera",
      seatOrder: 3,
      outcome: "DRAW" as const,
      score: 7,
    },
    {
      id: "41cf217e-125f-4c0f-919f-7cb054299ce7",
      userId: null,
      guestName: "Cuarta",
      displayName: "Cuarta",
      seatOrder: 4,
      outcome: "LOSS" as const,
      score: 4,
    },
    {
      id: "ec393ac3-9295-4894-be9a-d4f565a6c67f",
      userId: null,
      guestName: "Quinta",
      displayName: "Quinta",
      seatOrder: 5,
      outcome: "WIN" as const,
      score: 12,
    },
  ];
  listMatches.mockResolvedValueOnce({
    matches: [
      {
        ...recordedMatch,
        notes: "Una partida con muchos participantes.",
        participants: [...recordedMatch.participants, ...extraParticipants],
      },
    ],
    pagination: { page: 1, pageSize: 12, totalItems: 1, totalPages: 1 },
  });

  render(<MatchWorkspace />);

  expect(await screen.findByText("+2 jugadores más")).toBeVisible();
  expect(screen.getByText("Tercera")).toBeVisible();
  expect(screen.queryByText("Cuarta")).not.toBeInTheDocument();
  expect(screen.queryByText("Quinta")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Ver detalle" }));

  const dialog = await screen.findByRole("dialog", {
    name: "Sky Team",
  });
  expect(within(dialog).getByText("Participantes (5)")).toBeVisible();
  expect(
    within(dialog).getByRole("link", { name: "Ver detalle del juego →" }),
  ).toHaveAttribute("href", `/catalogo/${gameId}`);
  expect(within(dialog).getByText("Cuarta")).toBeVisible();
  expect(within(dialog).getByText("Quinta")).toBeVisible();
  expect(
    within(dialog).getByText("Una partida con muchos participantes."),
  ).toBeVisible();

  fireEvent.click(within(dialog).getByRole("button", { name: "Cerrar" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
});
