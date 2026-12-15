import { upgradeDesktop } from '../newtab/workspace/migration.js';
import { createSyncService, STORAGE_KEYS } from '../newtab/sync/service.js';
import { hasOriginPermission } from '../newtab/shared/permissions.js';

// Credentials and workspace data are unavailable to content-script contexts.
void chrome.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' });
chrome.action.onClicked.addListener(() => chrome.tabs.create({ url: chrome.runtime.getURL('newtab.html') }));

const performBackgroundFetch = async (
  { url, method = 'GET', headers = {}, body = null },
  { permissionError = 'syncPermissionRequired' } = {}
) => {
  try {
    const response = await fetch(url, {
      method,
      headers,
      body,
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });

    const text = await response.text();
    return {
      ok: response.ok,
      status: response.status,
      statusText: response.statusText,
      etag: response.headers.get('etag'),
      text,
    };
  } catch (error) {
    const permitted = await hasOriginPermission(url);
    if (!permitted) {
      return {
        ok: false,
        status: 0,
        statusText: '',
        text: '',
        permissionDenied: true,
        error: permissionError,
      };
    }
    return {
      ok: false,
      status: 0,
      statusText: '',
      text: '',
      error: error?.message || 'Network request failed',
    };
  }
};

const storageCall = (method, value) =>
  new Promise((resolve, reject) => {
    chrome.storage.local[method](value, (result) => {
      if (chrome.runtime.lastError) reject(new Error('syncStorageError'));
      else resolve(result);
    });
  });
let debounce;
const runAutomatic = async () => {
  const { config, state } = await syncService.getStatus();
  if (
    state.lastSyncResult === 'error' &&
    ['syncAuthError', 'syncNotConfigured', 'syncInvalidFile', 'syncListingFailed', 'syncPermissionRequired'].includes(
      state.lastSyncMessageKey
    )
  )
    return;
  if (state.retryAt && Date.now() < state.retryAt) return;
  if (state.lastSyncAt && Date.now() - state.lastSyncAt < 10000 && !state.dirty) return;
  if (config.autoSync && config.host) await syncService.synchronize('auto').catch(() => {});
};
const schedule = (config, reason, retries = 0) => {
  clearTimeout(debounce);
  if (!config?.autoSync || !config.host) {
    void chrome.alarms.clear('tavre-sync');
    void chrome.alarms.clear('tavre-sync-pending');
    return;
  }
  // Persist the wakeup before relying on a short, best-effort debounce timer.
  void chrome.alarms.create('tavre-sync', { periodInMinutes: 3 });
  const delay = reason === 'retry' ? Math.min(15 * 60000, 5000 * 2 ** retries) : 2000;
  void chrome.alarms.create('tavre-sync-pending', { when: Date.now() + delay });
  debounce = setTimeout(() => {
    void runAutomatic().catch(() => {});
  }, delay);
};
const syncService = createSyncService({
  read: () => storageCall('get', STORAGE_KEYS),
  write: (patch) => storageCall('set', patch),
  remove: (keys) => storageCall('remove', keys),
  request: performBackgroundFetch,
  bookmarks: () => chrome.bookmarks.getTree(),
  schedule,
});
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name.startsWith('tavre-sync')) void runAutomatic().catch(() => {});
});
const initialize = async () => {
  const { webdavConfig } = await storageCall('get', ['webdavConfig']);
  schedule(webdavConfig, 'startup');
};
chrome.permissions?.onRemoved?.addListener(() => {
  void (async () => {
    const { webdavConfig } = await storageCall('get', ['webdavConfig']);
    if (webdavConfig?.host && !(await hasOriginPermission(webdavConfig.host))) {
      await syncService.markPermissionRequired();
    }
  })().catch(() => {});
});
chrome.runtime.onStartup.addListener(() => {
  void initialize();
});
chrome.runtime.onInstalled.addListener(({ reason, previousVersion }) => {
  if (reason === 'update') {
    void syncService
      .getMany(['settings', 'workspaces'])
      .then((snapshot) => {
        const next = upgradeDesktop(previousVersion, snapshot);
        if (next) return syncService.set('settings', next, { base: snapshot.settings || {} });
      })
      .catch(() => console.warn('Tavre could not preserve the previous desktop defaults.'));
  }
  void initialize();
});
void initialize();

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (sender?.id !== chrome.runtime.id || sender?.url !== chrome.runtime.getURL('newtab.html')) return;
  let pending;
  if (request.type === 'TAVRE_STORAGE') {
    if (request.action === 'getMany') pending = syncService.getMany(request.keys || []);
    if (request.action === 'set') pending = syncService.set(request.key, request.value, request.options);
    if (request.action === 'clear') pending = syncService.clear();
  }
  if (request.type === 'TAVRE_SYNC') {
    if (request.action === 'wake') pending = runAutomatic();
    else if (['saveConfig', 'getStatus', 'testConnection', 'synchronize', 'restore'].includes(request.action))
      pending = syncService[request.action](...(request.args || []));
  }
  if (request.type === 'TRANSLATION_FETCH')
    pending = performBackgroundFetch(request.payload || {}, { permissionError: 'translationPermissionRequired' });
  if (!pending) return;
  pending.then(
    (data) => sendResponse({ data }),
    (error) => sendResponse({ error: error.message })
  );
  return true;
});
