import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { TvFocusable } from './TvFocusable';
import { TvPosterCard } from './TvPosterCard';
import {
  TV_DISCOVER_COUNTRIES,
  TV_DISCOVER_LANGUAGES,
  TvFilterModal,
} from './TvFilterModal';
import { TV_CARD, TV_COLORS, TV_GRADIENTS, TV_SPACE, TV_TYPE } from './tvTheme';
import { fonts } from '../theme/tokens';
import { watchlistEntryKey } from '../lib/watchlistModel';
import { getSmartFilter } from '../lib/smartFilters';
import { SERVICE_LABELS } from '../lib/providerAvailability';
import { shouldPrefetchNextPage } from '../lib/discoverPagination';
import { AIR_DATE_SORT } from '../lib/tvAiringFilter';

const MOVIE_SORTS = [
  { key: 'popularity.desc', label: 'Popular' },
  { key: 'vote_average.desc', label: 'Top Rated' },
  { key: 'primary_release_date.desc', label: 'Newest' },
  { key: 'revenue.desc', label: 'Box Office' },
];

const TV_SORTS = [
  { key: 'popularity.desc', label: 'Popular' },
  { key: 'vote_average.desc', label: 'Top Rated' },
  { key: 'first_air_date.desc', label: 'Newest' },
  { key: AIR_DATE_SORT, label: 'Air Date' },
];

const LANG_LABEL_BY_CODE = Object.fromEntries(
  TV_DISCOVER_LANGUAGES.map((l) => [l.code, l.label]),
);
const COUNTRY_LABEL_BY_CODE = Object.fromEntries(
  TV_DISCOVER_COUNTRIES.map((c) => [c.code, c.label]),
);

const CARD_W = TV_CARD.landscapeW;
const CARD_H = TV_CARD.landscapeH;
const GRID_GAP = TV_SPACE.cardGap;
const EMPTY_OBJ = {};
const EMPTY_ARR = [];

/**
 * Apple TV+ 10-Foot Discover Studio.
 * - Slim top control bar: Movies/TV Shows toggle, Filters button (+ active badge),
 *   Sort cycler, Clear button, live match count.
 * - Removable active filter pills: Gold gradient (✓) for Included, Crimson-velvet (✕)
 *   for Excluded.
 * - Spacious 3-column 16:9 landscape TvPosterCard grid with infinite pagination.
 */
export function TvDiscoverScreen({
  discoverVm,
  savedKeys,
  onSelectItem,
  onToggleWatchlist,
}) {
  const [filterModalOpen, setFilterModalOpen] = useState(false);

  const filters = discoverVm?.filters || EMPTY_OBJ;
  const genres = discoverVm?.genres || EMPTY_ARR;
  const results = discoverVm?.results || EMPTY_ARR;
  const trendingResults = discoverVm?.trendingResults || EMPTY_ARR;
  const loading = Boolean(discoverVm?.loading || discoverVm?.trendingLoading);
  const loadingMore = Boolean(discoverVm?.loadingMore);
  const hasMore = Boolean(discoverVm?.hasMore);
  const hasSearched = Boolean(discoverVm?.hasSearched);
  const loadMoreError = discoverVm?.loadMoreError;
  const totalResults = discoverVm?.totalResults || 0;
  const totalResultsEstimated = Boolean(discoverVm?.totalResultsEstimated);

  const currentMediaType = filters.mediaType || 'movie';
  const sortOptions = currentMediaType === 'tv' ? TV_SORTS : MOVIE_SORTS;
  const currentSortObj =
    sortOptions.find((s) => s.key === filters.sortBy) || sortOptions[0];

  const loadGenres = discoverVm?.loadGenres;
  const loadTrending = discoverVm?.loadTrending;
  const search = discoverVm?.search;
  const loadMore = discoverVm?.loadMore;

  // Initial load & genre sync when mediaType changes
  useEffect(() => {
    loadGenres?.(currentMediaType);
    if (!hasSearched && results.length === 0) {
      search?.();
      loadTrending?.(currentMediaType);
    }
  }, [loadGenres, loadTrending, hasSearched, results.length, search, currentMediaType]);

  // Build removable active filter pills (Gold ✓ = Include, Crimson ✕ = Exclude)
  const genreNameById = useMemo(
    () => Object.fromEntries(genres.map((g) => [g.id, g.name])),
    [genres],
  );

  const activeChips = useMemo(() => {
    const chips = [];

    // Included / Excluded Quick Picks
    for (const key of filters.includeSmartTags || []) {
      const f = getSmartFilter(key);
      chips.push({
        id: `inc-smart-${key}`,
        label: f?.label || key,
        variant: 'include',
        onRemove: () => {
          discoverVm?.toggleIncludeSmartTag?.(key);
          const next = {
            ...filters,
            includeSmartTags: (filters.includeSmartTags || []).filter((t) => t !== key),
          };
          search?.(next);
        },
      });
    }
    for (const key of filters.excludeSmartTags || []) {
      const f = getSmartFilter(key);
      chips.push({
        id: `exc-smart-${key}`,
        label: f?.label || key,
        variant: 'exclude',
        onRemove: () => {
          discoverVm?.toggleSmartTag?.(key);
          const next = {
            ...filters,
            excludeSmartTags: (filters.excludeSmartTags || []).filter((t) => t !== key),
          };
          search?.(next);
        },
      });
    }

    // Airing This Week (TV)
    if (filters.airingThisWeek) {
      chips.push({
        id: 'inc-airing',
        label: 'Airing This Week',
        variant: 'include',
        onRemove: () => {
          discoverVm?.setAiringState?.('neutral');
          search?.({ ...filters, airingThisWeek: false, excludeAiringThisWeek: false });
        },
      });
    } else if (filters.excludeAiringThisWeek) {
      chips.push({
        id: 'exc-airing',
        label: 'Airing This Week',
        variant: 'exclude',
        onRemove: () => {
          discoverVm?.setAiringState?.('neutral');
          search?.({ ...filters, airingThisWeek: false, excludeAiringThisWeek: false });
        },
      });
    }

    // Included / Excluded Genres
    for (const id of filters.genreIds || []) {
      chips.push({
        id: `inc-genre-${id}`,
        label: genreNameById[id] || `Genre ${id}`,
        variant: 'include',
        onRemove: () => {
          discoverVm?.toggleGenre?.(id);
          search?.({
            ...filters,
            genreIds: (filters.genreIds || []).filter((g) => g !== id),
          });
        },
      });
    }
    for (const id of filters.excludeGenreIds || []) {
      chips.push({
        id: `exc-genre-${id}`,
        label: genreNameById[id] || `Genre ${id}`,
        variant: 'exclude',
        onRemove: () => {
          discoverVm?.toggleExcludeGenre?.(id);
          search?.({
            ...filters,
            excludeGenreIds: (filters.excludeGenreIds || []).filter((g) => g !== id),
          });
        },
      });
    }

    // Included / Excluded Languages
    for (const code of filters.languageCodes || []) {
      chips.push({
        id: `inc-lang-${code}`,
        label: LANG_LABEL_BY_CODE[code] || code.toUpperCase(),
        variant: 'include',
        onRemove: () => {
          discoverVm?.toggleIncludeLanguage?.(code);
          search?.({
            ...filters,
            languageCodes: (filters.languageCodes || []).filter((c) => c !== code),
          });
        },
      });
    }
    const excLangs = new Set(filters.excludeLanguageCodes || []);
    if (filters.excludeEnglish) excLangs.add('en');
    for (const code of excLangs) {
      chips.push({
        id: `exc-lang-${code}`,
        label: LANG_LABEL_BY_CODE[code] || code.toUpperCase(),
        variant: 'exclude',
        onRemove: () => {
          discoverVm?.toggleExcludeLanguage?.(code);
          search?.({
            ...filters,
            excludeLanguageCodes: (filters.excludeLanguageCodes || []).filter((c) => c !== code),
            excludeEnglish: code === 'en' ? false : filters.excludeEnglish,
          });
        },
      });
    }

    // Included / Excluded Countries
    for (const code of filters.originCountries || []) {
      chips.push({
        id: `inc-country-${code}`,
        label: COUNTRY_LABEL_BY_CODE[code] || code,
        variant: 'include',
        onRemove: () => {
          const nextCountries = (filters.originCountries || []).filter((c) => c !== code);
          discoverVm?.updateFilter?.('originCountries', nextCountries);
          search?.({ ...filters, originCountries: nextCountries });
        },
      });
    }
    for (const code of filters.excludeOriginCountries || []) {
      chips.push({
        id: `exc-country-${code}`,
        label: COUNTRY_LABEL_BY_CODE[code] || code,
        variant: 'exclude',
        onRemove: () => {
          const nextEx = (filters.excludeOriginCountries || []).filter((c) => c !== code);
          discoverVm?.updateFilter?.('excludeOriginCountries', nextEx);
          search?.({ ...filters, excludeOriginCountries: nextEx });
        },
      });
    }

    // Release Year
    if (filters.fromYear || filters.toYear) {
      const yearLabel =
        filters.fromYear && filters.toYear
          ? `${filters.fromYear}–${filters.toYear}`
          : filters.fromYear
            ? `${filters.fromYear}+`
            : `Up to ${filters.toYear}`;
      chips.push({
        id: 'inc-year',
        label: yearLabel,
        variant: 'include',
        onRemove: () => {
          discoverVm?.updateFilters?.({ fromYear: '', toYear: '' });
          search?.({ ...filters, fromYear: '', toYear: '' });
        },
      });
    }

    // Min Rating (only show chip if explicitly changed from empty)
    if (filters.minRating && String(filters.minRating) !== '') {
      chips.push({
        id: 'inc-rating',
        label: `${filters.minRating}+ Rating`,
        variant: 'include',
        onRemove: () => {
          discoverVm?.updateFilter?.('minRating', '');
          search?.({ ...filters, minRating: '' });
        },
      });
    }

    // Runtime (Movies)
    if (currentMediaType === 'movie' && (filters.minRuntime || filters.maxRuntime)) {
      const rtLabel =
        filters.minRuntime && filters.maxRuntime
          ? `${filters.minRuntime}–${filters.maxRuntime}m`
          : filters.maxRuntime
            ? `Under ${filters.maxRuntime}m`
            : `${filters.minRuntime}m+`;
      chips.push({
        id: 'inc-runtime',
        label: rtLabel,
        variant: 'include',
        onRemove: () => {
          discoverVm?.updateFilters?.({ minRuntime: '', maxRuntime: '' });
          search?.({ ...filters, minRuntime: '', maxRuntime: '' });
        },
      });
    }

    // TV Status & Seasons
    if (currentMediaType === 'tv' && filters.tvStatus) {
      chips.push({
        id: 'inc-tv-status',
        label: filters.tvStatus === 'ended' ? 'Ended Series' : 'Returning Series',
        variant: 'include',
        onRemove: () => {
          discoverVm?.updateFilter?.('tvStatus', '');
          search?.({ ...filters, tvStatus: '' });
        },
      });
    }
    if (currentMediaType === 'tv' && (filters.minSeasons || filters.maxSeasons)) {
      const sLabel =
        filters.minSeasons && filters.maxSeasons && filters.minSeasons === filters.maxSeasons
          ? `${filters.minSeasons} Season`
          : filters.minSeasons && filters.maxSeasons
            ? `${filters.minSeasons}–${filters.maxSeasons} Seasons`
            : `${filters.minSeasons}+ Seasons`;
      chips.push({
        id: 'inc-seasons',
        label: sLabel,
        variant: 'include',
        onRemove: () => {
          discoverVm?.updateFilters?.({ minSeasons: '', maxSeasons: '' });
          search?.({ ...filters, minSeasons: '', maxSeasons: '' });
        },
      });
    }

    // Streaming Service
    if (filters.watchServiceKey) {
      const svcLabel = SERVICE_LABELS[filters.watchServiceKey] || filters.watchServiceKey;
      const reg = filters.watchRegion ? ` (${filters.watchRegion})` : '';
      chips.push({
        id: 'inc-service',
        label: `${svcLabel}${reg}`,
        variant: 'include',
        onRemove: () => {
          discoverVm?.updateFilters?.({
            watchServiceKey: null,
            watchRegion: null,
            watchRegionLabel: null,
          });
          search?.({
            ...filters,
            watchServiceKey: null,
            watchRegion: null,
            watchRegionLabel: null,
          });
        },
      });
    }

    return chips;
  }, [filters, genreNameById, currentMediaType, discoverVm, search]);

  const handleSwitchMediaType = useCallback(
    (nextType) => {
      if (nextType === currentMediaType) return;
      discoverVm?.setMediaType?.(nextType);
      loadGenres?.(nextType);
      const nextSort =
        nextType === 'tv' && filters.sortBy === 'revenue.desc'
          ? 'popularity.desc'
          : nextType === 'tv' && filters.sortBy === 'primary_release_date.desc'
            ? 'first_air_date.desc'
            : nextType === 'movie' && filters.sortBy === 'first_air_date.desc'
              ? 'primary_release_date.desc'
              : filters.sortBy;
      search?.({
        ...filters,
        mediaType: nextType,
        genreIds: (filters.genreIds || []).filter((id) => id === 99),
        excludeGenreIds: (filters.excludeGenreIds || []).filter((id) => id === 99),
        minRuntime: nextType === 'tv' ? '' : filters.minRuntime,
        maxRuntime: nextType === 'tv' ? '' : filters.maxRuntime,
        airingThisWeek: nextType === 'movie' ? false : filters.airingThisWeek,
        excludeAiringThisWeek: nextType === 'movie' ? false : filters.excludeAiringThisWeek,
        minSeasons: nextType === 'movie' ? '' : filters.minSeasons,
        maxSeasons: nextType === 'movie' ? '' : filters.maxSeasons,
        tvStatus: nextType === 'movie' ? '' : filters.tvStatus,
        sortBy: nextSort,
      });
    },
    [currentMediaType, discoverVm, loadGenres, filters, search],
  );

  const handleCycleSort = useCallback(() => {
    const idx = sortOptions.findIndex((s) => s.key === currentSortObj.key);
    const nextSort = sortOptions[(idx + 1) % sortOptions.length];
    discoverVm?.updateFilter?.('sortBy', nextSort.key);
    search?.({ ...filters, sortBy: nextSort.key });
  }, [sortOptions, currentSortObj.key, discoverVm, filters, search]);

  const handleResetAll = useCallback(() => {
    discoverVm?.resetFilters?.();
    search?.({
      mediaType: currentMediaType,
      genreIds: [],
      genreLogic: 'AND',
      excludeGenreIds: [],
      excludeSmartTags: [],
      includeSmartTags: [],
      minRating: '',
      maxRating: '10.0',
      languageCodes: [],
      excludeLanguageCodes: [],
      originCountries: [],
      excludeOriginCountries: [],
      fromYear: '',
      toYear: '',
      minRuntime: '',
      maxRuntime: '',
      minSeasons: '',
      maxSeasons: '',
      tvStatus: '',
      sortBy: 'popularity.desc',
      activePreset: null,
      excludeEnglish: false,
      activeCountryPreset: null,
      airingThisWeek: false,
      excludeAiringThisWeek: false,
      watchServiceKey: null,
      watchRegion: null,
      watchRegionLabel: null,
    });
  }, [discoverVm, search, currentMediaType]);

  const handleApplyModal = useCallback(() => {
    setFilterModalOpen(false);
    if (discoverVm?.resultsStale || !hasSearched) {
      search?.();
    }
  }, [discoverVm?.resultsStale, hasSearched, search]);

  const handleEndReached = useCallback(() => {
    if (
      shouldPrefetchNextPage({
        hasSearched,
        loading,
        loadingMore,
        loadMoreError,
        hasMore,
      })
    ) {
      loadMore?.();
    }
  }, [hasSearched, loading, loadingMore, loadMoreError, hasMore, loadMore]);

  const displayItems = results.length > 0 ? results : trendingResults;

  const keyExtractor = useCallback(
    (item, index) => `${item?.mediaType || currentMediaType}:${item?.tmdbId || index}`,
    [currentMediaType],
  );

  const renderCard = useCallback(
    ({ item }) => {
      const key = watchlistEntryKey(item);
      const isSaved = Boolean(key && savedKeys?.has(key));
      return (
        <View style={styles.cardCell}>
          <TvPosterCard
            item={item}
            variant="landscape"
            width={CARD_W}
            height={CARD_H}
            saved={isSaved}
            onPress={() => onSelectItem?.(item)}
            onLongPress={() => onToggleWatchlist?.(item)}
          />
        </View>
      );
    },
    [savedKeys, onSelectItem, onToggleWatchlist],
  );

  const renderFooter = useCallback(() => {
    if (loadingMore) {
      return (
        <View style={styles.footerBox}>
          <ActivityIndicator size="small" color={TV_COLORS.gold} />
          <Text style={styles.footerText}>Loading more titles…</Text>
        </View>
      );
    }
    if (loadMoreError) {
      return (
        <View style={styles.footerBox}>
          <TvFocusable
            appearance="pill"
            onPress={() => loadMore?.()}
            scaleOnFocus={1.04}
            borderRadius={20}
            style={styles.controlPill}
          >
            {({ focused }) => (
              <Text style={[styles.controlText, focused && styles.controlTextFocused]}>
                Retry Loading More
              </Text>
            )}
          </TvFocusable>
        </View>
      );
    }
    return <View style={styles.footerSpacer} />;
  }, [loadingMore, loadMoreError, loadMore]);

  if (!discoverVm) return null;

  const matchCountLabel = loading
    ? 'Updating…'
    : totalResults > 0
      ? `${totalResultsEstimated ? '~' : ''}${totalResults.toLocaleString()} titles`
      : displayItems.length > 0
        ? `${displayItems.length} titles`
        : '';

  return (
    <View style={styles.container}>
      {/* Slim Top Control Bar */}
      <View style={styles.topBar}>
        <View style={styles.controlsLeft}>
          {/* Media Type Toggle */}
          <View style={styles.segmentGroup}>
            {[
              { key: 'movie', label: 'Movies', pref: true },
              { key: 'tv', label: 'TV Shows', pref: false },
            ].map((m) => {
              const active = currentMediaType === m.key;
              return (
                <TvFocusable
                  key={m.key}
                  appearance="pill"
                  hasTVPreferredFocus={m.pref}
                  onPress={() => handleSwitchMediaType(m.key)}
                  scaleOnFocus={1.04}
                  borderRadius={20}
                  style={[styles.segmentPill, active && styles.segmentPillActive]}
                >
                  {({ focused }) => (
                    <Text
                      style={[
                        styles.segmentText,
                        active && styles.segmentTextActive,
                        focused && !active && styles.controlTextFocused,
                      ]}
                    >
                      {m.label}
                    </Text>
                  )}
                </TvFocusable>
              );
            })}
          </View>

          {/* Filters CTA Button */}
          <TvFocusable
            appearance="pill"
            onPress={() => setFilterModalOpen(true)}
            scaleOnFocus={1.05}
            borderRadius={22}
            focusBorderColor="#FFFFFF"
            style={styles.filtersBtn}
          >
            {() => (
              <View style={styles.filtersBtnInner}>
                <LinearGradient
                  colors={TV_GRADIENTS.selection}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFillObject}
                />
                <Text style={styles.filtersBtnText}>Filters</Text>
                {activeChips.length > 0 ? (
                  <View style={styles.filtersCountBadge}>
                    <Text style={styles.filtersCountText}>{activeChips.length}</Text>
                  </View>
                ) : null}
              </View>
            )}
          </TvFocusable>

          {/* Sort Cycler */}
          <TvFocusable
            appearance="pill"
            onPress={handleCycleSort}
            scaleOnFocus={1.04}
            borderRadius={20}
            style={styles.controlPill}
          >
            {({ focused }) => (
              <Text style={[styles.controlText, focused && styles.controlTextFocused]}>
                {`Sort: ${currentSortObj.label}`}
              </Text>
            )}
          </TvFocusable>

          {/* Clear (only when filters active) */}
          {activeChips.length > 0 ? (
            <TvFocusable
              appearance="pill"
              onPress={handleResetAll}
              scaleOnFocus={1.04}
              borderRadius={20}
              style={styles.clearPill}
            >
              {({ focused }) => (
                <Text style={[styles.clearText, focused && styles.controlTextFocused]}>
                  Clear
                </Text>
              )}
            </TvFocusable>
          ) : null}
        </View>

        {matchCountLabel ? <Text style={styles.matchCount}>{matchCountLabel}</Text> : null}
      </View>

      {/* Active Filter Summary Strip (only when filters active) */}
      {activeChips.length > 0 ? (
        <View style={styles.activeStripWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.activeStripContent}
          >
            {activeChips.map((chip) => {
              const isInclude = chip.variant === 'include';
              return (
                <TvFocusable
                  key={chip.id}
                  appearance="pill"
                  onPress={chip.onRemove}
                  scaleOnFocus={1.04}
                  borderRadius={18}
                  focusBorderColor={isInclude ? '#FFFFFF' : TV_COLORS.excludeText}
                  style={[
                    styles.activeChipFrame,
                    isInclude ? styles.activeChipInclude : styles.activeChipExclude,
                  ]}
                >
                  {() => (
                    <View style={styles.activeChipInner}>
                      <LinearGradient
                        colors={
                          isInclude ? TV_GRADIENTS.selection : TV_GRADIENTS.exclude
                        }
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={StyleSheet.absoluteFillObject}
                      />
                      <Text
                        style={[
                          styles.activeChipText,
                          isInclude
                            ? styles.activeChipTextInclude
                            : styles.activeChipTextExclude,
                        ]}
                        numberOfLines={1}
                      >
                        {isInclude ? `✓ ${chip.label}` : `✕ ${chip.label}`}
                      </Text>
                    </View>
                  )}
                </TvFocusable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {/* Spacious 3-Column 16:9 Landscape Poster Grid */}
      {loading && displayItems.length === 0 ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={TV_COLORS.gold} />
          <Text style={styles.stateText}>Discovering titles…</Text>
        </View>
      ) : displayItems.length === 0 ? (
        <View style={styles.centerState}>
          <Text style={styles.emptyTitle}>No matching titles</Text>
          <Text style={styles.stateText}>
            Try removing an excluded filter or opening Filters to broaden your search.
          </Text>
        </View>
      ) : (
        <FlatList
          data={displayItems}
          keyExtractor={keyExtractor}
          renderItem={renderCard}
          numColumns={3}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={styles.gridContent}
          showsVerticalScrollIndicator={false}
          removeClippedSubviews={false}
          initialNumToRender={12}
          maxToRenderPerBatch={9}
          windowSize={5}
          onEndReached={handleEndReached}
          onEndReachedThreshold={0.4}
          ListFooterComponent={renderFooter}
        />
      )}

      {/* Tri-State D-Pad Filter Studio Modal */}
      <TvFilterModal
        visible={filterModalOpen}
        discoverVm={discoverVm}
        onClose={() => setFilterModalOpen(false)}
        onApply={handleApplyModal}
        onResetAll={handleResetAll}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: TV_COLORS.canvas,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: TV_SPACE.overscanX,
    paddingTop: 14,
    paddingBottom: 14,
  },
  controlsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  segmentGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: TV_COLORS.glassPill,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: TV_COLORS.glassPillBorder,
    padding: 3,
    gap: 4,
  },
  segmentPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 18,
  },
  segmentPillActive: {
    backgroundColor: 'rgba(212, 168, 83, 0.22)',
  },
  segmentText: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.label,
    fontSize: 14,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: TV_COLORS.goldLight,
    fontWeight: '700',
  },
  filtersBtn: {
    borderRadius: 22,
    overflow: 'hidden',
  },
  filtersBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 10,
    gap: 8,
  },
  filtersBtnText: {
    color: TV_COLORS.goldInk,
    fontFamily: fonts.heading,
    fontSize: 14.5,
    fontWeight: '700',
  },
  filtersCountBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: 'rgba(20, 14, 3, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filtersCountText: {
    color: TV_COLORS.goldInk,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.badge,
    fontWeight: '700',
  },
  controlPill: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: TV_COLORS.glassPill,
    borderWidth: 1,
    borderColor: TV_COLORS.glassPillBorder,
  },
  controlText: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.label,
    fontSize: 14,
    fontWeight: '600',
  },
  controlTextFocused: {
    color: TV_COLORS.textPrimary,
  },
  clearPill: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 75, 64, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 96, 86, 0.32)',
  },
  clearText: {
    color: TV_COLORS.excludeText,
    fontFamily: fonts.label,
    fontSize: 13.5,
    fontWeight: '600',
  },
  matchCount: {
    color: TV_COLORS.textMuted,
    fontFamily: fonts.label,
    fontSize: 14,
    fontWeight: '600',
  },
  activeStripWrap: {
    paddingBottom: 12,
  },
  activeStripContent: {
    paddingHorizontal: TV_SPACE.overscanX,
    gap: 10,
    alignItems: 'center',
  },
  activeChipFrame: {
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
  },
  activeChipInclude: {
    borderColor: 'rgba(230, 193, 110, 0.72)',
  },
  activeChipExclude: {
    borderColor: TV_COLORS.excludeBorder,
  },
  activeChipInner: {
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  activeChipText: {
    fontFamily: fonts.label,
    fontSize: 13,
    fontWeight: '700',
  },
  activeChipTextInclude: {
    color: TV_COLORS.goldInk,
  },
  activeChipTextExclude: {
    color: TV_COLORS.excludeText,
  },
  gridContent: {
    paddingHorizontal: TV_SPACE.overscanX,
    paddingTop: 10,
    paddingBottom: 48,
  },
  gridRow: {
    gap: GRID_GAP,
    marginBottom: GRID_GAP,
  },
  cardCell: {
    width: CARD_W,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: TV_SPACE.overscanX,
    gap: 12,
  },
  emptyTitle: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.sectionTitle,
    fontWeight: '700',
  },
  stateText: {
    color: TV_COLORS.textMuted,
    fontFamily: fonts.body,
    fontSize: 15,
    textAlign: 'center',
  },
  footerBox: {
    paddingVertical: 24,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  footerText: {
    color: TV_COLORS.textMuted,
    fontFamily: fonts.label,
    fontSize: 14,
  },
  footerSpacer: {
    height: 28,
  },
});
