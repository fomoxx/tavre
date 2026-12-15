export const MAX_WALLPAPER_BYTES = 15 * 1024 * 1024;

export const WALLPAPER_PRESETS = [
  {
    id: 'default',
    lightGradient: 'none',
    darkGradient: 'none',
    previewLight:
      'radial-gradient(circle at 75% 24%, rgba(140, 190, 238, 0.24), transparent 62%), radial-gradient(circle at 22% 72%, rgba(236, 204, 168, 0.2), transparent 58%), linear-gradient(180deg, #f0f3f8 0%, #e4e9f2 100%)',
    previewDark:
      'radial-gradient(circle at 74% 28%, rgba(86, 168, 240, 0.2), transparent 60%), radial-gradient(circle at 26% 74%, rgba(108, 104, 216, 0.22), transparent 62%), linear-gradient(180deg, #161b26 0%, #0d1017 100%)',
    lightSwatch: '#e8edf5',
    darkSwatch: '#131823',
  },
  {
    id: 'orbit',
    lightGradient: 'var(--orbit-wallpaper)',
    darkGradient: 'var(--orbit-wallpaper)',
    previewLight: 'var(--orbit-day) center / cover',
    previewDark: 'var(--orbit-day) center / cover',
  },
];

export const DEFAULT_WALLPAPER = { mode: 'preset', presetId: 'orbit', blur: 0, dim: 0 };

const clamp = (value, max) => (Number.isFinite(Number(value)) ? Math.max(0, Math.min(max, Number(value))) : 0);

/** Normalize persisted wallpaper configuration and clamp slider bounds. */
export function normalizeWallpaper(raw = DEFAULT_WALLPAPER) {
  return {
    mode: 'preset',
    presetId: raw?.mode !== 'custom' && ['orbit', 'landmarks'].includes(raw?.presetId) ? 'orbit' : 'default',
    blur: clamp(raw?.blur, 32),
    dim: clamp(raw?.dim, 60),
  };
}

/** Return the CSS background value for displaying a preset thumbnail in the given theme polarity. */
export function getWallpaperPreviewBackground(preset, isDark = false) {
  if (!preset) return 'none';
  if (isDark) return preset.previewDark || preset.darkGradient || preset.darkSwatch || 'none';
  return preset.previewLight || preset.lightGradient || preset.lightSwatch || 'none';
}

/** Resolve light/dark CSS wallpaper tokens without ever permitting remote HTTP/HTTPS URLs. */
export function resolveWallpaperCss(wallpaper) {
  const value = normalizeWallpaper(wallpaper);
  const preset = WALLPAPER_PRESETS.find((item) => item.id === value.presetId);
  return {
    mode: value.mode,
    presetId: value.presetId,
    lightImage: preset.lightGradient,
    darkImage: preset.darkGradient,
    blurPx: value.blur,
    dimOpacity: value.dim / 100,
    isPresetDefault: value.presetId === 'default',
  };
}

function openDatabase(factory) {
  return new Promise((resolve, reject) => {
    if (!factory) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = factory.open('tavre-wallpapers', 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('wallpapers')) {
        request.result.createObjectStore('wallpapers');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function operate(method, value, options = {}) {
  const db = options.storage || (await openDatabase(options.indexedDB || globalThis.indexedDB));
  return new Promise((resolve, reject) => {
    const tx = db.transaction('wallpapers', method === 'get' ? 'readonly' : 'readwrite');
    const store = tx.objectStore('wallpapers');
    const request = method === 'put' ? store.put(value, 'active') : store[method]('active');
    request.onerror = () => reject(request.error);
    tx.oncomplete = () => {
      db.close?.();
      resolve(request.result);
    };
    tx.onerror = () => reject(tx.error);
  });
}

/** Persist a user-selected local image blob into IndexedDB after validating MIME type and size. */
export async function saveCustomWallpaper(fileOrBlob, options = {}) {
  if (!fileOrBlob || !fileOrBlob.size || !fileOrBlob.type?.startsWith('image/')) {
    throw new Error('wallpaperInvalidFile');
  }
  if (fileOrBlob.size > MAX_WALLPAPER_BYTES) {
    throw new Error('wallpaperTooLarge');
  }
  const record = {
    blob: fileOrBlob,
    mimeType: fileOrBlob.type,
    size: fileOrBlob.size,
    updatedAt: Date.now(),
  };
  await operate('put', record, options);
  return record;
}

/** Load the stored custom image blob from IndexedDB and allocate an object URL when present. */
export async function loadCustomWallpaper(options = {}) {
  const record = await operate('get', null, options);
  if (!record) return null;
  const urlApi = options.URL || globalThis.URL;
  return {
    ...record,
    objectUrl: urlApi.createObjectURL(record.blob),
  };
}

/** Return true when a local custom wallpaper exists in IndexedDB. */
export async function hasCustomWallpaper(options = {}) {
  return Boolean(await operate('get', null, options));
}

/** Remove any locally stored custom wallpaper from IndexedDB. */
export async function clearCustomWallpaper(options = {}) {
  const exists = await hasCustomWallpaper(options);
  await operate('delete', null, options);
  return exists;
}

// Retain the IndexedDB helpers for old installations. Applying a preset
// never reads, rewrites or deletes a previously uploaded image.
export async function applyWallpaper(wallpaper, options = {}) {
  const result = resolveWallpaperCss(wallpaper);
  const root = (options.document || globalThis.document)?.documentElement;
  if (root?.dataset) {
    root.dataset.landscape = result.isPresetDefault ? '' : 'orbit';
    root.dataset.wallpaperActive = result.isPresetDefault ? 'false' : 'true';
  }
  const style = root?.style;
  style?.setProperty('--app-wallpaper-light', result.lightImage);
  style?.setProperty('--app-wallpaper-dark', result.darkImage);
  style?.setProperty('--app-wallpaper-blur', `${result.blurPx}px`);
  style?.setProperty('--app-wallpaper-dim', String(result.dimOpacity));
  style?.setProperty('--app-wallpaper-scale', result.blurPx > 0 ? '1.06' : '1');
  return result;
}
