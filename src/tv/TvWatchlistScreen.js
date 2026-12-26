import React, { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { TvFocusable } from './TvFocusable';
import { TvPosterCard } from './TvPosterCard';
import { TvContentRail } from './TvContentRail';
import { fonts } from '../theme/tokens';
import { getUserWatchlistCollections, watchlistEntryKey } from '../lib/watchlistModel';
import { sortRailItems } from '../lib/railSort';
import { TV_COLORS, TV_FOCUS, TV_GRADIENTS, TV_SPACE, TV_TYPE } from './tvTheme';

function isItemSaved(savedKeys, item) {
  const key = watchlistEntryKey(item);
  if (!savedKeys || !key) return false;
  if (typeof savedKeys.has === 'function') return savedKeys.has(key);
  return Array.isArray(savedKeys) && savedKeys.includes(key);
}

/**
 * S10a: Apple TV+ 10-Foot Watchlist Screen.
 * Clean filter pills (All, Movies, TV Shows, Collections, Downloads), 1-click Quick Remove
 * mode toggle, and spacious 3-column 16:9 landscape grid.
 */
export function TvWatchlistScreen({
  watchlist = [],
  collections = [],
  savedKeys,
  onSelectItem,
  onToggleWatchlist,
  onNavigateTab,
}) {
  const scrollRef = useRef(null);
  const [selectedFilter, setSelectedFilter] = useState('all'); // 'all' | 'movie' | 'tv' | 'shelves' | <collectionId>
  const [sortMode, setSortMode] = useState('rating'); // 'rating' | 'year'
  const [quickRemoveMode, setQuickRemoveMode] = useState(false);

  const handleRailFocus = useCallback((railY) => {
    if (typeof railY === 'number') {
      scrollRef.current?.scrollTo({ y: Math.max(0, railY - 120), animated: true });
    }
  }, []);

  const userCols = useMemo(() => getUserWatchlistCollections(collections), [collections]);

  const collectionShelves = useMemo(() => {
    return userCols
      .map((col) => {
        const items = watchlist.filter(
          (item) => Array.isArray(item.collectionIds) && item.collectionIds.includes(col.id),
        );
        return {
          col,
          count: items.length,
          items: sortRailItems(items, sortMode),
        };
      })
      .filter((shelf) => shelf.count > 0);
  }, [userCols, watchlist, sortMode]);

  const filteredItems = useMemo(() => {
    if (selectedFilter === 'shelves') return [];
    const base = watchlist.filter((item) => {
      if (selectedFilter === 'all') return true;
      if (selectedFilter === 'movie') return item.mediaType === 'movie';
      if (selectedFilter === 'tv') return item.mediaType === 'tv';
      return Array.isArray(item.collectionIds) && item.collectionIds.includes(selectedFilter);
    });
    return sortRailItems(base, sortMode);
  }, [watchlist, selectedFilter, sortMode]);

  const moviesCount = useMemo(
    () => watchlist.filter((i) => i.mediaType === 'movie').length,
    [watchlist],
  );
  const tvCount = useMemo(
    () => watchlist.filter((i) => i.mediaType === 'tv').length,
    [watchlist],
  );

  const handleCardPress = useCallback(
    (item) => {
      if (quickRemoveMode) {
        onToggleWatchlist?.(item);
      } else {
        onSelectItem?.(item);
      }
    },
    [quickRemoveMode, onToggleWatchlist, onSelectItem],
  );

  const filterTabs = useMemo(() => {
    const base = [
      { key: 'all', label: `All (${watchlist.length})` },
      { key: 'movie', label: `Movies (${moviesCount})` },
      { key: 'tv', label: `TV Shows (${tvCount})` },
    ];
    if (collectionShelves.length > 0) {
      base.push({ key: 'shelves', label: `Collections (${collectionShelves.length})` });
    }
    return base;
  }, [watchlist.length, moviesCount, tvCount, collectionShelves.length]);

  const renderHeader = (
    <View style={styles.headerWrap}>
      <View style={styles.headerBlock}>
        <View style={styles.titleGroup}>
          <Text style={styles.title}>Watchlist</Text>
          <Text style={styles.countText}>
            {selectedFilter === 'shelves'
              ? `${watchlist.length} saved`
              : `${filteredItems.length} ${filteredItems.length === 1 ? 'title' : 'titles'}`}
          </Text>
        </View>

        <View style={styles.headerActions}>
          <TvFocusable
            appearance="pill"
            onPress={() => setQuickRemoveMode((prev) => !prev)}
            scaleOnFocus={TV_FOCUS.scaleSmall}
            borderRadius={999}
            style={[styles.controlPill, quickRemoveMode && styles.quickRemoveActive]}
            accessibilityLabel="Toggle quick remove mode"
          >
            {({ focused }) => (
              <Text
                style={[
                  styles.controlText,
                  quickRemoveMode && styles.quickRemoveText,
                  focused && styles.textFocused,
                ]}
              >
                {quickRemoveMode ? 'Quick Remove: ON' : 'Quick Remove'}
              </Text>
            )}
          </TvFocusable>

          <TvFocusable
            appearance="pill"
            onPress={() => setSortMode((prev) => (prev === 'rating' ? 'year' : 'rating'))}
            scaleOnFocus={TV_FOCUS.scaleSmall}
            borderRadius={999}
            style={styles.controlPill}
          >
            {({ focused }) => (
              <Text style={[styles.controlText, focused && styles.textFocused]}>
                Sort: {sortMode === 'rating' ? 'Top Rated' : 'Year'}
              </Text>
            )}
          </TvFocusable>

          {onNavigateTab ? (
            <TvFocusable
              appearance="pill"
              onPress={() => onNavigateTab('downloads')}
              scaleOnFocus={TV_FOCUS.scaleSmall}
              borderRadius={999}
              style={styles.controlPill}
            >
              {({ focused }) => (
                <Text style={[styles.controlText, focused && styles.textFocused]}>
                  Downloads
                </Text>
              )}
            </TvFocusable>
          ) : null}
        </View>
      </View>

      {quickRemoveMode ? (
        <View style={styles.quickRemoveBanner}>
          <Text style={styles.quickRemoveHint}>
            Quick Remove active — press Select on any poster to remove it from your Watchlist.
          </Text>
        </View>
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterStrip}
      >
        {filterTabs.map((tab, idx) => {
          const active = selectedFilter === tab.key;
          return (
            <TvFocusable
              key={tab.key}
              appearance="pill"
              hasTVPreferredFocus={idx === 0}
              onPress={() => setSelectedFilter(tab.key)}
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
                    <Text style={styles.pillTextSelected}>{tab.label}</Text>
                  </LinearGradient>
                ) : (
                  <Text style={[styles.pillText, focused && styles.textFocused]}>
                    {tab.label}
                  </Text>
                )
              }
            </TvFocusable>
          );
        })}

        {userCols.map((c) => {
          const cnt = watchlist.filter(
            (item) => Array.isArray(item.collectionIds) && item.collectionIds.includes(c.id),
          ).length;
          if (cnt === 0) return null;
          const active = selectedFilter === c.id;
          return (
            <TvFocusable
              key={c.id}
              appearance="pill"
              onPress={() => setSelectedFilter(c.id)}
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
                    <Text style={styles.pillTextSelected}>{`${c.name} (${cnt})`}</Text>
                  </LinearGradient>
                ) : (
                  <Text style={[styles.pillText, focused && styles.textFocused]}>
                    {`${c.name} (${cnt})`}
                  </Text>
                )
              }
            </TvFocusable>
          );
        })}
      </ScrollView>
    </View>
  );

  const renderGridItem = useCallback(
    ({ item }) => (
      <TvPosterCard
        item={item}
        variant="landscape"
        saved={isItemSaved(savedKeys, item)}
        onPress={handleCardPress}
        onLongPress={onToggleWatchlist}
      />
    ),
    [savedKeys, handleCardPress, onToggleWatchlist],
  );

  if (watchlist.length === 0) {
    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {renderHeader}
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>Your Watchlist is empty</Text>
          <Text style={styles.emptySub}>
            Open any Movie or TV Show and select “+ Watchlist” to build your personal cinema shelf.
          </Text>
        </View>
      </ScrollView>
    );
  }

  if (selectedFilter === 'shelves') {
    return (
      <ScrollView
        ref={scrollRef}
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {renderHeader}
        {collectionShelves.map((shelf) => (
          <TvContentRail
            key={shelf.col.id}
            title={shelf.col.name}
            subtitle={`${shelf.count} ${shelf.count === 1 ? 'title' : 'titles'}`}
            data={shelf.items.slice(0, 32)}
            variant="landscape"
            savedKeys={savedKeys}
            onSelectItem={handleCardPress}
            onToggleWatchlist={onToggleWatchlist}
            onExplore={() => setSelectedFilter(shelf.col.id)}
            onRailFocus={handleRailFocus}
          />
        ))}
      </ScrollView>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={filteredItems}
        numColumns={3}
        keyExtractor={(item, idx) => `${watchlistEntryKey(item) || item.tmdbId || idx}-${idx}`}
        renderItem={renderGridItem}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No saved titles in this filter</Text>
          </View>
        }
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={styles.scrollContent}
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
  scrollContent: {
    paddingBottom: 64,
    paddingTop: 14,
  },
  headerWrap: {
    marginBottom: 18,
  },
  headerBlock: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingHorizontal: TV_SPACE.overscanX,
  },
  titleGroup: {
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
  headerActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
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
  controlText: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.meta,
    fontWeight: '600',
  },
  quickRemoveActive: {
    backgroundColor: TV_COLORS.excludeFill,
    borderColor: TV_COLORS.excludeBorder,
  },
  quickRemoveText: {
    color: TV_COLORS.excludeText,
    fontFamily: fonts.heading,
    fontWeight: '700',
  },
  quickRemoveBanner: {
    backgroundColor: TV_COLORS.excludeFill,
    borderColor: TV_COLORS.excludeBorder,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 12,
    marginHorizontal: TV_SPACE.overscanX,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  quickRemoveHint: {
    color: TV_COLORS.excludeText,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.meta,
    fontWeight: '600',
  },
  filterStrip: {
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: TV_SPACE.overscanX,
    paddingVertical: 4,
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
  textFocused: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  gridRow: {
    gap: TV_SPACE.cardGap,
    marginBottom: TV_SPACE.cardGap,
    paddingHorizontal: TV_SPACE.overscanX,
  },
  emptyBox: {
    alignItems: 'center',
    marginHorizontal: TV_SPACE.overscanX,
    marginTop: 28,
    padding: 36,
  },
  emptyTitle: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.heading,
    fontSize: 18,
    fontWeight: '700',
    marginTop: 10,
  },
  emptySub: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.body,
    fontSize: TV_TYPE.meta,
    marginTop: 8,
    textAlign: 'center',
  },
});
