const catalogStaleKey = "ludolog.catalog-stale";

export function markCatalogStale() {
  try {
    window.sessionStorage.setItem(catalogStaleKey, "1");
  } catch {
    // Storage can be unavailable in restricted browser contexts.
  }
}

export function isCatalogStale() {
  try {
    return window.sessionStorage.getItem(catalogStaleKey) === "1";
  } catch {
    return false;
  }
}

export function clearCatalogStale() {
  try {
    window.sessionStorage.removeItem(catalogStaleKey);
  } catch {
    // The catalog remains usable even when storage is unavailable.
  }
}
