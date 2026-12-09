<template>
  <div class="container">
    <WorkspaceView />
    <ContextMenu
      ref="contextMenu"
      :updateBookmarkTree="updateBookmarkTree"
      :onEdit="openEdit"
      @pinStatusChanged="loadPinnedBookmarks"
    />
  </div>
  <EditBookmarkDialog ref="editDialog" @updateBookmarkTree="updateBookmarkTree" />
  <SettingsDialog ref="settingsDialog" />
  <TranslationDialog ref="translationDialog" />
</template>
<script setup>
import { ref, shallowRef, onMounted, onUnmounted, provide } from 'vue';
import { createBookmarkSnapshot, flattenBookmarkTree, resolveBookmarkReference } from '../bookmarks/bookmarks.js';
import { storage, isDevelopment, webdavSync } from '../sync/storage.js';
import { useLiveTabs } from '../tabs/useLiveTabs.js';
import { translate as t } from '../locales/index.js';
import { toast } from './glassToast.js';
import demo from '../bookmarks/demo.js';
import EditBookmarkDialog from '../bookmarks/EditBookmarkDialog.vue';
import SettingsDialog from '../settings/SettingsDialog.vue';
import TranslationDialog from './TranslationDialog.vue';
import WorkspaceView from '../workspace/WorkspaceView.vue';
import ContextMenu from '../bookmarks/ContextMenu.vue';

const allBookmarks = ref([]),
  pinnedBookmarks = ref([]),
  settings = ref({ openLinksInNewTab: false, hideDock: false, searchUrl: 'https://www.google.com/search?q=' });
const widgetManager = shallowRef(null);
const liveTabs = useLiveTabs();
const contextMenu = ref(null),
  editDialog = ref(null),
  settingsDialog = ref(null),
  translationDialog = ref(null);
let unsubscribe,
  disposed = false;

const loadAppSettings = async () => {
  const stored = await storage.get('settings');
  if (!disposed && stored) {
    settings.value = { ...settings.value, ...stored };
  }
};

const openBookmark = (url, options = {}) => {
  if (!/^(https?|ftp):\/\//i.test(url || '')) return;
  const newTab = options.background || options.newTab || settings.value.openLinksInNewTab;
  if (newTab && globalThis.chrome?.tabs?.create) {
    chrome.tabs.create({ url, active: !options.background });
  } else if (newTab) {
    window.open(url, '_blank', 'noopener,noreferrer');
  } else {
    window.location.assign(url);
  }
};

const updateBookmarkTree = async () => {
  const tree = isDevelopment ? demo : (await chrome.bookmarks.getTree())?.[0]?.children || [];
  if (!disposed) allBookmarks.value = tree;
};
const loadPinnedBookmarks = async () => {
  const stored = await storage.get('pinnedBookmarks');
  const bookmarks = flattenBookmarkTree(allBookmarks.value, []);
  const pins = stored ?? (isDevelopment ? bookmarks.slice(0, 6) : []);
  const seen = new Set();
  pinnedBookmarks.value = (Array.isArray(pins) ? pins : [])
    .map((pin) => createBookmarkSnapshot(resolveBookmarkReference(pin, bookmarks) || pin))
    .filter((pin) => {
      const key = pin.bookmarkKey || pin.url;
      if (!pin.url || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  // Hydration is read-only. Persist pins only after an explicit pin/unpin action,
  // never discard an unresolved legacy reference just because this page opened.
};
const openEdit = (bookmark) => editDialog.value?.openEditModal(bookmark);
const hideMenu = () => contextMenu.value?.hide();
const saveStandaloneBookmark = async ({ title = '', url = '' } = {}) => {
  if (!/^https?:\/\//i.test(url || '')) return null;
  const cleanTitle = String(title || '').trim() || url;
  let created = null;
  if (!isDevelopment && globalThis.chrome?.bookmarks?.create) {
    created = await new Promise((resolve) => {
      chrome.bookmarks.create({ title: cleanTitle, url }, (node) => resolve(node || null));
    });
    await updateBookmarkTree();
  } else {
    created = {
      id: `demo-saved-${Date.now().toString(36)}`,
      title: cleanTitle,
      url,
      dateAdded: Date.now(),
    };
    const nextTree = [...allBookmarks.value];
    if (nextTree[0]?.children) {
      nextTree[0] = { ...nextTree[0], children: [...nextTree[0].children, created] };
    } else {
      nextTree.unshift(created);
    }
    allBookmarks.value = nextTree;
  }
  toast.success(t('bookmarkSavedToast').replace('{title}', cleanTitle));
  return created;
};
const bookmarkChanged = async () => {
  await updateBookmarkTree();
  await loadPinnedBookmarks();
};
onMounted(async () => {
  await Promise.all([updateBookmarkTree(), loadAppSettings()]);
  await loadPinnedBookmarks();
  if (disposed) return;
  window.addEventListener('click', hideMenu);
  window.addEventListener('focus', webdavSync.wake);
  window.addEventListener('online', webdavSync.wake);
  webdavSync.wake();
  unsubscribe = storage.subscribe(({ keys }) => {
    if (keys.includes('pinnedBookmarks')) void loadPinnedBookmarks();
    if (keys.includes('settings')) void loadAppSettings();
  });
  if (!isDevelopment)
    for (const name of ['onCreated', 'onChanged', 'onRemoved', 'onMoved', 'onImportEnded'])
      chrome.bookmarks[name]?.addListener(bookmarkChanged);
});
onUnmounted(() => {
  disposed = true;
  unsubscribe?.();
  window.removeEventListener('click', hideMenu);
  window.removeEventListener('focus', webdavSync.wake);
  window.removeEventListener('online', webdavSync.wake);
  if (!isDevelopment)
    for (const name of ['onCreated', 'onChanged', 'onRemoved', 'onMoved', 'onImportEnded'])
      chrome.bookmarks[name]?.removeListener(bookmarkChanged);
});
provide('allBookmarks', allBookmarks);
provide('settings', settings);
provide('openBookmark', openBookmark);
provide('showContextMenu', (event, bookmark) => contextMenu.value?.show(event, bookmark));
provide('hideContextMenu', hideMenu);
provide('updateBookmarkTree', updateBookmarkTree);
provide('settingDialogRef', settingsDialog);
provide('openTranslationDialog', (text) => translationDialog.value?.openDialog(text || ''));
provide('pinnedBookmarks', pinnedBookmarks);
provide('loadPinnedBookmarks', loadPinnedBookmarks);
provide('widgetManager', widgetManager);
provide('registerWidgetManager', (manager) => {
  widgetManager.value = manager;
});
provide('liveTabs', liveTabs);
provide('saveStandaloneBookmark', saveStandaloneBookmark);
provide('openEditBookmark', openEdit);
</script>
<style scoped>
.container {
  width: 100%;
  height: 100%;
  min-height: 0;
  display: flex;
  overflow: hidden;
  position: relative;
  isolation: isolate;
  background: transparent;
  color: var(--text-main);
  font-family:
    Inter,
    -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    sans-serif;
}
</style>
