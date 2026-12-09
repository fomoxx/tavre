import { createSyncService, STORAGE_KEYS } from './service.js';
import { demoWorkspaces } from '../bookmarks/demo.js';

const isExtensionRuntime = () => typeof location !== 'undefined' && location.protocol === 'chrome-extension:';
const isDevelopment = typeof location !== 'undefined' && !isExtensionRuntime();
const isStaticDemo = import.meta.env?.VITE_STATIC_DEMO === '1';
const LOCAL_CONFIG_KEY = 'tavre_config';
const events = new EventTarget();
const emit = (keys, source = 'storage.set') =>
  events.dispatchEvent(new CustomEvent('changed', { detail: { keys, area: 'local', source } }));
const isExtension = () => !isDevelopment && !!globalThis.chrome?.runtime?.id && typeof window !== 'undefined';
const message = (type, action, payload = {}) =>
  new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type, action, ...payload }, (response) => {
      if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
      if (response?.error) return reject(new Error(response.error));
      resolve(response?.data);
    });
  });
const callbackStorage = (method, argument) =>
  new Promise((resolve, reject) => {
    chrome.storage.local[method](argument, (value) => {
      if (chrome.runtime.lastError) reject(new Error('Unable to read or save local storage'));
      else resolve(value);
    });
  });
const readDev = () => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_CONFIG_KEY) || '{}');
  } catch {
    return {};
  }
};
const localService = createSyncService({
  read: () => {
    if (!isDevelopment) return callbackStorage('get', STORAGE_KEYS);
    const config = readDev();
    if (!Array.isArray(config.workspaces) || !config.workspaces.length) config.workspaces = demoWorkspaces;
    if (isStaticDemo && !config.settings?.faviconProvider) {
      config.settings = { ...config.settings, faviconProvider: 'favicon-im' };
    }
    return config;
  },
  write: async (patch) => {
    if (isDevelopment) localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify({ ...readDev(), ...patch }));
    else await callbackStorage('set', patch);
    emit(Object.keys(patch), 'sync.service');
  },
  remove: async (keys) => {
    if (isDevelopment) {
      const config = readDev();
      keys.forEach((key) => delete config[key]);
      localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify(config));
    } else await callbackStorage('remove', keys);
    emit(keys, 'sync.service');
  },
  request: (payload) =>
    new Promise((resolve, reject) => {
      if (!globalThis.chrome?.runtime?.sendMessage) return reject(new Error('syncExtensionOnly'));
      chrome.runtime.sendMessage({ type: 'WEBDAV_FETCH', payload }, (response) => {
        if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
        else resolve(response?.data);
      });
    }),
  bookmarks: () =>
    new Promise((resolve) => {
      if (!globalThis.chrome?.bookmarks?.getTree) return resolve([]);
      chrome.bookmarks.getTree((tree) => resolve(tree || []));
    }),
});
const syncCall = (action, payload) =>
  isExtension() ? message('TAVRE_SYNC', action, payload) : localService[action](...(payload?.args || []));
let listening = false;
const bind = () => {
  if (listening || isDevelopment || !globalThis.chrome?.storage?.onChanged) return;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local')
      emit(
        Object.keys(changes).filter((key) => STORAGE_KEYS.includes(key)),
        'chrome.storage.onChanged'
      );
  });
  listening = true;
};
const storage = {
  get: async (key) => (await storage.getMany([key]))[key],
  getMany: (keys = []) => (isExtension() ? message('TAVRE_STORAGE', 'getMany', { keys }) : localService.getMany(keys)),
  set: (key, value, options) =>
    isExtension() ? message('TAVRE_STORAGE', 'set', { key, value, options }) : localService.set(key, value, options),
  clear: () => (isExtension() ? message('TAVRE_STORAGE', 'clear') : localService.clear()),
  subscribe: (listener) => {
    bind();
    const handle = (event) => listener(event.detail);
    events.addEventListener('changed', handle);
    return () => events.removeEventListener('changed', handle);
  },
};
const webdavSync = {
  getConfig: async () => (await webdavSync.getStatus()).config,
  saveConfig: (config) => syncCall('saveConfig', { args: [config] }),
  getStatus: () => syncCall('getStatus'),
  testConnection: () => syncCall('testConnection'),
  synchronize: (trigger = 'manual') => syncCall('synchronize', { args: [trigger] }),
  upload: () => webdavSync.synchronize(),
  download: () => webdavSync.synchronize(),
  restore: (id) => syncCall('restore', { args: [id] }),
  wake: () => {
    if (isExtension()) void message('TAVRE_SYNC', 'wake').catch(() => {});
  },
};
export { isDevelopment, LOCAL_CONFIG_KEY, storage, webdavSync };
