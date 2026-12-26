import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

// Shared mock state for runtime streamLauncher.js tests
const mockState = {
  launchPlayerCalls: [],
  launchPlayerImpl: null,
  startServiceCalls: [],
  stopServiceCalls: [],
  intentLauncherCalls: [],
  orientationLocks: [],
  toastCalls: [],
  appStateListeners: [],
};

function resetMockState() {
  mockState.launchPlayerCalls = [];
  mockState.launchPlayerImpl = async () => true;
  mockState.startServiceCalls = [];
  mockState.stopServiceCalls = [];
  mockState.intentLauncherCalls = [];
  mockState.orientationLocks = [];
  mockState.toastCalls = [];
  mockState.appStateListeners = [];
}

globalThis.__TROVA_MPV_TEST_STATE__ = mockState;

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      specifier === 'react-native' ||
      specifier === 'expo-intent-launcher' ||
      specifier === 'expo-screen-orientation' ||
      specifier === './trovaToast'
    ) {
      return {
        shortCircuit: true,
        url: `mock:///${specifier.replace(/^\.\//, '')}`,
      };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === 'mock:///react-native') {
      return {
        shortCircuit: true,
        format: 'module',
        source: `
          const state = globalThis.__TROVA_MPV_TEST_STATE__;
          export const Platform = { OS: 'android' };
          export const AppState = {
            currentState: 'active',
            addEventListener(event, cb) {
              state.appStateListeners.push(cb);
              return { remove() {} };
            },
          };
          export const Linking = {
            async canOpenURL() { return false; },
            async openURL() {},
          };
          export const NativeModules = {
            TorrentStreamerModule: {
              async startService(title) {
                state.startServiceCalls.push(title);
                return true;
              },
              async stopService() {
                state.stopServiceCalls.push(true);
                return true;
              },
              async launchPlayer(streamUrl, title, subtitleUrl) {
                state.launchPlayerCalls.push({ streamUrl, title, subtitleUrl });
                if (state.launchPlayerImpl) {
                  return state.launchPlayerImpl(streamUrl, title, subtitleUrl);
                }
                return true;
              },
            },
          };
        `,
      };
    }
    if (url === 'mock:///expo-intent-launcher') {
      return {
        shortCircuit: true,
        format: 'module',
        source: `
          const state = globalThis.__TROVA_MPV_TEST_STATE__;
          export async function startActivityAsync(action, params) {
            state.intentLauncherCalls.push({ action, params });
          }
        `,
      };
    }
    if (url === 'mock:///trovaToast') {
      return {
        shortCircuit: true,
        format: 'module',
        source: `
          const state = globalThis.__TROVA_MPV_TEST_STATE__;
          export const trovaToast = {
            info(msg) { state.toastCalls.push(msg); },
            success(msg) { state.toastCalls.push(msg); },
            error(msg) { state.toastCalls.push(msg); },
          };
        `,
      };
    }
    if (url === 'mock:///expo-screen-orientation') {
      return {
        shortCircuit: true,
        format: 'module',
        source: `
          const state = globalThis.__TROVA_MPV_TEST_STATE__;
          export const OrientationLock = {
            LANDSCAPE: 'LANDSCAPE',
            PORTRAIT_UP: 'PORTRAIT_UP',
          };
          export async function lockAsync(lock) {
            state.orientationLocks.push(lock);
          }
        `,
      };
    }
    return nextLoad(url, context);
  },
});

const { launchStream } = await import('../src/lib/streamLauncher.js');

test.after(() => {
  hooks.deregister();
  delete globalThis.__TROVA_MPV_TEST_STATE__;
});

test('TorrentStreamerModule.kt launches is.xyz.mpv.MPVActivity primary with subtitle extras and falls back to TrovaPlayerActivity only on ActivityNotFoundException', () => {
  const kt = read('android/app/src/main/java/kkadogo/findstreamer/com/TorrentStreamerModule.kt');

  const launchFnStart = kt.indexOf('fun launchPlayer(');
  assert.ok(launchFnStart !== -1, 'launchPlayer method must exist');
  const launchFn = kt.slice(launchFnStart);

  // Direct MPV component first (before TrovaPlayerActivity)
  const mpvIdx = launchFn.indexOf('ComponentName("is.xyz.mpv", "is.xyz.mpv.MPVActivity")');
  const fallbackIdx = launchFn.indexOf('TrovaPlayerActivity::class.java');
  const catchNotFoundIdx = launchFn.indexOf('ActivityNotFoundException');

  assert.ok(mpvIdx !== -1, 'must target ComponentName("is.xyz.mpv", "is.xyz.mpv.MPVActivity")');
  assert.ok(fallbackIdx !== -1, 'must retain TrovaPlayerActivity fallback');
  assert.ok(catchNotFoundIdx !== -1, 'must catch ActivityNotFoundException for missing MPV');
  assert.ok(mpvIdx < catchNotFoundIdx, 'MPV intent must be launched before ActivityNotFoundException fallback');
  assert.ok(catchNotFoundIdx < fallbackIdx, 'TrovaPlayerActivity must only be launched inside ActivityNotFoundException catch');

  // Required intent action, data/type, flags, secure_uri, and no app chooser
  assert.match(launchFn, /Intent\(Intent\.ACTION_VIEW\)/);
  assert.match(launchFn, /setDataAndType\(Uri\.parse\(streamUrl\),\s*"video\/\*"\)/);
  assert.match(launchFn, /Intent\.FLAG_ACTIVITY_NEW_TASK/);
  assert.match(launchFn, /putExtra\("secure_uri",\s*true\)/);
  assert.match(launchFn, /putExtra\("title",\s*title\)/);
  assert.ok(!launchFn.includes('createChooser'), 'must not show an Android app chooser');

  // Subtitle extras passed to MPV
  assert.match(launchFn, /putExtra\("subs",\s*subArray\)/);
  assert.match(launchFn, /putExtra\("subs\.enable",\s*subArray\)/);
  assert.match(launchFn, /putExtra\("subtitles_location",\s*subtitleUri\)/);

  // TrovaPlayerActivity.kt remains intact as fallback
  assert.ok(
    fs.existsSync(path.join(root, 'android/app/src/main/java/kkadogo/findstreamer/com/TrovaPlayerActivity.kt')),
    'TrovaPlayerActivity.kt must remain present as fallback',
  );
});

test('streamLauncher.js removes hasEnglishSubs skip and preserves LANDSCAPE orientation lock', () => {
  const src = read('src/lib/streamLauncher.js');
  assert.ok(!src.includes('hasEnglishSubs'), 'streamLauncher.js must not skip subtitles based on hasEnglishSubs');
  assert.match(src, /127\.0\.0\.1:8899\/fetch-subtitle/);
  assert.match(src, /OrientationLock\.LANDSCAPE/);
  assert.ok(!src.includes('OrientationLock.PORTRAIT_UP'), 'must never lock to PORTRAIT_UP on TV');
});

test('streamLauncher fetches English subtitles even when release title contains ESub / EngSub / English.Sub', async () => {
  const titlesWithSubTags = [
    'Dune.Part.Two.2024.2160p.WEB-DL.ESub.x265',
    'Shogun.S01E01.1080p.WEB.EngSub.mkv',
    'Parasite.2019.1080p.BluRay.English.Sub.x264',
    'Anatomy.of.a.Fall.2023.1080p.Eng.Sub.mp4',
  ];

  const origFetch = globalThis.fetch;
  try {
    for (const releaseTitle of titlesWithSubTags) {
      resetMockState();
      const fetchedUrls = [];
      const expectedSubUrl = `http://127.0.0.1:8899/subtitles/${encodeURIComponent(releaseTitle)}.en.srt`;

      globalThis.fetch = async (url) => {
        const urlStr = String(url);
        fetchedUrls.push(urlStr);
        if (urlStr.includes('/fetch-subtitle')) {
          return {
            ok: true,
            async json() {
              return { status: true, url: expectedSubUrl };
            },
          };
        }
        return { ok: true, async json() { return {}; } };
      };

      const launched = await launchStream({
        magnetUrl: 'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567',
        title: releaseTitle,
        mediaTitle: 'Test Film',
        imdbId: 'tt15239678',
      });

      assert.equal(launched, true, `should launch stream for ${releaseTitle}`);
      assert.ok(
        fetchedUrls.some((u) => u.startsWith('http://127.0.0.1:8899/fetch-subtitle?')),
        `must fetch English subtitle even for release title "${releaseTitle}"`,
      );
      assert.equal(mockState.launchPlayerCalls.length, 1);
      assert.equal(
        mockState.launchPlayerCalls[0].subtitleUrl,
        expectedSubUrl,
        `must pass fetched English subtitleUrl to launchPlayer for "${releaseTitle}"`,
      );
      assert.ok(
        mockState.orientationLocks.every((l) => l === 'LANDSCAPE') && mockState.orientationLocks.length >= 1,
        'must keep LANDSCAPE orientation lock',
      );
    }
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('streamLauncher passes cachedSubtitleUrl without redundant fetch and does not block playback if fetch fails', async () => {
  const origFetch = globalThis.fetch;
  try {
    // Case 1: cachedSubtitleUrl provided
    resetMockState();
    const fetchedUrls = [];
    globalThis.fetch = async (url) => {
      fetchedUrls.push(String(url));
      return { ok: true, async json() { return {}; } };
    };

    const cachedSub = 'http://127.0.0.1:8899/subtitles/cached.en.srt';
    const okCached = await launchStream({
      magnetUrl: 'magnet:?xt=urn:btih:abcdef0123456789abcdef0123456789abcdef01',
      title: 'Cached.Sub.2024.1080p.ESub',
      mediaTitle: 'Cached Sub Film',
      imdbId: 'tt0000001',
      cachedSubtitleUrl: cachedSub,
    });

    assert.equal(okCached, true);
    assert.ok(!fetchedUrls.some((u) => u.includes('/fetch-subtitle')), 'should not re-fetch when cachedSubtitleUrl is provided');
    assert.equal(mockState.launchPlayerCalls[0].subtitleUrl, cachedSub);

    // Case 2: subtitle fetch fails -> playback still proceeds without blocking
    resetMockState();
    globalThis.fetch = async (url) => {
      if (String(url).includes('/fetch-subtitle')) {
        throw new Error('subtitle server timeout');
      }
      return { ok: true, async json() { return {}; } };
    };

    const okFallback = await launchStream({
      magnetUrl: 'magnet:?xt=urn:btih:abcdef0123456789abcdef0123456789abcdef02',
      title: 'NoSub.2024.1080p.ESub',
      mediaTitle: 'NoSub Film',
      imdbId: 'tt0000002',
    });

    assert.equal(okFallback, true);
    assert.equal(mockState.launchPlayerCalls.length, 1);
    assert.equal(mockState.launchPlayerCalls[0].subtitleUrl, null);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('streamLauncher JS IntentLauncher fallback passes MPV component and subs, subs.enable, subtitles_location extras', async () => {
  const origFetch = globalThis.fetch;
  try {
    resetMockState();
    mockState.launchPlayerImpl = async () => {
      throw new Error('native bridge unavailable');
    };

    const subUrl = 'http://127.0.0.1:8899/subtitles/test.en.srt';
    globalThis.fetch = async (url) => {
      if (String(url).includes('/fetch-subtitle')) {
        return {
          ok: true,
          async json() {
            return { status: true, url: subUrl };
          },
        };
      }
      return { ok: true, async json() { return {}; } };
    };

    const ok = await launchStream({
      magnetUrl: 'magnet:?xt=urn:btih:abcdef0123456789abcdef0123456789abcdef03',
      title: 'Fallback.2024.1080p.EngSub',
      mediaTitle: 'Fallback Film',
      imdbId: 'tt0000003',
    });

    assert.equal(ok, true);
    assert.equal(mockState.intentLauncherCalls.length, 1);
    const call = mockState.intentLauncherCalls[0];
    assert.equal(call.action, 'android.intent.action.VIEW');
    assert.equal(call.params.packageName, 'is.xyz.mpv');
    assert.equal(call.params.className, 'is.xyz.mpv.MPVActivity');
    assert.equal(call.params.type, 'video/*');
    assert.equal(call.params.extra.secure_uri, true);
    assert.deepEqual(call.params.extra.subs, [subUrl]);
    assert.deepEqual(call.params.extra['subs.enable'], [subUrl]);
    assert.equal(call.params.extra.subtitles_location, subUrl);
  } finally {
    globalThis.fetch = origFetch;
  }
});
