import { migrateConfig, SCHEMA_VERSION } from '../workspace/migration.js';
import { normalizeWorkspaces } from '../workspace/workspace.js';
import {
  createBookmarkIndex,
  flattenBookmarkTree,
  resolveBookmarkReference,
  createBookmarkKey,
} from '../bookmarks/bookmarks.js';
import { LOCAL_ONLY_KEYS, WEBDAV_SYNC_KEYS, syncData } from './policy.js';
import {
  PROTOCOL_VERSION,
  sharedData,
  equal,
  units,
  recordChanges,
  mergeDocuments,
  parseDocument,
  maxCounter,
  fromUnits,
  mergeDeviceDocuments,
} from './protocol.js';
import { deviceFileUrl, listDeviceFiles } from './webdav.js';

export const STORAGE_KEYS = [...new Set([...LOCAL_ONLY_KEYS, ...WEBDAV_SYNC_KEYS])];
const defaults = { host: '', username: '', password: '', autoSync: false };
const failure = (code) => {
  throw new Error(code);
};
// The background owns this service. Local transactions are short and serialized;
// network waits never prevent an edit from being durably saved.
export function createSyncService({
  read,
  write,
  remove,
  request,
  bookmarks = async () => [],
  schedule = () => {},
  now = Date.now,
  uuid = () => crypto.randomUUID(),
}) {
  let localQueue = Promise.resolve(),
    syncing = null,
    activeTrigger = 'auto';
  let initialized = false;
  const transaction = (fn) => {
    const pending = localQueue.catch(() => {}).then(fn);
    localQueue = pending.catch(() => {});
    return pending;
  };
  const load = async () => {
    const config = await read();
    const migratedConfig = migrateConfig(config);
    const migrated = { ...migratedConfig, workspaces: normalizeWorkspaces(migratedConfig.workspaces) };
    if (!initialized && migrated.webdavSyncState?.phase) {
      migrated.webdavSyncState = {
        ...migrated.webdavSyncState,
        phase: null,
        lastSyncResult: 'pending',
        lastSyncMessageKey: 'syncInterrupted',
      };
    }
    initialized = true;
    await persist(config, migrated);
    return migrated;
  };
  const persist = async (before, after) => {
    const changed = STORAGE_KEYS.filter((key) => !equal(before[key], after[key]));
    const patch = Object.fromEntries(changed.filter((key) => after[key] !== undefined).map((key) => [key, after[key]]));
    if (Object.keys(patch).length) await write(patch);
    const removed = changed.filter((key) => after[key] === undefined);
    if (removed.length) await remove(removed);
    return after;
  };
  const stateFor = (config) => ({ deviceId: uuid(), counter: 0, clocks: {}, dirty: false, ...config.webdavSyncState });
  const endpointFor = (config) => {
    const connection = { ...defaults, ...config.webdavConfig };
    let dir;
    try {
      const host = connection.host.trim();
      if (!host) return failure('syncNotConfigured');
      dir = new URL('tavre-sync/', host.endsWith('/') ? host : `${host}/`);
      if (!['http:', 'https:'].includes(dir.protocol)) return failure('syncNotConfigured');
    } catch {
      return failure('syncNotConfigured');
    }
    const headers = {};
    if (connection.username || connection.password)
      headers.Authorization = `Basic ${btoa(unescape(encodeURIComponent(`${connection.username}:${connection.password}`)))}`;
    return { ...connection, dirUrl: dir.href, url: new URL('tavre-sync.json', dir).href, headers };
  };
  const call = async (endpoint, method, headers = {}, body, url = endpoint.url) => {
    let response;
    try {
      response = await request({ url, method, headers: { ...endpoint.headers, ...headers }, body });
    } catch {
      failure('syncNetworkError');
    }
    if (response?.permissionDenied) return failure('syncPermissionRequired');
    if (!response || response.error || !response.status) return failure('syncNetworkError');
    if ([401, 403].includes(response.status)) return failure('syncAuthError');
    return response;
  };
  const ensureDirectory = async (endpoint) => {
    const response = await call(endpoint, 'MKCOL', {}, undefined, endpoint.dirUrl);
    if (![200, 201, 204, 207, 301, 302, 405].includes(response.status)) failure('syncServerError');
  };
  const readDeviceDocuments = async (endpoint) => {
    const response = await call(
      endpoint,
      'PROPFIND',
      { Depth: '1', 'Content-Type': 'application/xml; charset=utf-8' },
      '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/></d:prop></d:propfind>',
      endpoint.dirUrl
    );
    if (response.status !== 207) failure('syncListingFailed');
    const urls = listDeviceFiles(response.text, endpoint.dirUrl);
    const documents = await Promise.all(
      urls.map(async (url) => {
        const result = await call(endpoint, 'GET', { Accept: 'application/json' }, undefined, url);
        if (!result.ok) failure('syncServerError');
        return { url, ...parseDocument(result.text) };
      })
    );
    // The existing backup is only a seed for the first device. New clients share
    // device files exclusively, so an old backup cannot keep overriding edits.
    if (!documents.length) {
      const seed = await call(endpoint, 'GET', { Accept: 'application/json' });
      if (seed.ok) documents.push(parseDocument(seed.text));
      else if (seed.status !== 404) failure('syncServerError');
    }
    return documents;
  };
  const hydrate = async (config) => {
    const data = syncData(config);
    const incomplete = (item) => item.kind !== 'widget' && (!item.cachedUrl || !item.cachedTitle || !item.bookmarkKey);
    if (!data.workspaces?.some((space) => space.items.some(incomplete))) return sharedData(data);
    const index = createBookmarkIndex(flattenBookmarkTree(await bookmarks(), []));
    data.workspaces = (data.workspaces || []).map((workspace) => ({
      ...workspace,
      items: workspace.items.map((item) => {
        if (!incomplete(item)) return item;
        const match = resolveBookmarkReference(item, index);
        return match
          ? {
              ...item,
              cachedTitle: item.cachedTitle || match.title,
              cachedUrl: item.cachedUrl || match.url,
              bookmarkKey:
                item.bookmarkKey ||
                createBookmarkKey({ title: item.cachedTitle || match.title, url: item.cachedUrl || match.url }),
            }
          : item;
      }),
    }));
    return sharedData(data);
  };
  const apply = (config, data) => {
    const next = { ...config };
    for (const key of WEBDAV_SYNC_KEYS) {
      if (key === 'workspaceSettings') continue;
      if (data[key] === undefined) delete next[key];
      else next[key] = data[key];
    }
    next.schemaVersion = SCHEMA_VERSION;
    next.workspaces = normalizeWorkspaces(data.workspaces);
    next.workspaceSettings = { ...config.workspaceSettings, ...data.workspaceSettings };
    const active = next.workspaces.filter((w) => !w.deletedAt);
    if (!active.some((w) => w.id === next.workspaceSettings.activeWorkspaceId))
      next.workspaceSettings.activeWorkspaceId = active.find((w) => w.isDefault)?.id || active[0]?.id || '';
    return next;
  };
  const updateState = (patch) =>
    transaction(async () => {
      const config = await load();
      await persist(config, { ...config, webdavSyncState: { ...stateFor(config), ...patch } });
      return (await read()).webdavSyncState;
    });

  const service = {
    getMany: (keys) =>
      transaction(async () => {
        const config = await load();
        return Object.fromEntries(keys.filter((key) => STORAGE_KEYS.includes(key)).map((key) => [key, config[key]]));
      }),
    set: (key, value, options = {}) =>
      transaction(async () => {
        if (!STORAGE_KEYS.includes(key) || LOCAL_ONLY_KEYS.has(key)) failure('syncInvalidAction');
        const config = await load();
        let nextValue = value;
        if (key === 'workspaces') {
          const byId = new Map(config.workspaces.map((w) => [w.id, w]));
          const base = options.base && new Map(options.base.map((w) => [w.id, w]));
          for (const workspace of value) {
            if (!base || !equal(workspace, base.get(workspace.id))) byId.set(workspace.id, workspace);
          }
          nextValue = normalizeWorkspaces([...byId.values()]);
        } else if (key === 'settings' && options.base) {
          nextValue = { ...config.settings };
          for (const field of new Set([...Object.keys(options.base), ...Object.keys(value)])) {
            if (!equal(value[field], options.base[field])) {
              if (value[field] === undefined) delete nextValue[field];
              else nextValue[field] = value[field];
            }
          }
        }
        const next = { ...config, [key]: nextValue };
        next.webdavSyncState = recordChanges(
          config,
          next,
          stateFor(config),
          config.webdavSyncState?.deviceId || uuid()
        );
        if (options.base && (key === 'workspaces' || key === 'settings')) {
          next.webdavSyncState.conflicts = mergeDocuments(
            { data: sharedData({ ...config, [key]: options.base }) },
            {
              data: sharedData(next),
              clocks: next.webdavSyncState.clocks,
              conflicts: config.webdavSyncState?.conflicts,
            },
            {
              data: sharedData(config),
              clocks: config.webdavSyncState?.clocks,
              conflicts: config.webdavSyncState?.conflicts,
            }
          ).conflicts;
        }
        if (
          next.webdavSyncState.dirty &&
          !(
            next.webdavSyncState.lastSyncResult === 'error' &&
            [
              'syncAuthError',
              'syncNotConfigured',
              'syncInvalidFile',
              'syncListingFailed',
              'syncPermissionRequired',
            ].includes(next.webdavSyncState.lastSyncMessageKey)
          )
        )
          next.webdavSyncState.lastSyncResult = 'pending';
        await persist(config, next);
        schedule(next.webdavConfig, 'change');
        return nextValue;
      }),
    clear: () =>
      transaction(async () => {
        await remove(STORAGE_KEYS);
      }),
    saveConfig: (patch) =>
      transaction(async () => {
        const config = await load();
        const connection = { ...defaults, ...config.webdavConfig, ...patch };
        const state = stateFor(config);
        if (Object.keys(defaults).some((key) => connection[key] !== config.webdavConfig?.[key])) {
          state.lastSyncResult = state.dirty ? 'pending' : 'idle';
          state.lastSyncMessageKey = '';
          state.retryAt = null;
        }
        if (connection.host !== config.webdavConfig?.host || connection.username !== config.webdavConfig?.username) {
          delete state.base;
          delete state.endpoint;
          delete state.verifiedEndpoint;
        }
        await persist(config, { ...config, webdavConfig: connection, webdavSyncState: state });
        schedule(connection, 'config');
        return connection;
      }),
    getStatus: () =>
      transaction(async () => {
        const config = await load();
        // The toolbar needs status and conflict history, never a second copy
        // of the last remote document and all per-workspace logical clocks.
        const { base: _base, clocks: _clocks, ...status } = config.webdavSyncState || {};
        return {
          configured: !!config.webdavConfig?.host?.trim(),
          config: { ...defaults, ...config.webdavConfig },
          state: status,
          items: Object.keys(syncData(config)).sort(),
        };
      }),
    testConnection: async () => {
      const config = await transaction(load),
        endpoint = endpointFor(config),
        state = stateFor(config);
      try {
        await ensureDirectory(endpoint);
        await readDeviceDocuments(endpoint);
        const probeUrl = new URL(`connection-${uuid()}.json`, endpoint.dirUrl).href;
        try {
          const body = JSON.stringify({ app: 'Tavre', deviceId: state.deviceId });
          const saved = await call(
            endpoint,
            'PUT',
            { 'Content-Type': 'application/json; charset=utf-8' },
            body,
            probeUrl
          );
          if (!saved.ok) failure('syncServerError');
          const loaded = await call(endpoint, 'GET', {}, undefined, probeUrl);
          if (!loaded.ok || loaded.text !== body) failure('syncServerError');
        } finally {
          await call(endpoint, 'DELETE', {}, undefined, probeUrl).catch(() => {});
        }
        return await updateState({
          lastSyncAt: now(),
          lastSyncType: 'test',
          lastSyncResult: 'success',
          lastSyncMessageKey: 'syncConnectionReady',
        });
      } catch (error) {
        await updateState({ lastSyncResult: 'error', lastSyncMessageKey: error.message });
        throw error;
      }
    },
    markPermissionRequired: () =>
      transaction(async () => {
        const config = await load();
        const state = stateFor(config);
        const next = {
          ...config,
          webdavSyncState: {
            ...state,
            lastSyncResult: 'error',
            phase: null,
            retryAt: null,
            lastSyncMessageKey: 'syncPermissionRequired',
          },
        };
        await persist(config, next);
        schedule({ ...next.webdavConfig, autoSync: false }, 'permission');
        return next.webdavSyncState;
      }),
    restore: (id) =>
      transaction(async () => {
        const config = await load(),
          state = stateFor(config);
        const entry = state.conflicts?.find((item) => item.id === id);
        if (!entry) failure('syncInvalidAction');
        const restoredUnits = units(config);
        if (entry.value === null) delete restoredUnits[entry.key];
        else
          restoredUnits[entry.key] = entry.key.startsWith('workspace:')
            ? { ...entry.value, deletedAt: null, updatedAt: now(), isPlaceholder: false }
            : entry.value;
        const next = apply(config, fromUnits(restoredUnits));
        next.webdavSyncState = recordChanges(config, next, state, state.deviceId);
        next.webdavSyncState.lastSyncResult = 'pending';
        await persist(config, next);
        schedule(next.webdavConfig, 'change');
      }),
    synchronize: async (trigger = 'manual') => {
      if (syncing) {
        if (trigger !== 'auto') activeTrigger = 'manual';
        const result = await syncing;
        if (trigger !== 'auto' && (result?.dirty || result?.lastSyncType === 'auto')) {
          return service.synchronize('manual');
        }
        return result;
      }
      activeTrigger = trigger === 'auto' ? 'auto' : 'manual';
      let current;
      current = syncing = (async () => {
        let endpoint;
        try {
          const initial = await transaction(load);
          endpoint = endpointFor(initial);
          const identity = stateFor(initial);
          await updateState({
            deviceId: identity.deviceId,
            lastSyncResult: 'syncing',
            lastSyncMessageKey: 'syncInProgress',
            phase: 'read',
          });
          await ensureDirectory(endpoint);
          await updateState({ phase: 'read' });
          const documents = await readDeviceDocuments(endpoint);
          const ownUrl = deviceFileUrl(endpoint.dirUrl, identity.deviceId);
          const own = documents.find((document) => document.url === ownUrl);
          const snapshot = await transaction(async () => {
            const config = await load(),
              state = stateFor(config);
            const data = await hydrate(config);
            // Hydration repairs cached references without marking a user edit.
            return { config, state, local: { data, clocks: state.clocks || {}, conflicts: state.conflicts || [] } };
          });
          if (endpoint.url !== endpointFor(snapshot.config).url) failure('syncConfigChanged');
          await updateState({ phase: 'merge' });
          const merged = mergeDeviceDocuments([...documents, snapshot.local]);
          // Publish and acknowledge the same canonical form used by local storage.
          // Tombstones and reindexed workspace order must not become fresh edits.
          merged.data = sharedData({ ...merged.data, workspaces: normalizeWorkspaces(merged.data.workspaces) });
          const needsWrite =
            !own ||
            own.version !== PROTOCOL_VERSION ||
            !equal(merged.data, own.data) ||
            !equal(merged.clocks, own.clocks) ||
            !equal(merged.conflicts, own.conflicts);
          const document = {
            ...merged,
            app: 'Tavre',
            version: PROTOCOL_VERSION,
            revision: needsWrite ? uuid() : own.revision,
            deviceId: identity.deviceId,
            updatedAt: needsWrite ? new Date(now()).toISOString() : own.updatedAt,
          };
          if (needsWrite) {
            await updateState({ phase: 'write' });
            const written = await call(
              endpoint,
              'PUT',
              { 'Content-Type': 'application/json; charset=utf-8' },
              JSON.stringify(document),
              ownUrl
            );
            if (!written.ok) failure('syncServerError');
          }
          await updateState({ phase: 'apply' });
          const result = await transaction(async () => {
            const currentConfig = await load();
            if (endpoint.url !== endpointFor(currentConfig).url) failure('syncConfigChanged');
            const state = stateFor(currentConfig);
            // Keep edits made while GET/PUT was in flight; only acknowledge the sent snapshot.
            const rebased = mergeDocuments(
              { data: sharedData(snapshot.config), clocks: snapshot.local.clocks },
              { data: sharedData(currentConfig), clocks: state.clocks, conflicts: state.conflicts },
              document
            );
            const next = apply(currentConfig, rebased.data);
            const dirty =
              !equal(sharedData(next), document.data) ||
              !equal(rebased.clocks, document.clocks) ||
              !equal(rebased.conflicts, document.conflicts);
            next.webdavSyncState = {
              ...state,
              endpoint: endpoint.url,
              base: document,
              clocks: rebased.clocks,
              counter: Math.max(state.counter || 0, maxCounter(rebased.clocks)),
              conflicts: rebased.conflicts,
              dirty,
              retryCount: 0,
              retryAt: null,
              phase: null,
              lastSyncAt: now(),
              lastSyncType: activeTrigger === 'auto' ? 'auto' : 'sync',
              lastSyncResult: dirty ? 'pending' : 'success',
              lastSyncMessageKey: rebased.conflicts.length ? 'syncConflictsSaved' : 'syncComplete',
              lastRemoteUpdatedAt: Date.parse(document.updatedAt) || null,
              lastRemoteRevision: document.revision,
            };
            await persist(currentConfig, next);
            if (dirty) schedule(next.webdavConfig, 'change');
            return next.webdavSyncState;
          });
          return result;
        } catch (error) {
          const state = await updateState({
            lastSyncResult: 'error',
            phase: null,
            lastSyncType: activeTrigger === 'auto' ? 'auto' : 'sync',
            lastSyncMessageKey: error.message,
          });
          const config = await transaction(load);
          const retryable = ![
            'syncAuthError',
            'syncNotConfigured',
            'syncInvalidFile',
            'syncListingFailed',
            'syncPermissionRequired',
          ].includes(error.message);
          await updateState({
            retryCount: Math.min(8, (state.retryCount || 0) + 1),
            retryAt: retryable ? now() + Math.min(15 * 60000, 5000 * 2 ** (state.retryCount || 0)) : null,
          });
          if (retryable) schedule(config.webdavConfig, 'retry', state.retryCount || 0);
          throw error;
        }
      })().finally(() => {
        if (syncing === current) syncing = null;
      });
      return current;
    },
  };
  return service;
}
