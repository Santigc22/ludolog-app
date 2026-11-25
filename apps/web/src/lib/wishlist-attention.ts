export const WISHLIST_ATTENTION_EVENT = "ludolog:wishlist-attention";

const STORAGE_PREFIX = "ludolog:wishlist-attention:";

export function wishlistAttentionStorageKey(username: string) {
  return `${STORAGE_PREFIX}${username}`;
}

export function hasWishlistAttention(username: string) {
  try {
    return localStorage.getItem(wishlistAttentionStorageKey(username)) === "1";
  } catch {
    return false;
  }
}

export function saveWishlistAttention(username: string) {
  try {
    localStorage.setItem(wishlistAttentionStorageKey(username), "1");
  } catch {
    // The current page still receives the visual signal when storage is blocked.
  }
}

export function clearWishlistAttention(username: string) {
  try {
    localStorage.removeItem(wishlistAttentionStorageKey(username));
  } catch {
    // Nothing else is required when storage is unavailable.
  }
}

export function announceWishlistAdded() {
  if (window.location.pathname.startsWith("/lista-de-deseos")) return;
  window.dispatchEvent(new Event(WISHLIST_ATTENTION_EVENT));
}
