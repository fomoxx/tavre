import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WALLPAPER_PRESETS,
  normalizeWallpaper,
  getWallpaperPreviewBackground,
  resolveWallpaperCss,
  applyWallpaper,
  saveCustomWallpaper,
  loadCustomWallpaper,
  hasCustomWallpaper,
  clearCustomWallpaper,
  MAX_WALLPAPER_BYTES,
} from '../src/newtab/shared/wallpaper.js';
test('wallpaper presets, clamping and missing local image fallback', async () => {
  assert.equal(WALLPAPER_PRESETS.length, 5);
  assert.match(getWallpaperPreviewBackground(WALLPAPER_PRESETS[0], false), /linear-gradient/);
  assert.match(getWallpaperPreviewBackground(WALLPAPER_PRESETS[0], true), /linear-gradient/);
  assert.equal(getWallpaperPreviewBackground(WALLPAPER_PRESETS[1], false), WALLPAPER_PRESETS[1].lightGradient);
  assert.deepEqual(normalizeWallpaper({ presetId: 'missing', blur: 99, dim: -1 }), {
    mode: 'preset',
    presetId: 'default',
    blur: 32,
    dim: 0,
  });
  assert.equal(
    resolveWallpaperCss({ mode: 'custom', presetId: 'fjord' }).lightImage,
    WALLPAPER_PRESETS[1].lightGradient
  );
  assert.equal(resolveWallpaperCss({ mode: 'custom' }, { customUrl: 'https://example.com/a.png' }).hasCustom, false);
  assert.equal(resolveWallpaperCss({ mode: 'custom' }, { customUrl: 'blob:abc' }).hasCustom, true);
  const values = {};
  await applyWallpaper(
    { blur: 5, dim: 30 },
    {
      document: {
        documentElement: {
          style: {
            setProperty: (key, value) => {
              values[key] = value;
            },
          },
        },
      },
    }
  );
  assert.equal(values['--app-wallpaper-blur'], '5px');
  assert.equal(values['--app-wallpaper-dim'], '0.3');
  await assert.rejects(saveCustomWallpaper(new Blob(['x'], { type: 'text/plain' })), /wallpaperInvalidFile/);
});

function memoryIndexedDB() {
  const records = new Map();
  const db = {
    objectStoreNames: { contains: () => false },
    createObjectStore() {},
    close() {},
    transaction() {
      const tx = {
        objectStore: () =>
          Object.fromEntries(
            ['get', 'put', 'delete'].map((method) => [
              method,
              (...args) => {
                const request = {};
                queueMicrotask(() => {
                  const key = method === 'put' ? args[1] : args[0];
                  if (method === 'put') records.set(key, args[0]);
                  else if (method === 'delete') records.delete(key);
                  else request.result = records.get(key);
                  tx.oncomplete();
                });
                return request;
              },
            ])
          ),
      };
      return tx;
    },
  };
  return {
    open() {
      const request = { result: db };
      queueMicrotask(() => {
        request.onupgradeneeded();
        request.onsuccess();
      });
      return request;
    },
  };
}

test('custom wallpaper storage validates files and supports CRUD', async () => {
  const indexedDB = memoryIndexedDB();
  const URL = { createObjectURL: () => 'blob:stored' };
  const options = { indexedDB, URL };
  for (const value of [null, new Blob(['x'], { type: 'text/plain' }), new Blob([], { type: 'image/png' })]) {
    await assert.rejects(saveCustomWallpaper(value, options), /wallpaperInvalidFile/);
  }
  await assert.rejects(
    saveCustomWallpaper({ size: MAX_WALLPAPER_BYTES + 1, type: 'image/png' }, options),
    /wallpaperTooLarge/
  );
  assert.equal(await hasCustomWallpaper(options), false);
  assert.equal(await loadCustomWallpaper(options), null);
  const blob = new Blob(['image'], { type: 'image/png' });
  const saved = await saveCustomWallpaper(blob, options);
  assert.equal(saved.size, blob.size);
  assert.equal((await loadCustomWallpaper(options)).objectUrl, 'blob:stored');
  assert.equal(await hasCustomWallpaper(options), true);
  assert.equal(await clearCustomWallpaper(options), true);
  assert.equal(await clearCustomWallpaper(options), false);
  assert.equal(await loadCustomWallpaper(options), null);
});

test('wallpaper application revokes URLs and ignores stale loads', async () => {
  const indexedDB = memoryIndexedDB();
  const revoked = [];
  let count = 0;
  const URL = { createObjectURL: () => `blob:${++count}`, revokeObjectURL: (url) => revoked.push(url) };
  const values = {};
  const root = {
    dataset: {},
    style: {
      setProperty: (key, value) => {
        values[key] = value;
      },
    },
  };
  const options = { indexedDB, URL, document: { documentElement: root } };
  await saveCustomWallpaper(new Blob(['x'], { type: 'image/png' }), options);
  await applyWallpaper({ mode: 'custom', blur: 2 }, options);
  assert.equal(root.dataset.wallpaperActive, 'true');
  assert.equal(values['--app-wallpaper-scale'], '1.06');
  await applyWallpaper({ presetId: 'default' }, options);
  assert.deepEqual(revoked, ['blob:1']);
  assert.equal(root.dataset.wallpaperActive, 'false');
  assert.equal(values['--app-wallpaper-scale'], '1');
  const pending = applyWallpaper({ mode: 'custom' }, options);
  await applyWallpaper({ presetId: 'fjord' }, options);
  await pending;
  assert.equal(values['--app-wallpaper-light'], WALLPAPER_PRESETS[1].lightGradient);
  assert.equal(root.dataset.wallpaperActive, 'true');
  assert.deepEqual(revoked, ['blob:1', 'blob:2']);
});
