import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  originPatternForUrl,
  hasOriginPermission,
  requestOriginPermission,
  hasOriginsPermission,
} from '../src/newtab/shared/permissions.js';

test('origin patterns accept HTTP hosts and remove ports', () => {
  for (const [url, expected] of [
    ['https://example.org:8443/a', 'https://example.org/*'],
    ['http://127.0.0.1:80/a', 'http://127.0.0.1/*'],
    ['http://[::1]:8080/a', 'http://[::1]/*'],
    ['https://example.org/{{apiKey}}/translate', 'https://example.org/*'],
    ['ftp://example.org', ''],
    ['invalid', ''],
    ['', ''],
  ])
    assert.equal(originPatternForUrl(url), expected);
});

test('permission APIs support promises, callbacks, and failures', async () => {
  assert.equal(
    await hasOriginPermission('https://example.org', {
      contains: async ({ origins }) => origins[0] === 'https://example.org/*',
    }),
    true
  );
  assert.equal(
    await requestOriginPermission('https://example.org', { request: (_, callback) => callback(true) }),
    true
  );
  assert.equal(
    await hasOriginsPermission(['https://example.org/*'], { contains: (_, callback) => callback(true) }),
    true
  );
  assert.equal(
    await hasOriginsPermission(['https://example.org/*'], {
      contains: async () => {
        throw new Error('denied');
      },
    }),
    false
  );
  assert.equal(
    await requestOriginPermission('https://example.org', {
      request: () => {
        throw new Error('denied');
      },
    }),
    false
  );
  globalThis.chrome = { runtime: { lastError: { message: 'denied' } } };
  try {
    assert.equal(
      await hasOriginPermission('https://example.org', { contains: (_, callback) => callback(true) }),
      false
    );
  } finally {
    delete globalThis.chrome;
  }
});
