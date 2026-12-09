import { createApp } from 'vue';
import App from './NewTab.vue';

import {
  applyWallpaper,
  normalizeFaviconProvider,
  setFaviconProvider,
  storage,
  toast,
  warmFaviconCache,
} from './shared/index.js';
import { normalizeWorkspaceSettings, normalizeWorkspaces, resolveActiveWorkspaceId } from './workspace/workspace.js';
import { themeManager } from './theme.js';
import { glassLens } from './shared/glassLens.js';
import { applyGlassTint } from './shared/glassTint.js';
import { installGlassPointer } from './shared/glassPointer.js';

import './style/base.css';
import './style/glass.less';

import { LANG_STORAGE_KEY, setTranslateLang, translate } from './locales/index.js';

const app = createApp(App);

async function warmStartupFavicons(provider, { workspaces, workspaceSettings, pinnedBookmarks }) {
  try {
    const normalizedSettings = normalizeWorkspaceSettings(workspaceSettings);
    const normalizedWorkspaces = normalizeWorkspaces(workspaces);
    const activeId = resolveActiveWorkspaceId(normalizedSettings, normalizedWorkspaces);
    const active = normalizedWorkspaces.find((workspace) => workspace.id === activeId);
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
  const { settings, workspaces, workspaceSettings, pinnedBookmarks } = await storage.getMany([
    'settings',
    'workspaces',
    'workspaceSettings',
    'pinnedBookmarks',
  ]);
  const lang = settings?.language || savedLang || 'en';
  setTranslateLang(lang);
  app.config.globalProperties.$t = translate;

  const faviconProvider = normalizeFaviconProvider(settings?.faviconProvider);
  setFaviconProvider(faviconProvider);

  // Initialize theme and pre-warm cached workspace/dock icons before first paint
  await Promise.all([
    themeManager.init(),
    warmStartupFavicons(faviconProvider, { workspaces, workspaceSettings, pinnedBookmarks }),
  ]);
  applyGlassTint(settings?.glassTint, { animate: false });
  void applyWallpaper(settings?.wallpaper);
  storage.subscribe(({ keys }) => {
    if (keys.includes('settings')) {
      void storage.get('settings').then((next) => {
        if (next?.language) {
          setTranslateLang(next.language);
        }
        applyGlassTint(next?.glassTint);
        void applyWallpaper(next?.wallpaper);
        setFaviconProvider(next?.faviconProvider);
      });
    }
  });

  app.directive('glass-lens', glassLens);
  installGlassPointer();
  app.config.globalProperties.$message = toast;
  app.mount('#app');
}

initializeApp();
