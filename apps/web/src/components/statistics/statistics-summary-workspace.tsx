"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";

import type {
  PersonalStatisticsGameRankingEntry,
  PersonalStatisticsGameTableResponse,
  PersonalStatisticsMonth,
  PersonalStatisticsSummary,
} from "@ludoteca/contracts";

import { ApiRequestError } from "../../lib/api/client";
import {
  getPersonalStatisticsActivity,
  getPersonalStatisticsByGame,
  getPersonalStatisticsMostPlayed,
  getPersonalStatisticsSummary,
} from "../../lib/api/statistics";
import { ManagedImage } from "../media/managed-image";
import { Pagination } from "../layout/pagination";

type ViewState = "loading" | "ready" | "anonymous" | "error";
type CardIcon = "friends" | "matches" | "games" | "wins" | "rate" | "time";

const integerFormatter = new Intl.NumberFormat("es-CO");
const decimalFormatter = new Intl.NumberFormat("es-CO", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const shortMonthFormatter = new Intl.DateTimeFormat("es-CO", {
  month: "short",
});
const longMonthFormatter = new Intl.DateTimeFormat("es-CO", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function monthDate(month: string): Date {
  return new Date(`${month}-01T00:00:00.000Z`);
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function monthShortLabel(month: string): string {
  return shortMonthFormatter
    .format(monthDate(month))
    .replace(".", "")
    .slice(0, 3);
}

function monthLongLabel(month: string): string {
  return capitalize(longMonthFormatter.format(monthDate(month)));
}

function formatMinutes(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${integerFormatter.format(minutes)} min`;
  if (minutes === 0) return `${integerFormatter.format(hours)} h`;
  return `${integerFormatter.format(hours)} h ${minutes} min`;
}

function StatisticsCardIcon({ icon }: { icon: CardIcon }) {
  const paths: Record<CardIcon, string> = {
    friends:
      "M8.5 11a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5Zm6.25-.75a2.5 2.5 0 1 0 0-5m-12 14.25c.5-4 2.42-6 5.75-6s5.25 2 5.75 6m1-6.25c2.75.25 4.25 2 4.5 5.25",
    matches:
      "M6 4.5h12v15H6v-15Zm3 0V3m6 1.5V3M6 8h12m-9 3.5h2m2 0h2m-6 4h2m2 0h2",
    games:
      "M7.25 7.25h9.5a4.75 4.75 0 0 1 4.5 6.25l-1 3a2.1 2.1 0 0 1-3.35 1.02L14.25 15h-4.5L7.1 17.52A2.1 2.1 0 0 1 3.75 16.5l-1-3a4.75 4.75 0 0 1 4.5-6.25ZM7 10v4m-2-2h4m7-1.25h.01m2 2.5h.01",
    wins: "M8 4h8v4.5a4 4 0 0 1-8 0V4Zm0 2H4.5v1.5A3.5 3.5 0 0 0 8 11m8-5h3.5v1.5A3.5 3.5 0 0 1 16 11m-4 1.5V17m-3 2h6",
    rate: "M7 17 17 7M7.25 9.25a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5Zm9.5 10a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5Z",
    time: "M12 6.25v6l3.75 2.25M12 3.5a8.5 8.5 0 1 0 8.5 8.5",
  };
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[icon]} />
    </svg>
  );
}

function resultCountLabel(count: number): string {
  return `${integerFormatter.format(count)} ${count === 1 ? "partida con resultado" : "partidas con resultado"}`;
}

function durationCoverageLabel(summary: PersonalStatisticsSummary): string {
  if (summary.completedMatchCount === 0)
    return "Aún no hay partidas completadas.";
  return `${integerFormatter.format(summary.matchesWithDurationCount)} de ${integerFormatter.format(summary.completedMatchCount)} partidas con duración registrada`;
}

export function StatisticsSummary({
  summary,
  context = "self",
}: {
  summary: PersonalStatisticsSummary;
  context?: "self" | "public";
}) {
  const publicContext = context === "public";
  const cards = [
    {
      title: "Amigos en LudoLog",
      value: integerFormatter.format(summary.friendCount),
      detail: publicContext
        ? "Amistades aceptadas en LudoLog"
        : "Amistades aceptadas en tu centro social",
      icon: "friends" as const,
      tone: "forest",
    },
    {
      title: "Partidas jugadas",
      value: integerFormatter.format(summary.completedMatchCount),
      detail: publicContext
        ? "Partidas completadas que decidió compartir"
        : "Solo partidas completadas en las que participaste",
      icon: "matches" as const,
      tone: "clay",
    },
    {
      title: "Juegos jugados",
      value: integerFormatter.format(summary.uniqueGameCount),
      detail: publicContext
        ? "Títulos diferentes en su actividad pública"
        : "Títulos diferentes dentro de tus partidas",
      icon: "games" as const,
      tone: "gold",
    },
    {
      title: "Partidas ganadas",
      value: integerFormatter.format(summary.winCount),
      detail: publicContext
        ? "Victorias públicas como participante"
        : "Victorias registradas como participante",
      icon: "wins" as const,
      tone: "forest-light",
    },
    {
      title: "Porcentaje de victoria",
      value:
        summary.winRate === null
          ? "—"
          : `${decimalFormatter.format(summary.winRate)} %`,
      detail:
        summary.matchesWithResultCount === 0
          ? "Aún no hay partidas con resultado."
          : resultCountLabel(summary.matchesWithResultCount),
      icon: "rate" as const,
      tone: "clay-light",
    },
    {
      title: "Tiempo jugado",
      value: formatMinutes(summary.totalMinutes),
      detail: durationCoverageLabel(summary),
      icon: "time" as const,
      tone: "gold-light",
    },
  ];

  return (
    <div className="statistics-card-grid">
      {cards.map((card) => (
        <article
          className="statistics-summary-card"
          data-tone={card.tone}
          key={card.title}
        >
          <span className="statistics-card-icon">
            <StatisticsCardIcon icon={card.icon} />
          </span>
          <div>
            <h2>{card.title}</h2>
            <strong>{card.value}</strong>
            <p>{card.detail}</p>
          </div>
        </article>
      ))}
    </div>
  );
}

export function MonthlyActivity({
  months,
}: {
  months: PersonalStatisticsMonth[];
}) {
  const [selectedMonth, setSelectedMonth] = useState(
    months.at(-1)?.month ?? "",
  );
  const selected =
    months.find(({ month }) => month === selectedMonth) ?? months.at(-1);
  const maximumMatches = Math.max(
    1,
    ...months.map(({ matchCount }) => matchCount),
  );

  return (
    <section className="statistics-activity" aria-labelledby="activity-title">
      <header className="statistics-section-heading">
        <div>
          <div className="eyebrow">Últimos 12 meses</div>
          <h2 id="activity-title">Actividad mensual</h2>
        </div>
        <p>Selecciona un mes para consultar su detalle.</p>
      </header>

      <div
        className="statistics-activity-chart"
        role="group"
        aria-label="Partidas completadas por mes"
      >
        {months.map((month) => {
          const level =
            month.matchCount === 0
              ? 0
              : Math.max(8, (month.matchCount / maximumMatches) * 100);
          const label = monthLongLabel(month.month);
          return (
            <button
              aria-label={`${label}: ${month.matchCount} ${month.matchCount === 1 ? "partida" : "partidas"}`}
              aria-pressed={selected?.month === month.month}
              className="statistics-activity-column"
              key={month.month}
              onClick={() => setSelectedMonth(month.month)}
              style={{ "--activity-level": `${level}%` } as CSSProperties}
              type="button"
            >
              <span className="statistics-activity-value">
                {integerFormatter.format(month.matchCount)}
              </span>
              <span className="statistics-activity-track" aria-hidden="true">
                <span className="statistics-activity-bar" />
              </span>
              <span className="statistics-activity-month">
                {monthShortLabel(month.month)}
              </span>
            </button>
          );
        })}
      </div>

      {selected ? (
        <div className="statistics-activity-detail" aria-live="polite">
          <h3>{monthLongLabel(selected.month)}</h3>
          <dl>
            <div>
              <dt>Partidas</dt>
              <dd>{integerFormatter.format(selected.matchCount)}</dd>
            </div>
            <div>
              <dt>Juegos diferentes</dt>
              <dd>{integerFormatter.format(selected.uniqueGameCount)}</dd>
            </div>
            <div>
              <dt>Tiempo registrado</dt>
              <dd>{formatMinutes(selected.totalMinutes)}</dd>
              <small>
                {integerFormatter.format(selected.matchesWithDurationCount)} de{" "}
                {integerFormatter.format(selected.matchCount)} partidas
              </small>
            </div>
          </dl>
        </div>
      ) : null}
    </section>
  );
}

export function MostPlayedGames({
  games,
  totalMatches,
  historyHref,
  shareLabel = "tus partidas",
  description = "El ranking usa todo tu historial de partidas completadas, no solo el último año.",
  emptyDescription = "Cuando completes tu primera partida, aparecerá aquí.",
}: {
  games: PersonalStatisticsGameRankingEntry[];
  totalMatches: number;
  historyHref?: (gameId: string) => string;
  shareLabel?: string;
  description?: string;
  emptyDescription?: string;
}) {
  const highestPlayCount = Math.max(1, games[0]?.playCount ?? 0);

  return (
    <section className="statistics-ranking" aria-labelledby="most-played-title">
      <header className="statistics-section-heading">
        <div>
          <div className="eyebrow">Tu mesa habitual</div>
          <h2 id="most-played-title">Los cinco juegos más jugados</h2>
        </div>
        <p>{description}</p>
      </header>

      {games.length === 0 ? (
        <div className="statistics-ranking-empty">
          <strong>Aún no hay juegos para ordenar</strong>
          <p>{emptyDescription}</p>
        </div>
      ) : (
        <ol className="statistics-ranking-list">
          {games.map((game, index) => {
            const share =
              totalMatches === 0 ? 0 : (game.playCount / totalMatches) * 100;
            const relativeLevel = (game.playCount / highestPlayCount) * 100;
            const content = (
              <>
                <span className="statistics-ranking-position">{index + 1}</span>
                <span className="statistics-ranking-cover">
                  {game.coverMediaId ? (
                    <ManagedImage
                      mediaId={game.coverMediaId}
                      variant="thumbnail"
                      alt={`Portada de ${game.name}`}
                      width={96}
                      height={120}
                    />
                  ) : (
                    <span>Sin portada</span>
                  )}
                </span>
                <span className="statistics-ranking-copy">
                  <span className="statistics-ranking-title">{game.name}</span>
                  <span
                    className="statistics-ranking-progress"
                    aria-hidden="true"
                  >
                    <span />
                  </span>
                  <small>
                    {decimalFormatter.format(share)} % de {shareLabel}
                  </small>
                </span>
                <span className="statistics-ranking-count">
                  <strong>{integerFormatter.format(game.playCount)}</strong>
                  <small>{game.playCount === 1 ? "partida" : "partidas"}</small>
                </span>
                {historyHref ? (
                  <span className="statistics-ranking-arrow" aria-hidden="true">
                    →
                  </span>
                ) : null}
              </>
            );
            const style = {
              "--ranking-level": `${relativeLevel}%`,
            } as CSSProperties;
            return (
              <li key={game.gameId}>
                {historyHref ? (
                  <Link
                    className="statistics-ranking-game"
                    data-rank={index + 1}
                    href={historyHref(game.gameId)}
                    style={style}
                  >
                    {content}
                  </Link>
                ) : (
                  <div
                    className="statistics-ranking-game"
                    data-rank={index + 1}
                    style={style}
                  >
                    {content}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

export function GameStatisticsTable({
  initialResponse,
  loadPage = getPersonalStatisticsByGame,
  gameHref,
  emptyDescription = "La tabla se construirá cuando registres tu primera partida.",
}: {
  initialResponse: PersonalStatisticsGameTableResponse;
  loadPage?: (
    page: number,
    pageSize: number,
  ) => Promise<PersonalStatisticsGameTableResponse>;
  gameHref?: (gameId: string) => string;
  emptyDescription?: string;
}) {
  const [response, setResponse] = useState(initialResponse);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  async function changePage(page: number) {
    if (loading || page === response.pagination.page) return;
    setLoading(true);
    setError(false);
    try {
      const nextResponse = await loadPage(page, 10);
      setResponse(nextResponse);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      className="statistics-game-table-section"
      aria-labelledby="game-statistics-title"
      aria-busy={loading}
    >
      <header className="statistics-section-heading">
        <div>
          <div className="eyebrow">Rendimiento por título</div>
          <h2 id="game-statistics-title">Estadísticas por juego</h2>
        </div>
        <p>
          Victorias, derrotas y empates solo contemplan partidas con resultado.
        </p>
      </header>

      {response.games.length === 0 ? (
        <div className="statistics-ranking-empty">
          <strong>Aún no hay partidas completadas</strong>
          <p>{emptyDescription}</p>
        </div>
      ) : (
        <div className="statistics-game-table-scroll">
          <table className="statistics-game-table">
            <caption className="sr-only">
              Partidas y resultados agrupados por juego
            </caption>
            <thead>
              <tr>
                <th scope="col">Juego</th>
                <th scope="col">Partidas</th>
                <th scope="col">Victorias</th>
                <th scope="col">Derrotas</th>
                <th scope="col">Empates</th>
                <th scope="col">Porcentaje</th>
                <th scope="col">Tiempo</th>
              </tr>
            </thead>
            <tbody>
              {response.games.map((game) => (
                <tr key={game.gameId}>
                  <th scope="row">
                    {gameHref ? (
                      <Link
                        className="statistics-table-game"
                        href={gameHref(game.gameId)}
                      >
                        <span className="statistics-table-cover">
                          {game.coverMediaId ? (
                            <ManagedImage
                              mediaId={game.coverMediaId}
                              variant="thumbnail"
                              alt=""
                              width={64}
                              height={80}
                            />
                          ) : (
                            <span aria-hidden="true">—</span>
                          )}
                        </span>
                        <span>
                          <strong>{game.name}</strong>
                          <small>Ver partidas →</small>
                        </span>
                      </Link>
                    ) : (
                      <div className="statistics-table-game">
                        <span className="statistics-table-cover">
                          {game.coverMediaId ? (
                            <ManagedImage
                              mediaId={game.coverMediaId}
                              variant="thumbnail"
                              alt=""
                              width={64}
                              height={80}
                            />
                          ) : (
                            <span aria-hidden="true">—</span>
                          )}
                        </span>
                        <span>
                          <strong>{game.name}</strong>
                          <small>Actividad pública</small>
                        </span>
                      </div>
                    )}
                  </th>
                  <td className="statistics-table-total">
                    {integerFormatter.format(game.matchCount)}
                  </td>
                  <td className="statistics-table-win">
                    {integerFormatter.format(game.winCount)}
                  </td>
                  <td className="statistics-table-loss">
                    {integerFormatter.format(game.lossCount)}
                  </td>
                  <td className="statistics-table-draw">
                    {integerFormatter.format(game.drawCount)}
                  </td>
                  <td>
                    <strong className="statistics-table-rate">
                      {game.winRate === null
                        ? "—"
                        : `${decimalFormatter.format(game.winRate)} %`}
                    </strong>
                    <small className="statistics-table-note">
                      {integerFormatter.format(game.matchesWithResultCount)} con
                      resultado
                    </small>
                  </td>
                  <td>
                    <strong className="statistics-table-time">
                      {formatMinutes(game.totalMinutes)}
                    </strong>
                    <small className="statistics-table-note">
                      {integerFormatter.format(game.matchesWithDurationCount)}{" "}
                      de {integerFormatter.format(game.matchCount)} partidas
                    </small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {loading ? (
        <p className="statistics-table-loading" role="status">
          Actualizando tabla…
        </p>
      ) : null}
      {error ? (
        <p className="error-message" role="alert">
          No pudimos cargar esa página. Inténtalo nuevamente.
        </p>
      ) : null}
      <Pagination
        currentPage={response.pagination.page}
        totalPages={response.pagination.totalPages}
        ariaLabel="Paginación de estadísticas por juego"
        onPageChange={(page) => void changePage(page)}
      />
    </section>
  );
}

export function StatisticsSummaryWorkspace() {
  const [viewState, setViewState] = useState<ViewState>("loading");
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
      getPersonalStatisticsSummary(),
      getPersonalStatisticsActivity(),
      getPersonalStatisticsMostPlayed(),
      getPersonalStatisticsByGame(1, 10),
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
          setViewState("ready");
        },
      )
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
    return <p className="collection-state">Calculando tus estadísticas…</p>;
  }
  if (viewState === "anonymous") {
    return (
      <section className="collection-empty">
        <h1>Inicia sesión para ver tus estadísticas</h1>
        <Link className="primary-action link-action" href="/acceso">
          Ir al acceso
        </Link>
      </section>
    );
  }
  if (
    viewState === "error" ||
    summary === null ||
    activity === null ||
    mostPlayed === null ||
    gameTable === null
  ) {
    return (
      <p className="error-message">No pudimos calcular tus estadísticas.</p>
    );
  }

  return (
    <section
      className="statistics-workspace"
      aria-labelledby="statistics-title"
    >
      <header className="collection-heading statistics-heading">
        <div>
          <div className="eyebrow">Tu recorrido en LudoLog</div>
          <h1 id="statistics-title">Estadísticas</h1>
          <p className="lead">
            Una mirada rápida a tus partidas, tus juegos y tu comunidad.
          </p>
        </div>
      </header>
      <StatisticsSummary summary={summary} />
      <MonthlyActivity months={activity} />
      <MostPlayedGames
        games={mostPlayed}
        totalMatches={summary.completedMatchCount}
        historyHref={(gameId) =>
          `/partidas?historyGameId=${encodeURIComponent(gameId)}`
        }
      />
      <GameStatisticsTable
        initialResponse={gameTable}
        gameHref={(gameId) =>
          `/partidas?historyGameId=${encodeURIComponent(gameId)}`
        }
      />
      <p className="statistics-method-note">
        El resumen cuenta partidas completadas en las que figuras como jugador.
        Las invitaciones se incluyen una vez que las aceptas.
      </p>
    </section>
  );
}
