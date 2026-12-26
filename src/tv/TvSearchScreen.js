import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { TvFocusable } from './TvFocusable';
import { TvPosterCard } from './TvPosterCard';
import { TvContentRail } from './TvContentRail';
import { MediaArtwork } from '../components/MediaArtwork';
import { fonts } from '../theme/tokens';
import { partitionSearchResults } from '../lib/searchRanker';
import { fetchHomeTraktTrendingRail } from '../lib/homeFeed';
import { loadPickedForYouPool } from '../lib/pickedForYouService';
import { useTvLandscapeArt, normalizeTvBackdropUrl } from '../lib/tvLandscapeArt';
import { resolveRatingValue } from '../lib/ratings';
import { watchlistEntryKey } from '../lib/watchlistModel';
import { TV_COLORS, TV_FOCUS, TV_GRADIENTS, TV_SPACE, TV_TYPE } from './tvTheme';

const KEYBOARD_KEYS = [
  'A', 'B', 'C', 'D', 'E', 'F',
  'G', 'H', 'I', 'J', 'K', 'L',
  'M', 'N', 'O', 'P', 'Q', 'R',
  'S', 'T', 'U', 'V', 'W', 'X',
  'Y', 'Z', '1', '2', '3', '4',
  '5', '6', '7', '8', '9', '0',
];

const CURATED_SUGGESTIONS = [
  'Dune',
  'Severance',
  'Oppenheimer',
  'Succession',
  'Andor',
  'Parasite',
  'The Bear',
  'Blade Runner',
];

function TopHitHeroCard({ item, isSaved, onSelectItem, onToggleWatchlist }) {
  const art = useTvLandscapeArt(item);
  if (!item) return null;

  const title = item.title || item.Title || item.name || 'Untitled';
  const year = item.year || item.releaseYear || '';
  const ratingVal = resolveRatingValue(item);
  const ratingText = ratingVal > 0 ? `IMDb ${ratingVal.toFixed(1)}` : null;
  const mediaLabel = item.mediaType === 'tv' ? 'TV Series' : 'Movie';
  const metaLine = [mediaLabel, year, ratingText].filter(Boolean).join('  ·  ');

  const backdropUri =
    normalizeTvBackdropUrl(art.backdropUrl || art.titledBackdropUrl, 'w780') ||
    normalizeTvBackdropUrl(item.backdropUrl, 'w780') ||
    item.posterUrl ||
    item.Poster ||
    null;

  return (
    <View style={styles.topHitCard}>
      {backdropUri ? (
        <ExpoImage
          source={{ uri: backdropUri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition="top center"
          cachePolicy="memory-disk"
          recyclingKey={backdropUri}
          transition={180}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: TV_COLORS.surfaceElevated }]} />
      )}

      <LinearGradient
        pointerEvents="none"
        colors={['rgba(4, 3, 1, 0.94)', 'rgba(4, 3, 1, 0.72)', 'rgba(4, 3, 1, 0.22)', 'transparent']}
        locations={[0, 0.45, 0.78, 1]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />

      <View style={styles.topHitBody}>
        <Text numberOfLines={1} style={styles.topHitTitle}>
          {title}
        </Text>
        {metaLine ? (
          <Text numberOfLines={1} style={styles.topHitMeta}>
            {metaLine}
          </Text>
        ) : null}

        <View style={styles.topHitActions}>
          <TvFocusable
            appearance="pill"
            onPress={() => onSelectItem?.(item)}
            scaleOnFocus={TV_FOCUS.scaleSmall}
            borderRadius={999}
            focusBackgroundColor={TV_COLORS.goldLight}
            style={styles.topHitPlayWrap}
            accessibilityLabel={`Open ${title}`}
          >
            <LinearGradient
              colors={TV_GRADIENTS.selection}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.topHitPlayGrad}
            >
              <Text style={styles.topHitPlayText}>Details / Play</Text>
            </LinearGradient>
          </TvFocusable>

          {onToggleWatchlist ? (
            <TvFocusable
              appearance="pill"
              onPress={() => onToggleWatchlist(item)}
              scaleOnFocus={TV_FOCUS.scaleSmall}
              borderRadius={999}
              style={styles.topHitSecondary}
              accessibilityLabel={isSaved ? `Remove ${title} from Watchlist` : `Add ${title} to Watchlist`}
            >
              {({ focused }) => (
                <Text
                  style={[
                    styles.topHitSecondaryText,
                    isSaved && { color: TV_COLORS.gold },
                    focused && styles.keyTextFocused,
                  ]}
                >
                  {isSaved ? 'Saved' : '+ Watchlist'}
                </Text>
              )}
            </TvFocusable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/**
 * Ultra-Fast <15s 10-Foot Remote Search Studio.
 * - Left pane: compact 6-col keyboard (fits inside 48dp overscan), 1-char live
 *   debounced search (~180ms), and dynamic predictive suggestions.
 * - Right pane (empty): "Movies picked for you" + "TV shows picked for you"
 *   personalized landscape rails + Recent Searches.
 * - Right pane (results): Instant Top-Hit Hero Card + virtualized 2-column
 *   16:9 landscape grid (zero text below posters).
 */
export function TvSearchScreen({
  query = '',
  typeResults = [],
  results = [],
  typeLoading = false,
  loading = false,
  recentViewed = [],
  watchlist = [],
  savedKeys,
  onQueryChange,
  onSubmitSearch,
  onSelectItem,
  onSelectPerson,
  onToggleWatchlist,
  onClearRecent,
}) {
  const [localQuery, setLocalQuery] = useState(query || '');
  const [pickedMovies, setPickedMovies] = useState([]);
  const [pickedTv, setPickedTv] = useState([]);
  const [trending, setTrending] = useState([]);
  const debounceRef = useRef(null);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  // Load personalized "Picked for you" rails & trending fallback
  useEffect(() => {
    let active = true;
    loadPickedForYouPool(watchlist, { mediaType: 'movie' })
      .then((res) => {
        if (active && Array.isArray(res?.items)) setPickedMovies(res.items.slice(0, 18));
      })
      .catch(() => {});

    loadPickedForYouPool(watchlist, { mediaType: 'tv' })
      .then((res) => {
        if (active && Array.isArray(res?.items)) setPickedTv(res.items.slice(0, 18));
      })
      .catch(() => {});

    fetchHomeTraktTrendingRail()
      .then((res) => {
        if (!active) return;
        setTrending(Array.isArray(res) ? res : res?.items || []);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [watchlist]);

  const commitQuery = useCallback(
    (next, immediate = false) => {
      setLocalQuery(next);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (immediate || !next) {
        onQueryChange?.(next);
        return;
      }
      debounceRef.current = setTimeout(() => {
        onQueryChange?.(next);
      }, 180);
    },
    [onQueryChange],
  );

  const appendChar = useCallback(
    (ch) => {
      commitQuery(`${localQuery}${ch.toLowerCase()}`);
    },
    [localQuery, commitQuery],
  );

  const handleBackspace = useCallback(() => {
    if (!localQuery) return;
    commitQuery(localQuery.slice(0, -1));
  }, [localQuery, commitQuery]);

  const handleClear = useCallback(() => {
    commitQuery('', true);
  }, [commitQuery]);

  const activeList = useMemo(() => {
    if (typeResults && typeResults.length > 0) return typeResults;
    if (results && results.length > 0) return results;
    return [];
  }, [typeResults, results]);

  const { people, titles } = useMemo(() => partitionSearchResults(activeList), [activeList]);

  // Instant predictive suggestion chips based on 1+ typed chars, recent searches, or curated titles
  const suggestionChips = useMemo(() => {
    const q = localQuery.trim().toLowerCase();
    const seen = new Set();
    const out = [];
    const addLabel = (label) => {
      if (!label) return;
      const clean = String(label).trim();
      const key = clean.toLowerCase();
      if (!clean || seen.has(key) || key === q) return;
      seen.add(key);
      out.push(clean);
    };

    if (q.length >= 1) {
      titles.slice(0, 4).forEach((t) => addLabel(t.title || t.name));
      recentViewed
        .filter((r) => (r.title || r.name || '').toLowerCase().includes(q))
        .slice(0, 3)
        .forEach((r) => addLabel(r.title || r.name));
      trending
        .filter((t) => (t.title || t.name || '').toLowerCase().includes(q))
        .slice(0, 3)
        .forEach((t) => addLabel(t.title || t.name));
      CURATED_SUGGESTIONS.filter((s) => s.toLowerCase().includes(q)).forEach(addLabel);
    } else {
      recentViewed.slice(0, 3).forEach((r) => addLabel(r.title || r.name));
      CURATED_SUGGESTIONS.forEach(addLabel);
    }

    return out.slice(0, 5);
  }, [localQuery, titles, recentViewed, trending]);

  const hasQuery = localQuery.trim().length >= 1;
  const isBusy = typeLoading || loading;
  const topHit = titles[0] || null;
  const remainingTitles = titles.slice(1);

  const isKeySaved = useCallback(
    (item) => {
      const key = watchlistEntryKey(item);
      return Boolean(
        savedKeys &&
          key &&
          (typeof savedKeys.has === 'function'
            ? savedKeys.has(key)
            : Array.isArray(savedKeys) && savedKeys.includes(key)),
      );
    },
    [savedKeys],
  );

  const renderGridItem = useCallback(
    ({ item }) => (
      <View style={styles.gridCell}>
        <TvPosterCard
          item={item}
          variant="compact"
          saved={isKeySaved(item)}
          onPress={onSelectItem}
          onLongPress={onToggleWatchlist}
        />
      </View>
    ),
    [isKeySaved, onSelectItem, onToggleWatchlist],
  );

  return (
    <View style={styles.splitRoot}>
      {/* Left Pane: Ergonomic D-Pad Keyboard + Predictive Suggestions */}
      <View style={styles.leftKeyboardPane}>
        <View style={styles.queryBox}>
          <TextInput
            value={localQuery}
            onChangeText={(txt) => commitQuery(txt)}
            onSubmitEditing={() => onSubmitSearch?.(localQuery)}
            placeholder="Search movies, shows, people..."
            placeholderTextColor={TV_COLORS.textMuted}
            style={styles.queryInput}
          />
          {isBusy ? <ActivityIndicator size="small" color={TV_COLORS.gold} /> : null}
        </View>

        {/* Predictive / Recent Quick-Jump Chips */}
        {suggestionChips.length > 0 ? (
          <View style={styles.suggestionsRow}>
            {suggestionChips.map((term) => (
              <TvFocusable
                key={term}
                appearance="pill"
                onPress={() => commitQuery(term, true)}
                scaleOnFocus={TV_FOCUS.scaleSmall}
                borderRadius={999}
                style={styles.suggestionPill}
              >
                {({ focused }) => (
                  <Text
                    numberOfLines={1}
                    style={[styles.suggestionText, focused && styles.keyTextFocused]}
                  >
                    {term}
                  </Text>
                )}
              </TvFocusable>
            ))}
          </View>
        ) : null}

        {/* Action Row: Space, Delete, Clear */}
        <View style={styles.specialKeysRow}>
          <TvFocusable
            appearance="pill"
            hasTVPreferredFocus={true}
            onPress={() => appendChar(' ')}
            scaleOnFocus={TV_FOCUS.scaleSmall}
            borderRadius={8}
            style={[styles.specialKey, { flex: 1.4 }]}
            accessibilityLabel="Space"
          >
            {({ focused }) => (
              <Text style={[styles.specialKeyText, focused && styles.keyTextFocused]}>Space</Text>
            )}
          </TvFocusable>

          <TvFocusable
            appearance="pill"
            onPress={handleBackspace}
            scaleOnFocus={TV_FOCUS.scaleSmall}
            borderRadius={8}
            style={[styles.specialKey, { flex: 1 }]}
            accessibilityLabel="Backspace"
          >
            {({ focused }) => (
              <Text style={[styles.specialKeyText, focused && styles.keyTextFocused]}>Delete</Text>
            )}
          </TvFocusable>

          <TvFocusable
            appearance="pill"
            onPress={handleClear}
            scaleOnFocus={TV_FOCUS.scaleSmall}
            borderRadius={8}
            style={[styles.specialKey, { flex: 1 }]}
            accessibilityLabel="Clear search"
          >
            {({ focused }) => (
              <Text
                style={[
                  styles.specialKeyText,
                  { color: TV_COLORS.gold },
                  focused && styles.keyTextFocused,
                ]}
              >
                Clear
              </Text>
            )}
          </TvFocusable>
        </View>

        {/* Compact 6-Column Alphanumeric Key Grid */}
        <View style={styles.keyGrid}>
          {KEYBOARD_KEYS.map((letter) => (
            <TvFocusable
              key={letter}
              appearance="pill"
              onPress={() => appendChar(letter)}
              scaleOnFocus={TV_FOCUS.scaleSmall}
              borderRadius={8}
              style={styles.keyCell}
              accessibilityLabel={`Key ${letter}`}
            >
              {({ focused }) => (
                <Text style={[styles.keyText, focused && styles.keyTextFocused]}>{letter}</Text>
              )}
            </TvFocusable>
          ))}
        </View>
      </View>

      {/* Right Pane: Instant Top Hit + 2-Col Landscape Grid OR Picked For You Rails */}
      <View style={styles.rightResultsPane}>
        {hasQuery ? (
          <FlatList
            data={remainingTitles}
            numColumns={2}
            keyExtractor={(item, idx) =>
              `${watchlistEntryKey(item) || item.tmdbId || idx}-${idx}`
            }
            renderItem={renderGridItem}
            showsVerticalScrollIndicator={false}
            removeClippedSubviews={false}
            columnWrapperStyle={styles.gridRow}
            contentContainerStyle={styles.resultsListContent}
            ListHeaderComponent={
              <View>
                {topHit ? (
                  <TopHitHeroCard
                    item={topHit}
                    isSaved={isKeySaved(topHit)}
                    onSelectItem={onSelectItem}
                    onToggleWatchlist={onToggleWatchlist}
                  />
                ) : null}

                {people.length > 0 ? (
                  <View style={styles.peopleSection}>
                    <Text style={styles.subHeader}>Cast & Filmmakers</Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.peopleRow}
                    >
                      {people.slice(0, 8).map((person, idx) => (
                        <TvFocusable
                          key={`p-${person.personId || person.tmdbId || idx}`}
                          appearance="pill"
                          onPress={() => onSelectPerson?.(person)}
                          scaleOnFocus={TV_FOCUS.scaleSmall}
                          borderRadius={12}
                          style={styles.personCard}
                        >
                          <View style={styles.personCardInner}>
                            <MediaArtwork
                              uri={person.profileUrl || person.Poster}
                              title={person.title || person.name}
                              variant="person"
                              style={styles.personAvatar}
                            />
                            <View style={{ flex: 1 }}>
                              <Text numberOfLines={1} style={styles.personName}>
                                {person.title || person.name}
                              </Text>
                              <Text numberOfLines={1} style={styles.personDept}>
                                {person.knownForDepartment || 'Filmmaker'}
                              </Text>
                            </View>
                          </View>
                        </TvFocusable>
                      ))}
                    </ScrollView>
                  </View>
                ) : null}

                {remainingTitles.length > 0 ? (
                  <Text style={styles.subHeader}>More Matches</Text>
                ) : null}
              </View>
            }
            ListEmptyComponent={
              !topHit && !isBusy && people.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyTitle}>
                    No matches for “{localQuery.trim()}”
                  </Text>
                  <Text style={styles.emptySub}>
                    Try fewer letters or pick a suggestion on the left.
                  </Text>
                </View>
              ) : null
            }
          />
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.idleScrollContent}
          >
            {pickedMovies.length > 0 ? (
              <TvContentRail
                title="Movies picked for you"
                data={pickedMovies}
                variant="compact"
                savedKeys={savedKeys}
                onSelectItem={onSelectItem}
                onToggleWatchlist={onToggleWatchlist}
              />
            ) : null}

            {pickedTv.length > 0 ? (
              <TvContentRail
                title="TV shows picked for you"
                data={pickedTv}
                variant="compact"
                savedKeys={savedKeys}
                onSelectItem={onSelectItem}
                onToggleWatchlist={onToggleWatchlist}
              />
            ) : null}

            {recentViewed && recentViewed.length > 0 ? (
              <TvContentRail
                title="Recent Searches"
                data={recentViewed}
                variant="compact"
                savedKeys={savedKeys}
                onSeeAll={onClearRecent}
                onSelectItem={onSelectItem}
                onToggleWatchlist={onToggleWatchlist}
              />
            ) : null}

            {pickedMovies.length === 0 && pickedTv.length === 0 && trending.length > 0 ? (
              <TvContentRail
                title="Trending Now"
                data={trending.slice(0, 12)}
                variant="compact"
                showRank={true}
                savedKeys={savedKeys}
                onSelectItem={onSelectItem}
                onToggleWatchlist={onToggleWatchlist}
              />
            ) : null}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  splitRoot: {
    backgroundColor: TV_COLORS.canvas,
    flex: 1,
    flexDirection: 'row',
  },
  leftKeyboardPane: {
    backgroundColor: TV_COLORS.canvas,
    paddingLeft: TV_SPACE.overscanX,
    paddingRight: 20,
    paddingTop: 12,
    width: 368,
  },
  queryBox: {
    alignItems: 'center',
    borderBottomColor: 'rgba(245, 238, 225, 0.20)',
    borderBottomWidth: 1,
    flexDirection: 'row',
    height: 40,
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  queryInput: {
    color: TV_COLORS.textPrimary,
    flex: 1,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.body,
    paddingVertical: 0,
  },
  suggestionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  suggestionPill: {
    alignItems: 'center',
    backgroundColor: 'rgba(245, 238, 225, 0.07)',
    justifyContent: 'center',
    maxWidth: 142,
    minHeight: 30,
    paddingHorizontal: 11,
    paddingVertical: 4,
  },
  suggestionText: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.eyebrow,
    fontWeight: '600',
  },
  specialKeysRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    height: 36,
    marginBottom: 8,
  },
  specialKey: {
    alignItems: 'center',
    backgroundColor: 'rgba(245, 238, 225, 0.06)',
    height: 36,
    justifyContent: 'center',
  },
  specialKeyText: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.meta,
    fontWeight: '700',
  },
  keyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  keyCell: {
    alignItems: 'center',
    backgroundColor: 'rgba(245, 238, 225, 0.04)',
    height: 34,
    justifyContent: 'center',
    width: 45,
  },
  keyText: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '700',
  },
  keyTextFocused: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  rightResultsPane: {
    flex: 1,
  },
  idleScrollContent: {
    paddingBottom: 64,
    paddingTop: 12,
  },
  resultsListContent: {
    paddingBottom: 64,
    paddingLeft: 16,
    paddingRight: TV_SPACE.overscanX,
    paddingTop: 12,
  },
  topHitCard: {
    backgroundColor: TV_COLORS.surface,
    borderRadius: 14,
    height: 176,
    justifyContent: 'flex-end',
    marginBottom: 20,
    overflow: 'hidden',
    position: 'relative',
    width: '100%',
  },
  topHitBody: {
    padding: 18,
    zIndex: 4,
  },
  topHitTitle: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.display,
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 4,
  },
  topHitMeta: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.meta,
    fontWeight: '600',
    marginBottom: 12,
  },
  topHitActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  topHitPlayWrap: {
    overflow: 'hidden',
  },
  topHitPlayGrad: {
    alignItems: 'center',
    borderRadius: 999,
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  topHitPlayText: {
    color: TV_COLORS.goldInk,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '800',
  },
  topHitSecondary: {
    alignItems: 'center',
    backgroundColor: 'rgba(245, 238, 225, 0.12)',
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  topHitSecondaryText: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '700',
  },
  peopleSection: {
    marginBottom: 18,
  },
  subHeader: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.meta,
    fontWeight: '700',
    marginBottom: 10,
  },
  peopleRow: {
    gap: 12,
    paddingVertical: 4,
  },
  personCard: {
    backgroundColor: 'rgba(245, 238, 225, 0.05)',
    padding: 8,
    width: 204,
  },
  personCardInner: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  personAvatar: {
    borderRadius: 999,
    height: 44,
    width: 44,
  },
  personName: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.cardTitle,
    fontWeight: '700',
  },
  personDept: {
    color: TV_COLORS.textMuted,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.eyebrow,
    marginTop: 2,
  },
  gridRow: {
    gap: 18,
    marginBottom: 18,
  },
  gridCell: {
    flex: 0,
  },
  emptyBox: {
    alignItems: 'center',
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
    marginTop: 6,
    textAlign: 'center',
  },
});
