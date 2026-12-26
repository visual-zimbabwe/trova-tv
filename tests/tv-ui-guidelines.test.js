import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  TV_ACTIVE,
  TV_CARD,
  TV_COLORS,
  TV_FOCUS,
  TV_SELECTED,
  TV_SPACE,
  TV_TYPE,
} from '../src/tv/tvTheme.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('tvTheme defines Apple TV-grade 10-foot focus, typography (>=13dp), 48dp overscan, and 16:9 landscape tokens', () => {
  assert.equal(TV_COLORS.canvas, '#040301');
  assert.match(TV_FOCUS.ringColor, /rgba\(255,\s*244,\s*220/);
  assert.ok(TV_FOCUS.ringWidth >= 2);
  assert.match(TV_FOCUS.glow, /rgba\(255,\s*244,\s*220/);
  assert.ok(TV_FOCUS.scale >= 1.05 && TV_FOCUS.scale <= 1.08);
  assert.ok(TV_FOCUS.scaleSmall >= 1.03 && TV_FOCUS.scaleSmall <= 1.06);
  assert.match(TV_FOCUS.surface, /rgba\(255,\s*244,\s*220/);

  assert.equal(TV_ACTIVE.text, '#D4A853');
  assert.equal(TV_SELECTED.fill, '#D4A853');

  assert.ok(TV_TYPE.MIN >= 13);
  for (const [k, val] of Object.entries(TV_TYPE)) {
    assert.ok(val >= 13, `TV_TYPE.${k} (${val}) must be >= 13dp`);
  }

  assert.ok(TV_SPACE.overscanX >= 48, 'overscanX must be >= 48dp for generous TV safe margins');
  assert.ok(TV_SPACE.targetMin >= 48);
  assert.ok(TV_SPACE.chipMin >= 40);
  assert.ok(TV_SPACE.cardGap >= 20);
  assert.ok(TV_CARD.landscapeW >= 240 && TV_CARD.landscapeH >= 135);
  const ratio = TV_CARD.landscapeW / TV_CARD.landscapeH;
  assert.ok(ratio >= 1.7 && ratio <= 1.85, `Landscape card aspect ratio (${ratio}) must be ~16:9`);
  assert.ok(TV_CARD.posterW >= 160);
  assert.ok(TV_CARD.posterH >= 240);
});

test('TvFocusable wraps Pressable in an outer scaling Animated.View with warm-white ring and glow', () => {
  const src = read('src/tv/TvFocusable.js');
  assert.match(src, /focusBorderColor\s*=\s*TV_FOCUS\.ringColor/);
  assert.match(src, /boxShadow:\s*TV_FOCUS\.glow/);
  const animViewIdx = src.indexOf('<Animated.View');
  const pressableIdx = src.indexOf('<Pressable');
  assert.ok(
    animViewIdx > -1 && pressableIdx > animViewIdx,
    'Animated.View must wrap Pressable on the outside so card frames and borders lift together',
  );
  assert.match(src, /\.\.\.innerStyle/);
  assert.match(src, /innerStyle,/);
  assert.doesNotMatch(
    src.slice(pressableIdx),
    /\bstyle,\b/,
    'Pressable must receive innerStyle (without flex) so row-flex buttons do not collapse vertically',
  );
});

test('TvSearchScreen renders Space, Delete, Clear row and fits 6-column keyboard grid inside left pane', () => {
  const src = read('src/tv/TvSearchScreen.js');
  assert.match(src, /accessibilityLabel="Space"/);
  assert.match(src, /accessibilityLabel="Backspace"/);
  assert.match(src, /accessibilityLabel="Clear search"/);
  assert.match(src, /specialKeysRow:\s*\{[^}]*height:\s*\d+/s);

  const paneBlock = src.match(/leftKeyboardPane:\s*\{([^}]*)\}/s)?.[1] || '';
  const paneWidth = Number(paneBlock.match(/width:\s*(\d+)/)?.[1]);
  const padLeft = paneBlock.includes('paddingLeft: TV_SPACE.overscanX')
    ? TV_SPACE.overscanX
    : Number(paneBlock.match(/paddingLeft:\s*(\d+)/)?.[1] || TV_SPACE.overscanX);
  const padRight = Number(paneBlock.match(/paddingRight:\s*(\d+)/)?.[1] || TV_SPACE.overscanX);
  const keyWidth = Number(src.match(/keyCell:\s*\{[^}]*width:\s*(\d+)/s)?.[1]);
  const keyGap = Number(src.match(/keyGrid:\s*\{[^}]*gap:\s*(\d+)/s)?.[1]);
  const innerWidth = paneWidth - padLeft - padRight;
  assert.ok(
    6 * keyWidth + 5 * keyGap <= innerWidth,
    `6-column keyboard (${6 * keyWidth + 5 * keyGap}dp) must fit inside leftKeyboardPane inner width (${innerWidth}dp)`,
  );
});

test('TvSidebar and TvTopNav expose uncluttered 6-tab pill navigation', () => {
  const sidebarSrc = read('src/tv/TvSidebar.js');
  assert.match(sidebarSrc, /railFootprint/);
  assert.match(sidebarSrc, /position:\s*'absolute'/);
  assert.match(sidebarSrc, /backdropScrim/);
  assert.match(sidebarSrc, /activeBar/);

  const navItemsBlock = sidebarSrc.match(/export const TV_NAV_ITEMS\s*=\s*\[([\s\S]*?)\];/)?.[1] || '';
  const tabCount = (navItemsBlock.match(/\{\s*key:/g) || []).length;
  assert.equal(tabCount, 6, `TV_NAV_ITEMS should have 6 uncluttered tabs, found ${tabCount}`);

  const topNav = read('src/tv/TvTopNav.js');
  assert.match(topNav, /TV_NAV_ITEMS/);
  assert.match(topNav, /pillDock/);
  assert.match(topNav, /navPillActive/);
});

test('TvContentRail aligns focused cards to fixed left keyline (viewPosition: 0) and reports railY', () => {
  const src = read('src/tv/TvContentRail.js');
  assert.match(src, /viewPosition:\s*0/);
  assert.match(src, /onRailFocus\?\.\(railYRef\.current\)/);
  assert.match(src, /variant\s*=\s*'landscape'/);
});

test('No TV screen or component imports icon fonts or renders eyebrow headers', () => {
  const tvDir = path.join(root, 'src/tv');
  const files = fs.readdirSync(tvDir).filter((f) => f.endsWith('.js'));

  for (const file of files) {
    const src = fs.readFileSync(path.join(tvDir, file), 'utf8');
    assert.ok(
      !src.includes('@expo/vector-icons') && !src.includes('Ionicons'),
      `${file} must use clean text labels only (no Ionicons)`,
    );
    assert.ok(
      !/eyebrow=/.test(src),
      `${file} must not pass redundant eyebrow headers to rails or hero`,
    );
  }
});

test('TvPosterCard defaults to 16:9 landscape embedded-title art with zero text below cards', () => {
  const src = read('src/tv/TvPosterCard.js');
  assert.match(src, /variant\s*=\s*'landscape'/);
  assert.match(src, /useTvLandscapeArt/);
  assert.match(src, /cachePolicy="memory-disk"/);
  assert.match(src, /titledBackdropUrl/);
  assert.match(src, /needsTitleOverlay/);
  assert.ok(!src.includes('bottomCaption'), 'TvPosterCard must not render bottomCaption');
  assert.ok(!src.includes('focusMetaSlot'), 'TvPosterCard must not render external text below card');
});

test('TvHeroBillboard auto-rotates without manual Prev/Next controls or eyebrow header', () => {
  const src = read('src/tv/TvHeroBillboard.js');
  assert.ok(!src.includes('>Prev<') && !src.includes('>Next<'), 'No Prev/Next buttons on spotlight');
  assert.ok(!src.includes('FEATURED SPOTLIGHT'), 'No FEATURED SPOTLIGHT eyebrow on spotlight');
  assert.match(src, /setInterval/);
});

test('TvDiscoverScreen and TvFilterModal wire tri-state include/exclude filters for TV remote', () => {
  const discoverSrc = read('src/tv/TvDiscoverScreen.js');
  const modalSrc = read('src/tv/TvFilterModal.js');
  assert.match(discoverSrc, /TvFilterModal/);
  assert.match(discoverSrc, /variant="landscape"/);
  assert.match(modalSrc, /excludeFill|excludeBorder|excludeText/);
  assert.match(modalSrc, /toggleExcludeGenre/);
  assert.match(modalSrc, /toggleExcludeLanguage/);
});

test('No TV screen or component declares a fontSize below 13dp (26px at 1080p)', () => {
  const tvDir = path.join(root, 'src/tv');
  const files = fs.readdirSync(tvDir).filter((f) => f.endsWith('.js'));

  for (const file of files) {
    const src = fs.readFileSync(path.join(tvDir, file), 'utf8');
    const numericMatches = [...src.matchAll(/fontSize:\s*([0-9]+(?:\.[0-9]+)?)/g)];
    for (const m of numericMatches) {
      const size = parseFloat(m[1]);
      assert.ok(
        size >= 13,
        `${file} contains fontSize: ${size} which is below the 13dp (26px) 10-foot minimum`,
      );
    }
  }
});
