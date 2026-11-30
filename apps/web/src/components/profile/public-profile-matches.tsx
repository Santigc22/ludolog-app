"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import type { PublicProfileMatch } from "@ludoteca/contracts";

import { listPublicProfileMatches } from "../../lib/api/profile";
import { Pagination } from "../layout/pagination";
import { ManagedImage } from "../media/managed-image";

const outcomeLabels = {
  WIN: "Victoria",
  LOSS: "Derrota",
  DRAW: "Empate",
  NO_RESULT: "Sin resultado",
} as const;

function resultLabel(match: PublicProfileMatch) {
  if (match.profileOwnerOutcome === null) return "Resultado no registrado";
  const outcome = outcomeLabels[match.profileOwnerOutcome];
  return match.profileOwnerScore === null
    ? outcome
    : `${outcome} · ${match.profileOwnerScore}`;
}

export function PublicProfileMatches({
  username,
  variant = "preview",
}: {
  username: string;
  variant?: "preview" | "directory";
}) {
  const [matches, setMatches] = useState<PublicProfileMatch[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [totalItems, setTotalItems] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let active = true;
    void listPublicProfileMatches(username, {
      page,
      pageSize: variant === "preview" ? 3 : 12,
    })
      .then((response) => {
        if (!active) return;
        setMatches(response.matches);
        setTotalPages(response.pagination.totalPages);
        setTotalItems(response.pagination.totalItems);
        setState("ready");
      })
      .catch(() => {
        if (active) setState("error");
      });
    return () => {
      active = false;
    };
  }, [page, username, variant]);

  return (
    <section
      className="public-profile-matches"
      aria-labelledby="public-matches-title"
    >
      <header>
        <div className="eyebrow">
          {variant === "preview"
            ? "Historial compartido"
            : "Todas las partidas"}
        </div>
        <h2 id="public-matches-title">
          {variant === "preview"
            ? "Partidas públicas"
            : `Partidas de @${username}`}
        </h2>
        <p>
          Solo se muestran partidas completadas y publicadas por este usuario.
          Los participantes, lugar y notas permanecen privados.
        </p>
      </header>
      {state === "loading" ? (
        <p className="collection-state">Cargando partidas…</p>
      ) : null}
      {state === "error" ? (
        <p className="error-message">
          No pudimos cargar las partidas públicas.
        </p>
      ) : null}
      {state === "ready" && matches.length === 0 ? (
        <div className="collection-empty compact-empty">
          <h3>No hay partidas públicas</h3>
          <p>Este usuario todavía no comparte partidas completadas.</p>
        </div>
      ) : null}
      {state === "ready" && matches.length > 0 ? (
        <div className="public-match-grid">
          {matches.map((match) => (
            <article className="public-match-card" key={match.id}>
              <div className="public-match-cover">
                {match.game.coverMediaId ? (
                  <ManagedImage
                    mediaId={match.game.coverMediaId}
                    variant="thumbnail"
                    alt={`Portada de ${match.game.name}`}
                    width={180}
                    height={220}
                  />
                ) : (
                  <span aria-hidden="true">Sin portada</span>
                )}
              </div>
              <div className="public-match-content">
                <Link href={`/catalogo/${match.game.id}`}>
                  {match.game.name}
                </Link>
                <time dateTime={match.startedAt}>
                  {new Intl.DateTimeFormat("es-CO", {
                    dateStyle: "medium",
                  }).format(new Date(match.startedAt))}
                </time>
                <strong
                  className={
                    match.profileOwnerOutcome === "WIN"
                      ? "match-outcome-win"
                      : match.profileOwnerOutcome === "LOSS"
                        ? "match-outcome-loss"
                        : match.profileOwnerOutcome === "DRAW"
                          ? "match-outcome-draw"
                          : undefined
                  }
                >
                  {resultLabel(match)}
                </strong>
                <small>
                  {match.participantCount} participantes
                  {match.durationMinutes === null
                    ? ""
                    : ` · ${match.durationMinutes} minutos`}
                </small>
                <Link
                  className="text-filter-action public-match-detail-link"
                  href={`/usuarios/${encodeURIComponent(username)}/partidas/${match.id}`}
                >
                  Ver detalle
                </Link>
              </div>
            </article>
          ))}
        </div>
      ) : null}
      {state === "ready" && variant === "directory" ? (
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          ariaLabel="Paginación de partidas públicas"
          onPageChange={(nextPage) => {
            setState("loading");
            setPage(nextPage);
          }}
        />
      ) : null}
      {state === "ready" && variant === "preview" && totalItems > 3 ? (
        <Link
          className="secondary-action link-action public-profile-see-all"
          href={`/usuarios/${encodeURIComponent(username)}/partidas`}
        >
          Ver todas las partidas ({totalItems})
        </Link>
      ) : null}
    </section>
  );
}
