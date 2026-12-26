import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Image as ExpoImage } from 'expo-image';
import { TvFocusable } from './TvFocusable';
import { TrailerModal } from '../components/TrailerModal';
import { fonts } from '../theme/tokens';
import { resolveRatingValue } from '../lib/ratings';
import { watchlistEntryKey } from '../lib/watchlistModel';
import { fetchHeroSpotlightDetail } from '../lib/tmdb';
import { useTvLandscapeArt, normalizeTvBackdropUrl } from '../lib/tvLandscapeArt';
import { pickBestTrailer, rankTrailerCandidates } from '../lib/trailerPicker';
import { trovaToast as toastiva } from '../lib/trovaToast';
import { TV_COLORS, TV_FOCUS, TV_GRADIENTS, TV_SPACE, TV_TYPE } from './tvTheme';

const TMDB_BASE = 'https://api.themoviedb.org/3';
const FALLBACK_BEARER =
  'eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiI4ZWNkNDE1YWJhY2VmMzYxM2I5NDc1MWQ5OWRhODU2YSIsIm5iZiI6MTc3MTgwMDUzOS45ODU5OTk4LCJzdWIiOiI2OTliODdkYmYwMTE1NmYxNDljNWE1MTgiLCJzY29wZXMiOlsiYXBpX3JlYWQiXSwidmVyc2lvbiI6MX0.oXCB5rLBXE6TwtgHGup4lEEX-dI0uTXGUVP8PQesics';

function formatHeroRuntime(minutes, mediaType) {
  if (!minutes || minutes <= 0) return null;
  if (mediaType === 'tv') return `${minutes}m / ep`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (!hrs) return `${mins}m`;
  return mins ? `${hrs}h ${mins}m` : `${hrs}h`;
}

async function fetchVideosForHero(mediaType, tmdbId) {
  if (!tmdbId) return [];
  const type = mediaType === 'tv' ? 'tv' : 'movie';
  const envKey =
    (typeof process !== 'undefined' &&
      process.env &&
      (process.env.EXPO_PUBLIC_TMDB_API_KEY || process.env.TMDB_API_KEY)) ||
    '';
  const trimmed = String(envKey).trim();
  const useApiKey = Boolean(trimmed && !trimmed.startsWith('eyJ'));
  const headers = useApiKey
    ? { Accept: 'application/json' }
    : { Accept: 'application/json', Authorization: `Bearer ${trimmed || FALLBACK_BEARER}` };
  const qs = useApiKey ? `?api_key=${encodeURIComponent(trimmed)}` : '';

  try {
    const res = await fetch(`${TMDB_BASE}/${type}/${tmdbId}/videos${qs}`, { headers });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    return Array.isArray(data?.results) ? data.results : [];
  } catch {
    return [];
  }
}

/**
 * Full-bleed Apple TV+ Cinematic Hero Billboard (~338dp).
 * Displays high-res w1280 backdrop + official English PNG title logo over
 * seamless 5-stop #040301 cinema scrims, minimal 1-line metadata, concise
 * 2-line overview, and 4 crisp remote actions (Play, Trailer, Watchlist, Details).
 */
export function TvHeroBillboard({
  items = [],
  savedKeys,
  onSelectItem,
  onPlayNow,
  onToggleWatchlist,
  onHeroFocus,
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [enrichedMap, setEnrichedMap] = useState({});
  const [trailerState, setTrailerState] = useState({
    visible: false,
    loading: false,
    url: null,
    candidates: [],
    type: 'Trailer',
  });

  useEffect(() => {
    if (!items || items.length <= 1 || trailerState.visible) return undefined;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % items.length);
    }, 12000);
    return () => clearInterval(timer);
  }, [items, trailerState.visible]);

  // Enrich active and next spotlight items with synopsis, runtime, and rating
  useEffect(() => {
    if (!items || items.length === 0) return undefined;
    let cancelled = false;
    const indicesToFetch = [
      activeIndex % items.length,
      (activeIndex + 1) % items.length,
    ];

    indicesToFetch.forEach((idx) => {
      const candidate = items[idx];
      if (!candidate?.tmdbId) return;
      const mType = candidate.mediaType || 'movie';
      const cacheKey = `${mType}:${candidate.tmdbId}`;
      if (enrichedMap[cacheKey]) return;

      fetchHeroSpotlightDetail(mType, candidate.tmdbId)
        .then((detail) => {
          if (cancelled || !detail) return;
          setEnrichedMap((prev) => (prev[cacheKey] ? prev : { ...prev, [cacheKey]: detail }));
        })
        .catch(() => {});
    });

    return () => {
      cancelled = true;
    };
  }, [activeIndex, items, enrichedMap]);

  const safeIndex = items && items.length > 0 ? activeIndex % items.length : 0;
  const rawItem = items && items.length > 0 ? items[safeIndex] : null;
  const art = useTvLandscapeArt(rawItem);

  const mType = rawItem?.mediaType || 'movie';
  const cacheKey = rawItem?.tmdbId ? `${mType}:${rawItem.tmdbId}` : null;
  const enriched = cacheKey ? enrichedMap[cacheKey] || null : null;
  const item = useMemo(
    () => (rawItem ? (enriched ? { ...rawItem, ...enriched } : rawItem) : null),
    [rawItem, enriched],
  );

  const handleOpenTrailer = useCallback(async () => {
    if (!item) return;
    if (item.trailer && item.trailer !== 'N/A') {
      setTrailerState({
        visible: true,
        loading: false,
        url: item.trailer,
        candidates: item.trailerCandidates || [{ url: item.trailer, type: 'Trailer' }],
        type: item.trailerType || 'Trailer',
      });
      return;
    }

    setTrailerState((prev) => ({ ...prev, loading: true }));
    const videos = await fetchVideosForHero(mType, item.tmdbId);
    const ranked = rankTrailerCandidates(videos);
    const best = ranked[0] || pickBestTrailer(videos);
    if (best?.url) {
      setTrailerState({
        visible: true,
        loading: false,
        url: best.url,
        candidates: ranked.length > 0 ? ranked : [best],
        type: best.type || 'Trailer',
      });
    } else {
      setTrailerState((prev) => ({ ...prev, loading: false }));
      toastiva.info('No trailer available for this title.');
    }
  }, [item, mType]);

  if (!item) return null;

  const backdropUri =
    normalizeTvBackdropUrl(art.backdropUrl, 'w1280') ||
    normalizeTvBackdropUrl(item.heroBackdropUrl || item.backdropUrl, 'w1280') ||
    item.posterUrl ||
    item.Poster ||
    null;

  const titleLogoUrl = art.titleLogoUrl || item.titleLogo?.url || null;
  const titleLogoAr = art.titleLogoAspectRatio || item.titleLogo?.aspectRatio || null;

  const ratingVal = resolveRatingValue(item);
  const ratingText =
    ratingVal > 0
      ? ratingVal.toFixed(1)
      : item.rating && item.rating !== 'N/A'
        ? String(item.rating).split('/')[0]
        : null;
  const yearText = item.year || item.releaseYear || '';
  const runtimeText = formatHeroRuntime(item.runtimeMinutes || item.runtime, mType);

  const metaParts = [
    yearText,
    runtimeText,
    ratingText ? `IMDb ${ratingText}` : null,
  ].filter(Boolean);

  const synopsisText =
    (item.synopsis && item.synopsis !== 'No synopsis available.' ? item.synopsis : null) ||
    item.overview ||
    item.plot ||
    null;

  const key = watchlistEntryKey(item);
  const isSaved = Boolean(
    savedKeys &&
      key &&
      (typeof savedKeys.has === 'function'
        ? savedKeys.has(key)
        : Array.isArray(savedKeys) && savedKeys.includes(key)),
  );

  return (
    <View style={styles.heroWrap}>
      {/* Full-bleed 16:9 w1280 Cinema Backdrop */}
      {backdropUri ? (
        <ExpoImage
          source={{ uri: backdropUri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition="top center"
          cachePolicy="memory-disk"
          recyclingKey={backdropUri}
          transition={350}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: TV_COLORS.surface }]} />
      )}

      {/* Seamless Left Cinema Scrim */}
      <LinearGradient
        pointerEvents="none"
        colors={[
          '#040301',
          'rgba(4, 3, 1, 0.90)',
          'rgba(4, 3, 1, 0.56)',
          'rgba(4, 3, 1, 0.16)',
          'transparent',
        ]}
        locations={[0, 0.24, 0.48, 0.72, 1]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Seamless Bottom & Top Canvas Melt */}
      <LinearGradient
        pointerEvents="none"
        colors={[
          'rgba(4, 3, 1, 0.42)',
          'transparent',
          'rgba(4, 3, 1, 0.34)',
          'rgba(4, 3, 1, 0.86)',
          '#040301',
        ]}
        locations={[0, 0.22, 0.58, 0.86, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* Foreground Editorial Column */}
      <View style={styles.foreground}>
        <View style={styles.editorialCol}>
          {titleLogoUrl ? (
            <ExpoImage
              source={{ uri: titleLogoUrl }}
              style={[
                styles.logoImage,
                titleLogoAr
                  ? { width: Math.min(360, Math.round(68 * titleLogoAr)) }
                  : null,
              ]}
              contentFit="contain"
              contentPosition="left bottom"
              cachePolicy="memory-disk"
              recyclingKey={titleLogoUrl}
              transition={200}
            />
          ) : (
            <Text numberOfLines={2} style={styles.heroTitle}>
              {item.title || item.name}
            </Text>
          )}

          {metaParts.length > 0 ? (
            <Text numberOfLines={1} style={styles.metaLine}>
              {metaParts.join('  ·  ')}
            </Text>
          ) : null}

          {synopsisText ? (
            <Text numberOfLines={2} style={styles.synopsis}>
              {synopsisText}
            </Text>
          ) : null}

          {/* 4 Crisp Apple TV+ Actions */}
          <View style={styles.ctaRow}>
            <TvFocusable
              appearance="pill"
              hasTVPreferredFocus={true}
              onFocus={onHeroFocus}
              onPress={() => (onPlayNow ? onPlayNow(item) : onSelectItem?.(item))}
              scaleOnFocus={TV_FOCUS.scaleSmall}
              borderRadius={999}
              focusBackgroundColor={TV_COLORS.goldLight}
              focusGlow={TV_FOCUS.goldGlow}
              style={styles.playBtnWrap}
              accessibilityLabel={`Play ${item.title || item.name}`}
            >
              <LinearGradient
                colors={TV_GRADIENTS.selection}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.playBtnGradient}
              >
                <Text style={styles.playBtnLabel}>Play</Text>
              </LinearGradient>
            </TvFocusable>

            <TvFocusable
              appearance="pill"
              onFocus={onHeroFocus}
              onPress={handleOpenTrailer}
              scaleOnFocus={TV_FOCUS.scaleSmall}
              borderRadius={999}
              style={styles.secondaryPill}
              accessibilityLabel={`Watch trailer for ${item.title || item.name}`}
            >
              {({ focused }) =>
                trailerState.loading ? (
                  <ActivityIndicator size="small" color={TV_COLORS.gold} />
                ) : (
                  <Text style={[styles.secondaryLabel, focused && styles.secondaryLabelFocused]}>
                    Trailer
                  </Text>
                )
              }
            </TvFocusable>

            {onToggleWatchlist ? (
              <TvFocusable
                appearance="pill"
                onFocus={onHeroFocus}
                onPress={() => onToggleWatchlist(item)}
                scaleOnFocus={TV_FOCUS.scaleSmall}
                borderRadius={999}
                style={styles.secondaryPill}
                accessibilityLabel={
                  isSaved
                    ? `Remove ${item.title || item.name} from Watchlist`
                    : `Add ${item.title || item.name} to Watchlist`
                }
              >
                {({ focused }) => (
                  <Text
                    style={[
                      styles.secondaryLabel,
                      isSaved && { color: TV_COLORS.gold },
                      focused && styles.secondaryLabelFocused,
                    ]}
                  >
                    {isSaved ? 'Saved' : '+ Watchlist'}
                  </Text>
                )}
              </TvFocusable>
            ) : null}

            <TvFocusable
              appearance="pill"
              onFocus={onHeroFocus}
              onPress={() => onSelectItem?.(item)}
              scaleOnFocus={TV_FOCUS.scaleSmall}
              borderRadius={999}
              style={styles.secondaryPill}
              accessibilityLabel={`Details for ${item.title || item.name}`}
            >
              {({ focused }) => (
                <Text style={[styles.secondaryLabel, focused && styles.secondaryLabelFocused]}>
                  Details
                </Text>
              )}
            </TvFocusable>
          </View>
        </View>
      </View>

      <TrailerModal
        visible={trailerState.visible}
        trailerUrl={trailerState.url}
        candidates={trailerState.candidates}
        trailerType={trailerState.type}
        posterUrl={backdropUri}
        title={item.title || item.name}
        onClose={() => setTrailerState((prev) => ({ ...prev, visible: false }))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  heroWrap: {
    height: 338,
    justifyContent: 'flex-end',
    marginBottom: 18,
    overflow: 'hidden',
    position: 'relative',
    width: '100%',
  },
  foreground: {
    paddingBottom: 22,
    paddingHorizontal: TV_SPACE.overscanX,
    zIndex: 5,
  },
  editorialCol: {
    maxWidth: '58%',
  },
  logoImage: {
    height: 68,
    marginBottom: 10,
    width: 280,
  },
  heroTitle: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.display,
    fontSize: TV_TYPE.hero,
    fontWeight: '800',
    letterSpacing: -0.6,
    lineHeight: 40,
    marginBottom: 8,
  },
  metaLine: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.meta,
    fontWeight: '600',
    marginBottom: 8,
  },
  synopsis: {
    color: '#D4CEC4',
    fontFamily: fonts.body,
    fontSize: TV_TYPE.body,
    lineHeight: 22,
    marginBottom: 18,
  },
  ctaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'nowrap',
    gap: 14,
  },
  playBtnWrap: {
    overflow: 'hidden',
  },
  playBtnGradient: {
    alignItems: 'center',
    borderRadius: 999,
    justifyContent: 'center',
    minHeight: TV_SPACE.targetMin,
    minWidth: 112,
    paddingHorizontal: 26,
    paddingVertical: 11,
  },
  playBtnLabel: {
    color: TV_COLORS.goldInk,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.button,
    fontWeight: '800',
  },
  secondaryPill: {
    alignItems: 'center',
    backgroundColor: 'rgba(245, 238, 225, 0.10)',
    justifyContent: 'center',
    minHeight: TV_SPACE.targetMin,
    paddingHorizontal: 20,
    paddingVertical: 11,
  },
  secondaryLabel: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.button,
    fontWeight: '700',
  },
  secondaryLabelFocused: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
});
