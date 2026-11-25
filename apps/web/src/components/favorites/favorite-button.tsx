"use client";

import { useState } from "react";

import {
  markGameAsFavorite,
  unmarkGameAsFavorite,
} from "../../lib/api/favorites";
import { announceFavoriteAdded } from "../../lib/favorites-attention";

export function FavoriteButton({
  gameId,
  gameName,
  isFavorite,
  onChange,
}: {
  gameId: string;
  gameName: string;
  isFavorite: boolean;
  onChange: (isFavorite: boolean) => void;
}) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function toggle() {
    if (pending) return;
    setPending(true);
    setFailed(false);
    try {
      const response = isFavorite
        ? await unmarkGameAsFavorite(gameId)
        : await markGameAsFavorite(gameId);
      onChange(response.isFavorite);
      if (response.isFavorite) announceFavoriteAdded();
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  const action = isFavorite ? "Quitar de favoritos" : "Añadir a favoritos";
  return (
    <button
      className={`favorite-button${isFavorite ? " favorite-button-active" : ""}`}
      type="button"
      aria-label={`${action}: ${gameName}`}
      aria-pressed={isFavorite}
      title={failed ? "No pudimos actualizar el favorito." : action}
      disabled={pending}
      onClick={() => void toggle()}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M20.25 8.75c0 5-8.25 10-8.25 10s-8.25-5-8.25-10A4.25 4.25 0 0 1 12 7.3a4.25 4.25 0 0 1 8.25 1.45Z" />
      </svg>
    </button>
  );
}
