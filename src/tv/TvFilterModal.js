import React, { useCallback, useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { TvFocusable } from './TvFocusable';
import { TV_COLORS, TV_FOCUS, TV_GRADIENTS, TV_SPACE, TV_TYPE } from './tvTheme';
import { fonts } from '../theme/tokens';
import {
  REGION_QUICK_PICK_FILTERS,
  VIBE_QUICK_PICK_FILTERS,
  isSmartFilterApplicableToMediaType,
} from '../lib/smartFilters';
import { SERVICE_LABELS } from '../lib/providerAvailability';

const CATEGORIES = [
  { key: 'quick_picks', label: 'Quick Picks' },
  { key: 'genre', label: 'Genre' },
  { key: 'language', label: 'Language' },
  { key: 'country', label: 'Country' },
  { key: 'year_rating', label: 'Year & Rating' },
  { key: 'runtime_streaming', label: 'Runtime & Streaming' },
];

export const TV_DISCOVER_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'fr', label: 'French' },
  { code: 'es', label: 'Spanish' },
  { code: 'ja', label: 'Japanese' },
  { code: 'ko', label: 'Korean' },
  { code: 'de', label: 'German' },
  { code: 'it', label: 'Italian' },
  { code: 'zh', label: 'Mandarin' },
  { code: 'cn', label: 'Cantonese' },
  { code: 'hi', label: 'Hindi' },
  { code: 'da', label: 'Danish' },
  { code: 'sv', label: 'Swedish' },
  { code: 'no', label: 'Norwegian' },
  { code: 'fi', label: 'Finnish' },
  { code: 'pt', label: 'Portuguese' },
  { code: 'ar', label: 'Arabic' },
  { code: 'fa', label: 'Persian' },
  { code: 'tr', label: 'Turkish' },
  { code: 'pl', label: 'Polish' },
  { code: 'ru', label: 'Russian' },
  { code: 'nl', label: 'Dutch' },
  { code: 'th', label: 'Thai' },
  { code: 'id', label: 'Indonesian' },
  { code: 'tl', label: 'Tagalog' },
];

export const TV_DISCOVER_COUNTRIES = [
  { code: 'US', label: 'United States' },
  { code: 'GB', label: 'United Kingdom' },
  { code: 'FR', label: 'France' },
  { code: 'JP', label: 'Japan' },
  { code: 'KR', label: 'South Korea' },
  { code: 'CA', label: 'Canada' },
  { code: 'DE', label: 'Germany' },
  { code: 'IT', label: 'Italy' },
  { code: 'ES', label: 'Spain' },
  { code: 'IN', label: 'India' },
  { code: 'SE', label: 'Sweden' },
  { code: 'DK', label: 'Denmark' },
  { code: 'NO', label: 'Norway' },
  { code: 'AU', label: 'Australia' },
  { code: 'MX', label: 'Mexico' },
  { code: 'BR', label: 'Brazil' },
  { code: 'HK', label: 'Hong Kong' },
  { code: 'TW', label: 'Taiwan' },
  { code: 'CN', label: 'China' },
  { code: 'IE', label: 'Ireland' },
  { code: 'PL', label: 'Poland' },
  { code: 'BE', label: 'Belgium' },
  { code: 'NL', label: 'Netherlands' },
  { code: 'IR', label: 'Iran' },
  { code: 'TR', label: 'Turkey' },
  { code: 'AR', label: 'Argentina' },
  { code: 'TH', label: 'Thailand' },
  { code: 'NZ', label: 'New Zealand' },
];

export const TV_YEAR_PRESETS = [
  { key: 'any', label: 'Any Year', from: '', to: '' },
  { key: 'recent', label: '2025–2026', from: '2025', to: '2026' },
  { key: '2020s', label: '2020s', from: '2020', to: '2029' },
  { key: '2010s', label: '2010s', from: '2010', to: '2019' },
  { key: '2000s', label: '2000s', from: '2000', to: '2009' },
  { key: '1990s', label: '1990s', from: '1990', to: '1999' },
  { key: '1980s', label: '1980s', from: '1980', to: '1989' },
  { key: 'classic', label: 'Classic', from: '1920', to: '1979' },
];

export const TV_RATING_PRESETS = [
  { key: 'any', label: 'Any Rating', min: '' },
  { key: '6', label: '6.0+', min: '6' },
  { key: '7', label: '7.0+', min: '7' },
  { key: '7.5', label: '7.5+', min: '7.5' },
  { key: '8', label: '8.0+', min: '8' },
  { key: '8.5', label: '8.5+', min: '8.5' },
];

export const TV_RUNTIME_PRESETS = [
  { key: 'any', label: 'Any Runtime', min: '', max: '' },
  { key: 'under_90', label: 'Under 90m', min: '', max: '90' },
  { key: '90_120', label: '90–120m', min: '90', max: '120' },
  { key: '120_plus', label: '2h+', min: '120', max: '' },
  { key: '150_plus', label: '150m+', min: '150', max: '' },
];

export const TV_SEASONS_PRESETS = [
  { key: 'any', label: 'Any Length', min: '', max: '' },
  { key: '1', label: '1 Season', min: '1', max: '1' },
  { key: '2_3', label: '2–3 Seasons', min: '2', max: '3' },
  { key: '4_plus', label: '4+ Seasons', min: '4', max: '' },
];

export const TV_STATUS_PRESETS = [
  { key: '', label: 'Any Status' },
  { key: 'returning', label: 'Returning' },
  { key: 'ended', label: 'Ended' },
];

export const TV_WATCH_REGIONS = [
  { code: 'US', label: 'United States' },
  { code: 'GB', label: 'United Kingdom' },
  { code: 'CA', label: 'Canada' },
  { code: 'AU', label: 'Australia' },
  { code: 'DE', label: 'Germany' },
  { code: 'FR', label: 'France' },
  { code: 'JP', label: 'Japan' },
  { code: 'KR', label: 'South Korea' },
  { code: 'IN', label: 'India' },
  { code: 'SE', label: 'Sweden' },
];

const STREAMING_SERVICES = Object.entries(SERVICE_LABELS).map(([key, label]) => ({
  key,
  label,
}));
const EMPTY_OBJ = {};
const EMPTY_ARR = [];

function TriStatePill({ label, state = 'neutral', onPress, hasTVPreferredFocus = false }) {
  const isInclude = state === 'include';
  const isExclude = state === 'exclude';

  return (
    <TvFocusable
      appearance="pill"
      hasTVPreferredFocus={hasTVPreferredFocus}
      onPress={onPress}
      scaleOnFocus={1.04}
      borderRadius={22}
      focusBorderColor={isExclude ? TV_COLORS.excludeText : TV_FOCUS.goldRingColor}
      style={[
        styles.pillBase,
        isInclude && styles.pillIncludeFrame,
        isExclude && styles.pillExcludeFrame,
      ]}
    >
      {({ focused }) => (
        <View style={styles.pillInnerWrap}>
          {isInclude ? (
            <LinearGradient
              colors={TV_GRADIENTS.selection}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFillObject}
            />
          ) : isExclude ? (
            <LinearGradient
              colors={TV_GRADIENTS.exclude}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFillObject}
            />
          ) : null}
          <Text
            style={[
              styles.pillLabel,
              isInclude && styles.pillLabelInclude,
              isExclude && styles.pillLabelExclude,
              focused && !isInclude && !isExclude && styles.pillLabelFocused,
            ]}
            numberOfLines={1}
          >
            {isInclude ? `✓ ${label}` : isExclude ? `✕ ${label}` : label}
          </Text>
        </View>
      )}
    </TvFocusable>
  );
}

function SelectPill({ label, active = false, onPress }) {
  return (
    <TriStatePill
      label={label}
      state={active ? 'include' : 'neutral'}
      onPress={onPress}
    />
  );
}

/**
 * Full-height D-pad split-pane TV Filter Studio.
 * Supports tri-state Include (Gold ✓) → Exclude (Crimson ✕) → Neutral cycling
 * for Quick Picks, Genres, Languages, Countries, and Airing status, plus
 * Year/Decade, Rating, Runtime, TV Status/Seasons, and Streaming Services.
 */
export function TvFilterModal({
  visible,
  discoverVm,
  onClose,
  onApply,
  onResetAll,
}) {
  const [activeCategory, setActiveCategory] = useState('quick_picks');

  const filters = discoverVm?.filters || EMPTY_OBJ;
  const mediaType = filters.mediaType || 'movie';
  const genres = discoverVm?.genres || EMPTY_ARR;
  const previewCount = discoverVm?.previewCount;
  const previewCountEstimated = discoverVm?.previewCountEstimated;
  const previewLoading = discoverVm?.previewLoading;

  const includeGenres = filters.genreIds || EMPTY_ARR;
  const excludeGenres = filters.excludeGenreIds || EMPTY_ARR;
  const includeLanguages = filters.languageCodes || EMPTY_ARR;
  const excludeLanguages = filters.excludeLanguageCodes || EMPTY_ARR;
  const includeCountries = filters.originCountries || EMPTY_ARR;
  const excludeCountries = filters.excludeOriginCountries || EMPTY_ARR;
  const includeSmartTags = filters.includeSmartTags || EMPTY_ARR;
  const excludeSmartTags = filters.excludeSmartTags || EMPTY_ARR;

  const applicableVibeFilters = useMemo(
    () => VIBE_QUICK_PICK_FILTERS.filter((f) => isSmartFilterApplicableToMediaType(f.key, mediaType)),
    [mediaType],
  );

  // Category badge counts
  const categoryCounts = useMemo(() => {
    const quickCount =
      includeSmartTags.length +
      excludeSmartTags.length +
      (filters.airingThisWeek || filters.excludeAiringThisWeek ? 1 : 0);
    const genreCount = includeGenres.length + excludeGenres.length;
    const langCount =
      includeLanguages.length + excludeLanguages.length + (filters.excludeEnglish ? 1 : 0);
    const countryCount = includeCountries.length + excludeCountries.length;
    const yearRatingCount =
      (filters.fromYear || filters.toYear ? 1 : 0) +
      (filters.minRating && String(filters.minRating) !== '' ? 1 : 0);
    const runtimeStreamingCount =
      (mediaType === 'movie' && (filters.minRuntime || filters.maxRuntime) ? 1 : 0) +
      (mediaType === 'tv' && (filters.minSeasons || filters.maxSeasons) ? 1 : 0) +
      (mediaType === 'tv' && filters.tvStatus ? 1 : 0) +
      (filters.watchServiceKey ? 1 : 0);

    return {
      quick_picks: quickCount,
      genre: genreCount,
      language: langCount,
      country: countryCount,
      year_rating: yearRatingCount,
      runtime_streaming: runtimeStreamingCount,
    };
  }, [
    includeSmartTags.length,
    excludeSmartTags.length,
    filters.airingThisWeek,
    filters.excludeAiringThisWeek,
    includeGenres.length,
    excludeGenres.length,
    includeLanguages.length,
    excludeLanguages.length,
    filters.excludeEnglish,
    includeCountries.length,
    excludeCountries.length,
    filters.fromYear,
    filters.toYear,
    filters.minRating,
    mediaType,
    filters.minRuntime,
    filters.maxRuntime,
    filters.minSeasons,
    filters.maxSeasons,
    filters.tvStatus,
    filters.watchServiceKey,
  ]);

  const totalActiveFacets = useMemo(
    () => Object.values(categoryCounts).reduce((sum, n) => sum + n, 0),
    [categoryCounts],
  );

  // Tri-state cycle helpers: Neutral → Include → Exclude → Neutral
  const cycleSmartTag = useCallback(
    (key) => {
      if (includeSmartTags.includes(key)) {
        discoverVm?.toggleSmartTag?.(key);
      } else if (excludeSmartTags.includes(key)) {
        discoverVm?.toggleSmartTag?.(key);
      } else {
        discoverVm?.toggleIncludeSmartTag?.(key);
      }
    },
    [discoverVm, includeSmartTags, excludeSmartTags],
  );

  const cycleAiring = useCallback(() => {
    if (filters.airingThisWeek) {
      discoverVm?.setAiringState?.('exclude');
    } else if (filters.excludeAiringThisWeek) {
      discoverVm?.setAiringState?.('neutral');
    } else {
      discoverVm?.setAiringState?.('include');
    }
  }, [discoverVm, filters.airingThisWeek, filters.excludeAiringThisWeek]);

  const cycleGenre = useCallback(
    (id) => {
      if (includeGenres.includes(id)) {
        discoverVm?.toggleExcludeGenre?.(id);
      } else if (excludeGenres.includes(id)) {
        discoverVm?.toggleExcludeGenre?.(id);
      } else {
        discoverVm?.toggleGenre?.(id);
      }
    },
    [discoverVm, includeGenres, excludeGenres],
  );

  const cycleLanguage = useCallback(
    (code) => {
      const isExcluded =
        excludeLanguages.includes(code) || (code === 'en' && Boolean(filters.excludeEnglish));
      if (includeLanguages.includes(code)) {
        discoverVm?.toggleExcludeLanguage?.(code);
      } else if (isExcluded) {
        discoverVm?.toggleExcludeLanguage?.(code);
      } else {
        discoverVm?.toggleIncludeLanguage?.(code);
      }
    },
    [discoverVm, includeLanguages, excludeLanguages, filters.excludeEnglish],
  );

  const cycleCountry = useCallback(
    (code) => {
      const inc = includeCountries;
      const exc = excludeCountries;
      if (inc.includes(code)) {
        discoverVm?.updateFilters?.({
          originCountries: inc.filter((c) => c !== code),
          excludeOriginCountries: [...exc.filter((c) => c !== code), code],
        });
      } else if (exc.includes(code)) {
        discoverVm?.updateFilters?.({
          excludeOriginCountries: exc.filter((c) => c !== code),
        });
      } else {
        discoverVm?.updateFilters?.({
          originCountries: [...inc, code],
          excludeOriginCountries: exc.filter((c) => c !== code),
        });
      }
    },
    [discoverVm, includeCountries, excludeCountries],
  );

  const handleSelectService = useCallback(
    (serviceKey) => {
      if (filters.watchServiceKey === serviceKey) {
        discoverVm?.updateFilters?.({
          watchServiceKey: null,
          watchRegion: null,
          watchRegionLabel: null,
        });
      } else {
        const region = filters.watchRegion || 'US';
        const regionObj = TV_WATCH_REGIONS.find((r) => r.code === region);
        discoverVm?.updateFilters?.({
          watchServiceKey: serviceKey,
          watchRegion: region,
          watchRegionLabel: regionObj?.label || region,
        });
      }
    },
    [discoverVm, filters.watchServiceKey, filters.watchRegion],
  );

  const handleSelectRegion = useCallback(
    (regionObj) => {
      discoverVm?.updateFilters?.({
        watchRegion: regionObj.code,
        watchRegionLabel: regionObj.label,
      });
    },
    [discoverVm],
  );

  const previewText = previewLoading
    ? 'Counting…'
    : previewCount != null
      ? `${previewCountEstimated ? '~' : ''}${Number(previewCount).toLocaleString()} titles`
      : '';

  const renderRightPane = () => {
    switch (activeCategory) {
      case 'quick_picks':
        return (
          <View style={styles.paneSectionGroup}>
            <Text style={styles.sectionLabel}>REGIONS & LANGUAGES</Text>
            <View style={styles.pillGrid}>
              {REGION_QUICK_PICK_FILTERS.map((f) => {
                const state = includeSmartTags.includes(f.key)
                  ? 'include'
                  : excludeSmartTags.includes(f.key)
                    ? 'exclude'
                    : 'neutral';
                return (
                  <TriStatePill
                    key={f.key}
                    label={f.label}
                    state={state}
                    onPress={() => cycleSmartTag(f.key)}
                  />
                );
              })}
            </View>

            <Text style={[styles.sectionLabel, styles.sectionLabelSpaced]}>FORMAT & VIBE</Text>
            <View style={styles.pillGrid}>
              {mediaType === 'tv' ? (
                <TriStatePill
                  label="Airing This Week"
                  state={
                    filters.airingThisWeek
                      ? 'include'
                      : filters.excludeAiringThisWeek
                        ? 'exclude'
                        : 'neutral'
                  }
                  onPress={cycleAiring}
                />
              ) : null}
              {applicableVibeFilters.map((f) => {
                const state = includeSmartTags.includes(f.key)
                  ? 'include'
                  : excludeSmartTags.includes(f.key)
                    ? 'exclude'
                    : 'neutral';
                return (
                  <TriStatePill
                    key={f.key}
                    label={f.label}
                    state={state}
                    onPress={() => cycleSmartTag(f.key)}
                  />
                );
              })}
            </View>
          </View>
        );

      case 'genre':
        return (
          <View style={styles.paneSectionGroup}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionLabel}>
                {mediaType === 'tv' ? 'TV GENRES' : 'MOVIE GENRES'}
              </Text>
              {includeGenres.length >= 2 ? (
                <TvFocusable
                  appearance="pill"
                  onPress={() =>
                    discoverVm?.updateFilter?.(
                      'genreLogic',
                      filters.genreLogic === 'OR' ? 'AND' : 'OR',
                    )
                  }
                  scaleOnFocus={1.04}
                  borderRadius={16}
                  style={styles.logicToggle}
                >
                  {({ focused }) => (
                    <Text style={[styles.logicToggleText, focused && styles.pillLabelFocused]}>
                      {filters.genreLogic === 'OR' ? 'Match ANY genre' : 'Match ALL genres'}
                    </Text>
                  )}
                </TvFocusable>
              ) : null}
            </View>
            <View style={styles.pillGrid}>
              {genres.map((g) => {
                const state = includeGenres.includes(g.id)
                  ? 'include'
                  : excludeGenres.includes(g.id)
                    ? 'exclude'
                    : 'neutral';
                return (
                  <TriStatePill
                    key={g.id}
                    label={g.name}
                    state={state}
                    onPress={() => cycleGenre(g.id)}
                  />
                );
              })}
            </View>
          </View>
        );

      case 'language':
        return (
          <View style={styles.paneSectionGroup}>
            <Text style={styles.sectionLabel}>ORIGINAL LANGUAGE</Text>
            <View style={styles.pillGrid}>
              {TV_DISCOVER_LANGUAGES.map((l) => {
                const isExcluded =
                  excludeLanguages.includes(l.code) ||
                  (l.code === 'en' && Boolean(filters.excludeEnglish));
                const state = includeLanguages.includes(l.code)
                  ? 'include'
                  : isExcluded
                    ? 'exclude'
                    : 'neutral';
                return (
                  <TriStatePill
                    key={l.code}
                    label={l.label}
                    state={state}
                    onPress={() => cycleLanguage(l.code)}
                  />
                );
              })}
            </View>
          </View>
        );

      case 'country':
        return (
          <View style={styles.paneSectionGroup}>
            <Text style={styles.sectionLabel}>ORIGIN COUNTRY</Text>
            <View style={styles.pillGrid}>
              {TV_DISCOVER_COUNTRIES.map((c) => {
                const state = includeCountries.includes(c.code)
                  ? 'include'
                  : excludeCountries.includes(c.code)
                    ? 'exclude'
                    : 'neutral';
                return (
                  <TriStatePill
                    key={c.code}
                    label={c.label}
                    state={state}
                    onPress={() => cycleCountry(c.code)}
                  />
                );
              })}
            </View>
          </View>
        );

      case 'year_rating':
        return (
          <View style={styles.paneSectionGroup}>
            <Text style={styles.sectionLabel}>RELEASE ERA</Text>
            <View style={styles.pillGrid}>
              {TV_YEAR_PRESETS.map((y) => {
                const active =
                  String(filters.fromYear || '') === y.from &&
                  String(filters.toYear || '') === y.to;
                return (
                  <SelectPill
                    key={y.key}
                    label={y.label}
                    active={active}
                    onPress={() =>
                      discoverVm?.updateFilters?.({ fromYear: y.from, toYear: y.to })
                    }
                  />
                );
              })}
            </View>

            <Text style={[styles.sectionLabel, styles.sectionLabelSpaced]}>MINIMUM RATING</Text>
            <View style={styles.pillGrid}>
              {TV_RATING_PRESETS.map((r) => {
                const active = String(filters.minRating || '') === r.min;
                return (
                  <SelectPill
                    key={r.key}
                    label={r.label}
                    active={active}
                    onPress={() => discoverVm?.updateFilter?.('minRating', r.min)}
                  />
                );
              })}
            </View>
          </View>
        );

      case 'runtime_streaming':
        return (
          <View style={styles.paneSectionGroup}>
            {mediaType === 'movie' ? (
              <>
                <Text style={styles.sectionLabel}>MOVIE RUNTIME</Text>
                <View style={styles.pillGrid}>
                  {TV_RUNTIME_PRESETS.map((rt) => {
                    const active =
                      String(filters.minRuntime || '') === rt.min &&
                      String(filters.maxRuntime || '') === rt.max;
                    return (
                      <SelectPill
                        key={rt.key}
                        label={rt.label}
                        active={active}
                        onPress={() =>
                          discoverVm?.updateFilters?.({
                            minRuntime: rt.min,
                            maxRuntime: rt.max,
                          })
                        }
                      />
                    );
                  })}
                </View>
              </>
            ) : (
              <>
                <Text style={styles.sectionLabel}>SERIES STATUS</Text>
                <View style={styles.pillGrid}>
                  {TV_STATUS_PRESETS.map((st) => {
                    const active = String(filters.tvStatus || '') === st.key;
                    return (
                      <SelectPill
                        key={st.key || 'any'}
                        label={st.label}
                        active={active}
                        onPress={() => discoverVm?.updateFilter?.('tvStatus', st.key)}
                      />
                    );
                  })}
                </View>

                <Text style={[styles.sectionLabel, styles.sectionLabelSpaced]}>SEASONS</Text>
                <View style={styles.pillGrid}>
                  {TV_SEASONS_PRESETS.map((s) => {
                    const active =
                      String(filters.minSeasons || '') === s.min &&
                      String(filters.maxSeasons || '') === s.max;
                    return (
                      <SelectPill
                        key={s.key}
                        label={s.label}
                        active={active}
                        onPress={() =>
                          discoverVm?.updateFilters?.({
                            minSeasons: s.min,
                            maxSeasons: s.max,
                          })
                        }
                      />
                    );
                  })}
                </View>
              </>
            )}

            <Text style={[styles.sectionLabel, styles.sectionLabelSpaced]}>
              STREAMING SERVICE
            </Text>
            <View style={styles.pillGrid}>
              {STREAMING_SERVICES.map((svc) => (
                <SelectPill
                  key={svc.key}
                  label={svc.label}
                  active={filters.watchServiceKey === svc.key}
                  onPress={() => handleSelectService(svc.key)}
                />
              ))}
            </View>

            {filters.watchServiceKey ? (
              <>
                <Text style={[styles.sectionLabel, styles.sectionLabelSpaced]}>
                  STREAMING REGION
                </Text>
                <View style={styles.pillGrid}>
                  {TV_WATCH_REGIONS.map((reg) => (
                    <SelectPill
                      key={reg.code}
                      label={reg.label}
                      active={(filters.watchRegion || 'US') === reg.code}
                      onPress={() => handleSelectRegion(reg)}
                    />
                  ))}
                </View>
              </>
            ) : null}
          </View>
        );

      default:
        return null;
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onApply || onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.titleRow}>
                <Text style={styles.title}>
                  {mediaType === 'tv' ? 'TV Show Filters' : 'Movie Filters'}
                </Text>
                {previewText ? <Text style={styles.previewBadge}>{previewText}</Text> : null}
              </View>
              <Text style={styles.hintText}>
                Select: Include (Gold) → Exclude (Red) → Clear · Back to Apply
              </Text>
            </View>

            <View style={styles.headerActions}>
              {totalActiveFacets > 0 ? (
                <TvFocusable
                  appearance="pill"
                  onPress={onResetAll}
                  scaleOnFocus={1.04}
                  borderRadius={20}
                  style={styles.resetBtn}
                >
                  {({ focused }) => (
                    <Text style={[styles.resetText, focused && styles.pillLabelFocused]}>
                      Reset All
                    </Text>
                  )}
                </TvFocusable>
              ) : null}

              <TvFocusable
                appearance="pill"
                onPress={onApply || onClose}
                scaleOnFocus={1.05}
                borderRadius={22}
                focusBorderColor="#FFFFFF"
                style={styles.applyBtn}
              >
                {() => (
                  <View style={styles.applyBtnInner}>
                    <LinearGradient
                      colors={TV_GRADIENTS.selection}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={StyleSheet.absoluteFillObject}
                    />
                    <Text style={styles.applyText}>Apply</Text>
                  </View>
                )}
              </TvFocusable>
            </View>
          </View>

          {/* Split Pane Body */}
          <View style={styles.body}>
            {/* Left Categories */}
            <View style={styles.leftRail}>
              {CATEGORIES.map((cat, idx) => {
                const isSelected = activeCategory === cat.key;
                const count = categoryCounts[cat.key] || 0;
                return (
                  <TvFocusable
                    key={cat.key}
                    appearance="pill"
                    hasTVPreferredFocus={idx === 0}
                    onPress={() => setActiveCategory(cat.key)}
                    onFocus={() => setActiveCategory(cat.key)}
                    scaleOnFocus={1.03}
                    borderRadius={14}
                    style={[styles.catTab, isSelected && styles.catTabSelected]}
                  >
                    {({ focused }) => (
                      <View style={styles.catTabRow}>
                        <Text
                          style={[
                            styles.catTabText,
                            isSelected && styles.catTabTextSelected,
                            focused && styles.pillLabelFocused,
                          ]}
                          numberOfLines={1}
                        >
                          {cat.label}
                        </Text>
                        {count > 0 ? (
                          <View
                            style={[
                              styles.catCountPill,
                              isSelected && styles.catCountPillSelected,
                            ]}
                          >
                            <Text
                              style={[
                                styles.catCountText,
                                isSelected && styles.catCountTextSelected,
                              ]}
                            >
                              {count}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    )}
                  </TvFocusable>
                );
              })}
            </View>

            {/* Right Pills Pane */}
            <ScrollView
              style={styles.rightPane}
              contentContainerStyle={styles.rightPaneContent}
              showsVerticalScrollIndicator={false}
            >
              {renderRightPane()}
            </ScrollView>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 3, 1, 0.92)',
    paddingHorizontal: TV_SPACE.overscanX,
    paddingVertical: TV_SPACE.overscanY,
  },
  sheet: {
    flex: 1,
    backgroundColor: TV_COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(245, 238, 225, 0.10)',
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 28,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(245, 238, 225, 0.08)',
  },
  headerLeft: {
    flex: 1,
    paddingRight: 20,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 14,
  },
  title: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.sectionTitle,
    fontWeight: '700',
  },
  previewBadge: {
    color: TV_COLORS.goldLight,
    fontFamily: fonts.label,
    fontSize: 15,
    fontWeight: '600',
  },
  hintText: {
    color: TV_COLORS.textMuted,
    fontFamily: fonts.body,
    fontSize: 13.5,
    marginTop: 4,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  resetBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    backgroundColor: TV_COLORS.glassPill,
    borderRadius: 20,
  },
  resetText: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.label,
    fontSize: 14,
    fontWeight: '600',
  },
  applyBtn: {
    borderRadius: 22,
    overflow: 'hidden',
  },
  applyBtnInner: {
    paddingHorizontal: 24,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: {
    color: TV_COLORS.goldInk,
    fontFamily: fonts.heading,
    fontSize: 15,
    fontWeight: '700',
  },
  body: {
    flex: 1,
    flexDirection: 'row',
  },
  leftRail: {
    width: 244,
    paddingVertical: 18,
    paddingHorizontal: 16,
    borderRightWidth: 1,
    borderRightColor: 'rgba(245, 238, 225, 0.08)',
    gap: 8,
  },
  catTab: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: 'transparent',
  },
  catTabSelected: {
    backgroundColor: 'rgba(212, 168, 83, 0.14)',
  },
  catTabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  catTabText: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.label,
    fontSize: 15,
    fontWeight: '600',
    flex: 1,
  },
  catTabTextSelected: {
    color: TV_COLORS.goldLight,
    fontWeight: '700',
  },
  catCountPill: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(245, 238, 225, 0.12)',
  },
  catCountPillSelected: {
    backgroundColor: TV_COLORS.gold,
  },
  catCountText: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.label,
    fontSize: TV_TYPE.badge,
    fontWeight: '700',
  },
  catCountTextSelected: {
    color: TV_COLORS.goldInk,
  },
  rightPane: {
    flex: 1,
  },
  rightPaneContent: {
    paddingHorizontal: 28,
    paddingVertical: 22,
    paddingBottom: 36,
  },
  paneSectionGroup: {
    flex: 1,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionLabel: {
    color: TV_COLORS.textMuted,
    fontFamily: fonts.label,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.1,
    marginBottom: 12,
  },
  sectionLabelSpaced: {
    marginTop: 24,
  },
  logicToggle: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: 'rgba(212, 168, 83, 0.14)',
    marginBottom: 12,
  },
  logicToggleText: {
    color: TV_COLORS.goldLight,
    fontFamily: fonts.label,
    fontSize: 13,
    fontWeight: '600',
  },
  pillGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  pillBase: {
    borderRadius: 22,
    backgroundColor: TV_COLORS.glassPill,
    borderWidth: 1,
    borderColor: TV_COLORS.glassPillBorder,
    overflow: 'hidden',
  },
  pillIncludeFrame: {
    borderColor: 'rgba(230, 193, 110, 0.72)',
  },
  pillExcludeFrame: {
    borderColor: TV_COLORS.excludeBorder,
  },
  pillInnerWrap: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: TV_SPACE.chipMin,
    justifyContent: 'center',
  },
  pillLabel: {
    color: TV_COLORS.textSecondary,
    fontFamily: fonts.label,
    fontSize: 14,
    fontWeight: '600',
  },
  pillLabelInclude: {
    color: TV_COLORS.goldInk,
    fontWeight: '700',
  },
  pillLabelExclude: {
    color: TV_COLORS.excludeText,
    fontWeight: '700',
  },
  pillLabelFocused: {
    color: TV_COLORS.textPrimary,
  },
});
