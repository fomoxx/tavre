import { translate as t } from '../locales/index.js';
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import {
  buildLiveTabIndex,
  createDemoLiveTabs,
  duplicatesFromIndex,
  normalizeStrictTabUrl,
  selectSavedTabIds,
} from './liveTabs.js';

// Live search and duplicate detection need titles and URLs across all windows.
// A failed query must never authorize closing a tab from a stale snapshot.
const queryOpenTabs = () => chrome.tabs.query({}).catch(() => null);

const TAB_EVENTS = [
  'onCreated',
  'onUpdated',
  'onRemoved',
  'onActivated',
  'onMoved',
  'onAttached',
  'onDetached',
  'onReplaced',
];

export function useLiveTabs() {
  const isExtensionTabs = typeof globalThis.chrome?.tabs?.query === 'function';
  const tabs = shallowRef(isExtensionTabs ? [] : createDemoLiveTabs());
  const loaded = ref(!isExtensionTabs);
  const currentTabId = ref(isExtensionTabs ? null : -1);
  const currentWindowId = ref(isExtensionTabs ? null : 1);

  let disposed = false;
  let refreshTimer = null;
  let refreshInFlight = false;
  let queuedRefresh = false;
  let nextDemoTabId = 1000;

  const refreshTabs = async () => {
    if (!isExtensionTabs || disposed) return;
    if (refreshInFlight) {
      queuedRefresh = true;
      return;
    }
    refreshInFlight = true;
    try {
      const [currentTab, currentWindow, allTabs] = await Promise.all([
        chrome.tabs.getCurrent().catch(() => undefined),
        chrome.windows.getCurrent().catch(() => undefined),
        queryOpenTabs(),
      ]);
      if (disposed) return;
      if (currentTab?.id != null) currentTabId.value = currentTab.id;
      const resolvedWindowId = currentTab?.windowId ?? currentWindow?.id ?? null;
      if (resolvedWindowId != null) currentWindowId.value = resolvedWindowId;
      if (Array.isArray(allTabs)) {
        tabs.value = allTabs;
        loaded.value = true;
      }
    } finally {
      refreshInFlight = false;
      if (queuedRefresh && !disposed) {
        queuedRefresh = false;
        void refreshTabs();
      }
    }
  };

  const scheduleRefresh = () => {
    if (!isExtensionTabs || disposed) return;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      refreshTimer = null;
      void refreshTabs();
    }, 50);
  };

  const handleWindowFocus = () => {
    void refreshTabs();
  };

  onMounted(() => {
    if (!isExtensionTabs) return;
    void refreshTabs();
    window.addEventListener('focus', handleWindowFocus);
    for (const eventName of TAB_EVENTS) {
      globalThis.chrome?.tabs?.[eventName]?.addListener?.(scheduleRefresh);
    }
    globalThis.chrome?.windows?.onFocusChanged?.addListener?.(scheduleRefresh);
  });

  onUnmounted(() => {
    disposed = true;
    clearTimeout(refreshTimer);
    if (!isExtensionTabs) return;
    window.removeEventListener('focus', handleWindowFocus);
    for (const eventName of TAB_EVENTS) {
      globalThis.chrome?.tabs?.[eventName]?.removeListener?.(scheduleRefresh);
    }
    globalThis.chrome?.windows?.onFocusChanged?.removeListener?.(scheduleRefresh);
  });

  const liveIndex = computed(() =>
    buildLiveTabIndex(tabs.value, {
      currentWindowId: currentWindowId.value,
      currentTabId: currentTabId.value,
    })
  );

  const eligibleTabs = computed(() => liveIndex.value.eligibleTabs);
  const currentWindowTabs = computed(() =>
    eligibleTabs.value
      .filter((tab) => currentWindowId.value == null || tab.windowId === currentWindowId.value)
      .sort((a, b) => Number(a.index ?? 0) - Number(b.index ?? 0))
  );

  const otherWindowTabs = computed(() =>
    currentWindowId.value == null
      ? []
      : eligibleTabs.value
          .filter((tab) => tab.windowId !== currentWindowId.value)
          .sort(
            (a, b) => Number(a.windowId ?? 0) - Number(b.windowId ?? 0) || Number(a.index ?? 0) - Number(b.index ?? 0)
          )
  );

  const allOpenTabs = computed(() => [...currentWindowTabs.value, ...otherWindowTabs.value]);
  // A tab can change position without changing its title. Only build these
  // labels when search or the organizer needs them, once per tab snapshot.
  const tabPositions = computed(() => {
    const windows = new Map();
    const titles = new Set(),
      repeated = new Set();
    for (const tab of allOpenTabs.value) {
      if (!windows.has(tab.windowId)) windows.set(tab.windowId, windows.size + 1);
      if (titles.has(tab.title)) repeated.add(tab.title);
      titles.add(tab.title);
    }
    const labels = new Map();
    for (const tab of allOpenTabs.value) {
      const parts = [];
      if (windows.size > 1 && (repeated.has(tab.title) || tab.windowId !== currentWindowId.value))
        parts.push(t('searchWindowNumber').replace('{n}', windows.get(tab.windowId)));
      if (repeated.has(tab.title) && Number.isInteger(tab.index))
        parts.push(t('searchTabNumber').replace('{n}', tab.index + 1));
      if (parts.length) labels.set(tab.id, parts.join(' · '));
    }
    return labels;
  });
  const describeTab = (tab, domain) => {
    const position = tabPositions.value.get(tab.id);
    return position ? position + ' · ' + domain : domain;
  };

  const duplicateInfo = computed(() => duplicatesFromIndex(liveIndex.value));

  const duplicateTabIdSet = computed(() => new Set(duplicateInfo.value.closableTabIds.filter((id) => id != null)));

  const findLiveTab = (rawUrl) => liveIndex.value.findLiveTab(rawUrl);
  const hasLiveTab = (rawUrl) => liveIndex.value.hasLiveTab(rawUrl);
  const isDuplicateTabId = (id) => duplicateTabIdSet.value.has(id);

  const focusTab = async (tab) => {
    if (!tab?.id) return { focused: false, demo: !isExtensionTabs, tab: null };
    if (!isExtensionTabs) {
      tabs.value = tabs.value.map((entry) => ({
        ...entry,
        active: entry.id === tab.id,
      }));
      return { focused: true, demo: true, tab };
    }
    if (tab.windowId != null && tab.windowId !== currentWindowId.value) {
      await chrome.windows.update(tab.windowId, { focused: true }).catch(() => undefined);
    }
    const focused = await chrome.tabs.update(tab.id, { active: true }).catch(() => null);
    await refreshTabs();
    return { focused: Boolean(focused), demo: false, tab: focused ?? null };
  };

  const closeTabs = async (tabIds = []) => {
    const ids = [...new Set((tabIds || []).filter((id) => id != null && id !== currentTabId.value))];
    if (!ids.length) return 0;
    if (!isExtensionTabs) {
      const idSet = new Set(ids);
      const before = tabs.value.length;
      tabs.value = tabs.value.filter((tab) => !idSet.has(tab.id));
      return before - tabs.value.length;
    }
    try {
      await chrome.tabs.remove(ids.length === 1 ? ids[0] : ids);
      return ids.length;
    } catch {
      return 0;
    } finally {
      await refreshTabs();
    }
  };

  const closeSavedTabs = async (selection, items) => {
    const current = isExtensionTabs ? await queryOpenTabs() : tabs.value;
    return Array.isArray(current) ? closeTabs(selectSavedTabIds(selection, items, current)) : 0;
  };

  const closeTab = (tabId) => closeTabs(tabId != null ? [tabId] : []);

  const closeDuplicateTabs = async () => {
    const ids = duplicateInfo.value.closableTabIds;
    return closeTabs(ids);
  };

  const openTabsInBackground = async (entries = []) => {
    const list = (entries || [])
      .map((entry) =>
        typeof entry === 'string'
          ? { url: entry, title: entry }
          : {
              url: entry?.url || entry?.displayUrl || entry?.cachedUrl || '',
              title: entry?.title || entry?.displayTitle || '',
            }
      )
      .filter((entry) => Boolean(normalizeStrictTabUrl(entry.url)));

    if (!list.length) return 0;

    if (!isExtensionTabs) {
      let nextIndex = tabs.value.length;
      const created = list.map((entry) => ({
        id: nextDemoTabId++,
        windowId: currentWindowId.value,
        index: nextIndex++,
        active: false,
        pinned: false,
        title: entry.title || entry.url,
        url: entry.url,
      }));
      tabs.value = [...tabs.value, ...created];
      return created.length;
    }

    let opened = 0;
    for (const entry of list) {
      const created = await chrome.tabs
        .create({
          url: entry.url,
          active: false,
        })
        .catch(() => null);
      if (created) {
        opened += 1;
      }
    }
    await refreshTabs();
    return opened;
  };

  return {
    tabs,
    currentTabId,
    currentWindowId,
    isExtensionTabs,
    loaded,
    liveIndex,
    currentWindowTabs,
    otherWindowTabs,
    allOpenTabs,
    describeTab,
    duplicateInfo,
    findLiveTab,
    hasLiveTab,
    isDuplicateTabId,
    focusTab,
    closeTab,
    closeTabs,
    closeSavedTabs,
    closeDuplicateTabs,
    openTabsInBackground,
    refreshTabs,
  };
}
