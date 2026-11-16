"use client";

import Link from "next/link";
import type { FormEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";

import type { Match } from "@ludoteca/contracts";

import { listMatches } from "../../lib/api/matches";
import { ManagedImage } from "../media/managed-image";

type SummaryMode = "day" | "week" | "month" | "custom";
type SummaryGame = { game: Match["game"]; count: number };
type SummaryResult = {
  label: string;
  startKey: string;
  endKey: string;
  totalMatches: number;
  games: SummaryGame[];
};
type DateRange = {
  start: Date;
  end: Date;
  label: string;
};

const gamesPerPage = 16;

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, amount: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount);
}

function startOfWeek(date: Date) {
  const day = startOfDay(date);
  return addDays(day, -((day.getDay() + 6) % 7));
}

function dateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function parseDateKey(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year!, month! - 1, day!);
  return date.getFullYear() === year &&
    date.getMonth() === month! - 1 &&
    date.getDate() === day
    ? date
    : null;
}

function monthKey(date: Date) {
  return dateKey(date).slice(0, 7);
}

function endOfMonthKey(date: Date) {
  return dateKey(new Date(date.getFullYear(), date.getMonth() + 1, 0));
}

function rangeLabel(start: Date, end: Date) {
  const inclusiveEnd = addDays(end, -1);
  if (dateKey(start) === dateKey(inclusiveEnd)) {
    return new Intl.DateTimeFormat("es-CO", { dateStyle: "long" }).format(
      start,
    );
  }
  const formatter = new Intl.DateTimeFormat("es-CO", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return `${formatter.format(start)} – ${formatter.format(inclusiveEnd)}`;
}

function customMaximumEnd(startValue: string) {
  const start = parseDateKey(startValue);
  if (!start) return undefined;
  const anniversary = new Date(
    start.getFullYear() + 1,
    start.getMonth(),
    start.getDate(),
  );
  return dateKey(addDays(anniversary, -1));
}

function resolveRange(
  mode: SummaryMode,
  referenceDate: string,
  selectedMonth: string,
  customStart: string,
  customEnd: string,
): DateRange {
  if (mode === "month") {
    if (!/^\d{4}-\d{2}$/.test(selectedMonth)) {
      throw new Error("Selecciona un mes válido.");
    }
    const [year, month] = selectedMonth.split("-").map(Number);
    const start = new Date(year!, month! - 1, 1);
    if (start.getFullYear() !== year || start.getMonth() !== month! - 1) {
      throw new Error("Selecciona un mes válido.");
    }
    const end = new Date(year!, month!);
    return {
      start,
      end,
      label: new Intl.DateTimeFormat("es-CO", {
        month: "long",
        year: "numeric",
      }).format(start),
    };
  }

  if (mode === "custom") {
    const start = parseDateKey(customStart);
    const inclusiveEnd = parseDateKey(customEnd);
    if (!start || !inclusiveEnd) {
      throw new Error("Selecciona las dos fechas del rango.");
    }
    if (inclusiveEnd < start) {
      throw new Error("La fecha final no puede ser anterior a la inicial.");
    }
    const end = addDays(inclusiveEnd, 1);
    const anniversary = new Date(
      start.getFullYear() + 1,
      start.getMonth(),
      start.getDate(),
    );
    if (end > anniversary) {
      throw new Error("El rango personalizado puede abarcar máximo un año.");
    }
    return { start, end, label: rangeLabel(start, end) };
  }

  const reference = parseDateKey(referenceDate);
  if (!reference) throw new Error("Selecciona una fecha válida.");
  const start = mode === "week" ? startOfWeek(reference) : reference;
  const end = addDays(start, mode === "week" ? 7 : 1);
  return { start, end, label: rangeLabel(start, end) };
}

async function loadCompletedMatches(start: Date, end: Date) {
  const matches: Match[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const response = await listMatches({
      page,
      pageSize: 100,
      status: "COMPLETED",
      startedFrom: start.toISOString(),
      startedBefore: end.toISOString(),
    });
    matches.push(...response.matches);
    totalPages = response.pagination.totalPages;
    page += 1;
  } while (page <= totalPages);
  return matches;
}

function summarizeMatches(matches: Match[]): SummaryGame[] {
  const games = new Map<string, SummaryGame>();
  for (const match of matches) {
    const existing = games.get(match.game.id);
    if (existing) {
      existing.count += 1;
    } else {
      games.set(match.game.id, { game: match.game, count: 1 });
    }
  }
  return [...games.values()].sort(
    (left, right) =>
      right.count - left.count ||
      left.game.name.localeCompare(right.game.name, "es"),
  );
}

export function MatchSummaryExport({ anchor }: { anchor: Date }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<SummaryMode>("month");
  const [referenceDate, setReferenceDate] = useState(() => dateKey(anchor));
  const [selectedMonth, setSelectedMonth] = useState(() => monthKey(anchor));
  const [customStart, setCustomStart] = useState(() =>
    dateKey(new Date(anchor.getFullYear(), anchor.getMonth(), 1)),
  );
  const [customEnd, setCustomEnd] = useState(() => endOfMonthKey(anchor));
  const [result, setResult] = useState<SummaryResult | null>(null);
  const [summaryPage, setSummaryPage] = useState(1);
  const [showGameList, setShowGameList] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const maximumCustomEnd = useMemo(
    () => customMaximumEnd(customStart),
    [customStart],
  );
  const totalPages = result ? Math.ceil(result.games.length / gamesPerPage) : 0;
  const pageGames = result
    ? result.games.slice(
        (summaryPage - 1) * gamesPerPage,
        summaryPage * gamesPerPage,
      )
    : [];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog || dialog.open) return;
    try {
      dialog.showModal();
    } catch {
      dialog.setAttribute("open", "");
    }
  }, [open]);

  function openSummary() {
    const anchorKey = dateKey(anchor);
    setReferenceDate(anchorKey);
    setSelectedMonth(monthKey(anchor));
    setCustomStart(
      dateKey(new Date(anchor.getFullYear(), anchor.getMonth(), 1)),
    );
    setCustomEnd(endOfMonthKey(anchor));
    setMode("month");
    setResult(null);
    setSummaryPage(1);
    setShowGameList(false);
    setError(null);
    setOpen(true);
  }

  function closeSummary() {
    const dialog = dialogRef.current;
    if (dialog?.open) {
      try {
        dialog.close();
      } catch {
        dialog.removeAttribute("open");
      }
    }
    setOpen(false);
  }

  async function generateSummary(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    let selectedRange: DateRange;
    try {
      selectedRange = resolveRange(
        mode,
        referenceDate,
        selectedMonth,
        customStart,
        customEnd,
      );
    } catch (rangeError) {
      setError(
        rangeError instanceof Error
          ? rangeError.message
          : "El rango seleccionado no es válido.",
      );
      return;
    }

    setPending(true);
    try {
      const matches = await loadCompletedMatches(
        selectedRange.start,
        selectedRange.end,
      );
      setResult({
        label: selectedRange.label,
        startKey: dateKey(selectedRange.start),
        endKey: dateKey(addDays(selectedRange.end, -1)),
        totalMatches: matches.length,
        games: summarizeMatches(matches),
      });
      setSummaryPage(1);
      setShowGameList(false);
    } catch {
      setError("No pudimos generar el resumen. Inténtalo nuevamente.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button className="secondary-action" type="button" onClick={openSummary}>
        Generar resumen
      </button>

      {open ? (
        <dialog
          ref={dialogRef}
          className="match-summary-dialog"
          aria-labelledby="match-summary-title"
          onCancel={(event) => {
            event.preventDefault();
            closeSummary();
          }}
          onClose={() => setOpen(false)}
          onClick={(event) => {
            if (event.target === event.currentTarget) closeSummary();
          }}
        >
          <div className="match-summary-content">
            <header className="match-detail-header">
              <div>
                <div className="eyebrow">Tu historial en una imagen</div>
                <h2 id="match-summary-title">Resumen visual de partidas</h2>
                <p>
                  Solo se incluyen partidas completadas. Por ahora el resumen se
                  muestra aquí; la descarga como imagen podrá añadirse después.
                </p>
              </div>
              <button
                className="match-detail-close"
                type="button"
                aria-label="Cerrar resumen visual"
                onClick={closeSummary}
                autoFocus
              >
                ×
              </button>
            </header>

            <form className="match-summary-form" onSubmit={generateSummary}>
              <div
                className="match-summary-mode-switch"
                aria-label="Periodo del resumen"
              >
                {(
                  [
                    ["day", "Día"],
                    ["week", "Semana"],
                    ["month", "Mes"],
                    ["custom", "Personalizado"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={mode === value}
                    onClick={() => {
                      setMode(value);
                      setError(null);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {mode === "day" || mode === "week" ? (
                <label>
                  {mode === "day" ? "Día" : "Una fecha de la semana"}
                  <input
                    type="date"
                    required
                    value={referenceDate}
                    onChange={(event) => setReferenceDate(event.target.value)}
                  />
                  {mode === "week" ? (
                    <small>La semana se calcula de lunes a domingo.</small>
                  ) : null}
                </label>
              ) : null}

              {mode === "month" ? (
                <label>
                  Mes
                  <input
                    type="month"
                    required
                    value={selectedMonth}
                    onChange={(event) => setSelectedMonth(event.target.value)}
                  />
                </label>
              ) : null}

              {mode === "custom" ? (
                <div className="field-grid match-summary-custom-range">
                  <label>
                    Desde
                    <input
                      type="date"
                      required
                      value={customStart}
                      onChange={(event) => {
                        setCustomStart(event.target.value);
                        setError(null);
                      }}
                    />
                  </label>
                  <label>
                    Hasta
                    <input
                      type="date"
                      required
                      min={customStart || undefined}
                      max={maximumCustomEnd}
                      value={customEnd}
                      onChange={(event) => {
                        setCustomEnd(event.target.value);
                        setError(null);
                      }}
                    />
                  </label>
                  <small>
                    El rango personalizado puede abarcar máximo un año.
                  </small>
                </div>
              ) : null}

              <button
                className="primary-action"
                type="submit"
                disabled={pending}
              >
                {pending ? "Generando…" : "Generar resumen"}
              </button>
            </form>

            {error ? (
              <p className="error-message" role="alert">
                {error}
              </p>
            ) : null}

            {result ? (
              <section
                className="match-summary-result"
                aria-labelledby="match-summary-result-title"
              >
                <header>
                  <div>
                    <div className="eyebrow">Qué jugué</div>
                    <h3 id="match-summary-result-title">{result.label}</h3>
                  </div>
                  <div className="match-summary-totals">
                    <strong>Partidas jugadas: {result.totalMatches}</strong>
                    <strong>Juegos jugados: {result.games.length}</strong>
                  </div>
                </header>

                {result.games.length === 0 ? (
                  <div className="collection-empty compact-empty">
                    <h3>No hay partidas completadas en este periodo</h3>
                    <p>Prueba con otra fecha para generar el resumen visual.</p>
                  </div>
                ) : (
                  <>
                    <div
                      className="match-summary-grid"
                      aria-label={`Página ${summaryPage} del resumen visual`}
                    >
                      {Array.from({ length: gamesPerPage }, (_, index) => {
                        const item = pageGames[index];
                        if (!item) {
                          return (
                            <div
                              className="match-summary-tile is-empty"
                              aria-hidden="true"
                              key={`empty-${index}`}
                            />
                          );
                        }
                        return (
                          <figure
                            className="match-summary-tile"
                            key={item.game.id}
                          >
                            {item.game.coverMediaId ? (
                              <ManagedImage
                                mediaId={item.game.coverMediaId}
                                variant="thumbnail"
                                alt={`Portada de ${item.game.name}`}
                                width={320}
                                height={320}
                              />
                            ) : (
                              <div className="match-summary-cover-placeholder">
                                <span>Sin portada</span>
                              </div>
                            )}
                            <span
                              className="match-summary-count"
                              aria-label={`${item.count} ${item.count === 1 ? "partida" : "partidas"}`}
                            >
                              {item.count}
                            </span>
                            <figcaption>{item.game.name}</figcaption>
                          </figure>
                        );
                      })}
                    </div>

                    {totalPages > 1 ? (
                      <div className="match-summary-pagination">
                        <button
                          className="secondary-action"
                          type="button"
                          aria-label="Página anterior del resumen"
                          disabled={summaryPage === 1}
                          onClick={() => setSummaryPage((page) => page - 1)}
                        >
                          ← Anterior
                        </button>
                        <span>
                          Página {summaryPage} de {totalPages}
                        </span>
                        <button
                          className="secondary-action"
                          type="button"
                          aria-label="Siguiente página del resumen"
                          disabled={summaryPage === totalPages}
                          onClick={() => setSummaryPage((page) => page + 1)}
                        >
                          Siguiente →
                        </button>
                      </div>
                    ) : null}

                    <button
                      className="secondary-action match-summary-list-toggle"
                      type="button"
                      aria-expanded={showGameList}
                      onClick={() => setShowGameList((visible) => !visible)}
                    >
                      {showGameList
                        ? "Ocultar detalle de juegos"
                        : "Ver detalle de juegos"}
                    </button>

                    {showGameList ? (
                      <ul className="match-summary-game-list">
                        {result.games.map((item) => {
                          const query = new URLSearchParams({
                            historyGameId: item.game.id,
                            status: "COMPLETED",
                            rangeStart: result.startKey,
                            rangeEnd: result.endKey,
                          });
                          return (
                            <li key={item.game.id}>
                              <span>
                                <strong>{item.game.name}</strong>
                                {` · ${item.count} ${item.count === 1 ? "partida" : "partidas"}`}
                              </span>
                              <Link href={`/partidas?${query}`}>
                                Ver partidas →
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}
                  </>
                )}
              </section>
            ) : null}
          </div>
        </dialog>
      ) : null}
    </>
  );
}
