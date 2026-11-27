"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import type { PublicCollectionGame } from "@ludoteca/contracts";

import { listPublicCollectionGames } from "../../lib/api/collections";
import { ManagedImage } from "../media/managed-image";
import { Pagination } from "../layout/pagination";

function playerLabel(game: PublicCollectionGame) {
  return game.minPlayers === game.maxPlayers
    ? `${game.minPlayers} jugadores`
    : `${game.minPlayers}–${game.maxPlayers} jugadores`;
}

export function PublicCollectionGames({
  collectionId,
}: {
  collectionId: string;
}) {
  const [games, setGames] = useState<PublicCollectionGame[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [draftQuery, setDraftQuery] = useState("");
  const [query, setQuery] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let active = true;
    void listPublicCollectionGames(collectionId, {
      page,
      ...(query ? { q: query } : {}),
    })
      .then((response) => {
        if (!active) return;
        setGames(response.games);
        setTotalPages(response.pagination.totalPages);
        setState("ready");
      })
      .catch(() => {
        if (active) setState("error");
      });
    return () => {
      active = false;
    };
  }, [collectionId, page, query]);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setQuery(draftQuery.trim());
    setState("loading");
  }

  return (
    <section
      className="public-collection-games"
      aria-labelledby="public-games-title"
    >
      <header>
        <div>
          <div className="eyebrow">Vista pública</div>
          <h2 id="public-games-title">Juegos de esta ludoteca</h2>
          <p>
            Se muestran únicamente los juegos públicos. Los datos privados de
            las copias permanecen ocultos.
          </p>
        </div>
        <form
          className="public-collection-search"
          role="search"
          onSubmit={search}
        >
          <label>
            Buscar juego
            <input
              type="search"
              value={draftQuery}
              placeholder="Nombre del juego"
              onChange={(event) => setDraftQuery(event.target.value)}
            />
          </label>
          <button className="secondary-action" type="submit">
            Buscar
          </button>
        </form>
      </header>

      {state === "loading" ? (
        <p className="collection-state">Cargando juegos…</p>
      ) : null}
      {state === "error" ? (
        <p className="error-message">No pudimos cargar esta colección.</p>
      ) : null}
      {state === "ready" && games.length === 0 ? (
        <div className="collection-empty compact-empty">
          <h3>
            {query ? "No encontramos coincidencias" : "No hay juegos públicos"}
          </h3>
          <p>
            {query
              ? "Prueba con otro nombre."
              : "La ludoteca todavía no contiene juegos visibles públicamente."}
          </p>
        </div>
      ) : null}
      {state === "ready" && games.length > 0 ? (
        <div className="game-grid public-game-grid">
          {games.map((game) => (
            <Link
              className="game-card"
              key={game.gameId}
              href={`/catalogo/${game.gameId}?returnTo=${encodeURIComponent(`/ludotecas/${collectionId}`)}`}
            >
              <div className="game-card-cover">
                <span className="public-copy-count">
                  {game.copyCount} {game.copyCount === 1 ? "copia" : "copias"}
                </span>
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
              {game.categories.length > 0 ? (
                <div className="mechanic-list">
                  {game.categories.slice(0, 3).map((category) => (
                    <span key={category}>{category}</span>
                  ))}
                </div>
              ) : null}
              <footer>
                <span>{playerLabel(game)}</span>
                <span>Ver ficha →</span>
              </footer>
            </Link>
          ))}
        </div>
      ) : null}
      {state === "ready" ? (
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          ariaLabel="Paginación de la ludoteca pública"
          onPageChange={(nextPage) => {
            setState("loading");
            setPage(nextPage);
          }}
        />
      ) : null}
    </section>
  );
}
