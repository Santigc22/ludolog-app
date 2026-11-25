"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import type { GameSummary } from "@ludoteca/contracts";

import { WishlistButton } from "./wishlist-button";
import { ManagedImage } from "../media/managed-image";
import { getCurrentSession } from "../../lib/api/auth";
import { ApiRequestError } from "../../lib/api/client";
import { listWishlistGames } from "../../lib/api/wishlist";

type ViewState = "loading" | "ready" | "anonymous" | "error";

function playerLabel(game: GameSummary) {
  return game.minPlayers === game.maxPlayers
    ? `${game.minPlayers} jugadores`
    : `${game.minPlayers}–${game.maxPlayers} jugadores`;
}

export function WishlistWorkspace() {
  const [viewState, setViewState] = useState<ViewState>("loading");
  const [games, setGames] = useState<GameSummary[]>([]);

  useEffect(() => {
    let active = true;
    void getCurrentSession()
      .then(() => listWishlistGames())
      .then((response) => {
        if (!active) return;
        setGames(response.games);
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

  if (viewState === "loading") {
    return <p className="collection-state">Preparando tu lista de deseos…</p>;
  }
  if (viewState === "anonymous") {
    return (
      <section className="collection-empty">
        <h1>Inicia sesión para ver tu lista de deseos</h1>
        <Link className="primary-action link-action" href="/acceso">
          Ir al acceso
        </Link>
      </section>
    );
  }
  if (viewState === "error") {
    return (
      <p className="error-message">No pudimos cargar tu lista de deseos.</p>
    );
  }

  return (
    <section className="favorites-workspace" aria-labelledby="wishlist-title">
      <header className="collection-heading">
        <div>
          <div className="eyebrow">Juegos que quieres descubrir</div>
          <h1 id="wishlist-title">Lista de deseos</h1>
          <p className="lead">
            Guarda aquí los juegos que te gustaría añadir a tus ludotecas.
          </p>
        </div>
      </header>

      {games.length === 0 ? (
        <div className="collection-empty">
          <h2>Tu lista de deseos está vacía</h2>
          <p className="lead">
            En el catálogo puedes guardar cualquier juego que todavía no tengas.
          </p>
          <Link className="primary-action link-action" href="/catalogo">
            Explorar catálogo
          </Link>
        </div>
      ) : (
        <div className="game-grid">
          {games.map((game) => (
            <div className="game-card-shell wishlist-game-card" key={game.id}>
              <Link
                className="game-card"
                href={`/catalogo/${game.id}?returnTo=${encodeURIComponent("/lista-de-deseos")}`}
              >
                <div className="game-card-cover">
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
                <p>{game.description ?? "Sin descripción disponible."}</p>
                <footer>
                  <span>{playerLabel(game)}</span>
                  <span>Ver ficha →</span>
                </footer>
              </Link>
              <WishlistButton
                gameId={game.id}
                gameName={game.name}
                isWishlisted
                onChange={(isWishlisted) => {
                  if (!isWishlisted) {
                    setGames((current) =>
                      current.filter(({ id }) => id !== game.id),
                    );
                  }
                }}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
