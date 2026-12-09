export const LOCAL_ONLY_KEYS = new Set(['webdavConfig', 'webdavSyncState']);

export const WEBDAV_SYNC_KEYS = new Set([
  'settings',
  'pinnedBookmarks',
  'workspaceSettings',
  'workspaces',
  'translationConfig',
  'schemaVersion',
  'theme',
]);

// The allowlist applies on export and import. WebDAV account credentials stay out of the remote file.
export const syncData = (config = {}) =>
  Object.fromEntries(Object.entries(config).filter(([key]) => WEBDAV_SYNC_KEYS.has(key) && !LOCAL_ONLY_KEYS.has(key)));
