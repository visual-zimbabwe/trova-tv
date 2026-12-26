import { useEffect, useState } from 'react';

const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/';
const FALLBACK_BEARER_TOKEN =
  'eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiI4ZWNkNDE1YWJhY2VmMzYxM2I5NDc1MWQ5OWRhODU2YSIsIm5iZiI6MTc3MTgwMDUzOS45ODU5OTk4LCJzdWIiOiI2OTliODdkYmYwMTE1NmYxNDljNWE1MTgiLCJzY29wZXMiOlsiYXBpX3JlYWQiXSwidmVyc2lvbiI6MX0.oXCB5rLBXE6TwtgHGup4lEEX-dI0uTXGUVP8PQesics';

const TV_ART_CACHE_MAX = 400;
const TV_ART_CACHE_TTL_MS = 30 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8000;
const MAX_CONCURRENT_REQUESTS = 4;

const _artCache = new Map();
const _inFlight = new Map();

let _activeRequests = 0;
const _waitQueue = [];

function runLimited(task) {
  return new Promise((resolve, reject) => {
    const exec = async () => {
      _activeRequests += 1;
      try {
        resolve(await task());
      } catch (err) {
        reject(err);
      } finally {
        _activeRequests -= 1;
        if (_waitQueue.length > 0) {
          const next = _waitQueue.shift();
          next();
        }
      }
    };
    if (_activeRequests < MAX_CONCURRENT_REQUESTS) {
      exec();
    } else {
      _waitQueue.push(exec);
    }
  });
}

function cacheKeyOf(mediaType, id) {
  const type = mediaType === 'tv' || mediaType === 'series' ? 'tv' : 'movie';
  return `${type}:${id}`;
}

function getCacheEntry(key) {
  const entry = _artCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts >= TV_ART_CACHE_TTL_MS) {
    _artCache.delete(key);
    return null;
  }
  // Refresh LRU recency
  _artCache.delete(key);
  _artCache.set(key, entry);
  return entry.value;
}

function setCacheEntry(key, value) {
  _artCache.delete(key);
  _artCache.set(key, { value, ts: Date.now() });
  while (_artCache.size > TV_ART_CACHE_MAX) {
    const oldest = _artCache.keys().next().value;
    if (oldest === undefined || oldest === key) break;
    _artCache.delete(oldest);
  }
}

/**
 * Rewrite a TMDb image URL to a crisp TV rendition (`w780` for cards, `w1280` for hero).
 * Non-TMDb URLs are returned unchanged.
 */
export function normalizeTvBackdropUrl(url, size = 'w780') {
  if (!url || typeof url !== 'string') return null;
  return url.replace(/(https:\/\/image\.tmdb\.org\/t\/p\/)(w\d+|original)(\/)/, `$1${size}$3`);
}

function aspectRatioOf(img) {
  if (!img) return 0;
  if (typeof img.aspect_ratio === 'number' && img.aspect_ratio > 0) return img.aspect_ratio;
  if (img.width && img.height) return img.width / img.height;
  return 0;
}

function isLandscape16x9(img) {
  const ar = aspectRatioOf(img);
  return ar >= 1.55 && ar <= 1.95 ? 1 : 0;
}

/**
 * Pick the highest-quality English-titled 16:9 landscape poster (`iso_639_1 === 'en'`).
 * These backdrops already embed official theatrical/series title art — ideal for
 * Apple TV-style landscape cards with zero external text clutter.
 */
export function pickTitledBackdrop(backdrops, size = 'w780') {
  if (!Array.isArray(backdrops) || backdrops.length === 0) return null;
  const english = backdrops.filter((b) => b?.file_path && b.iso_639_1 === 'en');
  if (english.length === 0) return null;

  const best = english.slice().sort((a, b) => {
    const wideDiff = isLandscape16x9(b) - isLandscape16x9(a);
    if (wideDiff !== 0) return wideDiff;
    const voteCountDiff = (b.vote_count || 0) - (a.vote_count || 0);
    if (voteCountDiff !== 0) return voteCountDiff;
    const voteAvgDiff = (b.vote_average || 0) - (a.vote_average || 0);
    if (voteAvgDiff !== 0) return voteAvgDiff;
    return (b.width || 0) - (a.width || 0);
  })[0];

  return best?.file_path ? `${TMDB_IMAGE_BASE}${size}${best.file_path}` : null;
}

/**
 * Pick the cleanest textless 16:9 backdrop (`iso_639_1 == null`) for hero backgrounds
 * or logo-composited landscape cards.
 */
export function pickCleanBackdrop(backdrops, size = 'w1280') {
  if (!Array.isArray(backdrops) || backdrops.length === 0) return null;
  const textless = backdrops.filter((b) => b?.file_path && b.iso_639_1 == null);
  const pool = textless.length > 0 ? textless : backdrops.filter((b) => b?.file_path);
  if (pool.length === 0) return null;

  const best = pool.slice().sort((a, b) => {
    const wideDiff = isLandscape16x9(b) - isLandscape16x9(a);
    if (wideDiff !== 0) return wideDiff;
    const voteCountDiff = (b.vote_count || 0) - (a.vote_count || 0);
    if (voteCountDiff !== 0) return voteCountDiff;
    return (b.width || 0) - (a.width || 0);
  })[0];

  return best?.file_path ? `${TMDB_IMAGE_BASE}${size}${best.file_path}` : null;
}

/**
 * Pick the best raster title-treatment logo PNG (`iso_639_1 === 'en'` preferred).
 */
export function pickTitleLogo(logos, size = 'w500') {
  if (!Array.isArray(logos) || logos.length === 0) return null;
  const raster = logos.filter(
    (l) => l?.file_path && !String(l.file_path).toLowerCase().endsWith('.svg'),
  );
  if (raster.length === 0) return null;

  const langScore = (l) => (l.iso_639_1 === 'en' ? 2 : l.iso_639_1 == null ? 1 : 0);
  const best = raster.slice().sort((a, b) => {
    const langDiff = langScore(b) - langScore(a);
    if (langDiff !== 0) return langDiff;
    const voteAvgDiff = (b.vote_average || 0) - (a.vote_average || 0);
    if (voteAvgDiff !== 0) return voteAvgDiff;
    return (b.vote_count || 0) - (a.vote_count || 0);
  })[0];

  if (!best?.file_path) return null;
  return {
    url: `${TMDB_IMAGE_BASE}${size}${best.file_path}`,
    aspectRatio: aspectRatioOf(best) || null,
  };
}

function buildAuthConfig() {
  const envKey =
    (typeof process !== 'undefined' &&
      process.env &&
      (process.env.EXPO_PUBLIC_TMDB_API_KEY || process.env.TMDB_API_KEY)) ||
    '';
  const trimmed = String(envKey).trim();
  if (trimmed && !trimmed.startsWith('eyJ')) {
    return { apiKey: trimmed, headers: { Accept: 'application/json' } };
  }
  const bearer = trimmed || FALLBACK_BEARER_TOKEN;
  return {
    apiKey: null,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${bearer}`,
    },
  };
}

/**
 * Synchronously read cached landscape artwork for an item if already resolved.
 */
export function getCachedTvLandscapeArt(mediaType, id) {
  if (!id) return null;
  return getCacheEntry(cacheKeyOf(mediaType, id));
}

/**
 * Clear the in-memory artwork cache (primarily for unit tests).
 */
export function clearTvLandscapeArtCache() {
  _artCache.clear();
  _inFlight.clear();
}

/**
 * Resolve crisp 16:9 TV landscape artwork from TMDb `/images?include_image_language=en,null`.
 * Uses LRU caching, in-flight deduplication, and concurrency throttling.
 *
 * @param {'movie'|'tv'|string} mediaType
 * @param {number|string} id
 * @param {string|null} [fallbackBackdropUrl]
 * @param {{ cardSize?: string, heroSize?: string }} [options]
 * @returns {Promise<{
 *   titledBackdropUrl: string | null,
 *   backdropUrl: string | null,
 *   titleLogoUrl: string | null,
 *   titleLogoAspectRatio: number | null,
 *   hasEmbeddedTitle: boolean
 * }>}
 */
export async function resolveTvLandscapeArt(
  mediaType,
  id,
  fallbackBackdropUrl = null,
  options = {},
) {
  const cardSize = options.cardSize || 'w780';
  const heroSize = options.heroSize || 'w1280';
  const normalizedFallback = normalizeTvBackdropUrl(fallbackBackdropUrl, cardSize);

  const emptyResult = {
    titledBackdropUrl: null,
    backdropUrl: normalizedFallback,
    titleLogoUrl: null,
    titleLogoAspectRatio: null,
    hasEmbeddedTitle: false,
  };

  if (!id) return emptyResult;

  const type = mediaType === 'tv' || mediaType === 'series' ? 'tv' : 'movie';
  const key = cacheKeyOf(type, id);

  const cached = getCacheEntry(key);
  if (cached) {
    if (!cached.backdropUrl && normalizedFallback) {
      return { ...cached, backdropUrl: normalizedFallback };
    }
    return cached;
  }

  if (_inFlight.has(key)) {
    return _inFlight.get(key);
  }

  const promise = runLimited(async () => {
    const { apiKey, headers } = buildAuthConfig();
    const qs = new URLSearchParams({ include_image_language: 'en,null' });
    if (apiKey) qs.set('api_key', apiKey);
    const url = `${TMDB_BASE}/${type}/${id}/images?${qs.toString()}`;

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller
      ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
      : null;

    try {
      const res = await fetch(url, {
        headers,
        signal: controller ? controller.signal : undefined,
      });
      if (!res.ok) {
        return emptyResult;
      }
      const data = await res.json().catch(() => null);
      if (!data) return emptyResult;

      const titledBackdropUrl = pickTitledBackdrop(data.backdrops, cardSize);
      const cleanBackdropUrl =
        pickCleanBackdrop(data.backdrops, heroSize) || normalizedFallback;
      const logo = pickTitleLogo(data.logos, 'w500');

      const resolved = {
        titledBackdropUrl,
        backdropUrl: cleanBackdropUrl,
        titleLogoUrl: logo?.url || null,
        titleLogoAspectRatio: logo?.aspectRatio || null,
        hasEmbeddedTitle: Boolean(titledBackdropUrl),
      };

      setCacheEntry(key, resolved);
      return resolved;
    } catch {
      return emptyResult;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      _inFlight.delete(key);
    }
  });

  _inFlight.set(key, promise);
  return promise;
}

/**
 * Opportunistically prefetch landscape artwork for the first N items in a rail.
 */
export function prefetchTvLandscapeArt(items, limit = 6) {
  if (!Array.isArray(items) || items.length === 0) return;
  const slice = items.slice(0, limit);
  slice.forEach((item) => {
    const id = item?.tmdbId || item?.id;
    if (!id) return;
    const type = item?.mediaType || (item?.Type === 'series' ? 'tv' : 'movie');
    if (getCachedTvLandscapeArt(type, id)) return;
    resolveTvLandscapeArt(type, id, item?.backdropUrl || item?.heroBackdropUrl || null).catch(
      () => {},
    );
  });
}

function buildInitialArtState(item) {
  const id = item?.tmdbId || item?.id;
  const type = item?.mediaType || (item?.Type === 'series' ? 'tv' : 'movie');
  const fallbackBackdrop = normalizeTvBackdropUrl(
    item?.heroBackdropUrl || item?.backdropUrl || null,
    'w780',
  );
  const existingLogoUrl = item?.titleLogo?.url || item?.titleLogoUrl || null;
  const existingLogoAr = item?.titleLogo?.aspectRatio || item?.titleLogoAspectRatio || null;

  const cached = id ? getCachedTvLandscapeArt(type, id) : null;
  if (cached) {
    return {
      titledBackdropUrl: cached.titledBackdropUrl,
      backdropUrl: cached.backdropUrl || fallbackBackdrop,
      titleLogoUrl: cached.titleLogoUrl || existingLogoUrl,
      titleLogoAspectRatio: cached.titleLogoAspectRatio || existingLogoAr,
      hasEmbeddedTitle: cached.hasEmbeddedTitle,
      loading: false,
    };
  }

  return {
    titledBackdropUrl: item?.titledBackdropUrl || null,
    backdropUrl: fallbackBackdrop,
    titleLogoUrl: existingLogoUrl,
    titleLogoAspectRatio: existingLogoAr,
    hasEmbeddedTitle: Boolean(item?.titledBackdropUrl),
    loading: Boolean(id),
  };
}

/**
 * React hook returning crisp 16:9 landscape artwork for any Trova media item.
 * Paints immediately from cache or existing item backdrop, then upgrades to
 * TMDb English-titled 16:9 backdrop or clean backdrop + official PNG title logo.
 */
export function useTvLandscapeArt(item) {
  const id = item?.tmdbId || item?.id || null;
  const mediaType = item?.mediaType || (item?.Type === 'series' ? 'tv' : 'movie');
  const fallbackBackdrop = item?.heroBackdropUrl || item?.backdropUrl || null;
  const existingLogoUrl = item?.titleLogo?.url || item?.titleLogoUrl || null;
  const existingLogoAr = item?.titleLogo?.aspectRatio || item?.titleLogoAspectRatio || null;
  const itemKey = id ? cacheKeyOf(mediaType, id) : null;

  const [resolvedState, setResolvedState] = useState(null);

  useEffect(() => {
    if (!id || !itemKey) return undefined;
    if (getCachedTvLandscapeArt(mediaType, id)) return undefined;

    let cancelled = false;
    resolveTvLandscapeArt(mediaType, id, fallbackBackdrop).then((resolved) => {
      if (cancelled || !resolved) return;
      setResolvedState({
        key: itemKey,
        art: {
          titledBackdropUrl: resolved.titledBackdropUrl,
          backdropUrl:
            resolved.backdropUrl || normalizeTvBackdropUrl(fallbackBackdrop, 'w780'),
          titleLogoUrl: resolved.titleLogoUrl || existingLogoUrl,
          titleLogoAspectRatio: resolved.titleLogoAspectRatio || existingLogoAr,
          hasEmbeddedTitle: resolved.hasEmbeddedTitle,
          loading: false,
        },
      });
    });

    return () => {
      cancelled = true;
    };
  }, [id, itemKey, mediaType, fallbackBackdrop, existingLogoUrl, existingLogoAr]);

  if (itemKey && resolvedState?.key === itemKey) {
    return resolvedState.art;
  }
  return buildInitialArtState(item);
}
