import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FAVICON_PROVIDER,
  FAVICON_PROVIDERS,
  buildFaviconProviderUrl,
  createFaviconCache,
  inspectIconPayload,
  normalizeFaviconProvider,
  parseFaviconTarget,
} from '../src/newtab/shared/favicon.js';

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const SVG_BYTES = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"></svg>');
const HTML_BYTES = new TextEncoder().encode('<!doctype html><html><body>blocked</body></html>');

const makeMemoryStore = () => {
  const map = new Map();
  let pruneCalls = 0;
  return {
    map,
    get pruneCalls() {
      return pruneCalls;
    },
    async get(key) {
      return map.get(key) || null;
    },
    async getMany(keys) {
      return keys.map((key) => map.get(key) || null);
    },
    async put(record) {
      map.set(record.key, record);
    },
    async touch(key, lastUsedAt) {
      const existing = map.get(key);
      if (existing) map.set(key, { ...existing, lastUsedAt });
    },
    async prune(maxEntries) {
      pruneCalls += 1;
      if (map.size <= maxEntries) return;
      const ordered = [...map.values()].sort((a, b) => a.lastUsedAt - b.lastUsedAt);
      for (const entry of ordered.slice(0, map.size - maxEntries)) {
        map.delete(entry.key);
      }
    },
    async clear() {
      map.clear();
    },
  };
};

const makeResponse = (bytes, contentType, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: {
    get: (name) => (String(name).toLowerCase() === 'content-type' ? contentType : null),
  },
  async blob() {
    return new Blob([bytes], { type: contentType });
  },
});

test('provider normalization and URL construction handle default, public, and private/invalid URLs', () => {
  assert.equal(DEFAULT_FAVICON_PROVIDER, FAVICON_PROVIDERS.DEFAULT);
  assert.equal(normalizeFaviconProvider(undefined), 'default');
  assert.equal(normalizeFaviconProvider('unknown'), 'default');
  assert.equal(normalizeFaviconProvider('default'), 'default');
  assert.equal(normalizeFaviconProvider('favicon-im'), 'favicon-im');
  assert.equal(normalizeFaviconProvider('google'), 'google');

  assert.equal(buildFaviconProviderUrl('https://vuejs.org/guide/essentials'), '');
  assert.equal(buildFaviconProviderUrl('https://vuejs.org/guide/essentials', 'default'), '');
  assert.equal(
    buildFaviconProviderUrl('https://vuejs.org/guide/essentials', 'favicon-im'),
    'https://favicon.im/vuejs.org?larger=true&throw-error-on-404=true'
  );
  assert.equal(
    buildFaviconProviderUrl('https://vuejs.org/guide/essentials', 'google'),
    'https://www.google.com/s2/favicons?sz=128&domain_url=https%3A%2F%2Fvuejs.org'
  );

  const rfc1918 = (parts) => `http://${parts.join('.')}/`;
  for (const localUrl of [
    '',
    'not-a-url',
    'javascript:alert(1)',
    'chrome://extensions',
    'http://localhost:3000/app',
    'http://127.0.0.1:8080/',
    rfc1918([192, 168, 1, 1]),
    rfc1918([10, 0, 0, 5]),
    rfc1918([172, 16, 0, 1]),
    'http://nas.local/',
    'http://intranet/docs',
  ]) {
    assert.equal(parseFaviconTarget(localUrl), null, localUrl);
    assert.equal(buildFaviconProviderUrl(localUrl, 'favicon-im'), '', localUrl);
  }
});

test('default icon mode performs zero fetches and zero persistent reads', async () => {
  let fetches = 0;
  let reads = 0;
  const cache = createFaviconCache({
    canCrossOriginFetch: () => true,
    store: {
      async get() {
        reads += 1;
        return null;
      },
      async getMany() {
        reads += 1;
        return [];
      },
      async put() {},
      async touch() {},
      async prune() {},
      async clear() {},
    },
    fetchImpl: async () => {
      fetches += 1;
      return makeResponse(PNG_BYTES, 'image/png');
    },
  });

  assert.equal(cache.getCacheKey('https://vuejs.org/', 'default'), '');
  assert.deepEqual(cache.getSnapshot('https://vuejs.org/', 'default'), {
    status: 'empty',
    src: '',
    isSvg: false,
    direct: false,
  });
  assert.deepEqual(await cache.resolve('https://vuejs.org/', 'default'), {
    status: 'empty',
    src: '',
    isSvg: false,
    direct: false,
  });
  await cache.warm(['https://vuejs.org/'], 'default');
  assert.equal(fetches, 0);
  assert.equal(reads, 0);
});

test('payload inspection validates image formats, sniffs SVGs, and rejects HTML error bodies', () => {
  assert.deepEqual(inspectIconPayload('image/png; charset=utf-8', PNG_BYTES), {
    valid: true,
    mimeType: 'image/png',
    isSvg: false,
  });
  assert.deepEqual(inspectIconPayload('image/svg+xml', SVG_BYTES), {
    valid: true,
    mimeType: 'image/svg+xml',
    isSvg: true,
  });
  assert.deepEqual(inspectIconPayload('application/octet-stream', SVG_BYTES), {
    valid: true,
    mimeType: 'image/svg+xml',
    isSvg: true,
  });
  assert.equal(inspectIconPayload('text/html', HTML_BYTES).valid, false);
  assert.equal(inspectIconPayload('application/octet-stream', HTML_BYTES).valid, false);
});

test('favicon cache deduplicates requests, respects concurrency limit, and warms from persistent store', async () => {
  let clock = 1000;
  let seq = 0;
  let active = 0;
  let maxActive = 0;
  let fetchCount = 0;
  const store = makeMemoryStore();

  const cache = createFaviconCache({
    store,
    canCrossOriginFetch: () => true,
    now: () => clock,
    createObjectURL: (blob) => `blob:test-${++seq}-${blob.type}`,
    revokeObjectURL: () => {},
    maxConcurrent: 3,
    fetchImpl: async (url) => {
      fetchCount += 1;
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 10));
      active -= 1;
      if (url.includes('vuejs.org')) return makeResponse(SVG_BYTES, 'image/svg+xml');
      return makeResponse(PNG_BYTES, 'image/png');
    },
  });

  // Concurrent requests for the same domain coalesce into a single fetch.
  const [a, b, c] = await Promise.all([
    cache.resolve('https://vuejs.org/guide', 'favicon-im'),
    cache.resolve('https://vuejs.org/api', 'favicon-im'),
    cache.resolve('https://vuejs.org/', 'favicon-im'),
  ]);
  assert.equal(fetchCount, 1);
  assert.equal(a.status, 'ready');
  assert.equal(a.isSvg, true);
  assert.equal(a.src, b.src);
  assert.equal(b.src, c.src);
  assert.equal(cache.getSnapshot('https://vuejs.org/other', 'favicon-im')?.src, a.src);

  // Provider isolation keeps Google and favicon.im entries independent.
  const googleResult = await cache.resolve('https://vuejs.org/', 'google');
  assert.equal(fetchCount, 2);
  assert.notEqual(googleResult.src, a.src);

  // Batch of distinct hosts respects maxConcurrent = 3.
  await Promise.all(
    Array.from({ length: 8 }, (_, index) => cache.resolve(`https://site-${index}.example.org/`, 'favicon-im'))
  );
  assert.equal(maxActive <= 3, true);

  // New tab cache instance warms synchronously from the same persistent store with 0 network fetches.
  let warmFetches = 0;
  const warmCache = createFaviconCache({
    store,
    canCrossOriginFetch: () => true,
    now: () => clock + 5000,
    createObjectURL: (blob) => `blob:warm-${++seq}-${blob.type}`,
    revokeObjectURL: () => {},
    fetchImpl: async () => {
      warmFetches += 1;
      return makeResponse(PNG_BYTES, 'image/png');
    },
  });
  await warmCache.warm(['https://vuejs.org/', 'https://site-0.example.org/'], 'favicon-im');
  const snap = warmCache.getSnapshot('https://vuejs.org/', 'favicon-im');
  assert.equal(snap?.status, 'ready');
  assert.equal(snap?.isSvg, true);
  assert.equal(warmFetches, 0);
});

test('stale-while-revalidate serves cached icon immediately and refreshes in background', async () => {
  let clock = 10_000;
  let seq = 0;
  let fetches = 0;
  const store = makeMemoryStore();
  await store.put({
    key: 'favicon-im:vuejs.org',
    provider: 'favicon-im',
    hostname: 'vuejs.org',
    blob: new Blob([PNG_BYTES], { type: 'image/png' }),
    mimeType: 'image/png',
    isSvg: false,
    status: 'ready',
    fetchedAt: 10_000,
    lastUsedAt: 10_000,
    retryAt: 0,
  });

  const cache = createFaviconCache({
    store,
    canCrossOriginFetch: () => true,
    now: () => clock,
    freshTtlMs: 1000,
    staleTtlMs: 10_000,
    createObjectURL: (blob) => `blob:swr-${++seq}-${blob.type}`,
    revokeObjectURL: () => {},
    fetchImpl: async () => {
      fetches += 1;
      return makeResponse(SVG_BYTES, 'image/svg+xml');
    },
  });

  // Advance past freshTtlMs (1000) but inside staleTtlMs (10000).
  clock = 15_000;
  let notified = 0;
  const unsub = cache.subscribe('favicon-im:vuejs.org', () => {
    notified += 1;
  });

  const first = await cache.resolve('https://vuejs.org/', 'favicon-im');
  assert.equal(first.status, 'ready');
  assert.equal(first.isSvg, false);

  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(fetches, 1);
  assert.equal(notified, 1);

  const refreshed = cache.getSnapshot('https://vuejs.org/', 'favicon-im');
  assert.equal(refreshed?.isSvg, true);
  assert.notEqual(refreshed?.src, first.src);
  unsub();
});

test('negative caching respects 404 TTL, timeout abort, offline skip, and clear()', async () => {
  let clock = 100_000;
  let online = true;
  let seq = 0;
  let calls = 0;
  const store = makeMemoryStore();

  const cache = createFaviconCache({
    store,
    canCrossOriginFetch: () => true,
    now: () => clock,
    isOnline: () => online,
    errorTtlMs: 60_000,
    transientErrorTtlMs: 10_000,
    fetchTimeoutMs: 25,
    createObjectURL: (blob) => `blob:neg-${++seq}-${blob.type}`,
    revokeObjectURL: () => {},
    fetchImpl: async (url, init) => {
      calls += 1;
      if (url.includes('missing.example')) return makeResponse(new Uint8Array(), 'text/plain', 404);
      if (url.includes('html.example')) return makeResponse(HTML_BYTES, 'text/html', 200);
      if (url.includes('slow.example')) {
        return new Promise((resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
        });
      }
      return makeResponse(PNG_BYTES, 'image/png', 200);
    },
  });

  // Offline transient failure is not negative-cached.
  online = false;
  await cache.resolve('https://missing.example/', 'favicon-im');
  online = true;
  assert.equal(cache.getSnapshot('https://missing.example/', 'favicon-im'), null);

  // 404 is negative-cached for errorTtlMs.
  const miss = await cache.resolve('https://missing.example/', 'favicon-im');
  assert.equal(miss.status, 'error');
  const callsAfter404 = calls;
  await cache.resolve('https://missing.example/', 'favicon-im');
  assert.equal(calls, callsAfter404);

  // HTML payload disguised as 200 is rejected and negative-cached.
  const htmlRes = await cache.resolve('https://html.example/', 'favicon-im');
  assert.equal(htmlRes.status, 'error');

  // Slow hanging host aborts on fetchTimeoutMs.
  const slowRes = await cache.resolve('https://slow.example/', 'favicon-im');
  assert.equal(slowRes.status, 'error');

  // Advancing past errorTtlMs allows retrying, and clear() wipes everything.
  clock += 65_000;
  assert.equal(cache.getSnapshot('https://missing.example/', 'favicon-im'), null);
  await cache.resolve('https://ok.example/', 'favicon-im');
  assert.ok(store.map.size > 0);
  await cache.clear();
  assert.equal(store.map.size, 0);
  assert.equal(cache.getSnapshot('https://ok.example/', 'favicon-im'), null);
});

test('non-extension mode falls back to direct provider URL and caches direct image errors', () => {
  let clock = 1000;
  const cache = createFaviconCache({
    canCrossOriginFetch: () => false,
    now: () => clock,
    transientErrorTtlMs: 5000,
  });

  const snap = cache.getSnapshot('https://vuejs.org/', 'favicon-im');
  assert.equal(snap?.status, 'ready');
  assert.equal(snap?.direct, true);
  assert.equal(snap?.src, 'https://favicon.im/vuejs.org?larger=true&throw-error-on-404=true');

  cache.markError('https://vuejs.org/', 'favicon-im');
  assert.equal(cache.getSnapshot('https://vuejs.org/', 'favicon-im')?.status, 'error');

  // Switching provider works immediately even when the other provider errored.
  const googleSnap = cache.getSnapshot('https://vuejs.org/', 'google');
  assert.equal(googleSnap?.status, 'ready');
  assert.equal(googleSnap?.src, 'https://www.google.com/s2/favicons?sz=128&domain_url=https%3A%2F%2Fvuejs.org');

  clock += 6000;
  assert.equal(cache.getSnapshot('https://vuejs.org/', 'favicon-im')?.status, 'ready');
});

test('clearing direct icon cache adds a cache-busting query', async () => {
  const cache = createFaviconCache({ canCrossOriginFetch: () => false });
  assert.equal(cache.getSnapshot('https://vuejs.org/', 'google').src.includes('&_r=1'), false);
  await cache.clear();
  assert.equal(cache.getSnapshot('https://vuejs.org/', 'google').src.includes('&_r=1'), true);
});
