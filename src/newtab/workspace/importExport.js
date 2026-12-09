import { flattenBookmarkTree, normalizeBookmarkUrl } from '../bookmarks/bookmarks.js';
import { normalizeTranslationConfig } from '../translation.js';
import { WEBDAV_SYNC_KEYS } from '../sync/policy.js';
import {
  createWorkspace,
  createWorkspaceItemFromBookmark,
  normalizeWorkspaces,
  normalizeWorkspaceSettings,
} from './workspace.js';

export const MAX_FOLDER_IMPORT_ITEMS = 48;

export function resolveUniqueWorkspaceName(baseName, existingWorkspaces = []) {
  const cleanBase = String(baseName || '').trim() || 'Bookmarks';
  const usedNames = new Set(
    existingWorkspaces.filter((workspace) => !workspace?.deletedAt).map((workspace) => workspace.name)
  );
  if (!usedNames.has(cleanBase)) return cleanBase;
  let suffix = 2;
  while (usedNames.has(`${cleanBase} ${suffix}`)) suffix += 1;
  return `${cleanBase} ${suffix}`;
}

function collectEligibleFolderBookmarks(nodes = []) {
  const seen = new Set();
  const valid = [];
  let skippedCount = 0;

  for (const bookmark of flattenBookmarkTree(nodes)) {
    const url = normalizeBookmarkUrl(bookmark?.url);
    try {
      const parsed = new URL(url);
      if (!['http:', 'https:'].includes(parsed.protocol) || seen.has(url)) {
        skippedCount += 1;
        continue;
      }
      seen.add(url);
      valid.push({ ...bookmark, url });
    } catch {
      skippedCount += 1;
    }
  }

  return { valid, skippedCount };
}

export function scanReadingOrderCells({ count, maxCols = 12, maxRows = 8, isBlocked = () => false }) {
  const cols = Number.isFinite(maxCols) ? Math.max(1, Math.floor(maxCols)) : 12;
  const rows = Number.isFinite(maxRows) ? Math.max(1, Math.floor(maxRows)) : Math.max(8, Math.ceil(count / cols) + 4);
  const cells = [];

  for (let y = 0; y < rows && cells.length < count; y += 1) {
    for (let x = 0; x < cols && cells.length < count; x += 1) {
      if (!isBlocked({ x, y }, 'icon')) {
        cells.push({ x, y });
      }
    }
  }
  return cells;
}

/** Count unique HTTP(S) bookmarks inside a folder tree without allocating workspace items. */
export function countEligibleFolderBookmarks(folder) {
  return collectEligibleFolderBookmarks(folder?.children || []).valid.length;
}

/** Collect all nested bookmark folders that contain at least one eligible HTTP(S) bookmark. */
export function collectImportableFolders(nodes = [], parentPath = []) {
  const results = [];
  for (const node of nodes || []) {
    if (!node?.children) continue;
    const title = String(node.title || '').trim() || 'Bookmarks';
    const eligibleCount = countEligibleFolderBookmarks(node);
    if (eligibleCount > 0) {
      results.push({
        id: String(node.id || [...parentPath, title].join('/')),
        title,
        pathLabel: parentPath.join(' / '),
        eligibleCount,
        folder: node,
      });
    }
    results.push(...collectImportableFolders(node.children, [...parentPath, title]));
  }
  return results;
}

/**
 * Convert a bookmark folder tree into a dedicated Canvas workspace placed cleanly
 * left-to-right, top-to-bottom across free non-blocked cells (capped at 48 items).
 */
export function buildWorkspaceFromFolder({
  folder,
  existingWorkspaces = [],
  existingSettings = {},
  maxCols = 12,
  maxRows = 8,
  isBlocked = () => false,
  nameOverride = '',
} = {}) {
  const workspaces = normalizeWorkspaces(existingWorkspaces);
  const settings = normalizeWorkspaceSettings(existingSettings);
  const { valid, skippedCount } = collectEligibleFolderBookmarks(folder?.children || []);
  const targetCount = Math.min(valid.length, MAX_FOLDER_IMPORT_ITEMS);
  const cells = scanReadingOrderCells({ count: targetCount, maxCols, maxRows, isBlocked });
  const items = cells.map((cell, index) => createWorkspaceItemFromBookmark(valid[index], cell)).filter(Boolean);

  if (!items.length) {
    return {
      workspace: null,
      workspaces,
      workspaceSettings: settings,
      importedCount: 0,
      skippedCount,
      truncatedCount: valid.length,
    };
  }

  const activeCount = workspaces.filter((workspace) => !workspace.deletedAt).length;
  const name = resolveUniqueWorkspaceName(nameOverride || folder?.title || 'Bookmarks', workspaces);
  const workspace = createWorkspace({
    name,
    order: activeCount,
    items,
  });

  return {
    workspace,
    workspaces: [...workspaces, workspace],
    workspaceSettings: {
      ...settings,
      activeWorkspaceId: workspace.id,
      updatedAt: Date.now(),
    },
    importedCount: items.length,
    skippedCount,
    truncatedCount: valid.length - items.length,
  };
}

function sanitizeSyncData(raw = {}, { includeSecrets = false } = {}) {
  const data = {};
  for (const key of WEBDAV_SYNC_KEYS) {
    if (Object.hasOwn(raw, key) && raw[key] !== undefined) {
      data[key] = JSON.parse(JSON.stringify(raw[key]));
    }
  }

  const config = data.translationConfig;
  if (!includeSecrets && config && typeof config === 'object') {
    if ('apiKey' in config) config.apiKey = '';
    if (config.deeplx && typeof config.deeplx === 'object') config.deeplx.apiKey = '';
    if (Array.isArray(config.services)) {
      config.services.forEach((service) => {
        if (service && typeof service === 'object') service.apiKey = '';
      });
    }
  }

  return data;
}

/** Build a local JSON backup from WebDAV sync-allowlisted keys (WebDAV credentials are never included; translation API keys are redacted unless includeSecrets is true). */
export function buildLocalBackup(
  rawConfig = {},
  { exportedAt = new Date().toISOString(), appVersion = '', includeSecrets = false } = {}
) {
  return {
    format: 'tavre-backup',
    version: 1,
    exportedAt,
    appVersion,
    data: sanitizeSyncData(rawConfig, { includeSecrets }),
  };
}

/** Parse and validate an imported Tavre JSON backup, normalizing restored schemas while excluding WebDAV credentials. */
export function parseLocalBackup(input) {
  try {
    const value = typeof input === 'string' ? JSON.parse(input) : input;
    if (
      !value ||
      typeof value !== 'object' ||
      Array.isArray(value) ||
      value.format !== 'tavre-backup' ||
      value.version !== 1 ||
      !value.data ||
      typeof value.data !== 'object' ||
      Array.isArray(value.data)
    ) {
      throw new Error();
    }

    const data = sanitizeSyncData(value.data, { includeSecrets: true });
    if (!Object.keys(data).length) throw new Error();

    if (Object.hasOwn(data, 'workspaces')) {
      data.workspaces = normalizeWorkspaces(data.workspaces);
    }
    if (Object.hasOwn(data, 'workspaceSettings')) {
      data.workspaceSettings = normalizeWorkspaceSettings(data.workspaceSettings);
    }
    if (Object.hasOwn(data, 'translationConfig')) {
      data.translationConfig = normalizeTranslationConfig(data.translationConfig);
    }

    return {
      format: 'tavre-backup',
      version: 1,
      exportedAt: value.exportedAt,
      appVersion: value.appVersion,
      data,
    };
  } catch {
    throw new Error('backupInvalidFile');
  }
}

/** Restore imported translation config while preserving existing local API key when omitted. */
export function mergeImportedTranslationConfig(importedConfig, currentConfig) {
  const imported = normalizeTranslationConfig(importedConfig);
  const current = normalizeTranslationConfig(currentConfig);
  return normalizeTranslationConfig({
    ...imported,
    apiKey: imported.apiKey || current.apiKey || '',
  });
}
