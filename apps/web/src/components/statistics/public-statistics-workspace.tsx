"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import type {
  PersonalStatisticsGameRankingEntry,
  PersonalStatisticsGameTableResponse,
  PersonalStatisticsMonth,
  PersonalStatisticsSummary,
} from "@ludoteca/contracts";

import { ApiRequestError } from "../../lib/api/client";
import {
  getPublicStatisticsActivity,
  getPublicStatisticsByGame,
  getPublicStatisticsMostPlayed,
  getPublicStatisticsSummary,
} from "../../lib/api/statistics";
import {
  GameStatisticsTable,
  MonthlyActivity,
  MostPlayedGames,
  StatisticsSummary,
} from "./statistics-summary-workspace";

type ViewState = "loading" | "ready" | "anonymous" | "not-found" | "error";

export function PublicStatisticsWorkspace({ username }: { username: string }) {
  const [state, setState] = useState<ViewState>("loading");
  const [summary, setSummary] = useState<PersonalStatisticsSummary | null>(
    null,
  );
  const [activity, setActivity] = useState<PersonalStatisticsMonth[] | null>(
    null,
  );
  const [mostPlayed, setMostPlayed] = useState<
    PersonalStatisticsGameRankingEntry[] | null
  >(null);
  const [gameTable, setGameTable] =
    useState<PersonalStatisticsGameTableResponse | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([
      getPublicStatisticsSummary(username),
      getPublicStatisticsActivity(username),
      getPublicStatisticsMostPlayed(username),
      getPublicStatisticsByGame(username, 1, 10),
    ])
      .then(
        ([
          summaryResponse,
          activityResponse,
          mostPlayedResponse,
          gameTableResponse,
        ]) => {
          if (!active) return;
          setSummary(summaryResponse.summary);
          setActivity(activityResponse.months);
          setMostPlayed(mostPlayedResponse.games);
          setGameTable(gameTableResponse);
          setState("ready");
        },
      )
      .catch((error: unknown) => {
        if (!active) return;
        setState(
          error instanceof ApiRequestError && error.status === 401
            ? "anonymous"
            : error instanceof ApiRequestError && error.status === 404
              ? "not-found"
              : "error",
        );
      });
    return () => {
      active = false;
    };
  }, [username]);

  if (state === "loading") {
    return (
      <p className="collection-state">Calculando estadísticas públicas…</p>
    );
  }
  if (state === "anonymous") {
    return (
      <section className="collection-empty">
        <h1>Inicia sesión para consultar perfiles</h1>
        <Link className="primary-action link-action" href="/acceso">
          Ir al acceso
        </Link>
      </section>
    );
  }
  if (state === "not-found") {
    return (
      <section className="collection-empty">
        <h1>Estas estadísticas no están disponibles</h1>
        <p className="lead">
          El perfil puede ser privado o no tener una amistad contigo.
        </p>
        <Link className="secondary-action link-action" href="/centro-social">
          Volver al Centro social
        </Link>
      </section>
    );
  }
  if (
    state === "error" ||
    summary === null ||
    activity === null ||
    mostPlayed === null ||
    gameTable === null
  ) {
    return (
      <p className="error-message">No pudimos cargar estas estadísticas.</p>
    );
  }

  const profilePath = `/usuarios/${encodeURIComponent(username)}`;
  return (
    <section
      className="statistics-workspace"
      aria-labelledby="public-stats-title"
    >
      <Link className="back-link" href={profilePath}>
        ← Perfil de @{username}
      </Link>
      <header className="collection-heading statistics-heading">
        <div>
          <div className="eyebrow">Actividad que decidió compartir</div>
          <h1 id="public-stats-title">Estadísticas públicas</h1>
          <p className="lead">Resumen público de @{username} en LudoLog.</p>
        </div>
      </header>
      <StatisticsSummary summary={summary} context="public" />
      <MonthlyActivity months={activity} />
      <MostPlayedGames
        games={mostPlayed}
        totalMatches={summary.completedMatchCount}
        shareLabel="sus partidas públicas"
        description="El ranking usa únicamente las partidas públicas de este perfil."
        emptyDescription="Aparecerá cuando el usuario comparta una partida completada."
      />
      <GameStatisticsTable
        initialResponse={gameTable}
        loadPage={(page, pageSize) =>
          getPublicStatisticsByGame(username, page, pageSize)
        }
        emptyDescription="La tabla aparecerá cuando el usuario comparta una partida completada."
      />
      <p className="statistics-method-note">
        Este resumen solo usa partidas completadas que @{username} marcó como
        públicas. Las demás permanecen fuera de todos los cálculos.
      </p>
    </section>
  );
}
