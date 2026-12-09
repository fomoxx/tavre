import { computed, onMounted, onUnmounted, ref } from 'vue';
import {
  buildLiveTabIndex,
  createDemoLiveTabs,
  findDuplicateTabs,
  getTabUrl,
  normalizeStrictTabUrl,
} from './liveTabs.js';

const invokeChrome = (context, method, ...args) => {
  const fn = context?.[method];
  if (typeof fn !== 'function') return Promise.resolve(undefined);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    try {
      const result = fn.call(context, ...args, (value) => {
        if (globalThis.chrome?.runtime?.lastError) {
          finish(undefined);
          return;
        }
        finish(value);
      });
      if (result && typeof result.then === 'function') {
        result.then(finish, () => finish(undefined));
      }
    } catch {
      finish(undefined);
    }
  });
};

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
  const tabs = ref(isExtensionTabs ? [] : createDemoLiveTabs());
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
        invokeChrome(globalThis.chrome?.tabs, 'getCurrent'),
        invokeChrome(globalThis.chrome?.windows, 'getCurrent'),
        invokeChrome(globalThis.chrome?.tabs, 'query', {}),
      ]);
      if (disposed) return;
      if (currentTab?.id != null) currentTabId.value = currentTab.id;
      const resolvedWindowId = currentTab?.windowId ?? currentWindow?.id ?? null;
      if (resolvedWindowId != null) currentWindowId.value = resolvedWindowId;
      tabs.value = Array.isArray(allTabs) ? allTabs : [];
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

  const isEligibleOpenTab = (tab) =>
    Boolean(tab && tab.id !== currentTabId.value && normalizeStrictTabUrl(getTabUrl(tab)));

  const currentWindowTabs = computed(() =>
    tabs.value
      .filter(
        (tab) => isEligibleOpenTab(tab) && (currentWindowId.value == null || tab.windowId === currentWindowId.value)
      )
      .sort((a, b) => Number(a.index ?? 0) - Number(b.index ?? 0))
  );

  const otherWindowTabs = computed(() =>
    tabs.value
      .filter(
        (tab) => isEligibleOpenTab(tab) && currentWindowId.value != null && tab.windowId !== currentWindowId.value
      )
      .sort((a, b) => Number(a.windowId ?? 0) - Number(b.windowId ?? 0) || Number(a.index ?? 0) - Number(b.index ?? 0))
  );

  const allOpenTabs = computed(() => [...currentWindowTabs.value, ...otherWindowTabs.value]);

  const duplicateInfo = computed(() =>
    findDuplicateTabs(tabs.value, {
      currentWindowId: currentWindowId.value,
      currentTabId: currentTabId.value,
    })
  );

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
      await invokeChrome(globalThis.chrome?.windows, 'update', tab.windowId, { focused: true });
    }
    await invokeChrome(globalThis.chrome?.tabs, 'update', tab.id, { active: true });
    await refreshTabs();
    return { focused: true, demo: false, tab };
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
    await invokeChrome(globalThis.chrome?.tabs, 'remove', ids.length === 1 ? ids[0] : ids);
    await refreshTabs();
    return ids.length;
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
      const created = await invokeChrome(globalThis.chrome?.tabs, 'create', {
        url: entry.url,
        active: false,
      });
      if (created || !globalThis.chrome?.runtime?.lastError) {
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
    liveIndex,
    currentWindowTabs,
    otherWindowTabs,
    allOpenTabs,
    duplicateInfo,
    findLiveTab,
    hasLiveTab,
    isDuplicateTabId,
    focusTab,
    closeTab,
    closeTabs,
    closeDuplicateTabs,
    openTabsInBackground,
    refreshTabs,
  };
}
