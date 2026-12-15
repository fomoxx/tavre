import {
  MAX_FOLDER_IMPORT_ITEMS,
  resolveUniqueWorkspaceName,
  scanReadingOrderCells,
} from '../workspace/importExport.js';
import {
  createWorkspace,
  createWorkspaceItemFromBookmark,
  normalizeWorkspaces,
  normalizeWorkspaceSettings,
} from '../workspace/workspace.js';

const isLocalOrIpHost = (hostname = '') => {
  if (!hostname) return false;
  if (hostname === 'localhost' || hostname.endsWith('.localhost')) return true;
  if (hostname.startsWith('[') && hostname.endsWith(']')) return true;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)) return true;
  return false;
};

/**
 * Normalize an HTTP(S) URL for strict Live Presence and duplicate detection.
 * Preserves host/subdomain, non-default ports, case-sensitive paths, query strings,
 * and SPA hash routes (`#/...`, `#!/...`) while ignoring document anchor hashes.
 * Never collapses parent and child paths.
 */
export const normalizeStrictTabUrl = (rawUrl = '') => {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return '';
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname) return '';

  const port = parsed.port || '';
  const localOrIp = isLocalOrIpHost(hostname);
  const protocol = !localOrIp && !port && parsed.protocol === 'http:' ? 'https:' : parsed.protocol;

  let auth = '';
  if (parsed.username || parsed.password) {
    auth = `${parsed.username}${parsed.password ? `:${parsed.password}` : ''}@`;
  }

  let pathname = parsed.pathname || '/';
  if (pathname.length > 1 && pathname.endsWith('/')) {
    pathname = pathname.slice(0, -1);
  }

  const search = parsed.search || '';
  let spaHash = '';
  if (parsed.hash.startsWith('#/') || parsed.hash.startsWith('#!/')) {
    const prefixLen = parsed.hash.startsWith('#!/') ? 3 : 2;
    spaHash = parsed.hash.length > prefixLen && parsed.hash.endsWith('/') ? parsed.hash.slice(0, -1) : parsed.hash;
  }

  const portPart = port ? `:${port}` : '';
  return `${protocol}//${auth}${hostname}${portPart}${pathname}${search}${spaHash}`;
};

export const getTabUrl = (tab = {}) => tab?.url || tab?.pendingUrl || '';

const compareTabFocusPriority = (a = {}, b = {}, currentWindowId = null) => {
  const boolDiff = (flagA, flagB) => (flagA === flagB ? 0 : flagA ? -1 : 1);

  const pinnedDiff = boolDiff(Boolean(a.pinned), Boolean(b.pinned));
  if (pinnedDiff) return pinnedDiff;

  const activeInWindowA = Boolean(a.active && currentWindowId != null && a.windowId === currentWindowId);
  const activeInWindowB = Boolean(b.active && currentWindowId != null && b.windowId === currentWindowId);
  const activeInWindowDiff = boolDiff(activeInWindowA, activeInWindowB);
  if (activeInWindowDiff) return activeInWindowDiff;

  const activeDiff = boolDiff(Boolean(a.active), Boolean(b.active));
  if (activeDiff) return activeDiff;

  const audibleDiff = boolDiff(Boolean(a.audible), Boolean(b.audible));
  if (audibleDiff) return audibleDiff;

  const inWindowA = currentWindowId != null && a.windowId === currentWindowId;
  const inWindowB = currentWindowId != null && b.windowId === currentWindowId;
  const inWindowDiff = boolDiff(inWindowA, inWindowB);
  if (inWindowDiff) return inWindowDiff;

  const accessedDiff = Number(b.lastAccessed || 0) - Number(a.lastAccessed || 0);
  if (accessedDiff) return accessedDiff;

  const indexDiff = Number(a.index ?? Number.MAX_SAFE_INTEGER) - Number(b.index ?? Number.MAX_SAFE_INTEGER);
  if (indexDiff) return indexDiff;

  return Number(a.id ?? Number.MAX_SAFE_INTEGER) - Number(b.id ?? Number.MAX_SAFE_INTEGER);
};

export const pickPreferredTab = (candidates = [], currentWindowId = null) => {
  if (!Array.isArray(candidates) || !candidates.length) return null;
  return [...candidates].sort((a, b) => compareTabFocusPriority(a, b, currentWindowId))[0];
};

export const buildLiveTabIndex = (tabs = [], { currentWindowId = null, currentTabId = null } = {}) => {
  const byUrl = new Map();
  const eligibleTabs = [];
  for (const tab of tabs || []) {
    if (!tab || (currentTabId != null && tab.id === currentTabId)) continue;
    const key = normalizeStrictTabUrl(getTabUrl(tab));
    if (!key) continue;
    eligibleTabs.push(tab);
    const list = byUrl.get(key) || [];
    list.push(tab);
    byUrl.set(key, list);
  }

  for (const [key, list] of byUrl.entries()) {
    list.sort((a, b) => compareTabFocusPriority(a, b, currentWindowId));
    byUrl.set(key, list);
  }

  const urlSet = new Set(byUrl.keys());
  const getMatches = (rawUrl) => {
    const key = normalizeStrictTabUrl(rawUrl);
    return key ? byUrl.get(key) || [] : [];
  };
  const findLiveTab = (rawUrl) => getMatches(rawUrl)[0] || null;
  const hasLiveTab = (rawUrl) => {
    const key = normalizeStrictTabUrl(rawUrl);
    return key ? urlSet.has(key) : false;
  };

  return { byUrl, eligibleTabs, urlSet, getMatches, findLiveTab, hasLiveTab };
};

export const findDuplicateTabs = (tabs = [], options = {}) => duplicatesFromIndex(buildLiveTabIndex(tabs, options));

export function duplicatesFromIndex({ byUrl }) {
  const groups = [];
  const closableTabs = [];
  const duplicateUrlSet = new Set();

  for (const [url, group] of byUrl.entries()) {
    if (group.length <= 1) continue;
    duplicateUrlSet.add(url);
    const survivor = group[0];
    const extras = group.filter((tab) => tab !== survivor && !tab.pinned);
    groups.push({ url, survivor, tabs: group, closableTabs: extras });
    closableTabs.push(...extras);
  }

  return {
    groups,
    closableTabs,
    closableTabIds: closableTabs.map((tab) => tab.id).filter((id) => id != null),
    duplicateUrlSet,
  };
}

export const selectSweepableTabs = (
  tabs = [],
  { currentTabId = null, currentWindowId = null, includePinned = false } = {}
) => {
  const eligible = (tabs || [])
    .filter(
      (tab) =>
        tab &&
        (currentTabId == null || tab.id !== currentTabId) &&
        (currentWindowId == null || tab.windowId === currentWindowId) &&
        (includePinned || !tab.pinned)
    )
    .sort((a, b) => Number(a.index ?? 0) - Number(b.index ?? 0));

  const seenUrls = new Set();
  const uniqueTabs = [];
  const selectedById = new Map();

  for (const tab of eligible) {
    const strictUrl = normalizeStrictTabUrl(getTabUrl(tab));
    if (!strictUrl) continue;
    if (tab.id != null) selectedById.set(tab.id, { url: getTabUrl(tab), windowId: tab.windowId });
    if (!seenUrls.has(strictUrl)) {
      seenUrls.add(strictUrl);
      uniqueTabs.push({ ...tab, url: getTabUrl(tab), strictUrl });
    }
  }

  return { uniqueTabs, selectedById };
};

// Revalidate against a fresh tab snapshot after persistence. A tab may have
// navigated, been pinned or changed windows while the workspace was saving.
export function selectSavedTabIds({ selectedById }, items, currentTabs) {
  const saved = new Set(items.map((item) => normalizeStrictTabUrl(item.cachedUrl)).filter(Boolean));
  const ids = [];
  for (const tab of currentTabs) {
    const before = selectedById.get(tab.id);
    if (!before || tab.pinned || tab.windowId !== before.windowId || tab.url !== before.url) continue;
    if (tab.pendingUrl && tab.pendingUrl !== tab.url) continue;
    if (saved.has(normalizeStrictTabUrl(tab.url))) ids.push(tab.id);
  }
  return ids;
}

export const selectUnopenWorkspaceItems = (items = [], openTabs = [], { currentTabId = null } = {}) => {
  const { urlSet } = buildLiveTabIndex(openTabs, { currentTabId });
  const seenUrls = new Set();
  const unopenItems = [];
  let alreadyOpenCount = 0;

  for (const item of items || []) {
    if (!item || item.kind === 'widget') continue;
    const rawUrl = item.displayUrl || item.cachedUrl || '';
    const strictUrl = normalizeStrictTabUrl(rawUrl);
    if (!strictUrl || seenUrls.has(strictUrl)) continue;
    seenUrls.add(strictUrl);
    if (urlSet.has(strictUrl)) {
      alreadyOpenCount += 1;
    } else {
      unopenItems.push({ ...item, url: rawUrl, strictUrl });
    }
  }

  return { unopenItems, alreadyOpenCount };
};

export const buildWorkspaceFromTabs = ({
  tabs = [],
  selection,
  existingWorkspaces = [],
  existingSettings = {},
  nameOverride = '',
  maxCols = 12,
  maxRows = 8,
  isBlocked = () => false,
  now = Date.now(),
} = {}) => {
  const workspaces = normalizeWorkspaces(existingWorkspaces);
  const settings = normalizeWorkspaceSettings(existingSettings);
  const { uniqueTabs } = selection || selectSweepableTabs(tabs);
  const targetCount = Math.min(uniqueTabs.length, MAX_FOLDER_IMPORT_ITEMS);
  const cells = scanReadingOrderCells({ count: targetCount, maxCols, maxRows, isBlocked });
  const items = cells
    .map((cell, index) => {
      const tab = uniqueTabs[index];
      const url = getTabUrl(tab);
      return createWorkspaceItemFromBookmark(
        {
          id: '',
          title: tab.title || url,
          url,
        },
        cell
      );
    })
    .filter(Boolean);

  if (!items.length) {
    return {
      workspace: null,
      workspaces,
      workspaceSettings: settings,
      sweptCount: 0,
      truncatedCount: uniqueTabs.length,
    };
  }

  const activeCount = workspaces.filter((workspace) => !workspace.deletedAt).length;
  const name = resolveUniqueWorkspaceName(nameOverride || 'Swept Tabs', workspaces);
  const workspace = createWorkspace({
    name,
    order: activeCount,
    isStaging: true,
    sweptAt: now,
    createdAt: now,
    updatedAt: now,
    items,
  });

  return {
    workspace,
    workspaces: [...workspaces, workspace],
    workspaceSettings: {
      ...settings,
      activeWorkspaceId: workspace.id,
      updatedAt: now,
    },
    sweptCount: items.length,
    truncatedCount: uniqueTabs.length - items.length,
  };
};

export const createDemoLiveTabs = () => [
  {
    id: 101,
    windowId: 1,
    index: 0,
    active: false,
    pinned: false,
    title: 'YouTube',
    url: 'https://www.youtube.com/',
  },
  {
    id: 102,
    windowId: 1,
    index: 1,
    active: false,
    pinned: false,
    title: 'Notion',
    url: 'https://www.notion.so/',
  },
  {
    id: 103,
    windowId: 1,
    index: 2,
    active: false,
    pinned: false,
    title: 'Notion',
    url: 'https://www.notion.so/#top',
  },
  {
    id: 104,
    windowId: 1,
    index: 3,
    active: false,
    pinned: false,
    title: 'Spotify',
    url: 'https://open.spotify.com/',
  },
  {
    id: 105,
    windowId: 1,
    index: 4,
    active: false,
    pinned: false,
    title: 'Kyoto — Wikipedia',
    url: 'https://en.wikipedia.org/wiki/Kyoto',
  },
];
