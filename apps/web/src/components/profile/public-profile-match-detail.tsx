"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import type { PublicProfileMatchDetail } from "@ludoteca/contracts";

import { getPublicProfileMatchDetail } from "../../lib/api/profile";
import { ManagedImage } from "../media/managed-image";

const outcomeLabels = {
  WIN: "Victoria",
  LOSS: "Derrota",
  DRAW: "Empate",
  NO_RESULT: "Sin resultado",
} as const;

function outcomeClass(
  outcome: PublicProfileMatchDetail["participants"][number]["outcome"],
) {
  return outcome === "WIN"
    ? "match-outcome-win"
    : outcome === "LOSS"
      ? "match-outcome-loss"
      : outcome === "DRAW"
        ? "match-outcome-draw"
        : undefined;
}

export function PublicProfileMatchDetailWorkspace({
  username,
  matchId,
}: {
  username: string;
  matchId: string;
}) {
  const [match, setMatch] = useState<PublicProfileMatchDetail | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let active = true;
    void getPublicProfileMatchDetail(username, matchId)
      .then((response) => {
        if (!active) return;
        setMatch(response.match);
        setState("ready");
      })
      .catch(() => {
        if (active) setState("error");
      });
    return () => {
      active = false;
    };
  }, [matchId, username]);

  if (state === "loading") {
    return <p className="collection-state">Cargando la partida…</p>;
  }
  if (state === "error" || match === null) {
    return (
      <section className="collection-empty">
        <h1>Esta partida no está disponible</h1>
        <p>Puede haberse ocultado o pertenecer a un perfil privado.</p>
        <Link
          className="secondary-action link-action"
          href={`/usuarios/${encodeURIComponent(username)}/partidas`}
        >
          Volver a las partidas
        </Link>
      </section>
    );
  }

  return (
    <article className="public-match-detail-page">
      <Link
        className="back-link"
        href={`/usuarios/${encodeURIComponent(username)}/partidas`}
      >
        ← Todas las partidas
      </Link>
      <header className="public-match-detail-hero">
        <div className="public-match-detail-cover">
          {match.game.coverMediaId ? (
            <ManagedImage
              mediaId={match.game.coverMediaId}
              variant="thumbnail"
              alt={`Portada de ${match.game.name}`}
              width={220}
              height={270}
            />
          ) : (
            <span aria-hidden="true">Sin portada</span>
          )}
        </div>
        <div>
          <div className="eyebrow">Partida compartida por @{username}</div>
          <h1>{match.game.name}</h1>
          <p>{match.editionName ?? "Sin edición específica"}</p>
          <Link
            className="secondary-action link-action"
            href={`/catalogo/${match.game.id}`}
          >
            Ver juego en el catálogo
          </Link>
        </div>
      </header>

      <dl className="match-detail-facts public-match-detail-facts">
        <div>
          <dt>Fecha</dt>
          <dd>
            <time dateTime={match.startedAt}>
              {new Intl.DateTimeFormat("es-CO", {
                dateStyle: "long",
                timeStyle: "short",
              }).format(new Date(match.startedAt))}
            </time>
          </dd>
        </div>
        <div>
          <dt>Duración</dt>
          <dd>
            {match.durationMinutes === null
              ? "Sin registrar"
              : `${match.durationMinutes} minutos`}
          </dd>
        </div>
        <div>
          <dt>Lugar</dt>
          <dd>
            {match.creatorDetailsVisible
              ? (match.location ?? "Sin registrar")
              : "Privado del creador"}
          </dd>
        </div>
      </dl>

      <section className="public-match-detail-section">
        <h2>Participantes</h2>
        <ol className="public-match-participant-list">
          {match.participants.map((participant) => (
            <li key={participant.seatOrder}>
              <span>
                <small>Asiento {participant.seatOrder}</small>
                {participant.username ? (
                  <Link
                    href={`/usuarios/${encodeURIComponent(participant.username)}`}
                  >
                    {participant.displayName} · @{participant.username}
                  </Link>
                ) : (
                  <strong>{participant.displayName}</strong>
                )}
              </span>
              <strong className={outcomeClass(participant.outcome)}>
                {outcomeLabels[participant.outcome]}
                {participant.score === null ? "" : ` · ${participant.score}`}
              </strong>
            </li>
          ))}
        </ol>
      </section>

      <section className="public-match-detail-section">
        <h2>Notas</h2>
        <p>
          {match.creatorDetailsVisible
            ? (match.notes ?? "Sin notas registradas.")
            : "Las notas pertenecen al creador de la partida y permanecen privadas."}
        </p>
      </section>
    </article>
  );
}
