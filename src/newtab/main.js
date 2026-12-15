import { createApp, shallowRef } from 'vue';
import App from './NewTab.vue';

import {
  applyWallpaper,
  normalizeFaviconProvider,
  setFaviconProvider,
  storage,
  toast,
  warmFaviconCache,
} from './shared/index.js';
import { resolveActiveWorkspaceId } from './workspace/workspace.js';
import { DEFAULT_FAVICON_PROVIDER } from './shared/favicon.js';
import { themeManager } from './theme.js';
import { glassLens } from './shared/glassLens.js';
import { applyGlassTint } from './shared/glassTint.js';
import { installGlassPointer } from './shared/glassPointer.js';

import './style/base.css';
import './style/glass.less';
import './style/landscape.less';

import { LANG_STORAGE_KEY, setTranslateLang, translate } from './locales/index.js';

const app = createApp(App);

async function warmStartupFavicons(provider, { workspaces, workspaceSettings, pinnedBookmarks }) {
  try {
    if (provider === DEFAULT_FAVICON_PROVIDER) return;
    const activeId = resolveActiveWorkspaceId(workspaceSettings, workspaces);
    const active = workspaces.find((workspace) => workspace.id === activeId);
    const urls = [
      ...(active?.items || []).map((item) => item?.cachedUrl).filter(Boolean),
      ...(Array.isArray(pinnedBookmarks) ? pinnedBookmarks : []).map((pin) => pin?.url).filter(Boolean),
    ];
    if (!urls.length) return;
    await Promise.race([warmFaviconCache(urls, provider), new Promise((resolve) => setTimeout(resolve, 40))]);
  } catch {
    // Warmup is best-effort; BookmarkIcon still resolves asynchronously if skipped.
  }
}

async function initializeApp() {
  const savedLang = localStorage.getItem(LANG_STORAGE_KEY);
  const { settings, theme, workspaces, workspaceSettings, pinnedBookmarks } = await storage.getMany([
    'theme',
    'settings',
    'workspaces',
    'workspaceSettings',
    'pinnedBookmarks',
  ]);
  // Use the same snapshot for first paint and for updates from other tabs or WebDAV.
  const preferences = shallowRef(settings || {});
  app.provide('settings', preferences);
  // Storage has already normalized this snapshot. Mount the desk from it
  // without serializing the entire profile again for each component.
  const initialDesk = { workspaces, workspaceSettings, pinnedBookmarks };
  app.provide('initialDesk', initialDesk);
  const browserLang = navigator.language.split('-')[0];
  const lang = settings?.language || savedLang || (['zh', 'ja'].includes(browserLang) ? browserLang : 'en');
  setTranslateLang(lang);
  app.config.globalProperties.$t = translate;

  const faviconProvider = normalizeFaviconProvider(settings?.faviconProvider);
  setFaviconProvider(faviconProvider);

  // Initialize theme and pre-warm cached workspace/dock icons before first paint
  await Promise.all([
    themeManager.init(theme),
    warmStartupFavicons(faviconProvider, { workspaces, workspaceSettings, pinnedBookmarks }),
  ]);
  applyGlassTint(settings?.glassTint);
  void applyWallpaper(settings?.wallpaper);
  storage.subscribe(({ keys }) => {
    if (keys.includes('settings')) {
      void storage.get('settings').then((next) => {
        const previous = preferences.value;
        preferences.value = next || {};
        if (next?.language) {
          setTranslateLang(next.language);
        }
        applyGlassTint(next?.glassTint);
        // Changing a switch must not decode the current local photo again.
        if (JSON.stringify(previous.wallpaper) !== JSON.stringify(next?.wallpaper)) {
          void applyWallpaper(next?.wallpaper);
        }
        setFaviconProvider(next?.faviconProvider);
      });
    }
  });

  app.directive('glass-lens', glassLens);
  installGlassPointer();
  app.config.globalProperties.$message = toast;
  app.mount('#app');
  // Do not retain a second copy of the initial data after the first mount.
  for (const key of Object.keys(initialDesk)) delete initialDesk[key];
}

initializeApp();
