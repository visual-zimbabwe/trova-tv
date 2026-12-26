import React, { memo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { TvFocusable } from './TvFocusable';
import { fonts } from '../theme/tokens';
import { useTvLandscapeArt, normalizeTvBackdropUrl } from '../lib/tvLandscapeArt';
import { TV_CARD, TV_COLORS, TV_FOCUS, TV_GRADIENTS, TV_TYPE } from './tvTheme';

function resolveCardDimensions(variant, widthOverride, heightOverride) {
  if (widthOverride && heightOverride) {
    return { width: widthOverride, height: heightOverride };
  }
  switch (variant) {
    case 'portrait':
    case 'poster':
      return { width: TV_CARD.posterW, height: TV_CARD.posterH };
    case 'compact':
      return { width: TV_CARD.landscapeCompactW, height: TV_CARD.landscapeCompactH };
    case 'large':
      return { width: TV_CARD.landscapeLargeW, height: TV_CARD.landscapeLargeH };
    case 'grid':
      return { width: TV_CARD.gridW, height: TV_CARD.gridH };
    case 'backdrop':
    case 'landscape':
    default:
      return { width: TV_CARD.landscapeW, height: TV_CARD.landscapeH };
  }
}

/**
 * Apple TV-Grade 10-Foot Media Card.
 * Defaults to high-res 16:9 landscape posters with embedded titles:
 * 1. English-titled 16:9 TMDb backdrop (`iso_639_1 === 'en'`) — full-bleed, zero extra text.
 * 2. High-res `w780` backdrop + official English PNG title logo over a subtle cinema scrim.
 * 3. Fallback: high-res backdrop (or poster) + clean bottom-left title text.
 *
 * Minimal text on screen: NO text below cards, NO cluttered badges or borders at rest.
 * On focus: smooth 1.06x lift + warm-gold rim glow + optional quiet corner dot when saved.
 */
export const TvPosterCard = memo(function TvPosterCard({
  item,
  rank,
  variant = 'landscape', // 'landscape' | 'grid' | 'compact' | 'large' | 'backdrop' | 'portrait' | 'poster'
  width,
  height,
  saved = false,
  onPress,
  onLongPress,
  onFocus,
  onBlur,
  hasTVPreferredFocus = false,
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const isPortrait = variant === 'portrait' || variant === 'poster';

  // Only invoke landscape art resolver for landscape variants (hook called unconditionally per React rules)
  const art = useTvLandscapeArt(isPortrait ? null : item);

  if (!item) return null;

  const { width: cardWidth, height: cardHeight } = resolveCardDimensions(variant, width, height);
  const titleText = item.title || item.Title || item.name || 'Untitled';
  const yearLabel = item.year || item.releaseYear || '';

  const innerW = cardWidth - TV_FOCUS.ringWidth * 2;
  const innerH = cardHeight - TV_FOCUS.ringWidth * 2;

  // Pick artwork URL
  let imageUri = null;
  let hasEmbeddedTitle = false;
  let titleLogoUrl = null;
  let titleLogoAspectRatio = null;

  if (isPortrait) {
    imageUri = item.posterUrl || item.Poster || item.backdropUrl || null;
    hasEmbeddedTitle = true; // Theatrical posters already carry embedded titles
  } else {
    if (art.titledBackdropUrl) {
      imageUri = art.titledBackdropUrl;
      hasEmbeddedTitle = true;
    } else {
      imageUri =
        art.backdropUrl ||
        normalizeTvBackdropUrl(item.heroBackdropUrl || item.backdropUrl, 'w780') ||
        item.posterUrl ||
        item.Poster ||
        null;
      titleLogoUrl = art.titleLogoUrl || null;
      titleLogoAspectRatio = art.titleLogoAspectRatio || null;
      hasEmbeddedTitle = false;
    }
  }

  const showImage = Boolean(imageUri) && !imageFailed;
  const needsTitleOverlay = !isPortrait && !hasEmbeddedTitle;

  const logoMaxW = Math.round(innerW * 0.62);
  const logoH = Math.round(innerH * 0.28);
  const logoW = titleLogoAspectRatio
    ? Math.min(logoMaxW, Math.round(logoH * titleLogoAspectRatio))
    : Math.round(innerW * 0.52);

  return (
    <View style={[styles.wrap, rank != null ? styles.rankedWrap : null]}>
      {rank != null ? (
        <View style={styles.rankBadgeWrap} pointerEvents="none">
          <Text style={styles.rankNumeral}>{rank}</Text>
        </View>
      ) : null}

      <TvFocusable
        appearance="card"
        onPress={() => onPress?.(item)}
        onLongPress={onLongPress ? () => onLongPress(item) : undefined}
        onFocus={(e) => onFocus?.(e)}
        onBlur={(e) => onBlur?.(e)}
        hasTVPreferredFocus={hasTVPreferredFocus}
        scaleOnFocus={TV_FOCUS.scale}
        focusBorderColor={TV_FOCUS.goldRingColor}
        focusGlow={TV_FOCUS.goldGlow}
        borderRadius={12}
        style={[styles.cardFrame, { width: cardWidth, height: cardHeight }]}
        accessibilityLabel={`${titleText}${yearLabel ? `, ${yearLabel}` : ''}`}
      >
        {({ focused }) => (
          <View style={[styles.artworkContainer, { width: innerW, height: innerH }]}>
            {showImage ? (
              <ExpoImage
                source={{ uri: imageUri }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                contentPosition={isPortrait ? 'center' : 'top center'}
                cachePolicy="memory-disk"
                recyclingKey={imageUri}
                allowDownscaling={true}
                transition={150}
                onError={() => setImageFailed(true)}
              />
            ) : (
              <View style={[StyleSheet.absoluteFill, styles.fallbackSurface]} />
            )}

            {/* Subtle cinema scrim + official PNG logo or minimal title only when backdrop lacks embedded title */}
            {needsTitleOverlay || !showImage ? (
              <>
                <LinearGradient
                  pointerEvents="none"
                  colors={TV_GRADIENTS.cardScrim}
                  locations={[0, 0.45, 0.8, 1]}
                  style={StyleSheet.absoluteFill}
                />
                <View pointerEvents="none" style={styles.titleOverlaySlot}>
                  {titleLogoUrl ? (
                    <ExpoImage
                      source={{ uri: titleLogoUrl }}
                      style={{ width: logoW, height: logoH }}
                      contentFit="contain"
                      contentPosition="left bottom"
                      cachePolicy="memory-disk"
                      recyclingKey={titleLogoUrl}
                      transition={150}
                    />
                  ) : (
                    <Text numberOfLines={2} style={styles.fallbackTitle}>
                      {titleText}
                    </Text>
                  )}
                </View>
              </>
            ) : null}

            {/* Quiet corner dot when saved & focused — zero badge clutter */}
            {saved && focused ? (
              <View pointerEvents="none" style={styles.savedDot} />
            ) : null}
          </View>
        )}
      </TvFocusable>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'flex-end',
    flexDirection: 'row',
  },
  rankedWrap: {
    paddingLeft: 44,
  },
  rankBadgeWrap: {
    alignItems: 'center',
    bottom: 6,
    left: 0,
    position: 'absolute',
    width: 42,
    zIndex: 2,
  },
  rankNumeral: {
    color: 'rgba(212, 168, 83, 0.72)',
    fontFamily: fonts.display,
    fontSize: 52,
    fontWeight: '800',
    lineHeight: 56,
    textShadowColor: '#040301',
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 8,
  },
  cardFrame: {
    backgroundColor: TV_COLORS.surface,
    overflow: 'hidden',
  },
  artworkContainer: {
    backgroundColor: TV_COLORS.surface,
    borderRadius: 10,
    overflow: 'hidden',
  },
  fallbackSurface: {
    backgroundColor: TV_COLORS.surfaceElevated,
  },
  titleOverlaySlot: {
    bottom: 10,
    left: 12,
    position: 'absolute',
    right: 12,
  },
  fallbackTitle: {
    color: TV_COLORS.textPrimary,
    fontFamily: fonts.heading,
    fontSize: TV_TYPE.cardTitle,
    fontWeight: '700',
    lineHeight: 19,
    textShadowColor: 'rgba(4, 3, 1, 0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  savedDot: {
    backgroundColor: TV_COLORS.gold,
    borderRadius: 4,
    height: 7,
    position: 'absolute',
    right: 10,
    top: 10,
    width: 7,
  },
});
