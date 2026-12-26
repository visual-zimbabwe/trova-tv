import React, { memo, useCallback, useEffect, useRef } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { TvPosterCard } from './TvPosterCard';
import { TvFocusable } from './TvFocusable';
import { fonts } from '../theme/tokens';
import { watchlistEntryKey } from '../lib/watchlistModel';
import { prefetchTvLandscapeArt } from '../lib/tvLandscapeArt';
import { TV_CARD, TV_COLORS, TV_FOCUS, TV_SPACE, TV_TYPE } from './tvTheme';

function resolveRailCardWidth(variant) {
  switch (variant) {
    case 'portrait':
    case 'poster':
      return TV_CARD.posterW;
    case 'compact':
      return TV_CARD.landscapeCompactW;
    case 'large':
      return TV_CARD.landscapeLargeW;
    case 'backdrop':
    case 'landscape':
    default:
      return TV_CARD.landscapeW;
  }
}

/**
 * Apple TV-Grade 10-Foot Horizontal Content Swimlane Rail.
 * Defaults to spacious 16:9 landscape cards (`264x148dp`, `22dp` gap, `32dp` vertical rhythm),
 * aligns the focused card cleanly at the left overscan keyline (`viewPosition: 0`),
 * and disables subview clipping so scaled focused cards never clip at rail edges.
 */
export const TvContentRail = memo(function TvContentRail({
  title,
  subtitle,
  data = [],
  variant = 'landscape', // 'landscape' | 'compact' | 'large' | 'portrait' | 'poster'
  showRank = false,
  savedKeys,
  sortMode,
  onToggleSort,
  onSeeAll,
  onExplore,
  onSelectItem,
  onToggleWatchlist,
  onRailFocus,
  onItemFocus,
}) {
  const flatListRef = useRef(null);
  const railYRef = useRef(0);
  const handleSeeAll = onSeeAll || onExplore;

  const isLandscape = variant !== 'portrait' && variant !== 'poster';

  useEffect(() => {
    if (isLandscape && Array.isArray(data) && data.length > 0) {
      prefetchTvLandscapeArt(data, 6);
    }
  }, [data, isLandscape]);

  const notifyRailFocus = useCallback(() => {
    onRailFocus?.(railYRef.current);
  }, [onRailFocus]);

  const handleCardFocus = useCallback(
    (item, index) => {
      notifyRailFocus();
      onItemFocus?.(item, index);
      if (flatListRef.current && index >= 0 && index < data.length) {
        try {
          flatListRef.current.scrollToIndex({
            index,
            animated: true,
            viewPosition: 0,
            viewOffset: TV_SPACE.overscanX,
          });
        } catch {
          // Ignore layout race before measurement
        }
      }
    },
    [data.length, notifyRailFocus, onItemFocus],
  );

  if (!Array.isArray(data) || data.length === 0) return null;

  const baseCardW = resolveRailCardWidth(variant);
  const rankExtra = showRank ? 44 : 0;
  const cardSpan = baseCardW + rankExtra + TV_SPACE.cardGap;

  return (
    <View
      style={styles.railContainer}
      onLayout={(e) => {
        railYRef.current = e.nativeEvent.layout.y;
      }}
    >
      {/* Quiet Editorial Header Row */}
      <View style={styles.headerRow}>
        <View style={styles.titleLine}>
          <Text numberOfLines={1} style={styles.title}>
            {title}
          </Text>

          {subtitle ? (
            <Text numberOfLines={1} style={styles.subtitle}>
              {subtitle}
            </Text>
          ) : null}

          <View style={styles.actionsGroup}>
            {onToggleSort ? (
              <TvFocusable
                appearance="text"
                onPress={onToggleSort}
                onFocus={notifyRailFocus}
                scaleOnFocus={TV_FOCUS.scaleSmall}
                borderRadius={6}
                style={styles.headerAction}
                accessibilityLabel={`Sort ${title} by ${sortMode === 'year' ? 'rating' : 'year'}`}
              >
                {({ focused }) => (
                  <Text
                    style={[
                      styles.headerActionText,
                      focused && styles.headerActionTextFocused,
                    ]}
                  >
                    {sortMode === 'year' ? 'Chronological' : 'Top Rated'}
                  </Text>
                )}
              </TvFocusable>
            ) : null}

            {handleSeeAll ? (
              <TvFocusable
                appearance="text"
                onPress={handleSeeAll}
                onFocus={notifyRailFocus}
                scaleOnFocus={TV_FOCUS.scaleSmall}
                borderRadius={6}
                style={styles.headerAction}
                accessibilityLabel={`See all ${title}`}
              >
                {({ focused }) => (
                  <Text
                    style={[
                      styles.headerActionText,
                      focused && styles.headerActionTextFocused,
                    ]}
                  >
                    See All
                  </Text>
                )}
              </TvFocusable>
            ) : null}
          </View>
        </View>
      </View>

      {/* Horizontal Landscape Swimlane */}
      <FlatList
        ref={flatListRef}
        horizontal
        data={data}
        keyExtractor={(item, idx) =>
          `${watchlistEntryKey(item) || item.tmdbId || item.id || idx}-${idx}`
        }
        showsHorizontalScrollIndicator={false}
        removeClippedSubviews={false}
        snapToAlignment="start"
        contentContainerStyle={styles.listContent}
        initialNumToRender={5}
        maxToRenderPerBatch={6}
        windowSize={5}
        getItemLayout={(_, index) => ({
          length: cardSpan,
          offset: cardSpan * index,
          index,
        })}
        onScrollToIndexFailed={() => {}}
        renderItem={({ item, index }) => {
          const key = watchlistEntryKey(item);
          const isSaved = Boolean(
            savedKeys &&
              key &&
              (typeof savedKeys.has === 'function'
                ? savedKeys.has(key)
                : Array.isArray(savedKeys) && savedKeys.includes(key)),
          );
          return (
            <View style={styles.cardSlot}>
              <TvPosterCard
                item={item}
                variant={variant}
                rank={showRank ? index + 1 : undefined}
                saved={isSaved}
                onPress={onSelectItem}
                onLongPress={onToggleWatchlist}
                onFocus={() => handleCardFocus(item, index)}
              />
            </View>
          );
        }}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  railContainer: {
    marginBottom: TV_SPACE.railGap,
  },
  headerRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'flex-start',
    marginBottom: 4,
    paddingHorizontal: TV_SPACE.overscanX,
  },
  titleLine: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  title: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.railTitle,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  subtitle: {
    color: TV_COLORS.textMuted,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.meta,
    fontWeight: '600',
  },
  actionsGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 14,
    marginLeft: 6,
  },
  headerAction: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: TV_SPACE.chipMin,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  headerActionText: {
    color: TV_COLORS.textMuted,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '700',
  },
  headerActionTextFocused: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  listContent: {
    paddingHorizontal: TV_SPACE.overscanX,
    paddingVertical: 14,
  },
  cardSlot: {
    marginRight: TV_SPACE.cardGap,
  },
});
