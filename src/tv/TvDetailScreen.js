import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Image as ExpoImage } from 'expo-image';
import { TvFocusable } from './TvFocusable';
import { TvContentRail } from './TvContentRail';
import { MediaArtwork } from '../components/MediaArtwork';
import { TrailerModal } from '../components/TrailerModal';
import { fonts } from '../theme/tokens';
import { TV_COLORS, TV_FOCUS, TV_GRADIENTS, TV_SPACE, TV_TYPE } from './tvTheme';
import { useTvLandscapeArt } from '../lib/tvLandscapeArt';
import {
  fetchSeasonEpisodes,
  fetchTitleCollection,
  fetchTitleRails,
} from '../lib/tmdb';
import {
  isDeadOrArchiveStream,
  searchEpisodeTorrents,
  searchMovieTorrents,
  searchSeasonPackTorrents,
} from '../lib/torrentSearchEngine';
import { launchStream } from '../lib/streamLauncher';
import { useDownloads } from '../lib/downloadManager';
import { watchlistEntryKey } from '../lib/watchlistModel';
import { trovaToast as toastiva } from '../lib/trovaToast';
import { pickBestTrailer } from '../lib/trailerPicker';
import { formatNextEpisodeLabel } from '../lib/tvmaze';
import { serviceLabelsForRow } from '../lib/providerAvailability';

const QUALITY_FILTERS = ['All', '4K', '1080p', '720p'];

function formatRuntime(minutes, mediaType) {
  if (!minutes || minutes <= 0) return null;
  if (mediaType === 'tv') return `${minutes}m / ep`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (!hrs) return `${mins}m`;
  return mins ? `${hrs}h ${mins}m` : `${hrs}h`;
}

function matchesQualityFilter(stream, quality) {
  if (!quality || quality === 'All') return true;
  const res = String(stream?.attributes?.resolution || '').toLowerCase();
  const name = String(stream?.name || '').toLowerCase();
  if (quality === '4K') {
    return res.includes('2160') || res.includes('4k') || name.includes('2160p') || name.includes('4k');
  }
  if (quality === '1080p') {
    return res.includes('1080') || name.includes('1080p');
  }
  if (quality === '720p') {
    return res.includes('720') || name.includes('720p');
  }
  return true;
}

function pickBestHealthyStream(list = []) {
  if (!Array.isArray(list) || list.length === 0) return null;
  const healthy = list.filter((s) => !isDeadOrArchiveStream(s));
  const pool = healthy.length > 0 ? healthy : list;
  // Prefer high-resolution (4K / 1080p) with strong seeder count
  const ranked = [...pool].sort((a, b) => {
    const score = (s) => {
      const res = String(s?.attributes?.resolution || '').toLowerCase();
      const resBonus = res.includes('2160') || res.includes('4k') ? 220 : res.includes('1080') ? 180 : 80;
      const seeds = Math.min(Number(s?.seeders) || 0, 500);
      return resBonus + seeds;
    };
    return score(b) - score(a);
  });
  return ranked[0] || pool[0] || null;
}

/**
 * S03 & S04: Apple TV+ 10-Foot Cinema Detail, Easy Trailer, Direct MPV Play,
 * Dedicated Source Picker Modal, Season/Episode Browser, and Landscape Recommendations.
 */
export function TvDetailScreen({
  detailEntry,
  savedKeys,
  onBack,
  onSelectItem,
  onSelectPerson,
  onToggleWatchlist,
  onRetry,
}) {
  const result = detailEntry?.result;
  const loading = Boolean(detailEntry?.loading || detailEntry?.status === 'loading');
  const error = Boolean(detailEntry?.error || detailEntry?.status === 'error');

  const [streams, setStreams] = useState([]);
  const [streamsLoading, setStreamsLoading] = useState(false);
  const [sourcesModalOpen, setSourcesModalOpen] = useState(false);
  const [qualityFilter, setQualityFilter] = useState('All');
  const [showDeadStreams, setShowDeadStreams] = useState(false);
  const [launchingKey, setLaunchingKey] = useState(null);
  const [playStatus, setPlayStatus] = useState(null);
  const [trailerOpen, setTrailerOpen] = useState(false);

  // TV Series Seasons & Episodes state
  const seasons = useMemo(() => {
    const raw = result?.seasons || [];
    return raw.filter((s) => s.seasonNumber > 0 || raw.length === 1);
  }, [result?.seasons]);

  const [selectedSeasonNum, setSelectedSeasonNum] = useState(1);
  const [episodes, setEpisodes] = useState([]);
  const [episodesLoading, setEpisodesLoading] = useState(false);
  const [seasonPacks, setSeasonPacks] = useState([]);
  const [showDeadSeasonPacks, setShowDeadSeasonPacks] = useState(false);
  const [episodeSwarms, setEpisodeSwarms] = useState({});
  const [showDeadEpisodeSwarms, setShowDeadEpisodeSwarms] = useState({});
  const [loadingEpisodeNum, setLoadingEpisodeNum] = useState(null);
  const [expandedEpisodeNum, setExpandedEpisodeNum] = useState(null);

  // Franchise & Recommendations rails
  const [franchiseItems, setFranchiseItems] = useState([]);
  const [franchiseName, setFranchiseName] = useState(null);
  const [recommendedItems, setRecommendedItems] = useState([]);
  const [similarItems, setSimilarItems] = useState([]);

  const {
    startDownload,
    pauseDownload,
    resumeDownload,
    deleteDownload,
    playDownloaded,
    getForMedia,
    formatBytes,
    formatSpeed,
  } = useDownloads();

  const mediaType = result?.mediaType || (result?.Type === 'series' ? 'tv' : 'movie');
  const tmdbId = result?.tmdbId;
  const imdbId = result?.imdbID || result?.imdbId;
  const title = result?.Title || result?.title || 'Untitled';
  const originalTitle = result?.originalTitle || title;
  const year = result?.Year || result?.year || '';
  const fallbackBackdropUri =
    result?.heroBackdropUrl || result?.backdropUrl || result?.Poster || result?.posterUrl;
  const posterUri = result?.Poster || result?.posterUrl || result?.backdropUrl;

  const landscapeArtItem = useMemo(
    () =>
      tmdbId
        ? { tmdbId, mediaType, backdropUrl: fallbackBackdropUri, title }
        : null,
    [tmdbId, mediaType, fallbackBackdropUri, title],
  );
  const landscapeArt = useTvLandscapeArt(landscapeArtItem);
  const backdropUri = landscapeArt.backdropUrl || fallbackBackdropUri;
  const titleLogoUrl = result?.titleLogoUrl || landscapeArt.titleLogoUrl || null;
  const titleLogoAspectRatio = landscapeArt.titleLogoAspectRatio || 3.2;

  const existingDownload = getForMedia({ imdbId, tmdbId });

  useEffect(() => {
    if (seasons.length > 0) {
      setSelectedSeasonNum(seasons[0].seasonNumber);
    }
  }, [seasons]);

  // Fetch Movie peer swarms when viewing a movie
  useEffect(() => {
    let cancelled = false;
    if (mediaType === 'movie' && title && title !== 'Untitled') {
      setStreamsLoading(true);
      setShowDeadStreams(false);
      setQualityFilter('All');
      searchMovieTorrents({ title, originalTitle, year, imdbId })
        .then((res) => {
          if (!cancelled) {
            const list = res || [];
            setStreams(list);
            setStreamsLoading(false);
            const best = pickBestHealthyStream(list);
            if (best?.magnetUrl && best.seeders > 0) {
              fetch(
                `http://127.0.0.1:8899/preload?magnet=${encodeURIComponent(best.magnetUrl)}`,
              ).catch(() => {});
            }
          }
        })
        .catch(() => {
          if (!cancelled) setStreamsLoading(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [mediaType, title, originalTitle, year, imdbId]);

  // Fetch TV Season episodes + Season Pack torrents when viewing a series
  useEffect(() => {
    let cancelled = false;
    if (mediaType === 'tv' && tmdbId && selectedSeasonNum != null) {
      setEpisodesLoading(true);
      setShowDeadSeasonPacks(false);
      setShowDeadEpisodeSwarms({});
      setExpandedEpisodeNum(null);
      fetchSeasonEpisodes(tmdbId, selectedSeasonNum)
        .then((eps) => {
          if (!cancelled) {
            setEpisodes(eps || []);
            setEpisodesLoading(false);
          }
        })
        .catch(() => {
          if (!cancelled) setEpisodesLoading(false);
        });

      searchSeasonPackTorrents({
        seriesTitle: title,
        originalTitle,
        seasonNumber: selectedSeasonNum,
        imdbId,
      })
        .then((packs) => {
          if (!cancelled) setSeasonPacks(packs || []);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [mediaType, tmdbId, selectedSeasonNum, title, originalTitle, imdbId]);

  // Fetch recommendations, similar titles, and franchise collection
  useEffect(() => {
    let cancelled = false;
    if (!tmdbId || !mediaType || !result) return undefined;

    fetchTitleRails(result)
      .then((rails) => {
        if (cancelled) return;
        setRecommendedItems(rails?.similar || rails?.recommendations || []);
        setSimilarItems(rails?.fromPeople || []);
      })
      .catch(() => {});

    if (mediaType === 'movie' && (result?.collectionSeed?.id || result?.belongsToCollection?.id)) {
      fetchTitleCollection(result)
        .then((col) => {
          if (cancelled || !col) return;
          const collectionObj = col.collection || col;
          setFranchiseName(
            collectionObj?.name ||
              result?.collectionSeed?.name ||
              result?.belongsToCollection?.name ||
              'Film Collection',
          );
          setFranchiseItems(collectionObj?.parts || []);
        })
        .catch(() => {});
    } else {
      setFranchiseItems([]);
      setFranchiseName(null);
    }

    return () => {
      cancelled = true;
    };
  }, [tmdbId, mediaType, result]);

  const handleLaunchMovieStream = useCallback(
    async (streamItem, key = 'best') => {
      if (!streamItem?.magnetUrl || launchingKey) return;
      setLaunchingKey(key);
      setPlayStatus('Fetching English subtitles…');
      try {
        const subTimer = setTimeout(() => {
          setPlayStatus('Opening in MPV…');
        }, 1200);
        try {
          await launchStream({
            magnetUrl: streamItem.magnetUrl,
            title: streamItem.name,
            mediaTitle: title,
            originalTitle,
            year,
            tmdbId,
            fileIdx: streamItem.fileIdx,
            imdbId,
          });
        } finally {
          clearTimeout(subTimer);
        }
      } finally {
        setLaunchingKey(null);
        setPlayStatus(null);
      }
    },
    [launchingKey, title, originalTitle, year, tmdbId, imdbId],
  );

  const handlePrimaryMoviePlay = useCallback(async () => {
    if (existingDownload?.state === 'completed') {
      playDownloaded(existingDownload);
      return;
    }
    const best = pickBestHealthyStream(streams);
    if (best) {
      await handleLaunchMovieStream(best, 'best');
      return;
    }
    if (streamsLoading) {
      setPlayStatus('Finding best source…');
      return;
    }
    setPlayStatus('Finding best source…');
    try {
      const found = await searchMovieTorrents({ title, originalTitle, year, imdbId });
      setStreams(found || []);
      const picked = pickBestHealthyStream(found || []);
      if (picked) {
        await handleLaunchMovieStream(picked, 'best');
      } else {
        setPlayStatus(null);
        toastiva.info('No playable sources found yet.');
      }
    } catch {
      setPlayStatus(null);
      toastiva.info('Unable to search sources right now.');
    }
  }, [
    existingDownload,
    playDownloaded,
    streams,
    streamsLoading,
    handleLaunchMovieStream,
    title,
    originalTitle,
    year,
    imdbId,
  ]);

  const handlePlayEpisode = useCallback(
    async (ep) => {
      const epNum = ep.episodeNumber;
      const epTitle = `${title} S${String(selectedSeasonNum).padStart(2, '0')}E${String(epNum).padStart(2, '0')}`;
      const existing = episodeSwarms[epNum];
      if (existing && existing.length > 0) {
        const best = pickBestHealthyStream(existing);
        setPlayStatus('Fetching English subtitles & opening in MPV…');
        try {
          await launchStream({
            magnetUrl: best.magnetUrl,
            title: best.name,
            mediaTitle: epTitle,
            originalTitle,
            year,
            tmdbId,
            fileIdx: best.fileIdx,
            imdbId,
            season: selectedSeasonNum,
            episode: epNum,
          });
        } finally {
          setPlayStatus(null);
        }
        return;
      }

      setLoadingEpisodeNum(epNum);
      setPlayStatus('Finding best source…');
      try {
        const found = await searchEpisodeTorrents({
          seriesTitle: title,
          originalTitle,
          seasonNumber: selectedSeasonNum,
          episodeNumber: epNum,
          imdbId,
        });
        setEpisodeSwarms((prev) => ({ ...prev, [epNum]: found || [] }));
        if (found && found.length > 0) {
          const best = pickBestHealthyStream(found);
          setPlayStatus('Fetching English subtitles & opening in MPV…');
          await launchStream({
            magnetUrl: best.magnetUrl,
            title: best.name,
            mediaTitle: epTitle,
            originalTitle,
            year,
            tmdbId,
            fileIdx: best.fileIdx,
            imdbId,
            season: selectedSeasonNum,
            episode: epNum,
          });
        } else {
          toastiva.info('No peer swarms found for this episode yet.');
        }
      } finally {
        setLoadingEpisodeNum(null);
        setPlayStatus(null);
      }
    },
    [episodeSwarms, title, selectedSeasonNum, originalTitle, year, tmdbId, imdbId],
  );

  const handleBrowseEpisodeSources = useCallback(
    async (ep) => {
      const epNum = ep.episodeNumber;
      if (expandedEpisodeNum === epNum) {
        setExpandedEpisodeNum(null);
        return;
      }
      setExpandedEpisodeNum(epNum);
      if (!episodeSwarms[epNum]) {
        setLoadingEpisodeNum(epNum);
        try {
          const found = await searchEpisodeTorrents({
            seriesTitle: title,
            originalTitle,
            seasonNumber: selectedSeasonNum,
            episodeNumber: epNum,
            imdbId,
          });
          setEpisodeSwarms((prev) => ({ ...prev, [epNum]: found || [] }));
        } finally {
          setLoadingEpisodeNum(null);
        }
      }
    },
    [expandedEpisodeNum, episodeSwarms, title, originalTitle, selectedSeasonNum, imdbId],
  );

  if (loading && !result) {
    return (
      <View style={styles.centerStage}>
        <ActivityIndicator size="large" color={TV_COLORS.gold} />
        <Text style={styles.loadingText}>Loading cinema dossier…</Text>
        <TvFocusable
          hasTVPreferredFocus={true}
          onPress={onBack}
          borderRadius={999}
          style={[styles.secondaryActionPill, { marginTop: 18 }]}
          accessibilityLabel="Back"
        >
          <Text style={styles.secondaryActionText}>Back</Text>
        </TvFocusable>
      </View>
    );
  }

  if (error && !result) {
    return (
      <View style={styles.centerStage}>
        <Text style={styles.loadingText}>Unable to load title details.</Text>
        <View style={{ flexDirection: 'row', gap: 14, marginTop: 18 }}>
          {onRetry ? (
            <TvFocusable
              hasTVPreferredFocus={true}
              onPress={onRetry}
              borderRadius={999}
              style={styles.primaryActionWrap}
            >
              <LinearGradient
                colors={TV_GRADIENTS.selection}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.primaryActionGradient}
              >
                <Text style={styles.primaryActionText}>Retry</Text>
              </LinearGradient>
            </TvFocusable>
          ) : null}
          <TvFocusable onPress={onBack} borderRadius={999} style={styles.secondaryActionPill}>
            <Text style={styles.secondaryActionText}>Back</Text>
          </TvFocusable>
        </View>
      </View>
    );
  }

  if (!result) return null;

  const healthyStreams = streams.filter((s) => !isDeadOrArchiveStream(s));
  const hiddenDeadStreamsCount = streams.length - healthyStreams.length;
  const baseModalStreams =
    showDeadStreams || !healthyStreams.length ? streams : healthyStreams;
  const modalFilteredStreams = baseModalStreams.filter((s) =>
    matchesQualityFilter(s, qualityFilter),
  );
  const topStream = pickBestHealthyStream(streams);

  const healthySeasonPacks = seasonPacks.filter((p) => !isDeadOrArchiveStream(p));
  const hiddenDeadPacksCount = seasonPacks.length - healthySeasonPacks.length;
  const baseModalPacks =
    showDeadSeasonPacks || !healthySeasonPacks.length ? seasonPacks : healthySeasonPacks;
  const modalFilteredPacks = baseModalPacks.filter((p) =>
    matchesQualityFilter(p, qualityFilter),
  );

  const trailerCandidates =
    Array.isArray(result.trailerCandidates) && result.trailerCandidates.length > 0
      ? result.trailerCandidates
      : (() => {
          const picked = pickBestTrailer(result.trailers || result.videos || []);
          return picked ? [picked] : [];
        })();
  const bestTrailerUrl =
    result.trailer && result.trailer !== 'N/A'
      ? result.trailer
      : trailerCandidates[0]?.url || null;
  const bestTrailer = bestTrailerUrl
    ? { url: bestTrailerUrl, type: result.trailerType || trailerCandidates[0]?.type || 'Trailer' }
    : null;

  const wlKey = watchlistEntryKey({ tmdbId, mediaType, title, year });
  const isSaved = Boolean(
    savedKeys &&
      wlKey &&
      (typeof savedKeys.has === 'function'
        ? savedKeys.has(wlKey)
        : Array.isArray(savedKeys) && savedKeys.includes(wlKey)),
  );

  const omdb = result.omdbRatings || {};
  const rawImdb = omdb.imdbRating || result.imdbRating;
  const imdbScore = rawImdb && rawImdb !== 'N/A' ? String(rawImdb).split('/')[0] : null;
  const rawRt = omdb.rottenTomatoes || result.rottenTomatoes;
  const rtScore = rawRt && rawRt !== 'N/A' ? rawRt : null;
  const rawTmdb = result.rating || result.tmdbRating;
  const tmdbScore =
    rawTmdb && rawTmdb !== 'N/A'
      ? String(rawTmdb).split('/')[0]
      : result.ratingValue > 0
        ? result.ratingValue.toFixed(1)
        : null;

  const runtimeLabel = formatRuntime(result.runtimeMinutes, mediaType);
  const nextEpLabel = formatNextEpisodeLabel(result.nextEpisode);
  const languageLabel =
    result.Language && result.Language !== 'N/A'
      ? String(result.Language).split(',')[0].trim()
      : result.originalLanguage
        ? String(result.originalLanguage).toUpperCase()
        : null;
  const genresLabel = Array.isArray(result.genres)
    ? result.genres.slice(0, 3).join(', ')
    : result.genres && result.genres !== 'N/A'
      ? result.genres
      : result.Genre && result.Genre !== 'N/A'
        ? result.Genre
        : null;

  const metadataLine = [
    year || null,
    runtimeLabel || null,
    imdbScore ? `IMDb ${imdbScore}` : tmdbScore ? `★ ${tmdbScore}` : null,
    rtScore ? `RT ${rtScore}` : null,
    languageLabel || null,
    genresLabel || null,
    nextEpLabel || null,
  ]
    .filter(Boolean)
    .join('  ·  ');

  const synopsisText =
    (result.synopsis && result.synopsis !== 'No synopsis available.' ? result.synopsis : null) ||
    (result.Plot && result.Plot !== 'N/A' ? result.Plot : null) ||
    result.overview ||
    null;

  const castList = [
    ...(result.directorPersons || []),
    ...(result.createdByPersons || []),
    ...(result.castPersons || result.starringPersons || result.cast || []),
  ].slice(0, 18);

  const watchRows = Array.isArray(result.rows) ? result.rows : [];
  const sourceCount = mediaType === 'movie' ? streams.length : seasonPacks.length;
  const activeModalSources = mediaType === 'movie' ? modalFilteredStreams : modalFilteredPacks;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {/* Full-Bleed Cinematic Hero Stage */}
      <View style={styles.heroStage}>
        {backdropUri ? (
          <ExpoImage
            source={{ uri: backdropUri }}
            style={styles.backdropImg}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={250}
          />
        ) : null}

        <LinearGradient
          colors={TV_GRADIENTS.heroScrimLeft}
          locations={[0, 0.4, 0.72, 1]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          colors={TV_GRADIENTS.heroScrimBottom}
          locations={[0, 0.35, 0.8, 1]}
          style={StyleSheet.absoluteFill}
        />

        {/* Subtle Top Back Button */}
        <View style={styles.topBar}>
          <TvFocusable
            appearance="text"
            onPress={onBack}
            scaleOnFocus={TV_FOCUS.scaleSmall}
            borderRadius={999}
            style={styles.backBtn}
            accessibilityLabel="Back"
          >
            {({ focused }) => (
              <Text style={[styles.backBtnText, focused && styles.textFocused]}>← Back</Text>
            )}
          </TvFocusable>
        </View>

        {/* Hero Editorial Column */}
        <View style={styles.heroContent}>
          {titleLogoUrl ? (
            <ExpoImage
              source={{ uri: titleLogoUrl }}
              style={[
                styles.titleLogo,
                {
                  width: Math.min(380, Math.max(210, Math.round(78 * titleLogoAspectRatio))),
                },
              ]}
              contentFit="contain"
              contentPosition="left bottom"
              cachePolicy="memory-disk"
              transition={200}
            />
          ) : (
            <Text numberOfLines={2} style={styles.titleText}>
              {title}
            </Text>
          )}

          {metadataLine ? (
            <Text numberOfLines={2} style={styles.metaLine}>
              {metadataLine}
            </Text>
          ) : null}

          {synopsisText ? (
            <Text numberOfLines={3} style={styles.overviewText}>
              {synopsisText}
            </Text>
          ) : null}

          {/* 4 Crisp Primary Remote Actions */}
          <View style={styles.actionRow}>
            {/* 1. Play (Gold Gradient Primary CTA -> Direct MPV) */}
            <TvFocusable
              appearance="pill"
              hasTVPreferredFocus={true}
              onPress={() => {
                if (mediaType === 'movie') {
                  handlePrimaryMoviePlay();
                } else if (episodes.length > 0) {
                  handlePlayEpisode(episodes[0]);
                }
              }}
              scaleOnFocus={TV_FOCUS.scaleSmall}
              borderRadius={999}
              focusBorderColor={TV_FOCUS.goldRingColor}
              focusGlow={TV_FOCUS.goldGlow}
              style={styles.primaryActionWrap}
              accessibilityLabel={
                mediaType === 'movie'
                  ? 'Play in MPV'
                  : `Play Season ${selectedSeasonNum} Episode 1 in MPV`
              }
            >
              <LinearGradient
                colors={TV_GRADIENTS.selection}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.primaryActionGradient}
              >
                <Text style={styles.primaryActionText}>
                  {existingDownload?.state === 'completed'
                    ? 'Play Offline'
                    : mediaType === 'movie'
                      ? topStream?.attributes?.resolution
                        ? `Play · ${topStream.attributes.resolution}`
                        : 'Play'
                      : `Play S${String(selectedSeasonNum).padStart(2, '0')}E01`}
                </Text>
              </LinearGradient>
            </TvFocusable>

            {/* 2. Sources (Dedicated Source Picker Modal) */}
            <TvFocusable
              appearance="pill"
              onPress={() => setSourcesModalOpen(true)}
              scaleOnFocus={TV_FOCUS.scaleSmall}
              borderRadius={999}
              style={styles.secondaryActionPill}
              accessibilityLabel="Open source picker"
            >
              {({ focused }) => (
                <Text style={[styles.secondaryActionText, focused && styles.textFocused]}>
                  {streamsLoading && sourceCount === 0
                    ? 'Sources…'
                    : sourceCount > 0
                      ? `Sources (${sourceCount})`
                      : 'Sources'}
                </Text>
              )}
            </TvFocusable>

            {/* 3. Trailer */}
            <TvFocusable
              appearance="pill"
              disabled={!bestTrailer}
              onPress={() => {
                if (bestTrailer) setTrailerOpen(true);
              }}
              scaleOnFocus={TV_FOCUS.scaleSmall}
              borderRadius={999}
              style={[styles.secondaryActionPill, !bestTrailer && styles.actionDisabled]}
              accessibilityLabel="Watch trailer"
            >
              {({ focused }) => (
                <Text style={[styles.secondaryActionText, focused && styles.textFocused]}>
                  Trailer
                </Text>
              )}
            </TvFocusable>

            {/* 4. + Watchlist / In Watchlist */}
            <TvFocusable
              appearance="pill"
              onPress={() =>
                onToggleWatchlist?.({
                  tmdbId,
                  imdbId,
                  mediaType,
                  title,
                  year,
                  posterUrl: posterUri,
                  backdropUrl: backdropUri,
                  rating: imdbScore || tmdbScore,
                })
              }
              scaleOnFocus={TV_FOCUS.scaleSmall}
              borderRadius={999}
              style={[styles.secondaryActionPill, isSaved && styles.watchlistSavedPill]}
              accessibilityLabel={isSaved ? 'Remove from Watchlist' : 'Add to Watchlist'}
            >
              {({ focused }) => (
                <Text
                  style={[
                    styles.secondaryActionText,
                    isSaved && styles.watchlistSavedText,
                    focused && styles.textFocused,
                  ]}
                >
                  {isSaved ? 'In Watchlist' : '+ Watchlist'}
                </Text>
              )}
            </TvFocusable>
          </View>

          {playStatus ? (
            <View style={styles.statusRow}>
              <ActivityIndicator size="small" color={TV_COLORS.gold} />
              <Text style={styles.statusText}>{playStatus}</Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* Active Offline Download Banner */}
      {existingDownload ? (
        <View style={styles.downloadBanner}>
          <View style={{ flex: 1 }}>
            <Text style={styles.downloadTitle}>
              Offline Download: {existingDownload.state.toUpperCase()} ·{' '}
              {Math.round((existingDownload.progress || 0) * 100)}% (
              {formatBytes(existingDownload.downloadedBytes || 0)} /{' '}
              {formatBytes(existingDownload.totalBytes || 0)})
            </Text>
            {existingDownload.state === 'downloading' ? (
              <Text style={styles.downloadSub}>
                Speed: {formatSpeed(existingDownload.speed || 0)}
              </Text>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <TvFocusable
              appearance="text"
              onPress={() => playDownloaded(existingDownload)}
              borderRadius={6}
              style={styles.smallGoldBtn}
            >
              {({ focused }) => (
                <Text style={[styles.smallGoldBtnText, focused && styles.textFocused]}>
                  Play File
                </Text>
              )}
            </TvFocusable>
            {existingDownload.state === 'downloading' ? (
              <TvFocusable
                appearance="text"
                onPress={() => pauseDownload(existingDownload.id)}
                borderRadius={6}
                style={styles.smallOutlineBtn}
              >
                {({ focused }) => (
                  <Text style={[styles.smallOutlineBtnText, focused && styles.textFocused]}>
                    Pause
                  </Text>
                )}
              </TvFocusable>
            ) : existingDownload.state === 'paused' ? (
              <TvFocusable
                appearance="text"
                onPress={() => resumeDownload(existingDownload.id)}
                borderRadius={6}
                style={styles.smallOutlineBtn}
              >
                {({ focused }) => (
                  <Text style={[styles.smallOutlineBtnText, focused && styles.textFocused]}>
                    Resume
                  </Text>
                )}
              </TvFocusable>
            ) : null}
            <TvFocusable
              appearance="text"
              onPress={() => deleteDownload(existingDownload.id)}
              borderRadius={6}
              style={styles.smallOutlineBtn}
            >
              {({ focused }) => (
                <Text
                  style={[
                    styles.smallOutlineBtnText,
                    { color: '#FF6961' },
                    focused && styles.textFocused,
                  ]}
                >
                  Delete
                </Text>
              )}
            </TvFocusable>
          </View>
        </View>
      ) : null}

      {/* TV Series Seasons & Episodes */}
      {mediaType === 'tv' && seasons.length > 0 ? (
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>Episodes</Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.seasonTabsRow}
          >
            {seasons.map((s) => {
              const active = s.seasonNumber === selectedSeasonNum;
              return (
                <TvFocusable
                  key={s.seasonNumber}
                  appearance="text"
                  onPress={() => setSelectedSeasonNum(s.seasonNumber)}
                  scaleOnFocus={TV_FOCUS.scaleSmall}
                  borderRadius={6}
                  style={styles.seasonPill}
                >
                  {({ focused }) => (
                    <View style={{ alignItems: 'center' }}>
                      <Text
                        style={[
                          styles.seasonPillText,
                          active && styles.seasonPillTextActive,
                          focused && styles.textFocused,
                        ]}
                      >
                        {s.name || `Season ${s.seasonNumber}`}
                        {s.episodeCount ? ` (${s.episodeCount})` : ''}
                      </Text>
                      {active ? <View style={styles.activeUnderline} /> : null}
                    </View>
                  )}
                </TvFocusable>
              );
            })}
          </ScrollView>

          {episodesLoading ? (
            <View style={{ paddingVertical: 20, alignItems: 'center' }}>
              <ActivityIndicator size="small" color={TV_COLORS.gold} />
            </View>
          ) : (
            <View style={styles.episodesList}>
              {episodes.map((ep) => {
                const epSwarms = episodeSwarms[ep.episodeNumber] || [];
                const isEpLoading = loadingEpisodeNum === ep.episodeNumber;
                const isEpExpanded = expandedEpisodeNum === ep.episodeNumber;

                return (
                  <View key={ep.id || ep.episodeNumber} style={styles.episodeBlock}>
                    <View style={styles.episodeRow}>
                      <View style={styles.episodeStillWrap}>
                        <MediaArtwork
                          uri={ep.stillUrl || backdropUri}
                          title={ep.name}
                          variant="backdrop"
                          style={styles.episodeStill}
                        />
                      </View>

                      <View style={styles.episodeInfo}>
                        <Text numberOfLines={1} style={styles.episodeTitle}>
                          {ep.episodeNumber}. {ep.name || `Episode ${ep.episodeNumber}`}
                        </Text>
                        <Text style={styles.episodeMeta}>
                          {[
                            ep.airDate,
                            ep.runtimeMinutes || ep.runtime
                              ? `${ep.runtimeMinutes || ep.runtime}m`
                              : null,
                            ep.rating
                              ? `${ep.rating}`
                              : ep.voteAverage > 0
                                ? `★ ${ep.voteAverage.toFixed(1)}`
                                : null,
                          ]
                            .filter(Boolean)
                            .join('  ·  ')}
                        </Text>
                        {ep.overview ? (
                          <Text numberOfLines={2} style={styles.episodeOverview}>
                            {ep.overview}
                          </Text>
                        ) : null}
                      </View>

                      <View style={styles.episodeActions}>
                        <TvFocusable
                          appearance="text"
                          onPress={() => handlePlayEpisode(ep)}
                          scaleOnFocus={TV_FOCUS.scaleSmall}
                          borderRadius={6}
                          style={styles.smallGoldBtn}
                        >
                          {({ focused }) => (
                            <Text style={[styles.smallGoldBtnText, focused && styles.textFocused]}>
                              {isEpLoading ? 'Loading…' : 'Play'}
                            </Text>
                          )}
                        </TvFocusable>

                        <TvFocusable
                          appearance="text"
                          onPress={() => handleBrowseEpisodeSources(ep)}
                          scaleOnFocus={TV_FOCUS.scaleSmall}
                          borderRadius={6}
                          style={styles.smallOutlineBtn}
                        >
                          {({ focused }) => (
                            <Text
                              style={[styles.smallOutlineBtnText, focused && styles.textFocused]}
                            >
                              {isEpExpanded ? 'Hide' : 'Sources'}
                            </Text>
                          )}
                        </TvFocusable>
                      </View>
                    </View>

                    {isEpExpanded && epSwarms.length > 0
                      ? (() => {
                          const healthyEp = epSwarms.filter((s) => !isDeadOrArchiveStream(s));
                          const hiddenEpDead = epSwarms.length - healthyEp.length;
                          const showAllForEp = Boolean(showDeadEpisodeSwarms[ep.episodeNumber]);
                          const visibleEp =
                            showAllForEp || !healthyEp.length ? epSwarms : healthyEp;

                          return (
                            <View style={styles.epSourcesDrawer}>
                              {visibleEp.slice(0, 10).map((rel, rIdx) => (
                                <View key={`${rel.infoHash}-${rIdx}`} style={styles.epSourceItem}>
                                  <View style={{ flex: 1, paddingRight: 12 }}>
                                    <Text numberOfLines={1} style={styles.epSourceName}>
                                      {rel.name}
                                    </Text>
                                    <View style={styles.releaseMetaRow}>
                                      {rel.health?.badge ? (
                                        <Text
                                          style={[
                                            styles.healthBadgeText,
                                            { color: rel.health.color || TV_COLORS.gold },
                                          ]}
                                        >
                                          {rel.health.badge}
                                        </Text>
                                      ) : null}
                                      {rel.isSeasonPackFallback ? (
                                        <Text style={styles.seasonPackBadgeText}>SEASON PACK</Text>
                                      ) : null}
                                      <Text numberOfLines={1} style={styles.releaseMeta}>
                                        {[
                                          rel.attributes?.resolution || 'HD',
                                          rel.formattedSize || rel.sizeFormatted,
                                          `${rel.scrapeVerified ? '' : '~'}${rel.seeders} seeds`,
                                          rel.source,
                                        ]
                                          .filter(Boolean)
                                          .join('  ·  ')}
                                      </Text>
                                    </View>
                                  </View>
                                  <View style={{ flexDirection: 'row', gap: 10 }}>
                                    <TvFocusable
                                      appearance="text"
                                      onPress={() =>
                                        launchStream({
                                          magnetUrl: rel.magnetUrl,
                                          title: rel.name,
                                          mediaTitle: `${title} S${String(selectedSeasonNum).padStart(2, '0')}E${String(ep.episodeNumber).padStart(2, '0')}`,
                                          originalTitle,
                                          year,
                                          tmdbId,
                                          fileIdx: rel.fileIdx,
                                          imdbId,
                                          season: selectedSeasonNum,
                                          episode: ep.episodeNumber,
                                        })
                                      }
                                      borderRadius={6}
                                      style={styles.smallGoldBtn}
                                    >
                                      {({ focused }) => (
                                        <Text
                                          style={[
                                            styles.smallGoldBtnText,
                                            focused && styles.textFocused,
                                          ]}
                                        >
                                          Play MPV
                                        </Text>
                                      )}
                                    </TvFocusable>
                                    <TvFocusable
                                      appearance="text"
                                      onPress={() =>
                                        startDownload({
                                          magnet: rel.magnetUrl,
                                          infoHash: rel.infoHash,
                                          fileIdx: rel.fileIdx,
                                          title: `${title} S${String(selectedSeasonNum).padStart(2, '0')}E${String(ep.episodeNumber).padStart(2, '0')}`,
                                          releaseName: rel.name,
                                          mediaType: 'tv',
                                          tmdbId,
                                          imdbId,
                                          season: selectedSeasonNum,
                                          episode: ep.episodeNumber,
                                          year,
                                          posterUrl: posterUri,
                                        })
                                      }
                                      borderRadius={6}
                                      style={styles.smallOutlineBtn}
                                    >
                                      {({ focused }) => (
                                        <Text
                                          style={[
                                            styles.smallOutlineBtnText,
                                            focused && styles.textFocused,
                                          ]}
                                        >
                                          Download
                                        </Text>
                                      )}
                                    </TvFocusable>
                                  </View>
                                </View>
                              ))}
                              {hiddenEpDead > 0 && healthyEp.length > 0 ? (
                                <View style={styles.toggleDeadRow}>
                                  <TvFocusable
                                    appearance="text"
                                    onPress={() =>
                                      setShowDeadEpisodeSwarms((prev) => ({
                                        ...prev,
                                        [ep.episodeNumber]: !prev[ep.episodeNumber],
                                      }))
                                    }
                                    scaleOnFocus={1.03}
                                    borderRadius={6}
                                    style={styles.smallOutlineBtn}
                                  >
                                    {({ focused }) => (
                                      <Text
                                        style={[
                                          styles.smallOutlineBtnText,
                                          focused && styles.textFocused,
                                        ]}
                                      >
                                        {showAllForEp
                                          ? 'Hide dead / archive swarms'
                                          : `Show ${hiddenEpDead} dead / archive swarm${hiddenEpDead === 1 ? '' : 's'}`}
                                      </Text>
                                    )}
                                  </TvFocusable>
                                </View>
                              ) : null}
                            </View>
                          );
                        })()
                      : null}
                  </View>
                );
              })}
            </View>
          )}
        </View>
      ) : null}

      {/* Where to Watch Availability */}
      {watchRows.length > 0 ? (
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>Where to Watch</Text>
          <View style={styles.providerPillsRow}>
            {watchRows.slice(0, 12).map((row) => {
              const services = serviceLabelsForRow(row);
              const servicesLabel = services.length > 0 ? services.join(', ') : 'Streaming';
              return (
                <View key={row.code} style={styles.providerPill}>
                  <Text style={styles.providerCountryText}>
                    {row.country}{' '}
                    <Text style={styles.providerServicesText}>· {servicesLabel}</Text>
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Cast Row */}
      {castList.length > 0 ? (
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>Cast</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.castRow}
          >
            {castList.map((person, idx) => (
              <TvFocusable
                key={`${person.id || person.name}-${idx}`}
                appearance="text"
                onPress={() => onSelectPerson?.(person)}
                scaleOnFocus={TV_FOCUS.scaleSmall}
                borderRadius={12}
                style={styles.castCard}
              >
                <View style={styles.castCardInner}>
                  <MediaArtwork
                    uri={person.profileUrl || person.profile_path}
                    title={person.name}
                    variant="person"
                    style={styles.castAvatar}
                  />
                  <Text numberOfLines={1} style={styles.castName}>
                    {person.name}
                  </Text>
                  <Text numberOfLines={1} style={styles.castRole}>
                    {person.character || person.job || 'Cast'}
                  </Text>
                </View>
              </TvFocusable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Franchise Rail */}
      {franchiseItems.length > 1 ? (
        <TvContentRail
          title={franchiseName || 'Film Collection'}
          data={franchiseItems}
          variant="landscape"
          savedKeys={savedKeys}
          onSelectItem={onSelectItem}
          onToggleWatchlist={onToggleWatchlist}
        />
      ) : null}

      {/* Similar & Recommended Landscape Rails */}
      {recommendedItems.length > 0 ? (
        <TvContentRail
          title="Recommended Next"
          data={recommendedItems.slice(0, 20)}
          variant="landscape"
          savedKeys={savedKeys}
          onSelectItem={onSelectItem}
          onToggleWatchlist={onToggleWatchlist}
        />
      ) : null}

      {similarItems.length > 0 ? (
        <TvContentRail
          title="More Like This"
          data={similarItems.slice(0, 20)}
          variant="landscape"
          savedKeys={savedKeys}
          onSelectItem={onSelectItem}
          onToggleWatchlist={onToggleWatchlist}
        />
      ) : null}

      {/* Dedicated Source Picker Modal */}
      <Modal
        visible={sourcesModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSourcesModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalPanel}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={styles.modalTitle}>
                  {mediaType === 'movie'
                    ? `Sources · ${title}`
                    : `Season ${selectedSeasonNum} Packs · ${title}`}
                </Text>
                <Text style={styles.modalSubtitle}>
                  Select any source to launch directly in MPV with English subtitles
                </Text>
              </View>

              <TvFocusable
                appearance="pill"
                onPress={() => setSourcesModalOpen(false)}
                scaleOnFocus={TV_FOCUS.scaleSmall}
                borderRadius={999}
                style={styles.modalCloseBtn}
                accessibilityLabel="Close sources"
              >
                {({ focused }) => (
                  <Text style={[styles.secondaryActionText, focused && styles.textFocused]}>
                    Close
                  </Text>
                )}
              </TvFocusable>
            </View>

            {/* Quality Filter Pills */}
            <View style={styles.qualityRow}>
              {QUALITY_FILTERS.map((q, idx) => {
                const active = qualityFilter === q;
                return (
                  <TvFocusable
                    key={q}
                    appearance="pill"
                    hasTVPreferredFocus={idx === 0}
                    onPress={() => setQualityFilter(q)}
                    scaleOnFocus={TV_FOCUS.scaleSmall}
                    borderRadius={999}
                    style={[styles.qualityPill, active && styles.qualityPillActive]}
                  >
                    {({ focused }) => (
                      <Text
                        style={[
                          styles.qualityPillText,
                          active && styles.qualityPillTextActive,
                          focused && styles.textFocused,
                        ]}
                      >
                        {q}
                      </Text>
                    )}
                  </TvFocusable>
                );
              })}
            </View>

            {/* Sources List */}
            {streamsLoading && activeModalSources.length === 0 ? (
              <View style={styles.modalEmpty}>
                <ActivityIndicator size="large" color={TV_COLORS.gold} />
                <Text style={styles.loadingText}>Searching peer swarms…</Text>
              </View>
            ) : activeModalSources.length === 0 ? (
              <View style={styles.modalEmpty}>
                <Text style={styles.loadingText}>
                  No {qualityFilter === 'All' ? '' : `${qualityFilter} `}sources found.
                </Text>
              </View>
            ) : (
              <FlatList
                data={activeModalSources.slice(0, 30)}
                keyExtractor={(rel, idx) => `${rel.infoHash || rel.name || idx}-${idx}`}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.modalListContent}
                renderItem={({ item: rel, index: idx }) => {
                  const resBadge = rel.attributes?.resolution || 'HD';
                  const tags = [
                    rel.attributes?.hdr,
                    rel.attributes?.audioBadge?.text,
                    rel.attributes?.codec,
                    rel.formattedSize || rel.sizeFormatted,
                    `${rel.scrapeVerified ? '' : '~'}${rel.seeders} seeders`,
                    rel.source,
                  ]
                    .filter(Boolean)
                    .join('  ·  ');

                  return (
                    <View style={styles.modalSourceRowWrap}>
                      <TvFocusable
                        appearance="card"
                        onPress={() => {
                          setSourcesModalOpen(false);
                          if (mediaType === 'movie') {
                            handleLaunchMovieStream(rel, `modal-${idx}`);
                          } else {
                            launchStream({
                              magnetUrl: rel.magnetUrl,
                              title: rel.name,
                              mediaTitle: `${title} Season ${selectedSeasonNum}`,
                              originalTitle,
                              year,
                              tmdbId,
                              fileIdx: 0,
                              imdbId,
                              season: selectedSeasonNum,
                              episode: 1,
                            });
                          }
                        }}
                        scaleOnFocus={1.02}
                        borderRadius={12}
                        focusBorderColor={TV_FOCUS.goldRingColor}
                        style={styles.modalSourceRow}
                      >
                        {({ focused }) => (
                          <View style={styles.modalSourceInner}>
                            <View style={styles.qualityBadgeBox}>
                              <Text style={styles.qualityBadgeText}>{resBadge}</Text>
                            </View>

                            <View style={{ flex: 1 }}>
                              <Text
                                numberOfLines={1}
                                style={[styles.releaseName, focused && styles.textFocused]}
                              >
                                {rel.name}
                              </Text>
                              <View style={styles.releaseMetaRow}>
                                {rel.health?.badge ? (
                                  <Text
                                    style={[
                                      styles.healthBadgeText,
                                      { color: rel.health.color || TV_COLORS.gold },
                                    ]}
                                  >
                                    {rel.health.badge}
                                  </Text>
                                ) : null}
                                <Text numberOfLines={1} style={styles.releaseMeta}>
                                  {tags}
                                </Text>
                              </View>
                            </View>

                            <Text style={[styles.playRowCta, focused && styles.textFocused]}>
                              Play MPV
                            </Text>
                          </View>
                        )}
                      </TvFocusable>

                      {mediaType === 'movie' ? (
                        <TvFocusable
                          appearance="pill"
                          onPress={() => {
                            startDownload({
                              magnet: rel.magnetUrl,
                              infoHash: rel.infoHash,
                              fileIdx: rel.fileIdx,
                              title,
                              releaseName: rel.name,
                              mediaType: 'movie',
                              tmdbId,
                              imdbId,
                              year,
                              posterUrl: posterUri,
                              quality: resBadge,
                            });
                            toastiva.info('Download queued.');
                          }}
                          scaleOnFocus={TV_FOCUS.scaleSmall}
                          borderRadius={999}
                          style={styles.modalDlBtn}
                        >
                          {({ focused }) => (
                            <Text style={[styles.smallOutlineBtnText, focused && styles.textFocused]}>
                              Download
                            </Text>
                          )}
                        </TvFocusable>
                      ) : null}
                    </View>
                  );
                }}
                ListFooterComponent={
                  mediaType === 'movie' && hiddenDeadStreamsCount > 0 && healthyStreams.length > 0 ? (
                    <View style={styles.toggleDeadRow}>
                      <TvFocusable
                        appearance="text"
                        onPress={() => setShowDeadStreams((prev) => !prev)}
                        scaleOnFocus={1.03}
                        borderRadius={6}
                        style={styles.smallOutlineBtn}
                      >
                        {({ focused }) => (
                          <Text style={[styles.smallOutlineBtnText, focused && styles.textFocused]}>
                            {showDeadStreams
                              ? 'Hide dead / archive swarms'
                              : `Show ${hiddenDeadStreamsCount} dead / archive swarm${hiddenDeadStreamsCount === 1 ? '' : 's'}`}
                          </Text>
                        )}
                      </TvFocusable>
                    </View>
                  ) : mediaType === 'tv' && hiddenDeadPacksCount > 0 && healthySeasonPacks.length > 0 ? (
                    <View style={styles.toggleDeadRow}>
                      <TvFocusable
                        appearance="text"
                        onPress={() => setShowDeadSeasonPacks((prev) => !prev)}
                        scaleOnFocus={1.03}
                        borderRadius={6}
                        style={styles.smallOutlineBtn}
                      >
                        {({ focused }) => (
                          <Text style={[styles.smallOutlineBtnText, focused && styles.textFocused]}>
                            {showDeadSeasonPacks
                              ? 'Hide dead / archive packs'
                              : `Show ${hiddenDeadPacksCount} dead / archive pack${hiddenDeadPacksCount === 1 ? '' : 's'}`}
                          </Text>
                        )}
                      </TvFocusable>
                    </View>
                  ) : null
                }
              />
            )}
          </View>
        </View>
      </Modal>

      {/* Full-Screen Trailer Modal */}
      <TrailerModal
        visible={trailerOpen}
        onClose={() => setTrailerOpen(false)}
        trailerUrl={bestTrailer?.url}
        candidates={trailerCandidates}
        trailerType={bestTrailer?.type}
        posterUrl={backdropUri}
        title={title}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: TV_COLORS.canvas,
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 68,
  },
  centerStage: {
    alignItems: 'center',
    backgroundColor: TV_COLORS.canvas,
    flex: 1,
    justifyContent: 'center',
    padding: 32,
  },
  loadingText: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.body,
    marginTop: 12,
  },
  heroStage: {
    justifyContent: 'space-between',
    minHeight: 372,
    paddingBottom: 28,
    paddingHorizontal: TV_SPACE.overscanX,
    paddingTop: 18,
    position: 'relative',
  },
  backdropImg: {
    ...StyleSheet.absoluteFillObject,
  },
  topBar: {
    alignItems: 'center',
    flexDirection: 'row',
    marginBottom: 24,
    zIndex: 5,
  },
  backBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: TV_SPACE.chipMin,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  backBtnText: {
    color: TV_COLORS.gold,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '700',
  },
  heroContent: {
    maxWidth: 640,
    zIndex: 5,
  },
  titleLogo: {
    height: 82,
    marginBottom: 14,
  },
  titleText: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.display,
    fontSize: TV_TYPE.hero,
    fontWeight: '800',
    lineHeight: 42,
    marginBottom: 10,
  },
  metaLine: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.meta,
    fontWeight: '600',
    marginBottom: 10,
  },
  overviewText: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.body,
    fontSize: TV_TYPE.body,
    lineHeight: 23,
    marginBottom: 20,
    opacity: 0.9,
  },
  actionRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  primaryActionWrap: {
    borderRadius: 999,
    minHeight: TV_SPACE.targetMin,
    overflow: 'hidden',
  },
  primaryActionGradient: {
    alignItems: 'center',
    borderRadius: 999,
    justifyContent: 'center',
    minHeight: TV_SPACE.targetMin,
    paddingHorizontal: 26,
    paddingVertical: 12,
  },
  primaryActionText: {
    color: TV_COLORS.goldInk,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.button,
    fontWeight: '800',
  },
  secondaryActionPill: {
    alignItems: 'center',
    backgroundColor: TV_COLORS.glassPill,
    borderColor: TV_COLORS.glassPillBorder,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: TV_SPACE.targetMin,
    paddingHorizontal: 20,
    paddingVertical: 11,
  },
  secondaryActionText: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.button,
    fontWeight: '700',
  },
  watchlistSavedPill: {
    backgroundColor: TV_COLORS.goldSubtle,
    borderColor: TV_COLORS.gold,
  },
  watchlistSavedText: {
    color: TV_COLORS.goldLight,
  },
  actionDisabled: {
    opacity: 0.4,
  },
  statusRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  statusText: {
    color: TV_COLORS.goldLight,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '700',
  },
  textFocused: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  downloadBanner: {
    alignItems: 'center',
    backgroundColor: TV_COLORS.surface,
    borderColor: TV_COLORS.glassPillBorder,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 16,
    marginBottom: 20,
    marginHorizontal: TV_SPACE.overscanX,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  downloadTitle: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '700',
  },
  downloadSub: {
    color: TV_COLORS.gold,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.meta,
    marginTop: 4,
  },
  sectionBlock: {
    marginBottom: 28,
    paddingHorizontal: TV_SPACE.overscanX,
  },
  sectionTitle: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.railTitle,
    fontWeight: '800',
    marginBottom: 14,
  },
  providerPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  providerPill: {
    backgroundColor: TV_COLORS.surface,
    borderColor: TV_COLORS.glassPillBorder,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  providerCountryText: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '700',
  },
  providerServicesText: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.body,
    fontWeight: '500',
  },
  seasonTabsRow: {
    alignItems: 'center',
    gap: 16,
    marginBottom: 16,
    paddingVertical: 4,
  },
  seasonPill: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: TV_SPACE.chipMin,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  seasonPillText: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.meta,
    fontWeight: '600',
  },
  seasonPillTextActive: {
    color: TV_COLORS.gold,
    fontFamily: fonts.heading,
    fontWeight: '700',
  },
  activeUnderline: {
    backgroundColor: TV_COLORS.gold,
    borderRadius: 1,
    height: 2,
    marginTop: 4,
    width: '100%',
  },
  episodesList: {
    gap: 14,
  },
  episodeBlock: {
    backgroundColor: TV_COLORS.surface,
    borderColor: TV_COLORS.glassPillBorder,
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
  },
  episodeRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 16,
  },
  episodeStillWrap: {
    borderRadius: 8,
    height: 82,
    overflow: 'hidden',
    width: 146,
  },
  episodeStill: {
    height: '100%',
    width: '100%',
  },
  episodeInfo: {
    flex: 1,
  },
  episodeTitle: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.body,
    fontWeight: '700',
  },
  episodeMeta: {
    color: TV_COLORS.gold,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.meta,
    marginTop: 4,
  },
  episodeOverview: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.body,
    fontSize: TV_TYPE.meta,
    lineHeight: 19,
    marginTop: 4,
  },
  episodeActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  epSourcesDrawer: {
    borderTopColor: TV_COLORS.glassPillBorder,
    borderTopWidth: 1,
    gap: 10,
    marginTop: 12,
    paddingTop: 12,
  },
  epSourceItem: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  epSourceName: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.body,
    fontSize: TV_TYPE.meta,
    fontWeight: '600',
  },
  smallGoldBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: TV_SPACE.chipMin,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  smallGoldBtnText: {
    color: TV_COLORS.gold,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '800',
  },
  smallOutlineBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: TV_SPACE.chipMin,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  smallOutlineBtnText: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.meta,
    fontWeight: '600',
  },
  castRow: {
    gap: 16,
    paddingVertical: 4,
  },
  castCard: {
    padding: 6,
    width: 112,
  },
  castCardInner: {
    alignItems: 'center',
  },
  castAvatar: {
    borderRadius: 42,
    height: 84,
    marginBottom: 8,
    overflow: 'hidden',
    width: 84,
  },
  castName: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '700',
    textAlign: 'center',
  },
  castRole: {
    color: TV_COLORS.textMuted,
    fontFamily: fonts.body,
    fontSize: TV_TYPE.MIN,
    marginTop: 2,
    textAlign: 'center',
  },
  // Source Picker Modal
  modalBackdrop: {
    alignItems: 'center',
    backgroundColor: 'rgba(4, 3, 1, 0.88)',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: TV_SPACE.overscanX,
    paddingVertical: 28,
  },
  modalPanel: {
    backgroundColor: TV_COLORS.surface,
    borderColor: TV_COLORS.glassPillBorder,
    borderRadius: 18,
    borderWidth: 1,
    flex: 1,
    maxHeight: '92%',
    maxWidth: 860,
    padding: 24,
    width: '100%',
  },
  modalHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 16,
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalTitle: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.display,
    fontSize: 22,
    fontWeight: '800',
  },
  modalSubtitle: {
    color: TV_COLORS.textMuted,
    fontFamily: fonts.body,
    fontSize: TV_TYPE.meta,
    marginTop: 4,
  },
  modalCloseBtn: {
    alignItems: 'center',
    backgroundColor: TV_COLORS.surfaceElevated,
    borderColor: TV_COLORS.glassPillBorder,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: TV_SPACE.chipMin,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  qualityRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  qualityPill: {
    alignItems: 'center',
    backgroundColor: TV_COLORS.surfaceElevated,
    borderColor: TV_COLORS.glassPillBorder,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: TV_SPACE.chipMin,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  qualityPillActive: {
    backgroundColor: TV_COLORS.goldSubtle,
    borderColor: TV_COLORS.gold,
  },
  qualityPillText: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '700',
  },
  qualityPillTextActive: {
    color: TV_COLORS.goldLight,
  },
  modalListContent: {
    gap: 10,
    paddingBottom: 16,
  },
  modalEmpty: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 32,
  },
  modalSourceRowWrap: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  modalSourceRow: {
    backgroundColor: TV_COLORS.surfaceElevated,
    borderRadius: 12,
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  modalSourceInner: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 14,
  },
  qualityBadgeBox: {
    alignItems: 'center',
    backgroundColor: TV_COLORS.goldSubtle,
    borderRadius: 8,
    justifyContent: 'center',
    minWidth: 68,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  qualityBadgeText: {
    color: TV_COLORS.goldLight,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '800',
  },
  releaseName: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '700',
  },
  releaseMetaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  healthBadgeText: {
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.MIN,
    fontWeight: '800',
  },
  seasonPackBadgeText: {
    color: TV_COLORS.goldLight,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.MIN,
    fontWeight: '800',
  },
  releaseMeta: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.body,
    fontSize: TV_TYPE.MIN,
  },
  playRowCta: {
    color: TV_COLORS.gold,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '800',
  },
  modalDlBtn: {
    alignItems: 'center',
    backgroundColor: TV_COLORS.surfaceElevated,
    borderColor: TV_COLORS.glassPillBorder,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: TV_SPACE.chipMin,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  toggleDeadRow: {
    alignItems: 'flex-start',
    marginTop: 8,
  },
});
