"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import type {
  GameSummary,
  MostPlayedFavorite,
  TopRatedFavorite,
} from "@ludoteca/contracts";

import { FavoriteButton } from "./favorite-button";
import { ManagedImage } from "../media/managed-image";
import { getCurrentSession } from "../../lib/api/auth";
import { ApiRequestError } from "../../lib/api/client";
import {
  listFavoriteGames,
  listMostPlayedFavorites,
  listTopRatedFavorites,
} from "../../lib/api/favorites";

type ViewState = "loading" | "ready" | "anonymous" | "error";
type Tab = "marked" | "played" | "rated";

function ratingLabel(rating: number) {
  return rating.toFixed(1).replace(".", ",");
}

function playerLabel(game: GameSummary) {
  return game.minPlayers === game.maxPlayers
    ? `${game.minPlayers} jugadores`
    : `${game.minPlayers}–${game.maxPlayers} jugadores`;
}

function FavoriteGameCard({
  game,
  playCount,
  showRating = false,
  isFavorite,
  onFavoriteChange,
}: {
  game: GameSummary;
  playCount?: number;
  showRating?: boolean;
  isFavorite: boolean;
  onFavoriteChange: (isFavorite: boolean) => void;
}) {
  const returnTo = encodeURIComponent("/favoritos");
  return (
    <div className="game-card-shell favorite-game-card">
      <Link
        className="game-card"
        href={`/catalogo/${game.id}?returnTo=${returnTo}`}
      >
        <div className="game-card-cover">
          {playCount !== undefined ? (
            <span className="favorite-play-count">
              {playCount} {playCount === 1 ? "partida" : "partidas"}
            </span>
          ) : null}
          {game.coverMediaId ? (
            <ManagedImage
              mediaId={game.coverMediaId}
              variant="thumbnail"
              alt={`Portada de ${game.name}`}
              width={320}
              height={400}
            />
          ) : (
            <span aria-hidden="true">Sin portada</span>
          )}
        </div>
        <h2>{game.name}</h2>
        {showRating && game.viewerRating !== null ? (
          <div className="favorite-rating-summary">
            <strong>★ Tu rating: {ratingLabel(game.viewerRating)}/10</strong>
            <small>
              {game.globalRating === null
                ? "Sin promedio global"
                : `Global: ${ratingLabel(game.globalRating)}/10 · ${game.globalRatingCount} ${game.globalRatingCount === 1 ? "valoración" : "valoraciones"}`}
            </small>
          </div>
        ) : null}
        <p>{game.description ?? "Sin descripción disponible."}</p>
        <footer>
          <span>{playerLabel(game)}</span>
          <span>Ver ficha →</span>
        </footer>
      </Link>
      <FavoriteButton
        gameId={game.id}
        gameName={game.name}
        isFavorite={isFavorite}
        onChange={onFavoriteChange}
      />
    </div>
  );
}

export function FavoritesWorkspace() {
  const [viewState, setViewState] = useState<ViewState>("loading");
  const [tab, setTab] = useState<Tab>("marked");
  const [markedGames, setMarkedGames] = useState<GameSummary[]>([]);
  const [mostPlayed, setMostPlayed] = useState<MostPlayedFavorite[]>([]);
  const [topRated, setTopRated] = useState<TopRatedFavorite[]>([]);
  const [libraryOnly, setLibraryOnly] = useState(false);
  const [rankingLoading, setRankingLoading] = useState(false);
  const [rankingError, setRankingError] = useState(false);

  useEffect(() => {
    let active = true;
    void getCurrentSession()
      .then(async () => {
        const [marked, played, rated] = await Promise.all([
          listFavoriteGames(),
          listMostPlayedFavorites(false),
          listTopRatedFavorites(false),
        ]);
        if (!active) return;
        setMarkedGames(marked.games);
        setMostPlayed(played.games);
        setTopRated(rated.games);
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

  async function changeLibraryFilter(next: boolean) {
    setLibraryOnly(next);
    setRankingLoading(true);
    setRankingError(false);
    try {
      const [played, rated] = await Promise.all([
        listMostPlayedFavorites(next),
        listTopRatedFavorites(next),
      ]);
      setMostPlayed(played.games);
      setTopRated(rated.games);
    } catch {
      setRankingError(true);
    } finally {
      setRankingLoading(false);
    }
  }

  function changeFavorite(game: GameSummary, isFavorite: boolean) {
    setMarkedGames((current) => {
      if (isFavorite) {
        return current.some(({ id }) => id === game.id)
          ? current
          : [game, ...current];
      }
      return current.filter(({ id }) => id !== game.id);
    });
  }

  if (viewState === "loading") {
    return <p className="collection-state">Preparando tus favoritos…</p>;
  }
  if (viewState === "anonymous") {
    return (
      <section className="collection-empty">
        <h1>Inicia sesión para ver tus favoritos</h1>
        <Link className="primary-action link-action" href="/acceso">
          Ir al acceso
        </Link>
      </section>
    );
  }
  if (viewState === "error") {
    return <p className="error-message">No pudimos cargar tus favoritos.</p>;
  }

  const markedIds = new Set(markedGames.map((game) => game.id));
  return (
    <section className="favorites-workspace" aria-labelledby="favorites-title">
      <header className="collection-heading">
        <div>
          <div className="eyebrow">Tu selección personal</div>
          <h1 id="favorites-title">Favoritos</h1>
          <p className="lead">
            Reúne los juegos que elegiste y descubre cuáles son los que más
            llegan a tu mesa.
          </p>
        </div>
      </header>

      <div className="favorites-tabs" role="tablist" aria-label="Favoritos">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "marked"}
          onClick={() => setTab("marked")}
        >
          Marcados como favoritos
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "played"}
          onClick={() => setTab("played")}
        >
          Favoritos por jugadas
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "rated"}
          onClick={() => setTab("rated")}
        >
          Mejor calificados
        </button>
      </div>

      {tab === "played" || tab === "rated" ? (
        <label className="favorites-library-filter">
          <input
            type="checkbox"
            checked={libraryOnly}
            onChange={(event) => void changeLibraryFilter(event.target.checked)}
          />
          Solo juegos de mis ludotecas
        </label>
      ) : null}

      {tab === "marked" && markedGames.length === 0 ? (
        <div className="collection-empty">
          <h2>Aún no marcaste juegos favoritos</h2>
          <p className="lead">
            Usa el corazón del catálogo o de tus ludotecas para agregarlos.
          </p>
        </div>
      ) : null}
      {tab === "played" && !rankingLoading && mostPlayed.length === 0 ? (
        <div className="collection-empty">
          <h2>No hay partidas completadas para este filtro</h2>
          <p className="lead">
            El ranking aparecerá cuando registres partidas completadas.
          </p>
        </div>
      ) : null}
      {tab === "rated" && !rankingLoading && topRated.length === 0 ? (
        <div className="collection-empty">
          <h2>Aún no calificaste juegos para este filtro</h2>
          <p className="lead">
            Tus juegos mejor valorados aparecerán cuando los califiques al
            registrar partidas completadas.
          </p>
        </div>
      ) : null}
      {tab !== "marked" && rankingLoading ? (
        <p className="collection-state">Calculando tu ranking…</p>
      ) : null}
      {tab !== "marked" && rankingError ? (
        <p className="error-message" role="alert">
          No pudimos actualizar este filtro. Conservamos el último ranking
          disponible.
        </p>
      ) : null}

      {tab === "marked" && markedGames.length > 0 ? (
        <div className="game-grid">
          {markedGames.map((game) => (
            <FavoriteGameCard
              key={game.id}
              game={game}
              isFavorite
              onFavoriteChange={(value) => changeFavorite(game, value)}
            />
          ))}
        </div>
      ) : null}
      {tab === "played" && !rankingLoading && mostPlayed.length > 0 ? (
        <div className="game-grid">
          {mostPlayed.map(({ game, playCount }) => (
            <FavoriteGameCard
              key={game.id}
              game={game}
              playCount={playCount}
              isFavorite={markedIds.has(game.id)}
              onFavoriteChange={(value) => changeFavorite(game, value)}
            />
          ))}
        </div>
      ) : null}
      {tab === "rated" && !rankingLoading && topRated.length > 0 ? (
        <div className="game-grid">
          {topRated.map(({ game, playCount }) => (
            <FavoriteGameCard
              key={game.id}
              game={game}
              playCount={playCount}
              showRating
              isFavorite={markedIds.has(game.id)}
              onFavoriteChange={(value) => changeFavorite(game, value)}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}
