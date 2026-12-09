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
    id: 'fjord',
    lightGradient:
      'radial-gradient(64vw 56vh at 16% 18%, rgba(138, 218, 224, 0.72), transparent 64%), radial-gradient(62vw 58vh at 84% 78%, rgba(143, 180, 232, 0.78), transparent 66%), radial-gradient(50vw 44vh at 54% 44%, rgba(238, 247, 252, 0.55), transparent 60%), linear-gradient(135deg, #d7eff2 0%, #9ac7d6 48%, #c9dbf0 100%)',
    darkGradient:
      'radial-gradient(64vw 56vh at 18% 20%, rgba(26, 128, 146, 0.58), transparent 64%), radial-gradient(62vw 58vh at 82% 76%, rgba(44, 92, 164, 0.62), transparent 66%), radial-gradient(50vw 44vh at 52% 48%, rgba(12, 34, 52, 0.55), transparent 60%), linear-gradient(135deg, #0b2436 0%, #174c5b 50%, #132038 100%)',
    lightSwatch: '#9ac7d6',
    darkSwatch: '#174c5b',
  },
  {
    id: 'dune',
    lightGradient:
      'radial-gradient(64vw 56vh at 20% 22%, rgba(252, 222, 178, 0.78), transparent 64%), radial-gradient(62vw 58vh at 82% 76%, rgba(224, 172, 138, 0.74), transparent 66%), radial-gradient(50vw 44vh at 55% 46%, rgba(255, 248, 236, 0.52), transparent 60%), linear-gradient(135deg, #f8ebd4 0%, #dfc09b 50%, #efd2ba 100%)',
    darkGradient:
      'radial-gradient(64vw 56vh at 18% 20%, rgba(176, 108, 56, 0.52), transparent 64%), radial-gradient(62vw 58vh at 82% 78%, rgba(122, 68, 72, 0.56), transparent 66%), radial-gradient(50vw 44vh at 52% 48%, rgba(34, 24, 26, 0.55), transparent 60%), linear-gradient(135deg, #2d1f1d 0%, #5b3b28 50%, #232533 100%)',
    lightSwatch: '#dfc09b',
    darkSwatch: '#5b3b28',
  },
  {
    id: 'sage',
    lightGradient:
      'radial-gradient(64vw 56vh at 18% 20%, rgba(208, 234, 200, 0.78), transparent 64%), radial-gradient(62vw 58vh at 84% 76%, rgba(154, 204, 186, 0.74), transparent 66%), radial-gradient(50vw 44vh at 50% 48%, rgba(244, 250, 242, 0.52), transparent 60%), linear-gradient(135deg, #e7efe0 0%, #b4d1bc 50%, #d5e6dc 100%)',
    darkGradient:
      'radial-gradient(64vw 56vh at 20% 20%, rgba(44, 118, 92, 0.56), transparent 64%), radial-gradient(62vw 58vh at 82% 76%, rgba(48, 92, 116, 0.58), transparent 66%), radial-gradient(50vw 44vh at 52% 48%, rgba(14, 30, 27, 0.55), transparent 60%), linear-gradient(135deg, #102420 0%, #224d3f 50%, #182634 100%)',
    lightSwatch: '#b4d1bc',
    darkSwatch: '#224d3f',
  },
  {
    id: 'prism',
    lightGradient:
      'radial-gradient(62vw 54vh at 16% 20%, rgba(246, 198, 224, 0.72), transparent 62%), radial-gradient(64vw 56vh at 82% 24%, rgba(178, 208, 248, 0.74), transparent 64%), radial-gradient(62vw 56vh at 54% 84%, rgba(182, 236, 218, 0.72), transparent 66%), linear-gradient(135deg, #f5e2ef 0%, #d2def7 50%, #dcf2ea 100%)',
    darkGradient:
      'radial-gradient(62vw 54vh at 18% 20%, rgba(124, 74, 168, 0.54), transparent 62%), radial-gradient(64vw 56vh at 82% 24%, rgba(52, 108, 176, 0.56), transparent 64%), radial-gradient(62vw 56vh at 54% 84%, rgba(32, 126, 124, 0.48), transparent 66%), linear-gradient(135deg, #1d1a38 0%, #3a2a5e 48%, #152b3d 100%)',
    lightSwatch: '#d2def7',
    darkSwatch: '#3a2a5e',
  },
];

export const DEFAULT_WALLPAPER = { mode: 'preset', presetId: 'default', blur: 0, dim: 0 };

const clamp = (value, max) => (Number.isFinite(Number(value)) ? Math.max(0, Math.min(max, Number(value))) : 0);

/** Normalize persisted wallpaper configuration and clamp slider bounds. */
export function normalizeWallpaper(raw = {}) {
  return {
    mode: raw?.mode === 'custom' ? 'custom' : 'preset',
    presetId: WALLPAPER_PRESETS.some((preset) => preset.id === raw?.presetId) ? raw.presetId : 'default',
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
export function resolveWallpaperCss(wallpaper, { customUrl = null } = {}) {
  const value = normalizeWallpaper(wallpaper);
  const preset = WALLPAPER_PRESETS.find((item) => item.id === value.presetId);
  const hasCustom =
    value.mode === 'custom' && typeof customUrl === 'string' && /^(blob:|data:image\/)/i.test(customUrl);
  const escapedUrl = hasCustom
    ? `url("${customUrl.replace(/["\\\n\r\f]/g, (ch) => `\\${ch.codePointAt(0).toString(16)} `)}")`
    : null;

  return {
    mode: value.mode,
    presetId: value.presetId,
    hasCustom,
    lightImage: escapedUrl || preset.lightGradient,
    darkImage: escapedUrl || preset.darkGradient,
    blurPx: value.blur,
    dimOpacity: value.dim / 100,
    isPresetDefault: !hasCustom && value.presetId === 'default',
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

let trackedUrl = null;
let applyToken = 0;

/**
 * Apply wallpaper variables onto :root while guarding against out-of-order async IndexedDB loads
 * and revoking stale object URLs once replaced.
 */
export async function applyWallpaper(wallpaper, options = {}) {
  const token = ++applyToken;
  const urlApi = options.URL || globalThis.URL;
  let customUrl = options.customUrl;
  let nextUrl = null;

  if (normalizeWallpaper(wallpaper).mode === 'custom' && !customUrl) {
    try {
      nextUrl = (await loadCustomWallpaper(options))?.objectUrl || null;
      customUrl = nextUrl;
    } catch {
      // Missing or unavailable local IndexedDB images gracefully fall back to the active preset.
    }
  }

  if (token !== applyToken) {
    if (nextUrl) urlApi?.revokeObjectURL?.(nextUrl);
    return resolveWallpaperCss(wallpaper);
  }

  if (trackedUrl && trackedUrl !== nextUrl) {
    urlApi?.revokeObjectURL?.(trackedUrl);
  }
  trackedUrl = nextUrl;

  const result = resolveWallpaperCss(wallpaper, { customUrl });
  const root = (options.document || globalThis.document)?.documentElement;
  if (root?.dataset) {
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
