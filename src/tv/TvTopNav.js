import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { TvFocusable } from './TvFocusable';
import { TV_NAV_ITEMS } from './TvSidebar';
import { fonts } from '../theme/tokens';
import { TV_COLORS, TV_FOCUS, TV_SPACE, TV_TYPE } from './tvTheme';

/**
 * Map secondary sub-routes to their parent top-nav pill so the active indicator
 * always stays grounded when viewing Movies, TV Shows, Honors, or Downloads.
 */
function resolveTopNavActiveKey(activeTab) {
  if (activeTab === 'movies' || activeTab === 'tv' || activeTab === 'awards') {
    return 'home';
  }
  if (activeTab === 'downloads') {
    return 'watchlist';
  }
  return activeTab;
}

/**
 * Apple TV+ Floating Pill Top Navigation Bar.
 * Six uncluttered destinations centered inside a translucent warm-black pill,
 * with generous spacing, warm-gold active pill state, and crisp focus lift.
 */
export function TvTopNav({
  activeTab = 'home',
  onSelectTab,
  watchlistCount = 0,
  activeDownloadCount = 0,
}) {
  const highlightedKey = resolveTopNavActiveKey(activeTab);

  return (
    <View style={styles.topNavBar}>
      <View style={styles.leftSlot}>
        <Text style={styles.brandWordmark}>Trova</Text>
      </View>

      <View style={styles.pillDock}>
        {TV_NAV_ITEMS.map((item) => {
          const isActive = highlightedKey === item.key;

          return (
            <TvFocusable
              key={item.key}
              appearance="pill"
              focusKey={item.key}
              onPress={() => onSelectTab?.(item.key)}
              scaleOnFocus={TV_FOCUS.scaleSmall}
              borderRadius={999}
              focusBackgroundColor={isActive ? TV_COLORS.goldLight : 'rgba(255, 244, 220, 0.16)'}
              style={[styles.navPill, isActive && styles.navPillActive]}
              accessibilityLabel={
                item.key === 'watchlist' && watchlistCount > 0
                  ? `${item.label}, ${watchlistCount} saved`
                  : item.label
              }
            >
              {({ focused }) => (
                <View style={styles.pillInner}>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.navLabel,
                      isActive && styles.navLabelActive,
                      focused && !isActive && styles.navLabelFocused,
                    ]}
                  >
                    {item.label}
                  </Text>
                  {isActive ? <View style={styles.activeUnderline} /> : null}
                </View>
              )}
            </TvFocusable>
          );
        })}
      </View>

      <View style={styles.rightSlot}>
        {activeDownloadCount > 0 ? (
          <TvFocusable
            appearance="pill"
            focusKey="downloads"
            onPress={() => onSelectTab?.('downloads')}
            scaleOnFocus={TV_FOCUS.scaleSmall}
            borderRadius={999}
            style={styles.downloadShortcut}
            accessibilityLabel={`${activeDownloadCount} active downloads`}
          >
            {({ focused }) => (
              <Text style={[styles.downloadText, focused && styles.navLabelFocused]}>
                {activeDownloadCount} Downloading
              </Text>
            )}
          </TvFocusable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topNavBar: {
    alignItems: 'center',
    backgroundColor: TV_COLORS.canvas,
    flexDirection: 'row',
    height: TV_SPACE.topNavHeight,
    justifyContent: 'space-between',
    paddingHorizontal: TV_SPACE.overscanX,
    zIndex: 50,
  },
  leftSlot: {
    alignItems: 'flex-start',
    justifyContent: 'center',
    minWidth: 110,
  },
  rightSlot: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    minWidth: 110,
  },
  brandWordmark: {
    color: TV_COLORS.gold,
    fontFamily: fonts.wordmark,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  pillDock: {
    alignItems: 'center',
    backgroundColor: TV_COLORS.glassPill,
    borderColor: TV_COLORS.glassPillBorder,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  navPill: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 38,
    paddingHorizontal: 18,
    paddingVertical: 7,
  },
  navPillActive: {
    backgroundColor: TV_COLORS.gold,
  },
  pillInner: {
    alignItems: 'center',
  },
  navLabel: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.heading,
    fontSize: 14.5,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  navLabelActive: {
    color: TV_COLORS.goldInk,
    fontFamily: fonts.heading,
    fontWeight: '800',
  },
  navLabelFocused: {
    color: '#FFFFFF',
    fontFamily: fonts.heading,
    fontWeight: '800',
  },
  activeUnderline: {
    backgroundColor: 'transparent',
    height: 0,
    width: 0,
  },
  downloadShortcut: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  downloadText: {
    color: TV_COLORS.gold,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.eyebrow,
    fontWeight: '700',
  },
});
