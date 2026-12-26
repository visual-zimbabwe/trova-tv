import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { TvFocusable } from './TvFocusable';
import { TvContentRail } from './TvContentRail';
import { TvPosterCard } from './TvPosterCard';
import { fonts } from '../theme/tokens';
import { fetchStaticCollectionRows, getStaticCollectionRows } from '../lib/collectionMovieRows';
import {
  filterCollectionRows,
  getIndexLetters,
  prepareFranchiseIndex,
  sortCollectionRows,
} from '../lib/collectionFilters';
import { FRANCHISE_REGIONS, FRANCHISE_SORT_OPTIONS } from '../lib/franchiseTaxonomy';
import { getImdbTop100Movies, getImdbTop100Tv } from '../lib/imdbTop100Catalog';
import { watchlistEntryKey } from '../lib/watchlistModel';
import { TV_COLORS, TV_FOCUS, TV_GRADIENTS, TV_SPACE, TV_TYPE } from './tvTheme';
import { normalizeTvBackdropUrl, prefetchTvLandscapeArt } from '../lib/tvLandscapeArt';

let _cachedRawSource = null;
let _cachedIndexedRows = null;

function normalizeFranchiseItem(item, rowBackdropUrl) {
  if (!item) return item;
  const tmdbId = item.tmdbId ?? item.id ?? null;
  const rawBackdrop =
    item.backdropUrl ||
    (item.backdrop_path ? `https://image.tmdb.org/t/p/w780${item.backdrop_path}` : null) ||
    rowBackdropUrl ||
    null;
  const backdropUrl = normalizeTvBackdropUrl(rawBackdrop, 'w780') || rawBackdrop;
  const posterUrl =
    item.posterUrl ||
    (item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : null) ||
    null;

  return {
    ...item,
    id: tmdbId,
    tmdbId,
    mediaType: 'movie',
    posterUrl,
    backdropUrl,
  };
}

function getIndexedFranchiseRows(rawRows) {
  if (!Array.isArray(rawRows) || rawRows.length === 0) return [];
  if (_cachedRawSource === rawRows && _cachedIndexedRows) {
    return _cachedIndexedRows;
  }
  const indexed = prepareFranchiseIndex(rawRows).map((row) => {
    const rowBackdrop = normalizeTvBackdropUrl(row.backdropUrl, 'w780') || row.backdropUrl || null;
    const rawItems = Array.isArray(row.items) ? row.items : Array.isArray(row.movies) ? row.movies : [];
    return {
      ...row,
      backdropUrl: rowBackdrop,
      items: rawItems.map((item) => normalizeFranchiseItem(item, rowBackdrop)),
    };
  });
  _cachedRawSource = rawRows;
  _cachedIndexedRows = indexed;
  return indexed;
}

const TYPE_PILLS = [
  { key: 'all', label: 'All' },
  { key: 'franchise', label: 'Franchise' },
  { key: 'saga', label: 'Saga' },
  { key: 'trilogy', label: 'Trilogy' },
  { key: 'series', label: 'Series' },
  { key: 'anthology', label: 'Anthology' },
];

const REGION_CYCLE = [
  { key: 'all', label: 'All Regions' },
  ...FRANCHISE_REGIONS.map((r) => ({ key: r.key, label: r.shortLabel || r.label })),
];

const SORT_CYCLE = FRANCHISE_SORT_OPTIONS.map((opt) => ({
  key: opt.key,
  label: opt.key === 'count' ? 'Most Films' : opt.label,
}));

function isItemSaved(savedKeys, item) {
  const key = watchlistEntryKey(item);
  if (!savedKeys || !key) return false;
  if (typeof savedKeys.has === 'function') return savedKeys.has(key);
  return Array.isArray(savedKeys) && savedKeys.includes(key);
}

/**
 * S07: Apple TV+ 10-Foot Franchises Browser (2,443 curated franchises) & IMDb Top 100 Canon.
 */
export function TvCollectionsScreen({
  savedKeys,
  onSelectItem,
  onToggleWatchlist,
}) {
  const listRef = useRef(null);
  const [tab, setTab] = useState('franchises'); // 'franchises' | 'imdb-movies' | 'imdb-tv'
  const [selectedType, setSelectedType] = useState('all');
  const [regionIdx, setRegionIdx] = useState(0);
  const [sortIdx, setSortIdx] = useState(0);
  const [showAzStrip, setShowAzStrip] = useState(false);
  const [letterFilter, setLetterFilter] = useState(null);

  const [rawRows, setRawRows] = useState(() => {
    try {
      return getStaticCollectionRows() || [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (rawRows.length === 0) {
      fetchStaticCollectionRows()
        .then((res) => setRawRows(res || []))
        .catch(() => {});
    }
  }, [rawRows.length]);

  const indexedRows = useMemo(() => getIndexedFranchiseRows(rawRows), [rawRows]);
  const activeRegion = REGION_CYCLE[regionIdx] || REGION_CYCLE[0];
  const activeSort = SORT_CYCLE[sortIdx] || SORT_CYCLE[0];

  const baseFilteredRows = useMemo(() => {
    const filtered = filterCollectionRows(indexedRows, {
      franchiseTypes: selectedType === 'all' ? [] : [selectedType],
      regions: activeRegion.key === 'all' ? [] : [activeRegion.key],
    });
    return sortCollectionRows(filtered, activeSort.key);
  }, [indexedRows, selectedType, activeRegion.key, activeSort.key]);

  const availableLetters = useMemo(() => getIndexLetters(baseFilteredRows), [baseFilteredRows]);

  const displayedRows = useMemo(() => {
    if (!letterFilter) return baseFilteredRows;
    return filterCollectionRows(baseFilteredRows, { letterFilter });
  }, [baseFilteredRows, letterFilter]);

  useEffect(() => {
    if (tab !== 'franchises' || displayedRows.length === 0) return;
    const topItems = displayedRows
      .slice(0, 2)
      .flatMap((row) => (row.items || []).slice(0, 4));
    prefetchTvLandscapeArt(topItems, 8);
  }, [tab, displayedRows]);

  const imdbMovies = useMemo(() => getImdbTop100Movies(), []);
  const imdbTv = useMemo(() => getImdbTop100Tv(), []);

  const handleCycleRegion = useCallback(() => {
    setRegionIdx((prev) => (prev + 1) % REGION_CYCLE.length);
    setLetterFilter(null);
  }, []);

  const handleCycleSort = useCallback(() => {
    setSortIdx((prev) => (prev + 1) % SORT_CYCLE.length);
  }, []);

  const handleResetFilters = useCallback(() => {
    setSelectedType('all');
    setRegionIdx(0);
    setSortIdx(0);
    setLetterFilter(null);
  }, []);

  const hasActiveFilters =
    selectedType !== 'all' || regionIdx !== 0 || Boolean(letterFilter);

  const renderFranchiseRow = useCallback(
    ({ item: row }) => {
      const count = row.items?.length || 0;
      const ratingLabel =
        row.avgRating && row.avgRating !== 'N/A' ? `★ ${row.avgRating}` : null;
      const subtitle = [`${count} ${count === 1 ? 'film' : 'films'}`, ratingLabel, row.yearSpan]
        .filter(Boolean)
        .join('  ·  ');

      return (
        <TvContentRail
          title={row.title || row.name}
          subtitle={subtitle}
          data={row.items || row.movies || []}
          variant="landscape"
          savedKeys={savedKeys}
          onSelectItem={onSelectItem}
          onToggleWatchlist={onToggleWatchlist}
        />
      );
    },
    [savedKeys, onSelectItem, onToggleWatchlist],
  );

  const renderImdbCard = useCallback(
    ({ item, index }) => (
      <TvPosterCard
        item={item}
        rank={item.rank || index + 1}
        variant="landscape"
        saved={isItemSaved(savedKeys, item)}
        onPress={onSelectItem}
        onLongPress={onToggleWatchlist}
      />
    ),
    [savedKeys, onSelectItem, onToggleWatchlist],
  );

  const listHeader = (
    <View style={styles.headerContainer}>
      <View style={styles.titleRow}>
        <View style={styles.titleMeta}>
          <Text style={styles.title}>Franchises</Text>
          <Text style={styles.countText}>
            {tab === 'franchises'
              ? `${displayedRows.length.toLocaleString()} curated`
              : 'IMDb Top 100'}
          </Text>
        </View>

        <View style={styles.modeTabs}>
          {[
            { key: 'franchises', label: 'Franchises' },
            { key: 'imdb-movies', label: 'Top 100 Films' },
            { key: 'imdb-tv', label: 'Top 100 Series' },
          ].map((item) => {
            const active = tab === item.key;
            return (
              <TvFocusable
                key={item.key}
                appearance="text"
                onPress={() => setTab(item.key)}
                scaleOnFocus={TV_FOCUS.scaleSmall}
                borderRadius={999}
                style={styles.modeTabBtn}
              >
                {({ focused }) => (
                  <View style={styles.modeTabInner}>
                    <Text
                      style={[
                        styles.modeTabText,
                        active && styles.modeTabTextActive,
                        focused && styles.textFocused,
                      ]}
                    >
                      {item.label}
                    </Text>
                    {active ? <View style={styles.activeUnderline} /> : null}
                  </View>
                )}
              </TvFocusable>
            );
          })}
        </View>
      </View>

      {tab === 'franchises' ? (
        <>
          <View style={styles.filterBar}>
            <View style={styles.typePillsRow}>
              {TYPE_PILLS.map((pill, idx) => {
                const active = selectedType === pill.key;
                return (
                  <TvFocusable
                    key={pill.key}
                    appearance="pill"
                    hasTVPreferredFocus={idx === 0}
                    onPress={() => {
                      setSelectedType(pill.key);
                      setLetterFilter(null);
                    }}
                    scaleOnFocus={TV_FOCUS.scaleSmall}
                    borderRadius={999}
                    style={[styles.pillBase, !active && styles.pillIdle]}
                  >
                    {({ focused }) =>
                      active ? (
                        <LinearGradient
                          colors={TV_GRADIENTS.selection}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={styles.pillGradient}
                        >
                          <Text style={styles.pillTextSelected}>{pill.label}</Text>
                        </LinearGradient>
                      ) : (
                        <Text style={[styles.pillText, focused && styles.textFocused]}>
                          {pill.label}
                        </Text>
                      )
                    }
                  </TvFocusable>
                );
              })}
            </View>

            <View style={styles.controlsRow}>
              <TvFocusable
                appearance="pill"
                onPress={handleCycleRegion}
                scaleOnFocus={TV_FOCUS.scaleSmall}
                borderRadius={999}
                style={[styles.controlPill, regionIdx > 0 && styles.controlPillActive]}
              >
                {({ focused }) => (
                  <Text
                    style={[
                      styles.controlText,
                      regionIdx > 0 && styles.controlTextActive,
                      focused && styles.textFocused,
                    ]}
                  >
                    Region: {activeRegion.label}
                  </Text>
                )}
              </TvFocusable>

              <TvFocusable
                appearance="pill"
                onPress={handleCycleSort}
                scaleOnFocus={TV_FOCUS.scaleSmall}
                borderRadius={999}
                style={styles.controlPill}
              >
                {({ focused }) => (
                  <Text style={[styles.controlText, focused && styles.textFocused]}>
                    Sort: {activeSort.label}
                  </Text>
                )}
              </TvFocusable>

              <TvFocusable
                appearance="pill"
                onPress={() => setShowAzStrip((prev) => !prev)}
                scaleOnFocus={TV_FOCUS.scaleSmall}
                borderRadius={999}
                style={[
                  styles.controlPill,
                  (showAzStrip || Boolean(letterFilter)) && styles.controlPillActive,
                ]}
              >
                {({ focused }) => (
                  <Text
                    style={[
                      styles.controlText,
                      (showAzStrip || Boolean(letterFilter)) && styles.controlTextActive,
                      focused && styles.textFocused,
                    ]}
                  >
                    {letterFilter ? `A–Z: ${letterFilter}` : 'A–Z'}
                  </Text>
                )}
              </TvFocusable>

              {hasActiveFilters ? (
                <TvFocusable
                  appearance="text"
                  onPress={handleResetFilters}
                  scaleOnFocus={TV_FOCUS.scaleSmall}
                  borderRadius={999}
                  style={styles.clearBtn}
                >
                  {({ focused }) => (
                    <Text style={[styles.clearText, focused && styles.textFocused]}>Clear</Text>
                  )}
                </TvFocusable>
              ) : null}
            </View>
          </View>

          {showAzStrip ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.azStrip}
            >
              <TvFocusable
                appearance="pill"
                onPress={() => setLetterFilter(null)}
                scaleOnFocus={TV_FOCUS.scaleSmall}
                borderRadius={999}
                style={[styles.azPill, !letterFilter && styles.controlPillActive]}
              >
                {({ focused }) => (
                  <Text
                    style={[
                      styles.azText,
                      !letterFilter && styles.controlTextActive,
                      focused && styles.textFocused,
                    ]}
                  >
                    All
                  </Text>
                )}
              </TvFocusable>
              {availableLetters.map((letter) => {
                const active = letterFilter === letter;
                return (
                  <TvFocusable
                    key={letter}
                    appearance="pill"
                    onPress={() => setLetterFilter((prev) => (prev === letter ? null : letter))}
                    scaleOnFocus={TV_FOCUS.scaleSmall}
                    borderRadius={999}
                    style={[styles.azPill, active && styles.controlPillActive]}
                  >
                    {({ focused }) => (
                      <Text
                        style={[
                          styles.azText,
                          active && styles.controlTextActive,
                          focused && styles.textFocused,
                        ]}
                      >
                        {letter}
                      </Text>
                    )}
                  </TvFocusable>
                );
              })}
            </ScrollView>
          ) : null}
        </>
      ) : null}
    </View>
  );

  if (tab === 'franchises') {
    return (
      <View style={styles.container}>
        <FlatList
          ref={listRef}
          data={displayedRows}
          keyExtractor={(item, idx) => String(item.id || item.title || idx)}
          renderItem={renderFranchiseRow}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>No matching franchises</Text>
              <Text style={styles.emptySub}>
                Try clearing a type, region, or letter filter to explore all {rawRows.length.toLocaleString()} franchises.
              </Text>
            </View>
          }
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          initialNumToRender={3}
          maxToRenderPerBatch={2}
          windowSize={3}
          removeClippedSubviews={false}
        />
      </View>
    );
  }

  const imdbData = tab === 'imdb-tv' ? imdbTv : imdbMovies;

  return (
    <View style={styles.container}>
      <FlatList
        key={tab}
        data={imdbData}
        numColumns={3}
        keyExtractor={(item, idx) => `${watchlistEntryKey(item) || item.tmdbId || idx}-${idx}`}
        renderItem={renderImdbCard}
        ListHeaderComponent={listHeader}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        initialNumToRender={9}
        maxToRenderPerBatch={9}
        windowSize={5}
        removeClippedSubviews={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: TV_COLORS.canvas,
    flex: 1,
  },
  listContent: {
    paddingBottom: 64,
    paddingTop: 14,
  },
  headerContainer: {
    marginBottom: 18,
    paddingHorizontal: TV_SPACE.overscanX,
  },
  titleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  titleMeta: {
    alignItems: 'baseline',
    flexDirection: 'row',
    gap: 12,
  },
  title: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.display,
    fontSize: TV_TYPE.h1,
    fontWeight: '800',
  },
  countText: {
    color: TV_COLORS.textMuted,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.meta,
    fontWeight: '600',
  },
  modeTabs: {
    flexDirection: 'row',
    gap: 16,
  },
  modeTabBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: TV_SPACE.chipMin,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  modeTabInner: {
    alignItems: 'center',
  },
  modeTabText: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.meta,
    fontWeight: '600',
  },
  modeTabTextActive: {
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
  filterBar: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'space-between',
  },
  typePillsRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  controlsRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pillBase: {
    alignItems: 'center',
    borderRadius: 999,
    justifyContent: 'center',
    minHeight: TV_SPACE.chipMin,
    overflow: 'hidden',
  },
  pillIdle: {
    backgroundColor: TV_COLORS.glassPill,
    borderColor: TV_COLORS.glassPillBorder,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  pillGradient: {
    alignItems: 'center',
    borderRadius: 999,
    justifyContent: 'center',
    minHeight: TV_SPACE.chipMin,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  pillText: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.meta,
    fontWeight: '600',
  },
  pillTextSelected: {
    color: TV_COLORS.goldInk,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '800',
  },
  controlPill: {
    alignItems: 'center',
    backgroundColor: TV_COLORS.glassPill,
    borderColor: TV_COLORS.glassPillBorder,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: TV_SPACE.chipMin,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  controlPillActive: {
    backgroundColor: TV_COLORS.goldSubtle,
    borderColor: TV_COLORS.gold,
  },
  controlText: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.meta,
    fontWeight: '600',
  },
  controlTextActive: {
    color: TV_COLORS.goldLight,
    fontFamily: fonts.heading,
    fontWeight: '700',
  },
  clearBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: TV_SPACE.chipMin,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  clearText: {
    color: TV_COLORS.textMuted,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.meta,
    fontWeight: '600',
  },
  textFocused: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  azStrip: {
    alignItems: 'center',
    gap: 8,
    paddingTop: 12,
    paddingVertical: 4,
  },
  azPill: {
    alignItems: 'center',
    backgroundColor: TV_COLORS.glassPill,
    borderColor: TV_COLORS.glassPillBorder,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: TV_SPACE.chipMin,
    minWidth: 42,
    paddingHorizontal: 10,
  },
  azText: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '700',
  },
  gridRow: {
    gap: TV_SPACE.cardGap,
    marginBottom: TV_SPACE.cardGap,
    paddingHorizontal: TV_SPACE.overscanX,
  },
  emptyBox: {
    alignItems: 'center',
    marginHorizontal: TV_SPACE.overscanX,
    marginTop: 32,
    padding: 36,
  },
  emptyTitle: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.heading,
    fontSize: 18,
    fontWeight: '700',
  },
  emptySub: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.body,
    fontSize: TV_TYPE.meta,
    marginTop: 8,
    textAlign: 'center',
  },
});
