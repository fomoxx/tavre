import { test, expect, chromium } from '@playwright/test';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

test('production extension loads, manages settings tabs, and keeps bookmark edit/library/Dock working', async () => {
  const manifest = JSON.parse(await readFile('build/manifest.json', 'utf8'));
  expect(manifest.host_permissions).toBeUndefined();
  expect(manifest.optional_host_permissions).toEqual(['https://*/*', 'http://*/*']);
  expect(manifest.permissions).toContain('tabs');
  expect(manifest.default_locale).toBe('en');
  expect(manifest.name).toBe('__MSG_extName__');
  for (const locale of ['en', 'zh_CN', 'ja']) {
    const messages = JSON.parse(await readFile(`build/_locales/${locale}/messages.json`, 'utf8'));
    expect(messages.extName?.message).toMatch(/^Tavre/);
    expect(messages.extDescription?.message?.length).toBeGreaterThan(20);
  }
  const profile = await mkdtemp(join(tmpdir(), 'tavre-e2e-'));
  const extension = resolve('build');
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: true,
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
  });
  try {
    await context.route(/^https:\/\/(?:www\.google\.com\/s2\/|(?:[^/]+\.)?favicon\.im\/)/, (route) => route.abort());
    const worker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
    const origin = worker.url().split('/').slice(0, 3).join('/');
    await worker.evaluate(async () => {
      const bookmark = await chrome.bookmarks.create({ title: 'Vue fixture', url: 'https://vuejs.org/' });
      await chrome.storage.local.set({
        schemaVersion: 3,
        workspaceSettings: { activeWorkspaceId: 'w' },
        workspaces: [
          {
            id: 'w',
            name: 'Development',
            updatedAt: 1,
            items: [
              {
                instanceId: 'vue',
                bookmarkId: 'device-a-bookmark',
                cachedTitle: bookmark.title,
                cachedUrl: bookmark.url,
                x: 1,
                y: 1,
                size: 'icon',
              },
            ],
          },
        ],
      });
    });
    const page = await context.newPage(),
      errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(origin + '/newtab.html');
    await expect(page.locator('.canvas-item')).toHaveCount(1);
    await expect(page.locator('.canvas-item')).toContainText('Vue fixture');
    // A bookmark from another device resolves by URL without editing the layout revision.
    const storedWorkspace = await worker.evaluate(
      async () => (await chrome.storage.local.get('workspaces')).workspaces[0]
    );
    expect(storedWorkspace.updatedAt).toBe(1);
    expect(storedWorkspace.items[0].bookmarkId).toBe('device-a-bookmark');

    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const dialog = page.locator('.setting-dialog');
    await expect(dialog).toBeVisible();
    for (const tabName of ['General', 'Appearance', 'Widgets', 'Translate', 'WebDAV Sync', 'Backup', 'About']) {
      await dialog.getByRole('button', { name: tabName, exact: true }).click();
      expect(
        await dialog
          .locator('.tabs-content')
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth)
      ).toBe(true);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await dialog.getByRole('button', { name: 'WebDAV Sync', exact: true }).click();
    await expect(dialog.locator('.webdav-form-card .glass-input').first()).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)
    ).toBe(true);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    await page.locator('.search-input').fill('Vue fixture');
    await page.locator('[data-result-kind="bookmark"]').click({ button: 'right' });
    await page.getByText('Edit', { exact: true }).click();
    await page.locator('.modal-content input').first().fill('Vue edited');
    await page.getByRole('button', { name: 'Submit', exact: true }).click();
    await expect.poll(() => worker.evaluate(async () => (await chrome.bookmarks.search('Vue edited')).length)).toBe(1);
    await page.locator('.search-input').fill('Vue edited');
    await page.locator('[data-result-kind="bookmark"]').click({ button: 'right' });
    await page.getByText('Pin', { exact: true }).click();
    await expect(page.locator('.dock-item[draggable="true"]')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'View All', exact: true }).click();
    await expect(page.locator('.bookmark-drawer-layer')).toBeVisible();
    await expect(page.locator('.drawer-item').filter({ hasText: 'Vue edited' })).toHaveCount(1);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
    await rm(profile, { recursive: true, force: true });
  }
});

test('extension loads direct favicons, supports provider switching and cache refresh', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'tavre-favicon-cache-'));
  const extension = resolve('build');
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: true,
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
  });
  try {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#3b82f6"/></svg>';
    let faviconImHits = 0;
    let googleHits = 0;
    await context.route(/^https:\/\/(?:[^/]+\.)?favicon\.im\/vuejs\.org/, (route) => {
      faviconImHits += 1;
      return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg });
    });
    await context.route('https://www.google.com/s2/**', (route) => {
      googleHits += 1;
      return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg });
    });

    const worker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
    const origin = worker.url().split('/').slice(0, 3).join('/');
    await worker.evaluate(async () => {
      const bookmark = await chrome.bookmarks.create({ title: 'Vue fixture', url: 'https://vuejs.org/' });
      await chrome.storage.local.set({
        schemaVersion: 3,
        workspaceSettings: { activeWorkspaceId: 'w' },
        workspaces: [
          {
            id: 'w',
            name: 'Development',
            updatedAt: 1,
            items: [
              {
                instanceId: 'vue',
                bookmarkId: bookmark.id,
                cachedTitle: bookmark.title,
                cachedUrl: bookmark.url,
                x: 1,
                y: 1,
                size: 'icon',
              },
            ],
          },
        ],
        pinnedBookmarks: [{ id: bookmark.id, title: bookmark.title, url: bookmark.url }],
      });
    });

    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(origin + '/newtab.html');

    // Fresh install defaults to local letter monograms with zero external icon requests.
    await expect(page.locator('[data-item-id="vue"] .bookmark-icon.monogram')).toBeVisible();
    await expect(page.locator('.dock-item[draggable="true"] .bookmark-icon.monogram')).toBeVisible();
    expect(faviconImHits).toBe(0);
    expect(googleHits).toBe(0);

    // Switching to favicon.im loads direct provider URLs for Canvas and Dock.
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Refresh Icon Cache', exact: true })).toHaveCount(0);
    await page.getByRole('radio', { name: /favicon\.im/i }).click();

    const canvasImg = page.locator('[data-item-id="vue"] .bookmark-icon-image');
    const dockImg = page.locator('.dock-item[draggable="true"] .bookmark-icon-image');
    await expect(canvasImg).toHaveAttribute('src', /^https:\/\/favicon\.im\/vuejs\.org/);
    await expect(dockImg).toHaveAttribute('src', /^https:\/\/favicon\.im\/vuejs\.org/);
    expect(faviconImHits).toBe(1);
    expect(googleHits).toBe(0);

    // Reloading uses the persisted favicon.im provider directly.
    await page.reload();
    await expect(canvasImg).toHaveAttribute('src', /^https:\/\/favicon\.im\/vuejs\.org/);
    await expect(dockImg).toHaveAttribute('src', /^https:\/\/favicon\.im\/vuejs\.org/);
    expect(faviconImHits).toBe(2);

    // Switching provider loads from Google.
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('radio', { name: /Google Favicon/i }).click();
    await expect.poll(() => googleHits).toBe(1);
    await expect(canvasImg).toHaveAttribute('src', /^https:\/\/www\.google\.com\/s2\/favicons/);

    // Clearing the cache triggers a fresh fetch for the active provider.
    await page.getByRole('button', { name: 'Refresh Icon Cache', exact: true }).click();
    await expect.poll(() => googleHits).toBe(2);
    await expect(canvasImg).toHaveAttribute('src', /&_r=1/);

    // Switching back to Default Icons restores monograms without external fetches.
    await page.getByRole('radio', { name: /Default Icons/i }).click();
    await expect(page.locator('[data-item-id="vue"] .bookmark-icon.monogram')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Refresh Icon Cache', exact: true })).toHaveCount(0);
    expect(faviconImHits).toBe(2);
    expect(googleHits).toBe(2);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
    await rm(profile, { recursive: true, force: true });
  }
});

test('background automatically syncs two devices, preserves concurrent edits, and restores conflict history', async () => {
  test.setTimeout(60000);
  const { createServer } = await import('node:http');
  const { createDav, workspace } = await import('../sync-fixtures.js');
  const dav = createDav();
  dav.noEtag = true;
  dav.unsafe = true;
  const server = createServer(async (request, response) => {
    response.setHeader('Access-Control-Allow-Origin', '*');
    response.setHeader('Access-Control-Allow-Methods', 'GET, PUT, DELETE, MKCOL, PROPFIND, OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', '*');
    response.setHeader('Access-Control-Expose-Headers', 'ETag');
    if (request.method === 'OPTIONS') {
      response.writeHead(204);
      response.end();
      return;
    }
    let body = '';
    for await (const chunk of request) body += chunk;
    const result = await dav.request({
      url: `http://127.0.0.1:${server.address().port}${request.url}`,
      method: request.method,
      headers: { 'If-Match': request.headers['if-match'], 'If-None-Match': request.headers['if-none-match'] },
      body,
    });
    response.writeHead(result.status, {
      ...(result.etag ? { ETag: result.etag } : {}),
      'Content-Type': 'application/json',
    });
    response.end(result.text);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const host = `http://127.0.0.1:${server.address().port}/`;
  const profiles = [],
    contexts = [];
  const send = (page, type, action, args = {}) =>
    page.evaluate(
      ({ type, action, args }) =>
        new Promise((resolve, reject) => {
          chrome.runtime.sendMessage({ type, action, ...args }, (response) =>
            response?.error ? reject(new Error(response.error)) : resolve(response?.data)
          );
        }),
      { type, action, args }
    );
  try {
    const devices = [];
    for (const name of ['A', 'B']) {
      const profile = await mkdtemp(join(tmpdir(), `tavre-sync-${name}-`));
      profiles.push(profile);
      const extension = resolve('build');
      const context = await chromium.launchPersistentContext(profile, {
        channel: 'chromium',
        headless: true,
        args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
      });
      contexts.push(context);
      await context.route(/^https:\/\/(?:www\.google\.com\/s2\/|(?:[^/]+\.)?favicon\.im\/)/, (route) => route.abort());
      const worker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
      const origin = worker.url().split('/').slice(0, 3).join('/');
      if (name === 'A')
        await worker.evaluate(
          async (workspaces) => {
            await chrome.storage.local.set({
              schemaVersion: 3,
              workspaces,
              workspaceSettings: { activeWorkspaceId: 'w' },
            });
          },
          [
            workspace('w', { stamp: 'grove' }),
            workspace('deleted-daily', { order: 1, isDefault: false, updatedAt: 20, deletedAt: 20 }),
          ]
        );
      const page = await context.newPage();
      await page.goto(origin + '/newtab.html');
      await send(page, 'TAVRE_SYNC', 'saveConfig', { args: [{ host, autoSync: true }] });
      // No manual synchronize call: the background debounce must initiate the round trip.
      await expect
        .poll(() =>
          worker.evaluate(
            async () => (await chrome.storage.local.get('webdavSyncState')).webdavSyncState?.lastSyncResult
          )
        )
        .toBe('success');
      await expect
        .poll(() =>
          worker.evaluate(async () =>
            (await chrome.storage.local.get('workspaces')).workspaces.filter((w) => !w.deletedAt).map((w) => w.id)
          )
        )
        .toEqual(['w']);
      const settled = await worker.evaluate(
        async () => (await chrome.storage.local.get('webdavSyncState')).webdavSyncState
      );
      expect(settled.dirty).toBe(false);
      if (name === 'A') {
        // Observe beyond the two-second automatic debounce: a deleted Daily must
        // not keep creating another "pending -> syncing" cycle while idle.
        await delay(3500);
        const idle = await worker.evaluate(
          async () => (await chrome.storage.local.get('webdavSyncState')).webdavSyncState
        );
        expect(idle.lastSyncAt).toBe(settled.lastSyncAt);
        expect(idle.lastSyncResult).toBe('success');
        expect(idle.phase).toBeNull();
      }
      devices.push({ page, worker, origin, context });
    }
    const [a, b] = devices;
    await expect(b.page.locator('.workspace-dot.active [data-stamp]')).toHaveAttribute('data-stamp', 'grove');
    await a.page.locator('.sync-status-trigger').click();
    const statusPanel = a.page.locator('.sync-status-panel');
    await expect(statusPanel).toBeVisible();
    let releaseRead;
    const blockedRead = new Promise((resolve) => {
      releaseRead = resolve;
    });
    dav.hook = async ({ method, url }) => {
      if (method === 'PROPFIND' && url.endsWith('tavre-sync/')) await blockedRead;
    };
    const reading = send(a.page, 'TAVRE_SYNC', 'synchronize');
    try {
      await expect(statusPanel).toHaveAttribute('aria-busy', 'true');
      await expect(statusPanel.locator('[aria-current="step"]')).toContainText('Check cloud');
    } finally {
      dav.hook = null;
      releaseRead();
      await reading;
    }
    await a.context.setOffline(true);
    await a.page.setViewportSize({ width: 390, height: 844 });
    await expect(statusPanel.locator('strong')).toHaveText('Offline');
    await expect(statusPanel).toContainText('saved on this device');
    expect(await a.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await a.context.setOffline(false);
    await a.page.setViewportSize({ width: 1440, height: 900 });
    await a.page.keyboard.press('Escape');
    await expect(statusPanel).toHaveCount(0);
    // Two pages on A send changes from the same old snapshot; unrelated workspace edits survive.
    const secondPage = await a.context.newPage();
    await secondPage.goto(a.origin + '/newtab.html');
    const base = (await send(a.page, 'TAVRE_STORAGE', 'getMany', { keys: ['workspaces'] })).workspaces;
    await send(a.page, 'TAVRE_STORAGE', 'set', {
      key: 'workspaces',
      value: [...base, workspace('a-new', { name: 'Research', order: 1, isDefault: false })],
      options: { base },
    });
    await send(secondPage, 'TAVRE_STORAGE', 'set', {
      key: 'workspaces',
      value: [...base, workspace('a-other', { name: 'Reading', order: 2, isDefault: false })],
      options: { base },
    });
    await expect
      .poll(() =>
        a.worker.evaluate(
          async () => (await chrome.storage.local.get('workspaces')).workspaces.filter((w) => !w.deletedAt).length
        )
      )
      .toBe(3);
    await send(a.page, 'TAVRE_SYNC', 'synchronize');
    await send(b.page, 'TAVRE_SYNC', 'synchronize');
    for (const device of devices)
      await send(device.page, 'TAVRE_SYNC', 'saveConfig', { args: [{ host, autoSync: false }] });
    for (const [index, device] of devices.entries()) {
      const list = (await send(device.page, 'TAVRE_STORAGE', 'getMany', { keys: ['workspaces'] })).workspaces;
      await send(device.page, 'TAVRE_STORAGE', 'set', {
        key: 'workspaces',
        value: list.map((w) =>
          w.id === 'w'
            ? {
                ...w,
                name: index ? 'B layout' : 'A layout',
                updatedAt: index + 2,
                items: w.items.map((item) => ({ ...item, x: index ? 7 : 3 })),
              }
            : w
        ),
        options: { base: list },
      });
    }
    await send(a.page, 'TAVRE_SYNC', 'synchronize');
    await send(b.page, 'TAVRE_SYNC', 'synchronize');
    await send(a.page, 'TAVRE_SYNC', 'synchronize');
    const aStatus = await send(a.page, 'TAVRE_SYNC', 'getStatus');
    expect(aStatus.state.conflicts.map((c) => ({ key: c.key, name: c.value?.name }))).toHaveLength(1);
    await a.page.getByRole('button', { name: 'Settings', exact: true }).click();
    await a.page.getByRole('button', { name: 'WebDAV Sync', exact: true }).click();
    await expect(a.page.locator('.sync-history')).toBeVisible();
    await send(a.page, 'TAVRE_STORAGE', 'set', { key: 'theme', value: 'dark' });
    await expect(a.page.locator('html')).toHaveClass(/dark/);
    await a.page.getByRole('button', { name: 'Restore', exact: true }).click();
    await send(a.page, 'TAVRE_SYNC', 'synchronize');
    await send(b.page, 'TAVRE_SYNC', 'synchronize');
    const after = await send(b.page, 'TAVRE_STORAGE', 'getMany', { keys: ['workspaces'] });
    expect(after.workspaces.find((w) => w.id === 'w').name).toBe(aStatus.state.conflicts[0].value.name);
    // Split these changes between two devices while auto sync is paused. Both
    // open tabs should apply the other device's switches without a reload.
    const openAppearance = async (page) => {
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      await page.locator('.setting-dialog').getByRole('button', { name: 'Appearance' }).click();
    };
    await a.page.keyboard.press('Escape');
    await a.page.getByRole('button', { name: 'Explore Earth', exact: true }).click();
    await a.page.getByRole('button', { name: 'Find a city' }).click();
    await a.page.getByRole('textbox', { name: 'Find a city' }).fill('Tokyo');
    await a.page.getByRole('textbox', { name: 'Find a city' }).press('Enter');
    await a.page.getByRole('button', { name: 'Set as starting city' }).click();
    await expect(a.page.getByRole('button', { name: 'Starting city', exact: true })).toBeVisible();
    await a.page.keyboard.press('Escape');
    await expect(a.page.locator('.atlas')).toHaveCount(0);
    await openAppearance(a.page);
    await a.page.locator('[data-wallpaper-preset="default"]').click();
    await a.page.locator('[data-wallpaper-preset="orbit"]').click();
    await a.page.locator('.wallpaper-adjustments input').last().fill('20');
    await a.page.keyboard.press('Escape');
    for (const [device, fields, initiallyOn] of [
      [a, ['Tavre logo', 'Hide bottom Dock'], false],
      [b, ['Explore Earth and wallpaper', 'Action bar'], true],
    ]) {
      await openAppearance(device.page);
      for (const name of fields) {
        const toggle = device.page.getByRole('switch', { name });
        await expect(toggle).toBeChecked({ checked: initiallyOn });
        await toggle.click();
        await expect(toggle).toBeChecked({ checked: !initiallyOn });
      }
    }
    for (const device of [a, b, a]) await send(device.page, 'TAVRE_SYNC', 'synchronize');
    for (const { page } of devices) {
      await expect(page.locator('.wordmark')).toBeVisible();
      await expect(page.locator('.mini-dock')).toBeHidden();
      const { settings } = await send(page, 'TAVRE_STORAGE', 'getMany', { keys: ['settings'] });
      expect(settings).toMatchObject({
        showLogo: true,
        hideDock: true,
        showWallpaperButton: false,
        showActionBar: false,

        orbitCity: 'tokyo',
        wallpaper: { presetId: 'orbit', dim: 20 },
      });
      await page.keyboard.press('Escape');
      await expect(
        page.locator('.dock-wrap, .desk-clock, .ambient-left, .ambient-right').filter({ visible: true })
      ).toHaveCount(0);
      await expect(page.locator('.search-input')).toBeVisible();
    }
    await openAppearance(b.page);
    await b.page.getByRole('switch', { name: 'Tavre logo' }).click();
    await expect(b.page.locator('.wordmark')).toBeHidden();
    for (const device of [b, a]) await send(device.page, 'TAVRE_SYNC', 'synchronize');
    await expect(a.page.locator('.wordmark')).toBeHidden();
    await expect(a.page.locator('.ambient-right')).toBeHidden();
    // Move an existing link via the overview. Only persisted workspaces travel
    // to the other device. An undo must also send the new workspace's tombstone.
    await a.page.bringToFront();
    await a.page.getByTestId('live-tabs-trigger').click();
    await a.page.locator('[data-target="w"] [data-mini-id="link"]').click();
    await a.page.locator('[data-target="new"]').click();
    await expect(a.page.locator('.overview .undo-transfer')).toBeVisible();
    const syncAndRead = async () => {
      for (const device of [a, b]) await send(device.page, 'TAVRE_SYNC', 'synchronize');
      const { workspaces } = await send(b.page, 'TAVRE_STORAGE', 'getMany', { keys: ['workspaces'] });
      return workspaces.filter((w) => !w.deletedAt);
    };
    const moved = await syncAndRead();
    expect(moved.find((w) => w.id === 'w').items).toHaveLength(0);
    const created = moved.find((w) => !['w', 'a-other', 'a-new'].includes(w.id));
    expect(created.items).toMatchObject([{ instanceId: 'link', cachedUrl: 'https://example.org/' }]);
    await a.page.locator('.overview .undo-transfer').click();
    await expect(a.page.locator('.overview .undo-transfer')).toHaveCount(0);
    const undone = await syncAndRead();
    expect(undone.find((w) => w.id === 'w').items).toMatchObject([{ instanceId: 'link' }]);
    expect(undone.find((w) => w.id === created.id)).toBeUndefined();
    expect(
      dav.calls
        .filter((c) => c.method === 'PUT' && /\/device-/.test(c.url))
        .every((c) => !c.headers['If-Match'] && !c.headers['If-None-Match'])
    ).toBe(true);
  } finally {
    for (const context of contexts) await context.close();
    for (const profile of profiles) await rm(profile, { recursive: true, force: true });
    await new Promise((resolve) => server.close(resolve));
  }
});

test('non-CORS WebDAV without permission reports an actionable error without retrying', async () => {
  const { createServer } = await import('node:http');
  const server = createServer((request, response) => {
    response.writeHead(200);
    response.end('{}');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const profile = await mkdtemp(join(tmpdir(), 'tavre-no-permission-'));
  const extension = resolve('build');
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: true,
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
  });
  try {
    const worker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
    const page = await context.newPage();
    await page.goto(worker.url().split('/').slice(0, 3).join('/') + '/newtab.html');
    await page.evaluate(
      (host) =>
        new Promise((resolve) =>
          chrome.runtime.sendMessage(
            { type: 'TAVRE_SYNC', action: 'saveConfig', args: [{ host, autoSync: true }] },
            resolve
          )
        ),
      `http://127.0.0.1:${server.address().port}/`
    );
    await expect
      .poll(() =>
        worker.evaluate(
          async () => (await chrome.storage.local.get('webdavSyncState')).webdavSyncState?.lastSyncMessageKey
        )
      )
      .toBe('syncPermissionRequired');
    const state = await worker.evaluate(
      async () => (await chrome.storage.local.get('webdavSyncState')).webdavSyncState
    );
    expect(state.lastSyncResult).toBe('error');
    expect(state.retryAt).toBeNull();
    await delay(3500);
    const later = await worker.evaluate(
      async () => (await chrome.storage.local.get('webdavSyncState')).webdavSyncState
    );
    expect(later.retryAt).toBeNull();
    expect(later.retryCount).toBe(state.retryCount);
  } finally {
    await context.close();
    await rm(profile, { recursive: true, force: true });
    await new Promise((resolve) => server.close(resolve));
  }
});

test('extension Live Desk enforces strict URL matching, focuses open tabs, deduplicates, sweeps, and smart-resumes', async () => {
  const { createServer } = await import('node:http');
  const server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><html><head><title>Local ${req.url}</title></head><body>${req.url}</body></html>`);
  });
  await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const rootUrl = `${baseUrl}/`;
  const guideUrl = `${baseUrl}/guide/introduction`;

  const profile = await mkdtemp(join(tmpdir(), 'tavre-live-desk-'));
  const extension = resolve('build');
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: true,
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
  });
  try {
    await context.route(/^https:\/\/(?:www\.google\.com\/s2\/|(?:[^/]+\.)?favicon\.im\/)/, (route) => route.abort());

    const worker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
    const origin = worker.url().split('/').slice(0, 3).join('/');
    await worker.evaluate(
      async ({ targetRootUrl }) => {
        await chrome.storage.local.set({
          schemaVersion: 3,
          workspaceSettings: { activeWorkspaceId: 'w' },
          workspaces: [
            {
              id: 'w',
              name: 'Development',
              updatedAt: 1,
              items: [
                { instanceId: 'root', cachedTitle: 'Local Root', cachedUrl: targetRootUrl, x: 1, y: 1, size: 'icon' },
                {
                  instanceId: 'gh',
                  cachedTitle: 'GitHub',
                  cachedUrl: 'https://github.com/',
                  x: 2,
                  y: 1,
                  size: 'icon',
                },
              ],
            },
          ],
        });
      },
      { targetRootUrl: rootUrl }
    );

    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(origin + '/newtab.html');
    await expect(page.locator('[data-item-id="root"]')).toBeVisible();
    expect(await page.locator('[data-item-id="root"]').getAttribute('data-live-tab')).toBeNull();

    // Open a child path on the same origin first: root tile must NOT light up or hijack clicks.
    const guidePage = await context.newPage();
    await guidePage.goto(guideUrl);
    await page.bringToFront();
    await delay(200);
    expect(await page.locator('[data-item-id="root"]').getAttribute('data-live-tab')).toBeNull();

    // Open exact root URL: tile lights up and clicking switches active tab without duplicating.
    const rootPage = await context.newPage();
    await rootPage.goto(rootUrl);
    await page.bringToFront();
    await expect(page.locator('[data-item-id="root"]')).toHaveAttribute('data-live-tab', 'true');

    const tabsBeforeClick = await worker.evaluate(async () => (await chrome.tabs.query({})).length);
    await page.locator('[data-item-id="root"]').click();
    await expect
      .poll(() => worker.evaluate(async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.url))
      .toBe(rootUrl);
    expect(await worker.evaluate(async () => (await chrome.tabs.query({})).length)).toBe(tabsBeforeClick);

    // Open a duplicate of rootUrl and verify deduplicate closes only the duplicate.
    const rootDupPage = await context.newPage();
    await rootDupPage.goto(rootUrl);
    await page.bringToFront();
    await expect(page.getByTestId('live-tabs-dup-badge')).toBeVisible();
    await page.getByTestId('live-tabs-trigger').click();
    // With no host grants, the tabs permission supplies both the title and URL.
    await expect(page.locator('.live-tab-main').filter({ hasText: 'Local /guide/introduction' })).toHaveCount(1);
    await page.keyboard.press('Escape');
    await page.locator('.search-input').fill('Local /guide/introduction');
    await page.locator('.result-open').filter({ hasText: 'Local /guide/introduction' }).first().click();
    await expect
      .poll(() => worker.evaluate(async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.url))
      .toBe(guideUrl);
    await page.bringToFront();
    await page.keyboard.press('Escape');
    await page.getByTestId('live-tabs-trigger').click();
    await page.getByTestId('dedupe-tabs-btn').click();
    await expect
      .poll(() =>
        worker.evaluate(
          async (prefix) => (await chrome.tabs.query({})).filter((t) => t.url?.startsWith(prefix)).length,
          baseUrl
        )
      )
      .toBe(2);

    // Sweep open tabs into a staging workspace (closing them) then Smart Resume them back.
    await page.getByTestId('sweep-tabs-btn').click();
    await expect(page.locator('.workspace-dot[data-staging="true"]')).toHaveCount(1);
    await expect
      .poll(() =>
        worker.evaluate(
          async (prefix) => (await chrome.tabs.query({})).filter((t) => t.url?.startsWith(prefix)).length,
          baseUrl
        )
      )
      .toBe(0);

    await page.locator('.workspace-dot[data-staging="true"]').click({ button: 'right' });
    await page.getByTestId('workspace-smart-resume-btn').click();
    await expect
      .poll(() =>
        worker.evaluate(
          async (prefix) =>
            (await chrome.tabs.query({}))
              .map((t) => t.url)
              .filter((u) => u?.startsWith(prefix))
              .sort(),
          baseUrl
        )
      )
      .toEqual([rootUrl, guideUrl].sort());

    expect(errors).toEqual([]);
  } finally {
    await context.close();
    await rm(profile, { recursive: true, force: true });
    await new Promise((resolveClose) => server.close(resolveClose));
  }
});
