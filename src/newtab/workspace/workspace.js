import { stamps } from './stamps.js';
import { createBookmarkKey, resolveBookmarkReference } from '../bookmarks/bookmarks.js';
import { getFaviconUrl } from '../shared/favicon.js';
import { isWidgetItem, normalizeWidgetProps, normalizeWidgetSize } from '../widgets/registry.js';

import {
  CANVAS_GRID_SIZES,
  getGridSize,
  getItemSpan,
  getGridOrigin,
  layoutWorkspaceItems,
  findNearestFreeCell,
} from './layout.js';

const CANVAS_BOOKMARK_DRAG_MIME = 'application/tavre-bookmark';

const DEFAULT_WORKSPACE_SETTINGS = {
  activeWorkspaceId: '',
  gridDensity: 'comfortable',
  updatedAt: 0,
};

const createId = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const createWorkspace = (overrides = {}) => {
  const now = Date.now();
  return {
    id: createId('workspace'),
    name: 'Workspace 1',
    order: 0,
    isDefault: false,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    deviceId: '',
    items: [],
    ...overrides,
  };
};

const normalizeWorkspaceSettings = (settings = {}) => ({
  activeWorkspaceId: typeof settings?.activeWorkspaceId === 'string' ? settings.activeWorkspaceId : '',
  gridDensity: 'comfortable',
  updatedAt: Number(settings?.updatedAt || 0),
});

const shouldApplyWorkspaceSettings = (incoming = {}, current = {}) => {
  const incomingUpdatedAt = Number(incoming?.updatedAt || 0);
  const currentUpdatedAt = Number(current?.updatedAt || 0);
  return incomingUpdatedAt >= currentUpdatedAt;
};

const normalizeWorkspace = (workspace = {}, index = 0) => ({
  id: workspace?.id || createId('workspace'),
  ...(stamps.includes(workspace?.stamp) ? { stamp: workspace.stamp } : {}),
  ...(workspace?.isPlaceholder ? { isPlaceholder: true } : {}),
  ...(workspace?.isStaging ? { isStaging: true } : {}),
  ...(Number.isFinite(Number(workspace?.sweptAt)) && Number(workspace.sweptAt) > 0
    ? { sweptAt: Number(workspace.sweptAt) }
    : {}),
  name: workspace?.name || `Workspace ${index + 1}`,
  order: Number.isFinite(workspace?.order) ? workspace.order : index,
  isDefault: !!workspace?.isDefault,
  createdAt: workspace?.createdAt || Date.now(),
  updatedAt: workspace?.updatedAt || Date.now(),
  deletedAt: workspace?.deletedAt || null,
  deviceId: workspace?.deviceId || '',
  items: normalizeItems(workspace?.items),
});

const normalizeWorkspaces = (workspaces = []) => {
  const list = Array.isArray(workspaces) ? workspaces : [];
  const tombstones = list.filter((workspace) => workspace?.deletedAt).map(normalizeWorkspace);
  const active = list.filter((workspace) => !workspace?.deletedAt).map(normalizeWorkspace);

  if (!active.length) {
    return [
      ...tombstones,
      createWorkspace({
        name: 'Daily',
        isPlaceholder: true,
        order: 0,
        isDefault: true,
      }),
    ];
  }

  const sorted = active.sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
  if (!sorted.some((workspace) => workspace.isDefault)) {
    sorted[0].isDefault = true;
  }

  return [
    ...tombstones,
    ...sorted.map((workspace, index) => ({
      ...workspace,
      order: index,
    })),
  ];
};

const getWorkspacesUpdatedAt = (workspaces = []) =>
  (Array.isArray(workspaces) ? workspaces : []).reduce(
    (latest, workspace) => Math.max(latest, Number(workspace?.updatedAt || 0)),
    0
  );

const shouldApplyWorkspaces = (incoming = [], current = []) =>
  getWorkspacesUpdatedAt(incoming) >= getWorkspacesUpdatedAt(current);

const normalizeWorkspaceItem = (item = {}) => {
  if (isWidgetItem(item)) {
    const widgetType = typeof item.widgetType === 'string' ? item.widgetType.trim() : '';
    if (!widgetType) return null;
    return {
      instanceId: item.instanceId || createId('widget'),
      kind: 'widget',
      widgetType,
      x: Number.isFinite(Number(item.x)) ? Math.max(0, Number(item.x)) : 0,
      y: Number.isFinite(Number(item.y)) ? Math.max(0, Number(item.y)) : 0,
      size: normalizeWidgetSize(item.size, widgetType),
      locked: !!item.locked,
      props: normalizeWidgetProps(widgetType, item.props),
    };
  }

  if (!item?.bookmarkId && !item?.cachedUrl && !item?.bookmarkKey) return null;

  return {
    instanceId: item.instanceId || createId('desk-item'),
    bookmarkId: String(item.bookmarkId || ''),
    bookmarkKey: item.bookmarkKey || createBookmarkKey({ title: item.cachedTitle, url: item.cachedUrl }),
    x: Number.isFinite(Number(item.x)) ? Math.max(0, Number(item.x)) : 0,
    y: Number.isFinite(Number(item.y)) ? Math.max(0, Number(item.y)) : 0,
    size: 'wide',
    customTitle: item.customTitle || '',
    locked: !!item.locked,
    cachedTitle: item.cachedTitle || '',
    cachedUrl: item.cachedUrl || '',
  };
};

// Expand legacy shortcuts once in canonical space. Existing cards and
// widgets own their cells first. Never use the local window size for sync.
function normalizeItems(raw) {
  if (!Array.isArray(raw)) return [];
  const expanded = new Set();
  const items = raw
    .map((entry) => {
      const item = normalizeWorkspaceItem(entry);
      if (item && !isWidgetItem(item) && entry.size !== 'wide') expanded.add(item.instanceId);
      return item;
    })
    .filter(Boolean);
  if (!expanded.size) return items;
  const cells = layoutWorkspaceItems({
    items,
    maxCols: Math.max(12, ...items.map((item) => item.x + 2)),
    maxRows: Math.max(8, ...items.map((item) => item.y + getItemSpan(item.size).rows)),
    preserveFree: true,
    expanded,
  });
  return items.map((item) => ({ ...item, ...cells.get(item.instanceId) }));
}

const createWorkspaceItemFromBookmark = (bookmark, options = {}) => {
  if (!bookmark?.id && !bookmark?.url) return null;
  return normalizeWorkspaceItem({
    instanceId: createId('desk-item'),
    bookmarkId: String(bookmark.id || ''),
    x: options.x || 0,
    y: options.y || 0,
    cachedTitle: bookmark.title || '',
    cachedUrl: bookmark.url || '',
    bookmarkKey: createBookmarkKey(bookmark),
  });
};

const resolveActiveWorkspaceId = (settings = {}, workspaces = []) => {
  const active = workspaces.filter((workspace) => !workspace.deletedAt);
  if (!active.length) return '';
  if (settings.activeWorkspaceId && active.some((workspace) => workspace.id === settings.activeWorkspaceId)) {
    return settings.activeWorkspaceId;
  }
  return active.find((workspace) => workspace.isDefault)?.id || active[0].id;
};

const resolveWorkspaceItem = (item, bookmarks = []) => {
  if (isWidgetItem(item)) {
    return {
      ...item,
      relinkedBookmarkId: '',
      missing: false,
      displayTitle: '',
      displayUrl: '',
    };
  }

  const bookmark = resolveBookmarkReference(item, bookmarks);
  const relinkedBookmarkId =
    bookmark?.id && String(bookmark.id) !== String(item.bookmarkId || '') ? String(bookmark.id) : '';
  const url = bookmark?.url || item.cachedUrl || '';
  const title = item.customTitle || bookmark?.title || item.cachedTitle || url;

  return {
    ...item,
    bookmarkId: bookmark?.id ? String(bookmark.id) : item.bookmarkId,
    bookmarkKey: bookmark
      ? createBookmarkKey(bookmark)
      : item.bookmarkKey || createBookmarkKey({ title: item.cachedTitle, url: item.cachedUrl }),
    bookmark,
    relinkedBookmarkId,
    missing: !bookmark && !url,
    displayTitle: title,
    displayUrl: url,
  };
};

const getUrlDomain = (url = '') => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

const createBookmarkDragPayload = (bookmark = {}) =>
  JSON.stringify({
    id: bookmark?.id ? String(bookmark.id) : '',
    url: bookmark?.url || '',
    title: bookmark?.title || '',
  });

const parseBookmarkDragPayload = (value = '') => {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return {
      id: parsed?.id ? String(parsed.id) : '',
      url: parsed?.url || '',
      title: parsed?.title || '',
    };
  } catch {
    return {
      id: String(value),
      url: '',
      title: '',
    };
  }
};

const hasBookmarkDragPayload = (dataTransfer) =>
  Array.from(dataTransfer?.types || []).includes(CANVAS_BOOKMARK_DRAG_MIME);

export {
  CANVAS_GRID_SIZES,
  CANVAS_BOOKMARK_DRAG_MIME,
  DEFAULT_WORKSPACE_SETTINGS,
  createWorkspaceItemFromBookmark,
  createBookmarkDragPayload,
  createWorkspace,
  findNearestFreeCell,
  getFaviconUrl,
  getGridSize,
  getGridOrigin,
  getItemSpan,
  layoutWorkspaceItems,
  getUrlDomain,
  getWorkspacesUpdatedAt,
  normalizeWorkspaceSettings,
  normalizeWorkspaces,
  parseBookmarkDragPayload,
  resolveActiveWorkspaceId,
  resolveWorkspaceItem,
  hasBookmarkDragPayload,
  shouldApplyWorkspaceSettings,
  shouldApplyWorkspaces,
};
