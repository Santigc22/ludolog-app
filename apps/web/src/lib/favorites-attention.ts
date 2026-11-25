export const FAVORITES_ATTENTION_EVENT = "ludolog:favorites-attention";

const STORAGE_PREFIX = "ludolog:favorites-attention:";

export function favoritesAttentionStorageKey(username: string) {
  return `${STORAGE_PREFIX}${username}`;
}

export function hasFavoritesAttention(username: string) {
  try {
    return localStorage.getItem(favoritesAttentionStorageKey(username)) === "1";
  } catch {
    return false;
  }
}

export function saveFavoritesAttention(username: string) {
  try {
    localStorage.setItem(favoritesAttentionStorageKey(username), "1");
  } catch {
    // The visual signal still works for the current page when storage is blocked.
  }
}

export function clearFavoritesAttention(username: string) {
  try {
    localStorage.removeItem(favoritesAttentionStorageKey(username));
  } catch {
    // Nothing else is required when storage is unavailable.
  }
}

export function announceFavoriteAdded() {
  if (window.location.pathname.startsWith("/favoritos")) return;
  window.dispatchEvent(new Event(FAVORITES_ATTENTION_EVENT));
}
