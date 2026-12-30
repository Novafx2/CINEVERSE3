import React, { ComponentType, lazy } from 'react';

const CHUNK_RELOAD_STORAGE_KEY = 'cineverse_chunk_reload_at';
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  const name = err instanceof Error ? err.name : '';
  return (
    name === 'ChunkLoadError' ||
    /ChunkLoadError/i.test(msg) ||
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg) ||
    /Unable to preload CSS/i.test(msg)
  );
}

/**
 * Triggers at most one hard reload within a cooldown window to recover cleanly
 * from stale hashed JS/CSS chunks after a new deployment.
 */
export function attemptOneShotChunkReload(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const now = Date.now();
    const last = Number(window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY) || '0');
    if (Number.isFinite(last) && last > 0 && now - last < CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

/**
 * Wraps React.lazy with automatic short-backoff retries plus a single safe
 * cache-refresh reload if a deployment invalidated an old hashed chunk URL.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  retries = 2
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await factory();
      } catch (err) {
        lastError = err;
        if (attempt < retries) {
          await sleep(350 * (attempt + 1));
        }
      }
    }
    if (isChunkLoadError(lastError) && attemptOneShotChunkReload()) {
      // Wait briefly while the browser reloads fresh HTML/assets instead of flashing an error card.
      return await new Promise<{ default: T }>(() => {});
    }
    throw lastError;
  });
}
