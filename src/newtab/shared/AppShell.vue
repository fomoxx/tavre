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
  <EditBookmarkDialog ref="editDialog" />
  <SettingsDialog ref="settingsDialog" />
  <TranslationDialog ref="translationDialog" />
</template>
<script setup>
import { computed, ref, shallowRef, onMounted, onUnmounted, provide, inject } from 'vue';
import { flattenBookmarkTreeWithPath } from '../bookmarks/search.js';
import {
  createBookmarkIndex,
  createBookmarkSnapshot,
  flattenBookmarkTree,
  resolveBookmarkReference,
} from '../bookmarks/bookmarks.js';
import { storage, isDevelopment, webdavSync } from '../sync/storage.js';
import { useDeskTime } from '../ambient/useDeskTime.js';
import { useLiveTabs } from '../tabs/useLiveTabs.js';
import { translate as t } from '../locales/index.js';
import { toast } from './glassToast.js';
import { editDemoTree, findLocation } from '../bookmarks/filing.js';
import demo from '../bookmarks/demo.js';
import EditBookmarkDialog from '../bookmarks/EditBookmarkDialog.vue';
import SettingsDialog from '../settings/SettingsDialog.vue';
import TranslationDialog from './TranslationDialog.vue';
import WorkspaceView from '../workspace/WorkspaceView.vue';
import ContextMenu from '../bookmarks/ContextMenu.vue';

const allBookmarks = shallowRef([]),
  pinnedBookmarks = ref([]);
const settings = inject('settings');
provide('deskTime', useDeskTime(settings));
const widgetManager = shallowRef(null);
const liveTabs = useLiveTabs();
const contextMenu = ref(null),
  editDialog = ref(null),
  settingsDialog = ref(null),
  translationDialog = ref(null);
let unsubscribe,
  disposed = false;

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

const demoKey = 'tavre.demo.bookmarks';
function demoTree() {
  try {
    const data = JSON.parse(localStorage.getItem(demoKey));
    return Array.isArray(data) ? data : demo;
  } catch {
    return demo;
  }
}
function saveDemoTree(tree) {
  localStorage.setItem(demoKey, JSON.stringify(tree));
  allBookmarks.value = tree;
}
const updateBookmarkTree = async () => {
  const tree = isDevelopment ? demoTree() : (await chrome.bookmarks.getTree())?.[0]?.children || [];
  if (!disposed) allBookmarks.value = tree;
};
// Pins, workspace items, search and the organizer share one index per browser snapshot.
const bookmarkIndex = computed(() => createBookmarkIndex(flattenBookmarkTree(allBookmarks.value)));
const { pinnedBookmarks: initialPins } = inject('initialDesk');
const loadPinnedBookmarks = async () => resolvePins(await storage.get('pinnedBookmarks'));
const resolvePins = (stored) => {
  const pins =
    stored ??
    (isDevelopment
      ? ['drive', 'figma', 'slack', 'discord', 'netflix', 'pinterest']
          .map((name) => bookmarkIndex.value.byId.get('demo-' + name))
          .filter(Boolean)
      : []);
  const seen = new Set();
  pinnedBookmarks.value = (Array.isArray(pins) ? pins : [])
    .map((pin) => createBookmarkSnapshot(resolveBookmarkReference(pin, bookmarkIndex.value) || pin))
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
    saveDemoTree(nextTree);
  }
  toast.success(t('bookmarkSavedToast').replace('{title}', cleanTitle));
  return created;
};
const bookmarkChanged = async () => {
  await updateBookmarkTree();
  await loadPinnedBookmarks();
};
onMounted(async () => {
  await updateBookmarkTree();
  resolvePins(initialPins);
  if (disposed) return;
  window.addEventListener('click', hideMenu);
  window.addEventListener('focus', webdavSync.wake);
  window.addEventListener('online', webdavSync.wake);
  webdavSync.wake();
  unsubscribe = storage.subscribe(({ keys }) => {
    if (keys.includes('pinnedBookmarks')) void loadPinnedBookmarks();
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
provide('bookmarkIndex', bookmarkIndex);
provide(
  'indexedBookmarks',
  computed(() => flattenBookmarkTreeWithPath(allBookmarks.value))
);
provide('fileBookmark', async (id, { changes, destination, from }) => {
  // Refuse stale moves when another tab has already filed or deleted this link.
  const current = isDevelopment ? findLocation(demoTree(), id)?.item : (await chrome.bookmarks.get(id))[0];
  const parent = isDevelopment ? findLocation(demoTree(), id)?.parentId : current?.parentId;
  if (!current?.url || (from && parent !== from)) throw new Error('Bookmark changed');
  if (isDevelopment) saveDemoTree(editDemoTree(demoTree(), id, { destination, changes }));
  else {
    if (changes) await chrome.bookmarks.update(id, changes);
    if (destination && parent !== destination.parentId) await chrome.bookmarks.move(id, destination);
    await updateBookmarkTree();
  }
});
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
}
</style>
