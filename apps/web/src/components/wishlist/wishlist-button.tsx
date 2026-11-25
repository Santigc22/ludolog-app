"use client";

import { useState } from "react";

import {
  addGameToWishlist,
  removeGameFromWishlist,
} from "../../lib/api/wishlist";
import { ApiRequestError } from "../../lib/api/client";
import { announceWishlistAdded } from "../../lib/wishlist-attention";

export function WishlistButton({
  gameId,
  gameName,
  isWishlisted,
  onChange,
}: {
  gameId: string;
  gameName: string;
  isWishlisted: boolean;
  onChange: (isWishlisted: boolean) => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const response = isWishlisted
        ? await removeGameFromWishlist(gameId)
        : await addGameToWishlist(gameId);
      onChange(response.isWishlisted);
      if (response.isWishlisted) announceWishlistAdded();
    } catch (caught) {
      setError(
        caught instanceof ApiRequestError && caught.status === 409
          ? "Este juego ya está en una de tus ludotecas."
          : "No pudimos actualizar tu lista de deseos.",
      );
    } finally {
      setPending(false);
    }
  }

  const action = isWishlisted
    ? "Quitar de la lista de deseos"
    : "Añadir a la lista de deseos";

  return (
    <button
      className={`wishlist-button${isWishlisted ? " wishlist-button-active" : ""}`}
      type="button"
      aria-label={`${action}: ${gameName}`}
      aria-pressed={isWishlisted}
      title={error ?? action}
      disabled={pending}
      onClick={() => void toggle()}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 4.5h12v15l-6-3.75L6 19.5v-15Z" />
      </svg>
    </button>
  );
}
