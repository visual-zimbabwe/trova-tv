import React, { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { TvFocusable } from './TvFocusable';
import { TvContentRail } from './TvContentRail';
import { fonts } from '../theme/tokens';
import {
  getAwardCeremonyRows,
  getTvAwardCeremonyRows,
} from '../lib/awardsCatalog';
import { TV_COLORS, TV_FOCUS, TV_GRADIENTS, TV_SPACE, TV_TYPE } from './tvTheme';

/**
 * S08: Apple TV+ 10-Foot Global Film (63 Ceremonies) & Television (40 Ceremonies) Honors Showcase.
 */
export function TvAwardsScreen({
  savedKeys,
  onSelectItem,
  onToggleWatchlist,
}) {
  const listRef = useRef(null);
  const [category, setCategory] = useState('all'); // 'all' | 'film' | 'tv'
  const [selectedCeremonyId, setSelectedCeremonyId] = useState(null);

  const filmRows = useMemo(() => getAwardCeremonyRows() || [], []);
  const tvRows = useMemo(() => getTvAwardCeremonyRows() || [], []);
  const totalCeremonies = filmRows.length + tvRows.length;

  const activeRows = useMemo(() => {
    const allCombined = [...filmRows, ...tvRows];
    if (selectedCeremonyId) {
      return allCombined.filter(
        (r) => (r.category?.id || r.id) === selectedCeremonyId,
      );
    }
    if (category === 'film') return filmRows;
    if (category === 'tv') return tvRows;
    return allCombined;
  }, [category, filmRows, tvRows, selectedCeremonyId]);

  const ceremonyFilterList = useMemo(() => {
    if (category === 'tv') return tvRows;
    if (category === 'film') return filmRows;
    return [...filmRows.slice(0, 14), ...tvRows.slice(0, 10)];
  }, [category, filmRows, tvRows]);

  const renderCeremonyRail = useCallback(
    ({ item: row }) => {
      const rowTitle = row.category?.label || row.category?.fullName || row.title || 'Honors';
      const subtitle = [
        row.category?.country,
        row.items?.length ? `${row.items.length} laureates` : null,
      ]
        .filter(Boolean)
        .join('  ·  ');

      return (
        <TvContentRail
          title={rowTitle}
          subtitle={subtitle}
          data={row.items || []}
          variant="landscape"
          savedKeys={savedKeys}
          onSelectItem={onSelectItem}
          onToggleWatchlist={onToggleWatchlist}
        />
      );
    },
    [savedKeys, onSelectItem, onToggleWatchlist],
  );

  const listHeader = (
    <View style={styles.headerWrap}>
      <View style={styles.headerBlock}>
        <View style={styles.titleMeta}>
          <Text style={styles.title}>Global Honors</Text>
          <Text style={styles.countText}>
            {filmRows.length} Film · {tvRows.length} TV Ceremonies
          </Text>
        </View>

        <View style={styles.tabsRow}>
          {[
            { key: 'all', label: `All (${totalCeremonies})`, pref: true },
            { key: 'film', label: `Film (${filmRows.length})` },
            { key: 'tv', label: `TV (${tvRows.length})` },
          ].map((tabItem) => {
            const active = category === tabItem.key;
            return (
              <TvFocusable
                key={tabItem.key}
                appearance="pill"
                hasTVPreferredFocus={Boolean(tabItem.pref)}
                onPress={() => {
                  setCategory(tabItem.key);
                  setSelectedCeremonyId(null);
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
                      <Text style={styles.pillTextSelected}>{tabItem.label}</Text>
                    </LinearGradient>
                  ) : (
                    <Text style={[styles.pillText, focused && styles.textFocused]}>
                      {tabItem.label}
                    </Text>
                  )
                }
              </TvFocusable>
            );
          })}
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.ceremonyStrip}
      >
        <TvFocusable
          appearance="text"
          onPress={() => setSelectedCeremonyId(null)}
          scaleOnFocus={TV_FOCUS.scaleSmall}
          borderRadius={6}
          style={styles.ceremonyChip}
        >
          {({ focused }) => (
            <View style={styles.tabInner}>
              <Text
                style={[
                  styles.ceremonyChipText,
                  !selectedCeremonyId && styles.tabTextActive,
                  focused && styles.textFocused,
                ]}
              >
                All Ceremonies
              </Text>
              {!selectedCeremonyId ? <View style={styles.activeUnderline} /> : null}
            </View>
          )}
        </TvFocusable>

        {ceremonyFilterList.map((row, idx) => {
          const rowId = row.category?.id || row.id || `cer-${idx}`;
          const rowLabel =
            row.category?.label || row.category?.fullName || row.title || 'Ceremony';
          const active = selectedCeremonyId === rowId;
          return (
            <TvFocusable
              key={rowId}
              appearance="text"
              onPress={() => setSelectedCeremonyId((prev) => (prev === rowId ? null : rowId))}
              scaleOnFocus={TV_FOCUS.scaleSmall}
              borderRadius={6}
              style={styles.ceremonyChip}
            >
              {({ focused }) => (
                <View style={styles.tabInner}>
                  <Text
                    style={[
                      styles.ceremonyChipText,
                      active && styles.tabTextActive,
                      focused && styles.textFocused,
                    ]}
                  >
                    {rowLabel}
                  </Text>
                  {active ? <View style={styles.activeUnderline} /> : null}
                </View>
              )}
            </TvFocusable>
          );
        })}
      </ScrollView>
    </View>
  );

  return (
    <View style={styles.container}>
      <FlatList
        ref={listRef}
        data={activeRows}
        keyExtractor={(row, idx) => String(row.category?.id || row.id || `rail-${idx}`)}
        renderItem={renderCeremonyRail}
        ListHeaderComponent={listHeader}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        initialNumToRender={5}
        maxToRenderPerBatch={4}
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
    marginBottom: 14,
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
  tabsRow: {
    flexDirection: 'row',
    gap: 10,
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
  tabInner: {
    alignItems: 'center',
  },
  tabTextActive: {
    color: TV_COLORS.gold,
    fontFamily: fonts.heading,
    fontWeight: '700',
  },
  textFocused: {
    color: '#FFFFFF',
    fontFamily: fonts.heading,
    fontWeight: '800',
  },
  activeUnderline: {
    backgroundColor: TV_COLORS.gold,
    borderRadius: 1,
    height: 2,
    marginTop: 4,
    width: '100%',
  },
  ceremonyStrip: {
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: TV_SPACE.overscanX,
    paddingVertical: 4,
  },
  ceremonyChip: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: TV_SPACE.chipMin,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  ceremonyChipText: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.meta,
    fontWeight: '600',
  },
});
