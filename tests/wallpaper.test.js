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
  assert.equal(WALLPAPER_PRESETS.length, 2);
  assert.equal(normalizeWallpaper().presetId, 'orbit');
  assert.equal(normalizeWallpaper({ presetId: 'orbit' }).presetId, 'orbit');
  assert.equal(normalizeWallpaper({ presetId: 'lake' }).presetId, 'default');
  assert.equal(normalizeWallpaper({ presetId: 'default' }).presetId, 'default');
  assert.match(getWallpaperPreviewBackground(WALLPAPER_PRESETS[0], false), /linear-gradient/);
  assert.match(getWallpaperPreviewBackground(WALLPAPER_PRESETS[0], true), /linear-gradient/);
  assert.equal(getWallpaperPreviewBackground(WALLPAPER_PRESETS[1], false), WALLPAPER_PRESETS[1].previewLight);
  assert.deepEqual(normalizeWallpaper({ presetId: 'missing', blur: 99, dim: -1 }), {
    mode: 'preset',
    presetId: 'default',
    blur: 32,
    dim: 0,
  });
  for (const presetId of ['fjord', 'dune', 'sage', 'prism', 'lake'])
    assert.equal(resolveWallpaperCss({ presetId }).isPresetDefault, true);
  assert.equal(normalizeWallpaper({ presetId: 'landmarks' }).presetId, 'orbit');
  assert.equal(resolveWallpaperCss({ mode: 'custom', presetId: 'orbit' }).lightImage, 'none');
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

test('retired wallpaper photos stay private in local storage and are never loaded as backgrounds', async () => {
  const indexedDB = memoryIndexedDB();
  const options = { indexedDB, document: { documentElement: { dataset: {} } } };
  await saveCustomWallpaper(new Blob(['x'], { type: 'image/png' }), options);
  await applyWallpaper({ mode: 'custom' }, options);
  assert.equal(options.document.documentElement.dataset.wallpaperActive, 'false');
  assert.equal(await hasCustomWallpaper(options), true);
  await applyWallpaper({ presetId: 'orbit' }, options);
  assert.equal(options.document.documentElement.dataset.landscape, 'orbit');
});
