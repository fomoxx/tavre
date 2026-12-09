import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLiveTabIndex,
  buildWorkspaceFromTabs,
  findDuplicateTabs,
  normalizeStrictTabUrl,
  selectSweepableTabs,
  selectUnopenWorkspaceItems,
} from '../src/newtab/tabs/liveTabs.js';
import { normalizeWorkspaces } from '../src/newtab/workspace/workspace.js';
import { createBookmarkIndex, resolveBookmarkReference } from '../src/newtab/bookmarks/bookmarks.js';
import { content, sameContent, sharedData } from '../src/newtab/sync/protocol.js';

test('normalizeStrictTabUrl enforces strict path, query, subdomain, and SPA hash boundaries', () => {
  // Trailing slash and case-insensitive host normalize identically
  assert.equal(normalizeStrictTabUrl('https://GitHub.com/'), 'https://github.com/');
  assert.equal(normalizeStrictTabUrl('https://github.com'), 'https://github.com/');
  assert.equal(normalizeStrictTabUrl('https://vuejs.org/guide/'), 'https://vuejs.org/guide');

  // Root vs subpath must NEVER collide
  assert.notEqual(
    normalizeStrictTabUrl('https://github.com/'),
    normalizeStrictTabUrl('https://github.com/fomoxx/tavre')
  );
  assert.notEqual(
    normalizeStrictTabUrl('https://github.com/fomoxx/tavre'),
    normalizeStrictTabUrl('https://github.com/fomoxx/tavre/issues/12')
  );

  // Path casing stays case-sensitive
  assert.notEqual(
    normalizeStrictTabUrl('https://github.com/Fomoxx/Repo'),
    normalizeStrictTabUrl('https://github.com/fomoxx/repo')
  );

  // Query parameters remain strict while empty trailing '?' is ignored
  assert.equal(normalizeStrictTabUrl('https://example.com/search?'), 'https://example.com/search');
  assert.notEqual(
    normalizeStrictTabUrl('https://example.com/search?q=vue'),
    normalizeStrictTabUrl('https://example.com/search?q=react')
  );
  assert.notEqual(
    normalizeStrictTabUrl('https://example.com/search?q=vue'),
    normalizeStrictTabUrl('https://example.com/search')
  );

  // Document anchor hashes are ignored while SPA hash routes remain distinct
  assert.equal(normalizeStrictTabUrl('https://vuejs.org/guide/#intro'), 'https://vuejs.org/guide');
  assert.equal(
    normalizeStrictTabUrl('https://app.example.com/#/dashboard/'),
    normalizeStrictTabUrl('https://app.example.com/#/dashboard')
  );
  assert.notEqual(
    normalizeStrictTabUrl('https://app.example.com/#/dashboard'),
    normalizeStrictTabUrl('https://app.example.com/#/settings')
  );
  assert.notEqual(
    normalizeStrictTabUrl('https://app.example.com/#!/items?a=1'),
    normalizeStrictTabUrl('https://app.example.com/#!/items?a=2')
  );

  // Public default http upgrades to https; local/IP/explicit ports preserve protocol
  assert.equal(normalizeStrictTabUrl('http://vuejs.org:80/'), 'https://vuejs.org/');
  assert.equal(normalizeStrictTabUrl('https://vuejs.org:443/'), 'https://vuejs.org/');
  assert.notEqual(normalizeStrictTabUrl('http://localhost:3000/'), normalizeStrictTabUrl('https://localhost:3000/'));
  assert.notEqual(normalizeStrictTabUrl('http://127.0.0.1/app'), normalizeStrictTabUrl('https://127.0.0.1/app'));
  assert.notEqual(
    normalizeStrictTabUrl('https://example.com:8080/'),
    normalizeStrictTabUrl('https://example.com:8081/')
  );

  // Subdomain and www prefix are never collapsed
  assert.notEqual(normalizeStrictTabUrl('https://www.example.com/'), normalizeStrictTabUrl('https://example.com/'));

  // Non-HTTP(S) schemes return empty string
  for (const raw of [
    'chrome://extensions',
    'chrome-extension://abc/newtab.html',
    'about:blank',
    'file:///a.html',
    '',
  ]) {
    assert.equal(normalizeStrictTabUrl(raw), '');
  }
});

test('buildLiveTabIndex respects strict URL boundaries and deterministic tab priority', () => {
  const tabs = [
    { id: 1, windowId: 1, index: 0, active: false, url: 'https://github.com/fomoxx/tavre/issues/1' },
    { id: 2, windowId: 2, index: 0, active: true, url: 'https://vuejs.org/' },
    { id: 3, windowId: 1, index: 1, active: false, pinned: true, url: 'https://vuejs.org/#api' },
    { id: 9, windowId: 1, index: 2, active: true, url: 'https://example.com/' },
  ];

  const index = buildLiveTabIndex(tabs, { currentWindowId: 1, currentTabId: 9 });
  assert.equal(index.hasLiveTab('https://github.com/'), false);
  assert.equal(index.hasLiveTab('https://github.com/fomoxx/tavre/issues/1'), true);
  assert.equal(index.hasLiveTab('https://example.com/'), false, 'current tab must be excluded');
  assert.equal(index.findLiveTab('https://vuejs.org')?.id, 3, 'pinned tab takes precedence as match');
});

test('findDuplicateTabs keeps preferred survivor and never closes pinned tabs', () => {
  const tabs = [
    { id: 1, windowId: 2, index: 0, active: false, pinned: false, url: 'https://vuejs.org/' },
    { id: 2, windowId: 1, index: 1, active: true, pinned: false, url: 'https://vuejs.org/#top' },
    { id: 3, windowId: 1, index: 2, active: false, pinned: true, url: 'https://docs.example.com/' },
    { id: 4, windowId: 1, index: 3, active: false, pinned: true, url: 'https://docs.example.com/#s' },
    { id: 5, windowId: 1, index: 4, active: false, pinned: false, url: 'https://github.com/a?tab=1' },
    { id: 6, windowId: 1, index: 5, active: false, pinned: false, url: 'https://github.com/a?tab=2' },
  ];

  const dup = findDuplicateTabs(tabs, { currentWindowId: 1, currentTabId: 99 });
  assert.deepEqual(dup.closableTabIds, [1], 'only non-pinned lower-priority duplicate is closable');
  assert.equal(dup.groups.find((g) => g.url === 'https://vuejs.org/')?.survivor?.id, 2);
});

test('selectSweepableTabs and selectUnopenWorkspaceItems respect current window, pinned tabs, and strict resume', () => {
  const tabs = [
    { id: 10, windowId: 1, index: 0, pinned: true, url: 'https://mail.example.com/' },
    { id: 11, windowId: 1, index: 1, pinned: false, url: 'https://vuejs.org/' },
    { id: 12, windowId: 1, index: 2, pinned: false, url: 'https://vuejs.org/#guide' },
    { id: 13, windowId: 1, index: 3, pinned: false, url: 'https://github.com/fomoxx/tavre' },
    { id: 14, windowId: 1, index: 4, pinned: false, url: 'chrome://settings/' },
    { id: 15, windowId: 2, index: 0, pinned: false, url: 'https://vite.dev/' },
    { id: 99, windowId: 1, index: 5, pinned: false, url: 'https://newtab.example.com/' },
  ];

  const swept = selectSweepableTabs(tabs, { currentWindowId: 1, currentTabId: 99 });
  assert.deepEqual(
    swept.uniqueTabs.map((t) => t.strictUrl),
    ['https://vuejs.org/', 'https://github.com/fomoxx/tavre']
  );
  assert.deepEqual(swept.allClosableTabIds, [11, 12, 13]);

  const workspaceItems = [
    { instanceId: 'w1', kind: 'widget', widgetType: 'timestamp' },
    { instanceId: 'a', cachedTitle: 'GitHub Root', cachedUrl: 'https://github.com/' },
    { instanceId: 'b', cachedTitle: 'Tavre Repo', cachedUrl: 'https://github.com/fomoxx/tavre' },
    { instanceId: 'c', cachedTitle: 'SPA Dash', cachedUrl: 'https://app.example.com/#/dash' },
  ];

  const resume = selectUnopenWorkspaceItems(workspaceItems, [
    { id: 13, url: 'https://github.com/fomoxx/tavre' },
    { id: 16, url: 'https://app.example.com/#/other' },
  ]);
  assert.equal(resume.alreadyOpenCount, 1);
  assert.deepEqual(
    resume.unopenItems.map((i) => i.instanceId),
    ['a', 'c'],
    'open subpath never skips root URL and distinct SPA hash routes do not collide'
  );
});

test('buildWorkspaceFromTabs creates WebDAV-compatible staging workspace without bookmarkId', () => {
  const result = buildWorkspaceFromTabs({
    tabs: [
      { id: 1, windowId: 1, index: 0, title: 'Vue', url: 'https://vuejs.org/' },
      { id: 2, windowId: 1, index: 1, title: 'Vite', url: 'https://vite.dev/' },
    ],
    existingWorkspaces: [{ id: 'daily', name: 'Daily', order: 0, isDefault: true, items: [] }],
    existingSettings: { activeWorkspaceId: 'daily' },
    nameOverride: 'Swept Tabs',
    now: 123456,
  });

  assert.equal(result.sweptCount, 2);
  assert.equal(result.workspace.isStaging, true);
  assert.equal(result.workspace.sweptAt, 123456);
  assert.equal(result.workspace.items[0].bookmarkId, '');
  assert.equal(result.workspace.items[0].cachedUrl, 'https://vuejs.org/');

  const normalized = normalizeWorkspaces(result.workspaces);
  const staging = normalized.find((w) => w.id === result.workspace.id);
  assert.equal(staging.isStaging, true);
  assert.equal(staging.sweptAt, 123456);

  const shared = sharedData({ workspaces: normalized });
  const sharedStaging = shared.workspaces.find((w) => w.id === staging.id);
  assert.equal(sharedStaging.isStaging, true);
  assert.equal(sharedStaging.sweptAt, 123456);
  const resynced = sharedData({ workspaces: normalizeWorkspaces(shared.workspaces) });
  const resyncedStaging = resynced.workspaces.find((w) => w.id === staging.id);
  assert.equal(sameContent(content(resyncedStaging), content(sharedStaging)), true);
});

test('createBookmarkIndex matches array resolveBookmarkReference across ID, duplicate URL, title, and missing cases', () => {
  const bookmarks = [
    { id: '1', title: 'Vue.js', url: 'https://vuejs.org/' },
    { id: '2', title: 'Vue Docs Alpha', url: 'https://docs.example.com/' },
    { id: '3', title: 'Vue Docs Beta', url: 'https://docs.example.com/' },
    { id: '4', title: 'Dup No Title A', url: 'https://dup.example.com/a' },
    { id: '5', title: 'Dup No Title A', url: 'https://dup.example.com/a' },
  ];
  const index = createBookmarkIndex(bookmarks);

  const probes = [
    { id: '1', url: 'https://vuejs.org/' },
    { bookmarkId: '999', cachedUrl: 'https://vuejs.org' },
    { bookmarkId: '999', cachedTitle: 'Vue Docs Beta', cachedUrl: 'https://docs.example.com/' },
    { bookmarkId: '999', cachedTitle: 'Dup No Title A', cachedUrl: 'https://dup.example.com/a' },
    { bookmarkId: '999', cachedUrl: 'https://missing.example.com/' },
    { bookmarkId: '2' },
  ];

  for (const probe of probes) {
    assert.deepEqual(resolveBookmarkReference(probe, index), resolveBookmarkReference(probe, bookmarks));
  }
});
