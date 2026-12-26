import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TvHeroBillboard } from './TvHeroBillboard';
import { TvContentRail } from './TvContentRail';
import { TvFocusable } from './TvFocusable';
import { fonts } from '../theme/tokens';
import { TV_COLORS, TV_FOCUS, TV_SPACE, TV_TYPE } from './tvTheme';
import {
  getUserWatchlistCollections,
  isDefaultCollectionId,
} from '../lib/watchlistModel';
import { fetchHomeNowPlayingRail, fetchHomeTraktTrendingRail } from '../lib/homeFeed';
import {
  getAwardCeremonyRows,
  getTvAwardCeremonyRows,
} from '../lib/awardsCatalog';
import { getStaticCollectionRows } from '../lib/collectionMovieRows';
import {
  applyTriStateSelection,
  countActiveHomeFilters,
  getAvailableHomeGenres,
  getAvailableHomeLanguages,
  matchesHomeGenreFilter,
  matchesHomeLanguageFilter,
  matchesHomeRuntimeFilter,
  selectFilteredHeroPool,
  triStateOf,
} from '../lib/homeFilters';
import { GENRE_STATE } from '../lib/genreTriState';
import { sortRailItems, toggleRailSortMode } from '../lib/railSort';
import { loadRailSortPrefs, saveRailSortPrefs } from '../lib/storage';

const RUNTIME_PRESETS = [
  { key: 'any', label: 'Any Length', min: '', max: '' },
  { key: 'short', label: 'Under 90m', min: '', max: '90' },
  { key: 'standard', label: '90 – 120m', min: '90', max: '120' },
  { key: 'long', label: '120 – 150m', min: '120', max: '150' },
  { key: 'epic', label: '150m+', min: '150', max: '' },
];

/**
 * Apple TV-Grade 10-Foot Home Stage.
 * - Full-bleed Hero Billboard deduplicated against Rail #1 via `selectFilteredHeroPool`.
 * - Single uncluttered quick-action strip (`All · Movies · Shows`, `Filters` modal, `Discover`, `Honors`).
 * - Lightweight Home Tri-State Filter modal (Include/Exclude Genre, Language, Runtime).
 * - Spacious 16:9 landscape `TvContentRail` swimlanes.
 */
export function TvHomeScreen({
  watchlist = [],
  collections = [],
  spotlight = [],
  savedKeys,
  mediaFilter = null, // null | 'movie' | 'tv'
  onMediaFilterChange,
  onSelectItem,
  onPlayNow,
  onToggleWatchlist,
  onNavigateTab,
}) {
  const scrollRef = useRef(null);
  const [railSortPrefs, setRailSortPrefs] = useState({});
  const [trending, setTrending] = useState([]);
  const [nowPlaying, setNowPlaying] = useState([]);
  const [filterModalOpen, setFilterModalOpen] = useState(false);

  // Unified Home Tri-State Filter state (aligned with Mobile homeFilters.js)
  const [includeGenreIds, setIncludeGenreIds] = useState([]);
  const [excludeGenreIds, setExcludeGenreIds] = useState([]);
  const [includeLanguages, setIncludeLanguages] = useState([]);
  const [excludeLanguages, setExcludeLanguages] = useState([]);
  const [minRuntime, setMinRuntime] = useState('');
  const [maxRuntime, setMaxRuntime] = useState('');

  const handleTopFocus = useCallback(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, []);

  const handleRailFocus = useCallback((railY) => {
    if (typeof railY === 'number') {
      scrollRef.current?.scrollTo({ y: Math.max(0, railY - 110), animated: true });
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    loadRailSortPrefs()
      .then((prefs) => {
        if (mounted && prefs && typeof prefs === 'object') {
          setRailSortPrefs(prefs);
        }
      })
      .catch(() => {});

    fetchHomeTraktTrendingRail()
      .then((res) => {
        if (!mounted) return;
        const list = Array.isArray(res) ? res : res?.items || [];
        setTrending(list);
      })
      .catch(() => {});

    fetchHomeNowPlayingRail()
      .then((res) => {
        if (!mounted) return;
        const list = Array.isArray(res) ? res : res?.items || [];
        setNowPlaying(list);
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, []);

  const handleToggleRailSort = useCallback((railId) => {
    setRailSortPrefs((prev) => {
      const nextMode = toggleRailSortMode(prev[railId] || 'rating');
      const next = { ...prev, [railId]: nextMode };
      saveRailSortPrefs(next);
      return next;
    });
  }, []);

  const resetHomeFilters = useCallback(() => {
    setIncludeGenreIds([]);
    setExcludeGenreIds([]);
    setIncludeLanguages([]);
    setExcludeLanguages([]);
    setMinRuntime('');
    setMaxRuntime('');
  }, []);

  const activeFilterCount = useMemo(
    () =>
      countActiveHomeFilters({
        genreIds: includeGenreIds,
        excludeGenreIds,
        includeLanguages,
        excludeLanguages,
        minRuntime,
        maxRuntime,
      }),
    [includeGenreIds, excludeGenreIds, includeLanguages, excludeLanguages, minRuntime, maxRuntime],
  );

  const matchesHomeFilter = useCallback(
    (item) => {
      if (!item) return false;
      if (mediaFilter && item.mediaType && item.mediaType !== mediaFilter) {
        return false;
      }
      if (!matchesHomeGenreFilter(item, includeGenreIds, excludeGenreIds)) {
        return false;
      }
      if (!matchesHomeLanguageFilter(item, includeLanguages, excludeLanguages)) {
        return false;
      }
      if (!matchesHomeRuntimeFilter(item, minRuntime, maxRuntime)) {
        return false;
      }
      return true;
    },
    [
      mediaFilter,
      includeGenreIds,
      excludeGenreIds,
      includeLanguages,
      excludeLanguages,
      minRuntime,
      maxRuntime,
    ],
  );

  const filmAwardRows = useMemo(() => getAwardCeremonyRows(), []);
  const tvAwardRows = useMemo(() => getTvAwardCeremonyRows(), []);

  const honorsPool = useMemo(() => {
    const combined = [];
    filmAwardRows.slice(0, 6).forEach((r) => {
      if (Array.isArray(r.items)) combined.push(...r.items);
    });
    tvAwardRows.slice(0, 4).forEach((r) => {
      if (Array.isArray(r.items)) combined.push(...r.items);
    });
    return combined;
  }, [filmAwardRows, tvAwardRows]);

  const availableGenres = useMemo(
    () =>
      getAvailableHomeGenres(
        [...watchlist, ...trending, ...nowPlaying, ...honorsPool],
        mediaFilter,
      ).slice(0, 16),
    [watchlist, trending, nowPlaying, honorsPool, mediaFilter],
  );

  const availableLanguages = useMemo(
    () =>
      getAvailableHomeLanguages(watchlist, collections, honorsPool, mediaFilter).slice(0, 12),
    [watchlist, collections, honorsPool, mediaFilter],
  );

  const filteredWatchlist = useMemo(
    () => watchlist.filter(matchesHomeFilter),
    [watchlist, matchesHomeFilter],
  );

  const filteredTrending = useMemo(
    () => trending.filter(matchesHomeFilter).slice(0, 12),
    [trending, matchesHomeFilter],
  );

  const filteredNowPlaying = useMemo(
    () => (mediaFilter === 'tv' ? [] : nowPlaying.filter(matchesHomeFilter).slice(0, 16)),
    [nowPlaying, mediaFilter, matchesHomeFilter],
  );

  const userCollections = useMemo(
    () => getUserWatchlistCollections(collections),
    [collections],
  );

  const watchlistRails = useMemo(() => {
    const rails = [];
    const defaultMovies = filteredWatchlist.filter(
      (item) =>
        item.mediaType === 'movie' &&
        (!item.collectionIds?.length || item.collectionIds.some(isDefaultCollectionId)),
    );
    const defaultTv = filteredWatchlist.filter(
      (item) =>
        item.mediaType === 'tv' &&
        (!item.collectionIds?.length || item.collectionIds.some(isDefaultCollectionId)),
    );

    if (mediaFilter !== 'tv' && defaultMovies.length > 0) {
      const mode = railSortPrefs['wl-movies'] || 'rating';
      rails.push({
        id: 'wl-movies',
        title: 'Watchlist Movies',
        items: sortRailItems(defaultMovies, mode).slice(0, 24),
        sortMode: mode,
      });
    }

    if (mediaFilter !== 'movie' && defaultTv.length > 0) {
      const mode = railSortPrefs['wl-tv'] || 'rating';
      rails.push({
        id: 'wl-tv',
        title: 'Watchlist Shows',
        items: sortRailItems(defaultTv, mode).slice(0, 24),
        sortMode: mode,
      });
    }

    userCollections.forEach((col) => {
      const colItems = filteredWatchlist.filter(
        (item) => Array.isArray(item.collectionIds) && item.collectionIds.includes(col.id),
      );
      if (colItems.length > 0) {
        const railId = `col-${col.id}`;
        const mode = railSortPrefs[railId] || 'rating';
        rails.push({
          id: railId,
          title: col.name,
          items: sortRailItems(colItems, mode).slice(0, 24),
          sortMode: mode,
        });
      }
    });

    return rails;
  }, [filteredWatchlist, mediaFilter, railSortPrefs, userCollections]);

  const featuredFranchises = useMemo(() => {
    if (mediaFilter === 'tv') return [];
    try {
      const all = getStaticCollectionRows(12) || [];
      return all
        .map((row) => ({
          ...row,
          items: (row.items || row.movies || []).filter(matchesHomeFilter),
        }))
        .filter((row) => row.items.length >= 2)
        .slice(0, 3);
    } catch {
      return [];
    }
  }, [mediaFilter, matchesHomeFilter]);

  const filteredFilmAwards = useMemo(() => {
    if (mediaFilter === 'tv') return [];
    return filmAwardRows
      .slice(0, 4)
      .map((row) => ({
        ...row,
        items: (row.items || []).filter(matchesHomeFilter).slice(0, 18),
      }))
      .filter((row) => row.items.length > 0);
  }, [filmAwardRows, mediaFilter, matchesHomeFilter]);

  const filteredTvAwards = useMemo(() => {
    if (mediaFilter === 'movie') return [];
    return tvAwardRows
      .slice(0, 3)
      .map((row) => ({
        ...row,
        items: (row.items || []).filter(matchesHomeFilter).slice(0, 18),
      }))
      .filter((row) => row.items.length > 0);
  }, [tvAwardRows, mediaFilter, matchesHomeFilter]);

  // Deduplicate Hero #1 against Rail #1 using Mobile's selectFilteredHeroPool
  const heroItems = useMemo(() => {
    const primaryRails = [
      ...watchlistRails,
      ...(filteredTrending.length > 0 ? [{ items: filteredTrending }] : []),
      ...(filteredNowPlaying.length > 0 ? [{ items: filteredNowPlaying }] : []),
    ];
    const pooled = selectFilteredHeroPool(
      primaryRails,
      filteredFilmAwards,
      filteredTvAwards,
      10,
    );
    if (pooled.length > 0) return pooled;
    return (spotlight || []).filter(matchesHomeFilter).slice(0, 10);
  }, [
    watchlistRails,
    filteredTrending,
    filteredNowPlaying,
    filteredFilmAwards,
    filteredTvAwards,
    spotlight,
    matchesHomeFilter,
  ]);

  const handleTriStateGenre = useCallback((genreId, gesture) => {
    setIncludeGenreIds((prevInc) => {
      let nextInc = prevInc;
      setExcludeGenreIds((prevExc) => {
        const res = applyTriStateSelection(prevInc, prevExc, genreId, gesture);
        nextInc = res.include;
        return res.exclude;
      });
      return nextInc;
    });
  }, []);

  const handleTriStateLang = useCallback((code, gesture) => {
    setIncludeLanguages((prevInc) => {
      let nextInc = prevInc;
      setExcludeLanguages((prevExc) => {
        const res = applyTriStateSelection(prevInc, prevExc, code, gesture);
        nextInc = res.include;
        return res.exclude;
      });
      return nextInc;
    });
  }, []);

  return (
    <View style={styles.root}>
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Full-Bleed Apple TV+ Hero Billboard */}
        <TvHeroBillboard
          items={heroItems}
          savedKeys={savedKeys}
          onSelectItem={onSelectItem}
          onPlayNow={onPlayNow}
          onToggleWatchlist={onToggleWatchlist}
          onHeroFocus={handleTopFocus}
        />

        {/* Single Breathable Quick-Action Strip */}
        <View style={styles.quickStrip}>
          <View style={styles.mediaGroup}>
            {[
              { key: 'all', value: null, label: 'All' },
              { key: 'movie', value: 'movie', label: 'Movies' },
              { key: 'tv', value: 'tv', label: 'Shows' },
            ].map((facet) => {
              const active = (mediaFilter || null) === facet.value;
              return (
                <TvFocusable
                  key={facet.key}
                  appearance="pill"
                  onFocus={handleTopFocus}
                  onPress={() => onMediaFilterChange?.(facet.value)}
                  scaleOnFocus={TV_FOCUS.scaleSmall}
                  borderRadius={999}
                  style={[styles.stripPill, active && styles.stripPillActive]}
                >
                  {({ focused }) => (
                    <Text
                      style={[
                        styles.stripPillText,
                        active && styles.stripPillTextActive,
                        focused && !active && styles.textFocused,
                      ]}
                    >
                      {facet.label}
                    </Text>
                  )}
                </TvFocusable>
              );
            })}
          </View>

          <View style={styles.utilityGroup}>
            <TvFocusable
              appearance="pill"
              onFocus={handleTopFocus}
              onPress={() => setFilterModalOpen(true)}
              scaleOnFocus={TV_FOCUS.scaleSmall}
              borderRadius={999}
              style={[styles.stripPill, activeFilterCount > 0 && styles.stripPillActive]}
              accessibilityLabel={`Home Filters${activeFilterCount > 0 ? `, ${activeFilterCount} active` : ''}`}
            >
              {({ focused }) => (
                <Text
                  style={[
                    styles.stripPillText,
                    activeFilterCount > 0 && styles.stripPillTextActive,
                    focused && activeFilterCount === 0 && styles.textFocused,
                  ]}
                >
                  {activeFilterCount > 0 ? `Filters (${activeFilterCount})` : 'Filters'}
                </Text>
              )}
            </TvFocusable>

            <TvFocusable
              appearance="text"
              onFocus={handleTopFocus}
              onPress={() => onNavigateTab?.('discover')}
              scaleOnFocus={TV_FOCUS.scaleSmall}
              borderRadius={999}
              style={styles.stripLink}
            >
              {({ focused }) => (
                <Text style={[styles.stripLinkText, focused && styles.textFocused]}>
                  Discover
                </Text>
              )}
            </TvFocusable>

            <TvFocusable
              appearance="text"
              onFocus={handleTopFocus}
              onPress={() => onNavigateTab?.('awards')}
              scaleOnFocus={TV_FOCUS.scaleSmall}
              borderRadius={999}
              style={styles.stripLink}
            >
              {({ focused }) => (
                <Text style={[styles.stripLinkText, focused && styles.textFocused]}>
                  Honors
                </Text>
              )}
            </TvFocusable>
          </View>
        </View>

        {/* Watchlist & User Collections Landscape Swimlanes */}
        {watchlistRails.map((rail) => (
          <TvContentRail
            key={rail.id}
            title={rail.title}
            data={rail.items}
            variant="landscape"
            savedKeys={savedKeys}
            sortMode={rail.sortMode}
            onToggleSort={() => handleToggleRailSort(rail.id)}
            onSeeAll={() => onNavigateTab?.('watchlist')}
            onSelectItem={onSelectItem}
            onToggleWatchlist={onToggleWatchlist}
            onRailFocus={handleRailFocus}
          />
        ))}

        {/* Trending Now */}
        {filteredTrending.length > 0 ? (
          <TvContentRail
            title="Trending Now"
            data={filteredTrending.slice(0, 10)}
            variant="landscape"
            showRank={true}
            savedKeys={savedKeys}
            onSelectItem={onSelectItem}
            onToggleWatchlist={onToggleWatchlist}
            onRailFocus={handleRailFocus}
          />
        ) : null}

        {/* New Releases */}
        {filteredNowPlaying.length > 0 ? (
          <TvContentRail
            title="New Releases"
            data={filteredNowPlaying}
            variant="landscape"
            savedKeys={savedKeys}
            onSelectItem={onSelectItem}
            onToggleWatchlist={onToggleWatchlist}
            onRailFocus={handleRailFocus}
          />
        ) : null}

        {/* Featured Franchises */}
        {featuredFranchises.map((row, idx) => (
          <TvContentRail
            key={row.id || row.title || `franchise-${idx}`}
            title={row.title || row.name}
            subtitle="Franchise"
            data={row.items}
            variant="landscape"
            savedKeys={savedKeys}
            onSeeAll={() => onNavigateTab?.('collections')}
            onSelectItem={onSelectItem}
            onToggleWatchlist={onToggleWatchlist}
            onRailFocus={handleRailFocus}
          />
        ))}

        {/* Global Cinema & TV Honors */}
        {[...filteredFilmAwards, ...filteredTvAwards].map((row, idx) => {
          const rowId = row.category?.id || row.id || `award-${idx}`;
          const rowTitle = row.category?.label || row.category?.fullName || row.title || 'Honors';
          return (
            <TvContentRail
              key={rowId}
              title={rowTitle}
              data={row.items}
              variant="landscape"
              savedKeys={savedKeys}
              onSeeAll={() => onNavigateTab?.('awards')}
              onSelectItem={onSelectItem}
              onToggleWatchlist={onToggleWatchlist}
              onRailFocus={handleRailFocus}
            />
          );
        })}
      </ScrollView>

      {/* Lightweight Home Tri-State Filter Modal */}
      <Modal
        visible={filterModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setFilterModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Filter Home</Text>
                <Text style={styles.modalHint}>
                  Press to include · Hold to exclude
                </Text>
              </View>
              <View style={styles.modalHeaderActions}>
                {activeFilterCount > 0 ? (
                  <TvFocusable
                    appearance="pill"
                    onPress={resetHomeFilters}
                    borderRadius={999}
                    style={styles.modalActionBtn}
                  >
                    {({ focused }) => (
                      <Text
                        style={[
                          styles.modalActionText,
                          { color: TV_COLORS.gold },
                          focused && styles.textFocused,
                        ]}
                      >
                        Reset
                      </Text>
                    )}
                  </TvFocusable>
                ) : null}
                <TvFocusable
                  appearance="pill"
                  hasTVPreferredFocus={true}
                  onPress={() => setFilterModalOpen(false)}
                  borderRadius={999}
                  style={[styles.modalActionBtn, styles.modalDoneBtn]}
                >
                  <Text style={styles.modalDoneText}>Done</Text>
                </TvFocusable>
              </View>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Genres (Tri-State Include / Exclude) */}
              {availableGenres.length > 0 ? (
                <View style={styles.modalSection}>
                  <Text style={styles.modalSectionLabel}>Genres</Text>
                  <View style={styles.chipsWrap}>
                    {availableGenres.map((g) => {
                      const state = triStateOf(g.id, includeGenreIds, excludeGenreIds);
                      const isInc = state === GENRE_STATE.INCLUDE;
                      const isExc = state === GENRE_STATE.EXCLUDE;
                      return (
                        <TvFocusable
                          key={g.id}
                          appearance="pill"
                          onPress={() => handleTriStateGenre(g.id, 'tap')}
                          onLongPress={() => handleTriStateGenre(g.id, 'hold')}
                          borderRadius={999}
                          style={[
                            styles.filterChip,
                            isInc && styles.filterChipInclude,
                            isExc && styles.filterChipExclude,
                          ]}
                        >
                          {({ focused }) => (
                            <Text
                              style={[
                                styles.filterChipText,
                                isInc && styles.filterChipTextInclude,
                                isExc && styles.filterChipTextExclude,
                                focused && !isInc && styles.textFocused,
                              ]}
                            >
                              {isExc ? `Exclude ${g.label}` : g.label}
                            </Text>
                          )}
                        </TvFocusable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {/* Languages (Tri-State Include / Exclude) */}
              {availableLanguages.length > 0 ? (
                <View style={styles.modalSection}>
                  <Text style={styles.modalSectionLabel}>Languages</Text>
                  <View style={styles.chipsWrap}>
                    {availableLanguages.map((lang) => {
                      const state = triStateOf(lang.code, includeLanguages, excludeLanguages);
                      const isInc = state === GENRE_STATE.INCLUDE;
                      const isExc = state === GENRE_STATE.EXCLUDE;
                      return (
                        <TvFocusable
                          key={lang.code}
                          appearance="pill"
                          onPress={() => handleTriStateLang(lang.code, 'tap')}
                          onLongPress={() => handleTriStateLang(lang.code, 'hold')}
                          borderRadius={999}
                          style={[
                            styles.filterChip,
                            isInc && styles.filterChipInclude,
                            isExc && styles.filterChipExclude,
                          ]}
                        >
                          {({ focused }) => (
                            <Text
                              style={[
                                styles.filterChipText,
                                isInc && styles.filterChipTextInclude,
                                isExc && styles.filterChipTextExclude,
                                focused && !isInc && styles.textFocused,
                              ]}
                            >
                              {isExc ? `Exclude ${lang.label}` : lang.label}
                            </Text>
                          )}
                        </TvFocusable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {/* Runtime (Movies) */}
              {mediaFilter !== 'tv' ? (
                <View style={styles.modalSection}>
                  <Text style={styles.modalSectionLabel}>Movie Runtime</Text>
                  <View style={styles.chipsWrap}>
                    {RUNTIME_PRESETS.map((rt) => {
                      const active = minRuntime === rt.min && maxRuntime === rt.max;
                      return (
                        <TvFocusable
                          key={rt.key}
                          appearance="pill"
                          onPress={() => {
                            setMinRuntime(rt.min);
                            setMaxRuntime(rt.max);
                          }}
                          borderRadius={999}
                          style={[styles.filterChip, active && styles.filterChipInclude]}
                        >
                          {({ focused }) => (
                            <Text
                              style={[
                                styles.filterChipText,
                                active && styles.filterChipTextInclude,
                                focused && !active && styles.textFocused,
                              ]}
                            >
                              {rt.label}
                            </Text>
                          )}
                        </TvFocusable>
                      );
                    })}
                  </View>
                </View>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: TV_COLORS.canvas,
    flex: 1,
  },
  scroll: {
    backgroundColor: TV_COLORS.canvas,
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 64,
  },
  quickStrip: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 24,
    paddingHorizontal: TV_SPACE.overscanX,
  },
  mediaGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  utilityGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 14,
  },
  stripPill: {
    alignItems: 'center',
    backgroundColor: 'rgba(245, 238, 225, 0.07)',
    justifyContent: 'center',
    minHeight: TV_SPACE.chipMin,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  stripPillActive: {
    backgroundColor: TV_COLORS.gold,
  },
  stripPillText: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '700',
  },
  stripPillTextActive: {
    color: TV_COLORS.goldInk,
    fontWeight: '800',
  },
  stripLink: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: TV_SPACE.chipMin,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  stripLinkText: {
    color: TV_COLORS.gold,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '700',
  },
  textFocused: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  modalBackdrop: {
    alignItems: 'center',
    backgroundColor: 'rgba(4, 3, 1, 0.84)',
    flex: 1,
    justifyContent: 'center',
    padding: 40,
  },
  modalSheet: {
    backgroundColor: TV_COLORS.surface,
    borderColor: TV_COLORS.glassPillBorder,
    borderRadius: 18,
    borderWidth: 1,
    maxHeight: '88%',
    padding: 28,
    width: '86%',
  },
  modalHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  modalTitle: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.display,
    fontSize: TV_TYPE.h1,
    fontWeight: '800',
  },
  modalHint: {
    color: TV_COLORS.textMuted,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.eyebrow,
    marginTop: 2,
  },
  modalHeaderActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  modalActionBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  modalActionText: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '700',
  },
  modalDoneBtn: {
    backgroundColor: TV_COLORS.gold,
  },
  modalDoneText: {
    color: TV_COLORS.goldInk,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '800',
  },
  modalSection: {
    marginBottom: 22,
  },
  modalSectionLabel: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '700',
    marginBottom: 10,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  filterChip: {
    alignItems: 'center',
    backgroundColor: 'rgba(245, 238, 225, 0.07)',
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  filterChipInclude: {
    backgroundColor: TV_COLORS.gold,
  },
  filterChipExclude: {
    backgroundColor: TV_COLORS.excludeFill,
    borderColor: TV_COLORS.excludeBorder,
    borderWidth: 1,
  },
  filterChipText: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.meta,
    fontWeight: '600',
  },
  filterChipTextInclude: {
    color: TV_COLORS.goldInk,
    fontFamily: fonts.heading,
    fontWeight: '800',
  },
  filterChipTextExclude: {
    color: TV_COLORS.excludeText,
    fontFamily: fonts.heading,
    fontWeight: '700',
  },
});
