"use client";

import type { KeyboardEvent } from "react";
import { useEffect, useId, useRef, useState } from "react";

import type { GameSummary } from "@ludoteca/contracts";

import { listGames } from "../../lib/api/games";

export type GameSearchSelection = Pick<GameSummary, "id" | "name">;

type SearchState = "idle" | "loading" | "ready" | "error";

export function GameSearchField({
  label,
  name,
  value,
  disabled = false,
  onChange,
}: {
  label: string;
  name?: string | undefined;
  value: GameSearchSelection | null;
  disabled?: boolean | undefined;
  onChange: (game: GameSummary | null) => void;
}) {
  const inputId = useId();
  const listboxId = `${inputId}-options`;
  const preserveQueryOnClear = useRef(false);
  const [query, setQuery] = useState(value?.name ?? "");
  const [results, setResults] = useState<GameSummary[]>([]);
  const [searchState, setSearchState] = useState<SearchState>("idle");
  const [focused, setFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const normalizedQuery = query.trim();
  const hasSearchQuery = normalizedQuery.length >= 2;
  const selectionMatchesQuery =
    value !== null &&
    value.name.toLocaleLowerCase() === query.toLocaleLowerCase();
  const isOpen =
    focused && !disabled && hasSearchQuery && !selectionMatchesQuery;

  useEffect(() => {
    if (value === null && preserveQueryOnClear.current) {
      preserveQueryOnClear.current = false;
      return;
    }
    setQuery(value?.name ?? "");
    setResults([]);
    setSearchState("idle");
    setActiveIndex(0);
  }, [value]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setSearchState("loading");
      void listGames({
        q: normalizedQuery,
        page: 1,
        pageSize: 12,
        sort: "name",
      })
        .then((response) => {
          if (!active) return;
          setResults(response.games);
          setSearchState("ready");
          setActiveIndex(0);
        })
        .catch(() => {
          if (!active) return;
          setResults([]);
          setSearchState("error");
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isOpen, normalizedQuery]);

  function choose(game: GameSummary) {
    setQuery(game.name);
    setResults([]);
    setSearchState("idle");
    setFocused(false);
    onChange(game);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!isOpen || results.length === 0) {
      if (event.key === "Escape") setFocused(false);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % results.length);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(
        (current) => (current - 1 + results.length) % results.length,
      );
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      choose(results[Math.min(activeIndex, results.length - 1)]!);
      return;
    }
    if (event.key === "Escape") setFocused(false);
  }

  return (
    <div className="game-search-field">
      <label htmlFor={inputId}>{label}</label>
      {name ? (
        <input name={name} type="hidden" value={value?.id ?? ""} />
      ) : null}
      <div className="game-search-control">
        <input
          id={inputId}
          type="search"
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-activedescendant={
            isOpen && results.length > 0
              ? `${listboxId}-${activeIndex}`
              : undefined
          }
          value={query}
          disabled={disabled}
          placeholder="Escribe al menos 2 caracteres"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(event) => {
            setQuery(event.target.value);
            setFocused(true);
            setResults([]);
            setSearchState("idle");
            setActiveIndex(0);
            if (value !== null) {
              preserveQueryOnClear.current = true;
              onChange(null);
            }
          }}
          onKeyDown={handleKeyDown}
        />
        {isOpen ? (
          <div className="game-search-popover">
            {searchState === "loading" ? (
              <p aria-live="polite">Buscando juegos…</p>
            ) : null}
            {searchState === "error" ? (
              <p role="alert">No pudimos buscar juegos.</p>
            ) : null}
            {searchState === "ready" && results.length === 0 ? (
              <p>No encontramos coincidencias.</p>
            ) : null}
            {results.length > 0 ? (
              <ul id={listboxId} role="listbox">
                {results.map((game, index) => (
                  <li
                    id={`${listboxId}-${index}`}
                    key={game.id}
                    role="option"
                    aria-selected={index === activeIndex}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => choose(game)}
                  >
                    <span>{game.name}</span>
                    <small>
                      {game.minPlayers === game.maxPlayers
                        ? `${game.minPlayers} jugadores`
                        : `${game.minPlayers}–${game.maxPlayers} jugadores`}
                      {game.publicationYear === null
                        ? ""
                        : ` · ${game.publicationYear}`}
                    </small>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
      <small className="game-search-help">
        {value
          ? `Seleccionado: ${value.name}`
          : normalizedQuery.length === 1
            ? "Escribe un carácter más para buscar."
            : "Escribe al menos 2 caracteres y elige un resultado."}
      </small>
    </div>
  );
}
