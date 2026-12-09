import { onMounted, onUnmounted, ref, watch } from 'vue';
import { hasOriginsPermission } from './permissions.js';

export const FAVICON_PROVIDERS = {
  DEFAULT: 'default',
  GOOGLE: 'google',
  FAVICON_IM: 'favicon-im',
};

export const FAVICON_PROVIDER_ORIGINS = {
  [FAVICON_PROVIDERS.FAVICON_IM]: ['https://favicon.im/*'],
  [FAVICON_PROVIDERS.GOOGLE]: ['https://www.google.com/*', 'https://*.gstatic.com/*'],
};

export const DEFAULT_FAVICON_PROVIDER = FAVICON_PROVIDERS.DEFAULT;
export const FRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const STALE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const ERROR_TTL_MS = 6 * 60 * 60 * 1000;
export const TRANSIENT_ERROR_TTL_MS = 10 * 60 * 1000;
export const FETCH_TIMEOUT_MS = 5000;
export const MAX_CONCURRENT_FETCHES = 6;
export const MAX_CACHE_ENTRIES = 400;
export const MAX_ICON_BYTES = 512 * 1024;

const IDB_NAME = 'tavre-favicons';
const IDB_VERSION = 1;
const IDB_STORE = 'icons';
const REVOKE_GRACE_MS = 5000;

export const normalizeFaviconProvider = (value) => {
  if (value === FAVICON_PROVIDERS.GOOGLE) return FAVICON_PROVIDERS.GOOGLE;
  if (value === FAVICON_PROVIDERS.FAVICON_IM) return FAVICON_PROVIDERS.FAVICON_IM;
  return DEFAULT_FAVICON_PROVIDER;
};

const isPrivateHost = (hostname = '') => {
  const host = String(hostname || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return true;
  if (host === '::1' || host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) return true;
  if (!host.includes('.')) return true;

  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!ipv4) return false;
  const [, a, b] = ipv4.map(Number);
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
};

export const parseFaviconTarget = (url = '') => {
  if (!url || typeof url !== 'string') return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (isPrivateHost(parsed.hostname)) return null;
    return {
      origin: parsed.origin,
      hostname: parsed.hostname,
      cacheHost: parsed.hostname.toLowerCase(),
    };
  } catch {
    return null;
  }
};

export const buildFaviconProviderUrl = (url = '', provider = DEFAULT_FAVICON_PROVIDER) => {
  const resolved = normalizeFaviconProvider(provider);
  if (resolved === FAVICON_PROVIDERS.DEFAULT) return '';
  const target = parseFaviconTarget(url);
  if (!target) return '';
  if (resolved === FAVICON_PROVIDERS.GOOGLE) {
    return `https://www.google.com/s2/favicons?sz=128&domain_url=${encodeURIComponent(target.origin)}`;
  }
  return `https://favicon.im/${encodeURIComponent(target.hostname)}?larger=true&throw-error-on-404=true`;
};

const sniffImageMime = (bytes) => {
  if (!(bytes instanceof Uint8Array) || bytes.length < 4) return '';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return 'image/gif';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x00 && bytes[1] === 0x00 && (bytes[2] === 0x01 || bytes[2] === 0x02) && bytes[3] === 0x00) {
    return 'image/x-icon';
  }
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return 'image/bmp';
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  const head = new TextDecoder()
    .decode(bytes.subarray(0, Math.min(bytes.length, 256)))
    .trimStart()
    .toLowerCase();
  if (
    (head.startsWith('<svg') ||
      head.startsWith('<?xml') ||
      head.startsWith('<!doctype svg') ||
      head.startsWith('<!--')) &&
    head.includes('<svg')
  ) {
    return 'image/svg+xml';
  }
  return '';
};

export const inspectIconPayload = (contentType, bytes) => {
  const normalizedType = String(contentType || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const sniffed = sniffImageMime(bytes);
  if (normalizedType === 'image/svg+xml' || sniffed === 'image/svg+xml') {
    return { valid: true, mimeType: 'image/svg+xml', isSvg: true };
  }
  if (normalizedType.startsWith('image/')) {
    return { valid: true, mimeType: normalizedType, isSvg: false };
  }
  if ((!normalizedType || normalizedType === 'application/octet-stream') && sniffed) {
    return { valid: true, mimeType: sniffed, isSvg: false };
  }
  return { valid: false, mimeType: normalizedType, isSvg: false };
};

const defaultCreateIdbStore = (idbFactory) => {
  if (!idbFactory || typeof idbFactory.open !== 'function') return null;
  let dbPromise = null;

  const openDb = () => {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      try {
        const request = idbFactory.open(IDB_NAME, IDB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            const store = db.createObjectStore(IDB_STORE, { keyPath: 'key' });
            store.createIndex('lastUsedAt', 'lastUsedAt', { unique: false });
          }
        };
        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => {
            db.close();
            dbPromise = null;
          };
          resolve(db);
        };
        request.onerror = () => {
          dbPromise = null;
          resolve(null);
        };
        request.onblocked = () => resolve(null);
      } catch {
        dbPromise = null;
        resolve(null);
      }
    });
    return dbPromise;
  };

  const run = async (mode, fn) => {
    const db = await openDb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, mode);
        const store = tx.objectStore(IDB_STORE);
        let output = null;
        tx.oncomplete = () => resolve(output);
        tx.onerror = () => resolve(null);
        tx.onabort = () => resolve(null);
        fn(store, (value) => {
          output = value;
        });
      } catch {
        resolve(null);
      }
    });
  };

  return {
    get: (key) =>
      run('readonly', (store, setOutput) => {
        const req = store.get(key);
        req.onsuccess = () => setOutput(req.result || null);
      }),
    getMany: (keys) =>
      run('readonly', (store, setOutput) => {
        const results = new Array(keys.length).fill(null);
        if (!keys.length) {
          setOutput(results);
          return;
        }
        keys.forEach((key, index) => {
          const req = store.get(key);
          req.onsuccess = () => {
            results[index] = req.result || null;
          };
        });
        setOutput(results);
      }),
    put: (record) =>
      run('readwrite', (store) => {
        store.put(record);
      }),
    touch: (key, lastUsedAt) =>
      run('readwrite', (store) => {
        const req = store.get(key);
        req.onsuccess = () => {
          if (req.result) store.put({ ...req.result, lastUsedAt });
        };
      }),
    prune: (maxEntries) =>
      run('readwrite', (store) => {
        const countReq = store.count();
        countReq.onsuccess = () => {
          let excess = (countReq.result || 0) - maxEntries;
          if (excess <= 0) return;
          const index = store.index('lastUsedAt');
          const cursorReq = index.openCursor();
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (!cursor || excess <= 0) return;
            cursor.delete();
            excess -= 1;
            cursor.continue();
          };
        };
      }),
    clear: () =>
      run('readwrite', (store) => {
        store.clear();
      }),
  };
};

export const createFaviconCache = ({
  fetchImpl = typeof fetch === 'function' ? fetch.bind(globalThis) : null,
  store = null,
  idbFactory = typeof indexedDB !== 'undefined' ? indexedDB : null,
  canCrossOriginFetch = null,
  createObjectURL = (blob) => (typeof URL?.createObjectURL === 'function' ? URL.createObjectURL(blob) : ''),
  revokeObjectURL = (url) => {
    if (typeof URL?.revokeObjectURL === 'function' && String(url || '').startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  },
  now = () => Date.now(),
  isOnline = () => (typeof navigator !== 'undefined' && 'onLine' in navigator ? navigator.onLine : true),
  freshTtlMs = FRESH_TTL_MS,
  staleTtlMs = STALE_TTL_MS,
  errorTtlMs = ERROR_TTL_MS,
  transientErrorTtlMs = TRANSIENT_ERROR_TTL_MS,
  fetchTimeoutMs = FETCH_TIMEOUT_MS,
  maxConcurrent = MAX_CONCURRENT_FETCHES,
  maxEntries = MAX_CACHE_ENTRIES,
  maxBytes = MAX_ICON_BYTES,
} = {}) => {
  const persistentStore = store ?? defaultCreateIdbStore(idbFactory);
  const memory = new Map();
  const inFlight = new Map();
  const revalidating = new Set();
  const subscribers = new Map();
  const pendingQueue = [];
  const version = ref(0);
  let activeFetches = 0;
  let writesSincePrune = 0;
  let directRefreshNonce = 0;

  const isExtensionOrigin = () => typeof location !== 'undefined' && location.protocol === 'chrome-extension:';
  const grantedProviders = {
    [FAVICON_PROVIDERS.FAVICON_IM]: false,
    [FAVICON_PROVIDERS.GOOGLE]: false,
  };
  const refreshProviderPermissions = async () => {
    if (!isExtensionOrigin()) return;
    let changed = false;
    for (const provider of Object.keys(FAVICON_PROVIDER_ORIGINS)) {
      const granted = await hasOriginsPermission(FAVICON_PROVIDER_ORIGINS[provider]);
      if (grantedProviders[provider] !== granted) {
        grantedProviders[provider] = granted;
        changed = true;
      }
    }
    if (changed) version.value += 1;
  };
  if (typeof canCrossOriginFetch !== 'function' && isExtensionOrigin()) {
    void refreshProviderPermissions();
    if (typeof globalThis.chrome?.permissions?.onAdded?.addListener === 'function') {
      globalThis.chrome.permissions.onAdded.addListener(() => {
        void refreshProviderPermissions();
      });
    }
    if (typeof globalThis.chrome?.permissions?.onRemoved?.addListener === 'function') {
      globalThis.chrome.permissions.onRemoved.addListener(() => {
        void refreshProviderPermissions();
      });
    }
  }
  const checkCrossOriginFetch = (provider = activeFaviconProvider.value) => {
    if (typeof canCrossOriginFetch === 'function') return canCrossOriginFetch(provider);
    return isExtensionOrigin() && Boolean(grantedProviders[normalizeFaviconProvider(provider)]);
  };

  const scheduleRevoke = (url) => {
    if (!url || !String(url).startsWith('blob:')) return;
    const timer = setTimeout(() => revokeObjectURL(url), REVOKE_GRACE_MS);
    timer?.unref?.();
  };

  const notify = (cacheKey) => {
    const listeners = subscribers.get(cacheKey);
    if (!listeners) return;
    for (const listener of [...listeners]) listener();
  };

  const getCacheKey = (url, provider = activeFaviconProvider.value) => {
    const resolved = normalizeFaviconProvider(provider);
    if (resolved === FAVICON_PROVIDERS.DEFAULT) return '';
    const target = parseFaviconTarget(url);
    if (!target) return '';
    return `${resolved}:${target.cacheHost}`;
  };

  const setMemoryReady = (cacheKey, { blob, isSvg, fetchedAt }) => {
    const src = createObjectURL(blob);
    if (!src) return null;
    const previous = memory.get(cacheKey);
    const entry = {
      status: 'ready',
      src,
      isSvg: Boolean(isSvg),
      fetchedAt,
      freshAt: fetchedAt + freshTtlMs,
      staleAt: fetchedAt + staleTtlMs,
      direct: false,
    };
    memory.set(cacheKey, entry);
    if (previous?.src && previous.src !== src) scheduleRevoke(previous.src);
    return entry;
  };

  const setMemoryError = (cacheKey, retryAt) => {
    const previous = memory.get(cacheKey);
    const entry = { status: 'error', src: '', isSvg: false, retryAt, direct: false };
    memory.set(cacheKey, entry);
    if (previous?.src) scheduleRevoke(previous.src);
    return entry;
  };

  const enqueueFetch = (task) =>
    new Promise((resolve) => {
      const runTask = () => {
        activeFetches += 1;
        Promise.resolve()
          .then(task)
          .then(resolve, () => resolve({ status: 'error', src: '', isSvg: false }))
          .finally(() => {
            activeFetches -= 1;
            const next = pendingQueue.shift();
            if (next) next();
          });
      };
      if (activeFetches < maxConcurrent) runTask();
      else pendingQueue.push(runTask);
    });

  const fetchAndStore = async (url, provider, cacheKey, expectedVersion, isRevalidation = false) => {
    const providerUrl = buildFaviconProviderUrl(url, provider);
    if (!providerUrl || !fetchImpl) {
      return { status: 'error', src: '', isSvg: false };
    }

    return enqueueFetch(async () => {
      if (version.value !== expectedVersion) {
        return { status: 'error', src: '', isSvg: false };
      }
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), fetchTimeoutMs) : null;

      let permanentFailure = false;
      try {
        const response = await fetchImpl(providerUrl, controller ? { signal: controller.signal } : undefined);
        if (!response?.ok) {
          permanentFailure = response?.status === 404 || response?.status === 410;
          throw new Error(`HTTP ${response?.status || 0}`);
        }

        const rawBlob = await response.blob();
        if (!rawBlob || rawBlob.size <= 0 || rawBlob.size > maxBytes) {
          permanentFailure = true;
          throw new Error('Invalid favicon size');
        }

        const headSlice = rawBlob.slice(0, 256);
        const bytes = new Uint8Array(await headSlice.arrayBuffer());
        const inspected = inspectIconPayload(response.headers?.get?.('content-type') || rawBlob.type, bytes);
        if (!inspected.valid) {
          permanentFailure = true;
          throw new Error('Unsupported favicon MIME');
        }

        const normalizedBlob =
          rawBlob.type === inspected.mimeType ? rawBlob : rawBlob.slice(0, rawBlob.size, inspected.mimeType);
        const timestamp = now();
        if (version.value !== expectedVersion) {
          return { status: 'error', src: '', isSvg: false };
        }

        const entry = setMemoryReady(cacheKey, {
          blob: normalizedBlob,
          isSvg: inspected.isSvg,
          fetchedAt: timestamp,
        });

        if (persistentStore) {
          const target = parseFaviconTarget(url);
          await persistentStore.put({
            key: cacheKey,
            provider: normalizeFaviconProvider(provider),
            hostname: target?.cacheHost || '',
            blob: normalizedBlob,
            mimeType: inspected.mimeType,
            isSvg: inspected.isSvg,
            status: 'ready',
            fetchedAt: timestamp,
            lastUsedAt: timestamp,
            retryAt: 0,
          });
          writesSincePrune += 1;
          if (writesSincePrune >= 20) {
            writesSincePrune = 0;
            void persistentStore.prune(maxEntries);
          }
        }

        if (isRevalidation) notify(cacheKey);
        return entry
          ? { status: 'ready', src: entry.src, isSvg: entry.isSvg }
          : { status: 'error', src: '', isSvg: false };
      } catch {
        if (isRevalidation) return null;
        if (version.value !== expectedVersion) {
          return { status: 'error', src: '', isSvg: false };
        }
        if (!isOnline()) {
          return { status: 'error', src: '', isSvg: false };
        }
        const timestamp = now();
        const retryAt = timestamp + (permanentFailure ? errorTtlMs : transientErrorTtlMs);
        setMemoryError(cacheKey, retryAt);
        if (persistentStore) {
          const target = parseFaviconTarget(url);
          await persistentStore.put({
            key: cacheKey,
            provider: normalizeFaviconProvider(provider),
            hostname: target?.cacheHost || '',
            blob: null,
            mimeType: '',
            isSvg: false,
            status: 'error',
            fetchedAt: timestamp,
            lastUsedAt: timestamp,
            retryAt,
          });
        }
        return { status: 'error', src: '', isSvg: false };
      } finally {
        if (timer) clearTimeout(timer);
      }
    });
  };

  const scheduleRevalidate = (url, provider, cacheKey) => {
    if (!checkCrossOriginFetch(provider) || revalidating.has(cacheKey) || inFlight.has(cacheKey)) return;
    revalidating.add(cacheKey);
    const expectedVersion = version.value;
    void fetchAndStore(url, provider, cacheKey, expectedVersion, true).finally(() => {
      revalidating.delete(cacheKey);
    });
  };

  const adoptPersistentRecord = (record, url, provider, cacheKey, { deferRevalidate = false } = {}) => {
    if (!record) return null;
    const current = now();
    if (record.status === 'ready' && record.blob && current < Number(record.fetchedAt || 0) + staleTtlMs) {
      const entry = setMemoryReady(cacheKey, {
        blob: record.blob,
        isSvg: Boolean(record.isSvg),
        fetchedAt: Number(record.fetchedAt || current),
      });
      if (!entry) return null;
      const stale = current >= entry.freshAt;
      if (stale && !deferRevalidate) {
        scheduleRevalidate(url, provider, cacheKey);
      }
      return { status: 'ready', src: entry.src, isSvg: entry.isSvg, stale };
    }
    if (record.status === 'error' && current < Number(record.retryAt || 0)) {
      setMemoryError(cacheKey, Number(record.retryAt));
      return { status: 'error', src: '', isSvg: false, stale: false };
    }
    return null;
  };

  const getSnapshot = (url, provider = activeFaviconProvider.value) => {
    const cacheKey = getCacheKey(url, provider);
    if (!cacheKey) return { status: 'empty', src: '', isSvg: false, direct: false };

    const current = now();
    const cached = memory.get(cacheKey);
    if (cached) {
      if (cached.status === 'ready' && current < cached.staleAt) {
        if (current >= cached.freshAt) scheduleRevalidate(url, provider, cacheKey);
        return { status: 'ready', src: cached.src, isSvg: cached.isSvg, direct: Boolean(cached.direct) };
      }
      if (cached.status === 'error' && current < cached.retryAt) {
        return { status: 'error', src: '', isSvg: false, direct: false };
      }
    }

    if (!checkCrossOriginFetch(provider)) {
      const providerUrl = buildFaviconProviderUrl(url, provider);
      if (!providerUrl) return { status: 'empty', src: '', isSvg: false, direct: false };
      const src =
        directRefreshNonce > 0
          ? `${providerUrl}${providerUrl.includes('?') ? '&' : '?'}_r=${directRefreshNonce}`
          : providerUrl;
      return { status: 'ready', src, isSvg: false, direct: true };
    }

    return null;
  };

  const resolve = async (url, provider = activeFaviconProvider.value) => {
    const snapshot = getSnapshot(url, provider);
    if (snapshot) return snapshot;

    const cacheKey = getCacheKey(url, provider);
    if (!cacheKey) return { status: 'empty', src: '', isSvg: false };

    if (inFlight.has(cacheKey)) return inFlight.get(cacheKey);

    const expectedVersion = version.value;
    const promise = (async () => {
      if (persistentStore) {
        const record = await persistentStore.get(cacheKey);
        if (version.value !== expectedVersion) return { status: 'error', src: '', isSvg: false };
        const adopted = adoptPersistentRecord(record, url, provider, cacheKey, { deferRevalidate: true });
        if (adopted) {
          if (inFlight.get(cacheKey) === promise) inFlight.delete(cacheKey);
          void persistentStore.touch(cacheKey, now());
          if (adopted.stale) scheduleRevalidate(url, provider, cacheKey);
          return { status: adopted.status, src: adopted.src, isSvg: adopted.isSvg };
        }
      }
      return fetchAndStore(url, provider, cacheKey, expectedVersion, false);
    })().finally(() => {
      if (inFlight.get(cacheKey) === promise) inFlight.delete(cacheKey);
    });

    inFlight.set(cacheKey, promise);
    return promise;
  };

  const warm = async (urls = [], provider = activeFaviconProvider.value) => {
    const resolvedProvider = normalizeFaviconProvider(provider);
    if (
      resolvedProvider === FAVICON_PROVIDERS.DEFAULT ||
      !checkCrossOriginFetch(resolvedProvider) ||
      !persistentStore
    ) {
      return;
    }
    const seen = new Map();
    for (const url of urls || []) {
      const key = getCacheKey(url, resolvedProvider);
      if (key && !seen.has(key) && !memory.has(key)) seen.set(key, url);
    }
    if (!seen.size) return;

    const keys = [...seen.keys()];
    const records = await persistentStore.getMany(keys);
    if (!Array.isArray(records)) return;
    records.forEach((record, index) => {
      const key = keys[index];
      const url = seen.get(key);
      if (adoptPersistentRecord(record, url, resolvedProvider, key)) {
        notify(key);
      }
    });
  };

  const markError = (url, provider = activeFaviconProvider.value) => {
    const cacheKey = getCacheKey(url, provider);
    if (!cacheKey) return;
    setMemoryError(cacheKey, now() + transientErrorTtlMs);
  };

  const subscribe = (cacheKey, listener) => {
    if (!cacheKey) return () => {};
    let set = subscribers.get(cacheKey);
    if (!set) {
      set = new Set();
      subscribers.set(cacheKey, set);
    }
    set.add(listener);
    return () => {
      set.delete(listener);
      if (!set.size) subscribers.delete(cacheKey);
    };
  };

  const clear = async () => {
    directRefreshNonce += 1;
    version.value += 1;
    inFlight.clear();
    revalidating.clear();
    for (const entry of memory.values()) {
      if (entry?.src) scheduleRevoke(entry.src);
    }
    memory.clear();
    if (persistentStore) await persistentStore.clear();
  };

  return {
    version,
    getCacheKey,
    getSnapshot,
    resolve,
    warm,
    markError,
    subscribe,
    clear,
  };
};

export const activeFaviconProvider = ref(DEFAULT_FAVICON_PROVIDER);

export const setFaviconProvider = (provider) => {
  activeFaviconProvider.value = normalizeFaviconProvider(provider);
};

export const getFaviconUrl = (url = '', provider = activeFaviconProvider.value) =>
  buildFaviconProviderUrl(url, provider);

export const faviconCache = createFaviconCache();

export const warmFaviconCache = (urls = [], provider = activeFaviconProvider.value) =>
  faviconCache.warm(urls, provider);

export const clearFaviconCache = () => faviconCache.clear();

const visibilityCallbacks = new WeakMap();
let sharedVisibilityObserver = null;

const observeElementVisibility = (element, onVisible) => {
  if (!sharedVisibilityObserver && typeof IntersectionObserver === 'function') {
    sharedVisibilityObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const callback = visibilityCallbacks.get(entry.target);
          visibilityCallbacks.delete(entry.target);
          sharedVisibilityObserver.unobserve(entry.target);
          callback?.();
        }
      },
      { rootMargin: '240px' }
    );
  }
  if (!sharedVisibilityObserver) return () => {};
  visibilityCallbacks.set(element, onVisible);
  sharedVisibilityObserver.observe(element);
  return () => {
    visibilityCallbacks.delete(element);
    sharedVisibilityObserver?.unobserve(element);
  };
};

export const useFavicon = (urlSource, options = {}) => {
  const src = ref('');
  const status = ref('empty');
  const isSvg = ref(false);
  const direct = ref(false);
  const inView = ref(Boolean(options.eager));
  let unobserve = null;
  let unsubscribe = null;
  let generation = 0;

  const applyResult = (result) => {
    status.value = result?.status || 'empty';
    src.value = result?.src || '';
    isSvg.value = Boolean(result?.isSvg);
    direct.value = Boolean(result?.direct);
  };

  const sync = () => {
    const currentGeneration = ++generation;
    unsubscribe?.();
    unsubscribe = null;

    const url = typeof urlSource === 'function' ? urlSource() : urlSource?.value;
    const provider = activeFaviconProvider.value;
    const cacheKey = faviconCache.getCacheKey(url, provider);

    if (!cacheKey) {
      applyResult({ status: 'empty', src: '', isSvg: false, direct: false });
      return;
    }

    unsubscribe = faviconCache.subscribe(cacheKey, () => {
      const updated = faviconCache.getSnapshot(url, provider);
      if (updated && currentGeneration === generation) applyResult(updated);
    });

    const snapshot = faviconCache.getSnapshot(url, provider);
    if (snapshot) {
      applyResult(snapshot);
      return;
    }

    status.value = 'loading';
    src.value = '';
    isSvg.value = false;
    direct.value = false;

    if (!inView.value && !options.eager) return;

    void faviconCache.resolve(url, provider).then((result) => {
      if (currentGeneration !== generation) return;
      applyResult(result);
    });
  };

  watch(
    [
      () => (typeof urlSource === 'function' ? urlSource() : urlSource?.value),
      activeFaviconProvider,
      faviconCache.version,
    ],
    sync,
    { immediate: true }
  );

  watch(inView, (visible) => {
    if (visible && status.value === 'loading') sync();
  });

  onMounted(() => {
    if (options.eager || typeof IntersectionObserver !== 'function') {
      inView.value = true;
      return;
    }
    const element = options.elementRef?.value;
    if (!element) {
      inView.value = true;
      return;
    }
    unobserve = observeElementVisibility(element, () => {
      inView.value = true;
    });
  });

  onUnmounted(() => {
    generation += 1;
    unsubscribe?.();
    unobserve?.();
    unobserve = null;
  });

  return {
    src,
    status,
    isSvg,
    direct,
    markError: () => {
      const url = typeof urlSource === 'function' ? urlSource() : urlSource?.value;
      faviconCache.markError(url, activeFaviconProvider.value);
      status.value = 'error';
      src.value = '';
    },
  };
};
