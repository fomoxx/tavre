export { isDevelopment, LOCAL_CONFIG_KEY, storage, webdavSync } from '../sync/storage.js';
export {
  DEFAULT_FAVICON_PROVIDER,
  FAVICON_PROVIDERS,
  clearFaviconCache,
  getFaviconUrl,
  normalizeFaviconProvider,
  setFaviconProvider,
  warmFaviconCache,
} from './favicon.js';
export {
  createBookmarkKey,
  createBookmarkSnapshot,
  normalizeBookmarkUrl,
  resolveBookmarkReference,
  flattenBookmarkTree,
} from '../bookmarks/bookmarks.js';
export { MAX_PINNED_BOOKMARKS, getDockConstraints, getDockLayoutMetrics } from '../dock/layout.js';
export {
  hasOriginPermission,
  hasOriginsPermission,
  originPatternForUrl,
  requestOriginPermission,
} from './permissions.js';
export { toast } from './glassToast.js';

export {
  MAX_WALLPAPER_BYTES,
  WALLPAPER_PRESETS,
  DEFAULT_WALLPAPER,
  normalizeWallpaper,
  getWallpaperPreviewBackground,
  resolveWallpaperCss,
  saveCustomWallpaper,
  loadCustomWallpaper,
  hasCustomWallpaper,
  clearCustomWallpaper,
  applyWallpaper,
} from './wallpaper.js';
