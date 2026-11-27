"use client";

import type { CSSProperties } from "react";
import { useState } from "react";

type GameRatingInputProperties = Readonly<{
  inputId?: string;
  value: string;
  disabled: boolean;
  hasExistingRating: boolean;
  onChange: (value: string) => void;
  onRemove: () => void;
}>;

function numericRating(value: string) {
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 10 ? parsed : 0;
}

export function GameRatingInput({
  inputId = "match-game-rating",
  value,
  disabled,
  hasExistingRating,
  onChange,
  onRemove,
}: GameRatingInputProperties) {
  const [previewRating, setPreviewRating] = useState<number | null>(null);
  const selectedRating = numericRating(value);
  const displayedRating = previewRating ?? selectedRating;

  return (
    <div className="rating-field">
      <label htmlFor={inputId}>Tu rating del juego (opcional)</label>
      <div
        className="rating-stars"
        role="group"
        aria-label="Calificación rápida del juego"
        onMouseLeave={() => setPreviewRating(null)}
      >
        {Array.from({ length: 10 }, (_, index) => {
          const starValue = index + 1;
          const fillPercentage =
            Math.round(
              Math.min(100, Math.max(0, (displayedRating - index) * 100)) * 10,
            ) / 10;
          return (
            <button
              className="rating-star-button"
              type="button"
              key={starValue}
              disabled={disabled}
              aria-label={`Calificar con ${starValue} de 10`}
              aria-pressed={selectedRating === starValue}
              onMouseEnter={() => setPreviewRating(starValue)}
              onFocus={() => setPreviewRating(starValue)}
              onBlur={() => setPreviewRating(null)}
              onClick={() => onChange(`${starValue}.0`)}
            >
              <span className="rating-star" aria-hidden="true">
                <span className="rating-star-empty">★</span>
                <span
                  className="rating-star-fill"
                  style={
                    {
                      "--rating-star-fill": `${fillPercentage}%`,
                    } as CSSProperties
                  }
                >
                  ★
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <span className="rating-input-row">
        <input
          id={inputId}
          name="rating"
          type="number"
          min={1}
          max={10}
          step={0.1}
          inputMode="decimal"
          value={value}
          disabled={disabled}
          placeholder="Sin calificar"
          onChange={(event) => onChange(event.target.value)}
        />
        {hasExistingRating && value ? (
          <button
            className="text-filter-action"
            type="button"
            disabled={disabled}
            onClick={onRemove}
          >
            Quitar
          </button>
        ) : null}
      </span>
      <small>
        Elige una estrella para una nota entera o escribe un decimal entre 1,0 y
        10,0.
      </small>
    </div>
  );
}
