"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import type {
  PersonalStatisticsGameRankingEntry,
  PersonalStatisticsSummary,
} from "@ludoteca/contracts";

import {
  getPublicStatisticsMostPlayed,
  getPublicStatisticsSummary,
} from "../../lib/api/statistics";
import {
  MostPlayedGames,
  StatisticsSummary,
} from "./statistics-summary-workspace";

type PreviewState = "loading" | "ready" | "error";

export function PublicStatisticsPreview({
  username,
  profileLabel,
}: {
  username: string;
  profileLabel: string;
}) {
  const [state, setState] = useState<PreviewState>("loading");
  const [summary, setSummary] = useState<PersonalStatisticsSummary | null>(
    null,
  );
  const [mostPlayed, setMostPlayed] = useState<
    PersonalStatisticsGameRankingEntry[]
  >([]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      getPublicStatisticsSummary(username),
      getPublicStatisticsMostPlayed(username),
    ])
      .then(([summaryResponse, mostPlayedResponse]) => {
        if (!active) return;
        setSummary(summaryResponse.summary);
        setMostPlayed(mostPlayedResponse.games);
        setState("ready");
      })
      .catch(() => {
        if (active) setState("error");
      });
    return () => {
      active = false;
    };
  }, [username]);

  if (state === "loading") {
    return (
      <section className="public-statistics-preview" aria-busy="true">
        <p>Calculando actividad pública…</p>
      </section>
    );
  }
  if (state === "error" || summary === null) {
    return (
      <p className="error-message">
        No pudimos cargar las estadísticas públicas.
      </p>
    );
  }

  return (
    <section
      className="public-statistics-preview"
      aria-labelledby="public-statistics-preview-title"
    >
      <header className="statistics-section-heading">
        <div>
          <div className="eyebrow">Actividad compartida</div>
          <h2 id="public-statistics-preview-title">Estadísticas públicas</h2>
        </div>
        <p>
          Solo se incluyen las partidas que {profileLabel} decidió mostrar en su
          perfil.
        </p>
      </header>

      {summary.completedMatchCount === 0 ? (
        <div className="statistics-ranking-empty">
          <strong>No hay actividad pública todavía</strong>
          <p>Las partidas privadas no forman parte de este resumen.</p>
        </div>
      ) : (
        <>
          <StatisticsSummary summary={summary} context="public" />
          <MostPlayedGames
            games={mostPlayed}
            totalMatches={summary.completedMatchCount}
            shareLabel="sus partidas públicas"
            description="El ranking usa únicamente las partidas públicas de este perfil."
          />
          <Link
            className="primary-action link-action public-statistics-see-all"
            href={`/usuarios/${encodeURIComponent(username)}/estadisticas`}
          >
            Ver todas las estadísticas públicas
          </Link>
        </>
      )}
    </section>
  );
}
