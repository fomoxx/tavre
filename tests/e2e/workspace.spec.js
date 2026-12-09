import { test, expect } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const items = [
  {
    instanceId: 'vue',
    bookmarkId: 'demo-vue',
    cachedTitle: 'Vue Documentation',
    cachedUrl: 'https://vuejs.org/',
    x: 1,
    y: 1,
    size: 'icon',
  },
  {
    instanceId: 'mdn',
    bookmarkId: 'demo-mdn',
    cachedTitle: 'MDN Web Docs',
    cachedUrl: 'https://developer.mozilla.org/',
    x: 10,
    y: 0,
    size: 'wide',
  },
];

async function seed(page) {
  await page.addInitScript((items) => {
    if (!localStorage.getItem('tavre_config'))
      localStorage.setItem(
        'tavre_config',
        JSON.stringify({
          schemaVersion: 3,
          workspaceSettings: { activeWorkspaceId: 'w' },
          workspaces: [{ id: 'w', name: 'Development', items, updatedAt: 10 }],
          settings: { language: 'en' },
        })
      );
  }, items);
  await page.route(/^https:\/\/(?:www\.google\.com\/s2\/|(?:[^/]+\.)?favicon\.im\/)/, (route) => route.abort());
  await page.goto('/newtab.html');
  await expect(page.locator('.canvas-item')).toHaveCount(2);
}

const coords = (page) =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem('tavre_config')).workspaces[0].items.map(({ x, y }) => ({ x, y }))
  );

test('dev mode with empty localStorage seeds curated mock workspaces, folders, and widgets', async ({ page }) => {
  await page.route(/^https:\/\/(?:www\.google\.com\/s2\/|(?:[^/]+\.)?favicon\.im\/)/, (route) => route.abort());
  await page.goto('/newtab.html');
  await expect(page.locator('.workspace-dot')).toHaveCount(2);
  await expect(page.locator('.canvas-item')).toHaveCount(20);
  await expect(page.locator('.canvas-item.widget-item')).toHaveCount(3);
  await expect(page.locator('.dock-item[draggable="true"]')).toHaveCount(6);
});

test('wide → scaled → packed → wide preserve original geometry', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await seed(page);
  const before = await coords(page);
  await page.setViewportSize({ width: 1080, height: 800 });
  await expect
    .poll(() => page.locator('.board-plane').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a))
    .toBeCloseTo(0.9, 2);
  await page.setViewportSize({ width: 600, height: 800 });
  await expect
    .poll(() => page.locator('.board-plane').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a))
    .toBe(0.8);
  await expect.poll(() => coords(page)).toEqual(before);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect
    .poll(() => page.locator('.board-plane').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a))
    .toBe(1);
  await expect(page.locator('[data-item-id="mdn"]')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 984, 0)');
  expect(await coords(page)).toEqual(before);
  expect(errors).toEqual([]);
});

test('scaled dragging saves canonical deltas and dropping on Search restores origin', async ({ page }) => {
  await seed(page);
  await page.setViewportSize({ width: 1080, height: 800 });
  await expect
    .poll(() => page.locator('.board-plane').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a))
    .toBeCloseTo(0.9, 2);
  const item = page.locator('[data-item-id="vue"]');
  let box = await item.boundingBox();
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 20 + 96 * 0.9, box.y + 20, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => (await coords(page))[0].x).toBe(2);
  const before = await coords(page);
  box = await item.boundingBox();
  const search = await page.locator('.search-input').boundingBox();
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(search.x + 20, search.y + 20, { steps: 8 });
  await expect(page.locator('.drop-preview')).toHaveCount(0);
  await page.mouse.up();
  expect(await coords(page)).toEqual(before);
  await expect(page).toHaveURL(/newtab.html/);
});

test('Search adds, locates and supports keyboard-first selection', async ({ page }) => {
  await seed(page);
  const input = page.locator('.search-input');
  const libraryButton = page.locator('.search-library-button');
  await expect(libraryButton).toHaveAccessibleName('All Bookmarks');
  await input.fill('Vite');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.locator('.canvas-item')).toHaveCount(3);
  await input.fill('Vite');
  await page.getByRole('button', { name: 'Locate', exact: true }).click();
  await expect(page.locator('.highlighted')).toHaveCount(1);
  await input.fill('Vue');
  await input.press('ArrowDown');
  await expect(page.locator('.result-row.selected')).toHaveCount(1);
  await input.press('Escape');
  await expect(page.locator('.canvas-results')).toHaveCount(0);
  await input.fill('Vue');
  await libraryButton.click();
  await expect(page.getByRole('dialog', { name: 'All Bookmarks', exact: true })).toBeVisible();
  await expect(input).toHaveValue('');
  await expect(page.locator('.canvas-results')).toHaveCount(0);
  await page.locator('.drawer-icon-btn.close').click();
  await expect(page.locator('.bookmark-drawer-layer')).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const prefix = await libraryButton.boundingBox(),
    field = await input.boundingBox();
  expect(prefix.x + prefix.width).toBeLessThanOrEqual(field.x);
  expect(field.width).toBeGreaterThan(80);
  await libraryButton.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'All Bookmarks', exact: true })).toBeVisible();
});

test('workspace create/rename/delete and settings preserve shared features', async ({ page }) => {
  await seed(page);
  await page.getByRole('button', { name: 'Add Workspace' }).click();
  await expect(page.locator('.workspace-dot')).toHaveCount(2);
  await page.getByRole('tab', { name: 'Workspace 2', exact: true }).click({ button: 'right' });
  await page.getByRole('button', { name: 'Rename workspace', exact: true }).click();
  await page.locator('.canvas-dialog-input').fill('Research');
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Research', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Research', exact: true }).click({ button: 'right' });
  await page.getByRole('button', { name: 'Delete workspace', exact: true }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.locator('.workspace-dot')).toHaveCount(1);
  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem('tavre_config')).workspaces.some((w) => w.name === 'Research' && !!w.deletedAt)
    )
  ).toBe(true);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settingDialog = page.locator('.setting-dialog');
  await expect(page.locator('.dock-wrap')).toBeVisible();
  const hideDockRow = settingDialog.locator('.setting-row', { hasText: 'Hide bottom Dock' });
  await hideDockRow.locator('.glass-switch').click();
  await expect(page.locator('.dock-wrap')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('tavre_config')).settings.hideDock)).toBe(true);
  await hideDockRow.locator('.glass-switch').click();
  await expect(page.locator('.dock-wrap')).toBeVisible();
  await settingDialog.getByRole('button', { name: 'Widgets', exact: true }).click();
  await expect(settingDialog.locator('.widget-card')).toHaveCount(3);
  await settingDialog.getByRole('button', { name: 'Appearance', exact: true }).click();
  await expect(settingDialog.locator('.wallpaper-gallery')).toBeVisible();
  await settingDialog.getByRole('button', { name: 'WebDAV Sync', exact: true }).click();
  await expect(settingDialog.locator('.webdav-form-card .glass-input').first()).toBeVisible();
  await settingDialog.getByRole('button', { name: 'Backup', exact: true }).click();
  await expect(settingDialog.getByTestId('backup-export-btn')).toBeVisible();
  await settingDialog.getByRole('button', { name: 'Translate', exact: true }).click();
  await expect(settingDialog.getByTestId('translation-base-url')).toBeVisible();
  await expect(settingDialog.locator('.prompt-input')).toBeVisible();
  await expect(settingDialog.getByPlaceholder('e.g. gpt-4o-mini')).toBeVisible();
  await settingDialog.getByRole('button', { name: 'About', exact: true }).click();
  await expect(settingDialog.locator('.product-name')).toHaveText('Tavre');
  await expect(settingDialog.locator('.shortcuts-table tbody tr')).toHaveCount(7);
});

test('reduced motion suppresses attention and board transitions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed(page);
  await page.locator('.search-input').fill('Vue');
  await page.getByRole('button', { name: 'Locate', exact: true }).click();
  expect(await page.locator('.highlighted').evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
});

test('centered Search is surrounded by usable Canvas; Dock and page never scroll horizontally', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'tavre_config',
      JSON.stringify({
        schemaVersion: 3,
        workspaceSettings: { activeWorkspaceId: 'w' },
        workspaces: [
          {
            id: 'w',
            name: 'Overflow',
            updatedAt: 1,
            items: [{ instanceId: 'far', cachedUrl: 'https://vuejs.org/', x: 24, y: 0, size: 'wide' }],
          },
        ],
        pinnedBookmarks: Array.from({ length: 20 }, (_, i) => ({
          id: 'pin' + i,
          title: 'Pin ' + i,
          url: 'https://example.org/' + i,
        })),
      })
    );
  });
  await page.route(/^https:\/\/(?:www\.google\.com\/s2\/|(?:[^/]+\.)?favicon\.im\/)/, (route) => route.abort());
  await page.goto('/newtab.html');
  for (const width of [360, 600, 1080, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.locator('.dock-shell').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await expect
      .poll(() => page.locator('.board-viewport').evaluate((el) => el.scrollWidth <= el.clientWidth))
      .toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const search = await page.locator('.search-input').boundingBox(),
      board = await page.locator('.board-viewport').boundingBox();
    expect(search.y).toBeGreaterThan(280);
    expect(search.y).toBeLessThan(450);
    expect(board.y).toBeLessThan(search.y - 100);
    expect(board.y + board.height).toBeGreaterThan(search.y + 150);
  }
  await page.setViewportSize({ width: 360, height: 900 });
  await page.locator('.dock-more').click();
  await expect(page.locator('.dock-overflow')).toBeVisible();
  expect(
    (await page.locator('.dock-overflow button').count()) + (await page.locator('.dock-item[draggable]').count())
  ).toBe(20);
  await page.keyboard.press('Escape');
  await expect(page.locator('.dock-overflow')).toHaveCount(0);
});

test('Library uses compact rows, custom sort GlassSelect, hidden scrollbars, and direct Add/Locate', async ({
  page,
}) => {
  await seed(page);
  await page.locator('.dock-launchpad-btn').click();
  await expect(page.locator('.drawer-search input')).toBeFocused();
  expect((await page.locator('.bookmark-drawer').boundingBox()).height).toBeGreaterThan(500);
  await expect(page.locator('.drawer-sidebar')).toBeVisible();
  await expect(page.locator('.bookmark-drawer select')).toHaveCount(0);

  const sortCombobox = page.locator('.drawer-sort [role="combobox"]');
  await expect(sortCombobox).toHaveText('Ascending');
  await sortCombobox.click();
  await page.locator('.glass-select-dropdown [role="option"]', { hasText: 'Descending' }).click();
  await expect(sortCombobox).toHaveText('Descending');
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('tavre_config')).settings.bookmarkDrawerSortOrder))
    .toBe('desc');

  const scrollbarModes = await page.evaluate(() => [
    getComputedStyle(document.querySelector('.drawer-content')).scrollbarWidth,
    getComputedStyle(document.querySelector('.drawer-sidebar')).scrollbarWidth,
  ]);
  expect(scrollbarModes).toEqual(['none', 'none']);

  await page.locator('.drawer-search input').fill('Vite');
  await expect(page.locator('.drawer-entry')).toHaveCount(1);
  await page.locator('.drawer-item-action').click();
  await expect(page.locator('.drawer-item-action')).toHaveText('Locate');
  await page.locator('.drawer-item-action').click();
  await expect(page.locator('.bookmark-drawer-layer')).toHaveCount(0);
  await expect(page.locator('.highlighted')).toHaveCount(1);
});

test('icon tiles display title with ellipsis and large Library virtualizes scrolling', async ({ page }) => {
  await page.route('**/src/newtab/bookmarks/demo.js*', (route) => {
    const children = Array.from({ length: 400 }, (_, i) => ({
      id: 'b-' + i,
      title: 'Bookmark Item ' + i,
      url: 'https://site' + (i % 20) + '.example.org/p/' + i,
    }));
    const tree = [{ id: '1', title: 'Bookmarks', children }];
    return route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body:
        'export const demoBookmarks = ' +
        JSON.stringify(tree) +
        '; export const demoWorkspaces = []; export default demoBookmarks;',
    });
  });
  await seed(page);

  const iconCaption = page.locator('[data-item-id="vue"] .item-domain');
  await expect(iconCaption).toHaveText('Vue Documentation');
  const captionStyle = await iconCaption.evaluate((el) => {
    const style = getComputedStyle(el);
    return {
      textOverflow: style.textOverflow,
      overflow: style.overflow,
      whiteSpace: style.whiteSpace,
      overflows: el.scrollWidth > el.clientWidth,
    };
  });
  expect(captionStyle.textOverflow).toBe('ellipsis');
  expect(captionStyle.overflow).toBe('hidden');
  expect(captionStyle.whiteSpace).toBe('nowrap');
  expect(captionStyle.overflows).toBe(true);

  await expect(page.locator('[data-item-id="mdn"] .item-domain')).toHaveText('developer.mozilla.org');

  await page.locator('.dock-launchpad-btn').click();
  await expect(page.locator('.drawer-subtitle')).toHaveText('400 items');
  const mountedCount = await page.locator('.drawer-entry').count();
  expect(mountedCount).toBeLessThan(120);
  expect(mountedCount).toBeGreaterThan(20);

  await page.locator('.drawer-content').evaluate((el) => {
    el.scrollTop = 3000;
  });
  await expect(page.locator('.drawer-name').first()).not.toHaveText('Bookmark Item 0');
});

test('narrow Library keeps folder navigation, search and row actions within its viewport', async ({ page }) => {
  await seed(page);
  await page.setViewportSize({ width: 360, height: 780 });
  await page.locator('.dock-launchpad-btn').click();
  await expect(page.locator('.drawer-entry')).toHaveCount(29);
  await page.locator('.drawer-sidebar button').filter({ hasText: 'Bookmarks' }).click();
  await expect(page.locator('.drawer-title')).toHaveText('Bookmarks');
  await expect(page.locator('.drawer-entry')).toHaveCount(6);
  for (const selector of ['.bookmark-drawer', '.drawer-content', '.drawer-sidebar', '.drawer-header']) {
    expect(await page.locator(selector).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await page.locator('.drawer-search input').fill('TypeScript');
  await expect(page.locator('.drawer-entry')).toHaveCount(1);
  await page.locator('.drawer-item-action').click();
  await expect(page.locator('.drawer-item-action')).toHaveText('Locate');
  await page.keyboard.press('Escape');
  await expect(page.locator('.bookmark-drawer-layer')).toHaveCount(0);
  await expect(page.locator('.canvas-item')).toHaveCount(3);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.locator('.setting-dialog');
  expect(await dialog.locator('.tabs-header').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  for (const tabName of ['Widgets', 'WebDAV Sync', 'Translate', 'About']) {
    await dialog.getByRole('button', { name: tabName, exact: true }).click();
    expect(await dialog.locator('.tabs-header').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await dialog.locator('.tabs-content').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('Settings dialog adapts cleanly across desktop and narrow viewports in English, Chinese and Japanese', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const lang = new URLSearchParams(location.search).get('lang');
    if (lang) localStorage.setItem('tavre_lang', lang);
  });
  await page.route(/^https:\/\/(?:www\.google\.com\/s2\/|(?:[^/]+\.)?favicon\.im\/)/, (route) => route.abort());
  const labels = {
    en: {
      settings: 'Settings',
      tabs: ['General', 'Appearance', 'Widgets', 'Translate', 'WebDAV Sync', 'Backup', 'About'],
    },
    zh: { settings: '设置', tabs: ['常规', '外观', '小组件', '翻译', 'WebDAV 同步', '本地备份', '关于'] },
    ja: {
      settings: '設定',
      tabs: ['一般', '外観', 'ウィジェット', '翻訳', 'WebDAV 同期', 'バックアップ', '情報'],
    },
  };
  for (const lang of ['en', 'zh', 'ja']) {
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 1280, height: 720 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto('/newtab.html?lang=' + lang);
      await page.getByRole('button', { name: labels[lang].settings, exact: true }).click();
      const dialog = page.locator('.setting-dialog');
      await expect(dialog.locator('.tab-item')).toHaveCount(7);
      const box = await dialog.locator('.command-dialog').boundingBox();
      if (viewport.width >= 1280) {
        expect(box.width).toBeGreaterThan(950);
      }
      expect(box.right ?? box.x + box.width).toBeLessThanOrEqual(viewport.width);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);

      for (const tabName of labels[lang].tabs) {
        await dialog.getByRole('button', { name: tabName, exact: true }).click();
        expect(await dialog.locator('.tabs-header').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        expect(await dialog.locator('.tabs-content').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)
        ).toBe(true);
      }
      await page.keyboard.press('Escape');
    }
  }
});

test('favicon provider switches cleanly and icons render as enlarged circular tokens with shadow', async ({ page }) => {
  const svgBody =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#10b981"/></svg>';
  await page.route(/^https:\/\/(?:www\.google\.com\/s2\/|(?:[^/]+\.)?favicon\.im\/)/, (route) =>
    route.fulfill({ status: 200, contentType: 'image/svg+xml', body: svgBody })
  );
  await page.addInitScript((items) => {
    localStorage.setItem(
      'tavre_config',
      JSON.stringify({
        schemaVersion: 3,
        workspaceSettings: { activeWorkspaceId: 'w' },
        workspaces: [{ id: 'w', name: 'Development', items, updatedAt: 10 }],
        settings: { language: 'en' },
      })
    );
  }, items);
  await page.goto('/newtab.html');
  await expect(page.locator('.canvas-item')).toHaveCount(2);

  await expect(page.locator('[data-item-id="vue"] .bookmark-icon.monogram')).toBeVisible();

  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const defaultRadio = page.getByRole('radio', { name: /Default Icons/i });
  const faviconImRadio = page.getByRole('radio', { name: /favicon\.im/i });
  const googleRadio = page.getByRole('radio', { name: /Google Favicon/i });
  await expect(defaultRadio).toHaveAttribute('aria-checked', 'true');
  await expect(faviconImRadio).toHaveAttribute('aria-checked', 'false');
  await expect(googleRadio).toHaveAttribute('aria-checked', 'false');

  await faviconImRadio.click();
  await expect(faviconImRadio).toHaveAttribute('aria-checked', 'true');

  const iconImg = page.locator('[data-item-id="vue"] .bookmark-icon-image');
  await expect(iconImg).toHaveAttribute('src', /^https:\/\/favicon\.im\/vuejs\.org\?/);

  const metrics = await page.locator('[data-item-id="vue"] .bookmark-icon-image').evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return { width: rect.width, height: rect.height, radius: style.borderRadius, filter: style.filter };
  });
  expect(Math.round(metrics.width)).toBe(50);
  expect(Math.round(metrics.height)).toBe(50);
  expect(metrics.radius).toBe('50%');
  expect(metrics.filter).toContain('drop-shadow');

  await googleRadio.click();
  await expect(googleRadio).toHaveAttribute('aria-checked', 'true');
  await expect(iconImg).toHaveAttribute('src', /^https:\/\/www\.google\.com\/s2\/favicons\?/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('tavre_config')).settings.faviconProvider)).toBe(
    'google'
  );
});

test('workspace adapts vertically within one screen with zero scrollbars across desktop and laptop heights', async ({
  page,
}) => {
  const deskItems = [
    {
      instanceId: 'b1',
      bookmarkId: 'demo-vue',
      cachedTitle: 'Vue',
      cachedUrl: 'https://vuejs.org/',
      x: 0,
      y: 0,
      size: 'icon',
    },
    {
      instanceId: 'b2',
      bookmarkId: 'demo-mdn',
      cachedTitle: 'MDN',
      cachedUrl: 'https://developer.mozilla.org/',
      x: 11,
      y: 4,
      size: 'icon',
    },
    {
      instanceId: 'w1',
      kind: 'widget',
      widgetType: 'world-clock',
      x: 0,
      y: 4,
      size: 'large',
      props: { cityId: 'phoenix', hour12: false, showSeconds: true },
    },
  ];
  await page.addInitScript((seeded) => {
    localStorage.setItem(
      'tavre_config',
      JSON.stringify({
        schemaVersion: 3,
        workspaceSettings: { activeWorkspaceId: 'w' },
        workspaces: [{ id: 'w', name: 'Daily', items: seeded, updatedAt: 10 }],
        settings: { language: 'en' },
      })
    );
  }, deskItems);
  await page.route(/^https:\/\/(?:www\.google\.com\/s2\/|(?:[^/]+\.)?favicon\.im\/)/, (route) => route.abort());
  await page.goto('/newtab.html');
  await expect(page.locator('.canvas-item')).toHaveCount(3);

  for (const viewport of [
    { width: 1440, height: 800 },
    { width: 1280, height: 720 },
    { width: 1280, height: 640 },
  ]) {
    await page.setViewportSize(viewport);
    await expect
      .poll(() =>
        page.locator('.board-viewport').evaluate((el) => ({
          scrollW: el.scrollWidth <= el.clientWidth,
          scrollH: el.scrollHeight <= el.clientHeight,
        }))
      )
      .toEqual({ scrollW: true, scrollH: true });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true);

    // Every tile stays visibly inside the single-screen viewport
    const bounds = await page.evaluate(() => {
      const vp = document.querySelector('.board-viewport').getBoundingClientRect();
      return [...document.querySelectorAll('.canvas-item')].map((el) => {
        const r = el.getBoundingClientRect();
        return r.top >= vp.top - 1 && r.bottom <= vp.bottom + 1 && r.left >= vp.left - 1 && r.right <= vp.right + 1;
      });
    });
    expect(bounds.every(Boolean)).toBe(true);
  }
});

test('blank Canvas context menu opens All Bookmarks and places added icon at the right-clicked cell when Dock is hidden', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript((seeded) => {
    localStorage.setItem('tavre_lang', 'zh');
    localStorage.setItem(
      'tavre_config',
      JSON.stringify({
        schemaVersion: 3,
        workspaceSettings: { activeWorkspaceId: 'w' },
        workspaces: [{ id: 'w', name: 'Development', items: seeded, updatedAt: 10 }],
        settings: { language: 'zh', hideDock: true },
      })
    );
  }, items);
  await page.route(/^https:\/\/(?:www\.google\.com\/s2\/|(?:[^/]+\.)?favicon\.im\/)/, (route) => route.abort());
  await page.goto('/newtab.html');
  await expect(page.locator('.dock-wrap')).toHaveCount(0);
  await expect(page.locator('.canvas-item')).toHaveCount(2);
  await page.locator('.search-library-button').click();
  await expect(page.getByRole('dialog', { name: '全部书签', exact: true })).toBeVisible();
  await page.locator('.drawer-icon-btn.close').click();
  await expect(page.locator('.bookmark-drawer-layer')).toHaveCount(0);

  const board = await page.locator('.board-space').boundingBox();
  const targetCol = 5;
  const targetRow = 5;
  const clickX = board.x + 24 + targetCol * 96 + 48;
  const clickY = board.y + targetRow * 96 + 48;

  await page.mouse.click(clickX, clickY, { button: 'right' });
  const contextMenu = page.locator('.canvas-context-menu');
  await expect(contextMenu).toBeVisible();
  const firstMenuItem = contextMenu.getByRole('menuitem').first();
  await expect(firstMenuItem).toHaveText('添加固定图标');

  await firstMenuItem.click();
  await expect(contextMenu).toHaveCount(0);
  await expect(page.locator('.bookmark-drawer')).toBeVisible();
  await expect(page.locator('.drawer-title')).toHaveText('全部书签');

  await page.locator('.drawer-search input').fill('Vite');
  await expect(page.locator('.drawer-entry')).toHaveCount(1);
  await page.locator('.drawer-item-action').click();

  await expect(page.locator('.bookmark-drawer-layer')).toHaveCount(0);
  await expect(page.locator('.canvas-item')).toHaveCount(3);
  await expect(page.locator('.highlighted')).toHaveCount(1);

  const placedItem = await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('tavre_config')).workspaces[0].items;
    return saved.find((entry) => entry.cachedUrl?.includes('vite'));
  });
  expect(placedItem).toMatchObject({ x: targetCol, y: targetRow, size: 'icon' });
});

test('wallpaper gallery supports presets, sliders, local upload toggle, and reload persistence', async ({ page }) => {
  const samplePng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2mQAAAAASUVORK5CYII=',
    'base64'
  );
  await seed(page);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.locator('.setting-dialog').getByRole('button', { name: 'Appearance', exact: true }).click();
  await page.locator('[data-wallpaper-preset="fjord"]').click();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('tavre_config')).settings.wallpaper?.presetId))
    .toBe('fjord');
  expect(
    await page.evaluate(() => {
      const root = document.documentElement;
      return [
        root.dataset.wallpaperActive,
        root.style.getPropertyValue('--app-wallpaper-light'),
        root.style.getPropertyValue('--app-wallpaper-dark'),
      ];
    })
  ).toEqual(['true', expect.not.stringMatching(/^\s*(none)?\s*$/), expect.not.stringMatching(/^\s*(none)?\s*$/)]);

  await page.locator('.wallpaper-adjustments input[type="range"]').first().fill('10');
  await page.locator('.wallpaper-adjustments input[type="range"]').first().dispatchEvent('input');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--app-wallpaper-blur')))
    .toBe('10px');

  await page.locator('input[accept="image/*"]').setInputFiles({
    name: 'custom.png',
    mimeType: 'image/png',
    buffer: samplePng,
  });
  await expect(page.getByTestId('wallpaper-remove-btn')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('tavre_config')).settings.wallpaper?.mode))
    .toBe('custom');

  await page.locator('[data-wallpaper-preset="sage"]').click();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('tavre_config')).settings.wallpaper?.mode))
    .toBe('preset');
  await page.getByTestId('wallpaper-custom-tile').click();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('tavre_config')).settings.wallpaper?.mode))
    .toBe('custom');

  await page.getByTestId('wallpaper-remove-btn').click();
  await expect(page.getByTestId('wallpaper-remove-btn')).toHaveCount(0);

  await page.reload();
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.wallpaperActive)).toBe('true');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.locator('.setting-dialog').getByRole('button', { name: 'Appearance', exact: true }).click();
  await page.locator('[data-wallpaper-preset="default"]').click();
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.wallpaperActive)).toBe('false');
  await expect(page.locator('.wallpaper-adjustments')).toHaveCount(0);
});

test('folder import creates workspaces from switcher dialog and Library drawer while mobile panels fit', async ({
  page,
}) => {
  await seed(page);
  await page.setViewportSize({ width: 360, height: 844 });

  // Entry 1: Discoverable folder-import trigger in top workspace switcher
  await page.getByTestId('workspace-import-btn').click();
  const folderDialog = page.locator('.folder-import-dialog .command-dialog');
  await expect(folderDialog).toBeVisible();
  expect(await folderDialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await folderDialog.locator('[data-folder-title="Design & Specs"]').click();
  await expect(folderDialog).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('tavre_config')).workspaces.length))
    .toBe(2);
  let state = await page.evaluate(() => JSON.parse(localStorage.getItem('tavre_config')));
  let workspace = state.workspaces.find((w) => w.id === state.workspaceSettings.activeWorkspaceId);
  expect(workspace.name).toBe('Design & Specs');
  expect(workspace.items.map((item) => item.cachedUrl)).toEqual(
    expect.arrayContaining(['https://www.figma.com/', 'https://caniuse.com/'])
  );

  // Entry 2: Bookmark Library landing hint & sidebar folder banner
  await page.locator('.dock-launchpad-btn').click();
  await expect(page.getByTestId('library-import-folder-picker-btn')).toBeVisible();
  await page.locator('.drawer-sidebar button', { hasText: 'Engineering' }).click();
  const button = page.getByTestId('import-folder-btn');
  await expect(button).toBeVisible();
  const sidebarBox = await page.locator('.drawer-sidebar').boundingBox();
  const buttonBox = await button.boundingBox();
  expect(buttonBox.x).toBeGreaterThanOrEqual(sidebarBox.x + sidebarBox.width - 1);
  expect(buttonBox.y).toBeGreaterThan((await page.locator('.drawer-header').boundingBox()).y);
  expect(await page.locator('.bookmark-drawer').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await button.click();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('tavre_config')).workspaces.length))
    .toBe(3);
  state = await page.evaluate(() => JSON.parse(localStorage.getItem('tavre_config')));
  workspace = state.workspaces.find((w) => w.id === state.workspaceSettings.activeWorkspaceId);
  expect(workspace.name).toBe('Engineering');
  expect(workspace.items.map((item) => item.cachedUrl)).toEqual(
    expect.arrayContaining(['https://playwright.dev/', 'https://nodejs.org/'])
  );
  const search = await page.locator('.search-input').boundingBox();
  for (const item of await page.locator('.canvas-item').all()) {
    const box = await item.boundingBox();
    expect(
      box.x + box.width <= search.x ||
        box.x >= search.x + search.width ||
        box.y + box.height <= search.y ||
        box.y >= search.y + search.height
    ).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  for (const tab of ['General', 'Appearance', 'Backup', 'WebDAV Sync', 'Translate']) {
    await page.locator('.setting-dialog').getByRole('button', { name: tab, exact: true }).click();
    expect(await page.locator('.setting-dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
});

test('local backup redacts API keys by default and supports opt-in plaintext export/restore', async ({ page }) => {
  await seed(page);
  await page.evaluate(() => {
    const config = JSON.parse(localStorage.getItem('tavre_config'));
    config.webdavConfig = { serverUrl: 'https://dav.example.com', username: 'alice', password: 'dav-secret' };
    config.translationConfig = {
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      apiKey: 'sk-local-secret',
    };
    localStorage.setItem('tavre_config', JSON.stringify(config));
  });
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.locator('.setting-dialog').getByRole('button', { name: 'Backup', exact: true }).click();

  // Default: API keys redacted on export
  const secretSwitch = page.getByTestId('backup-include-secrets-switch');
  await expect(secretSwitch).toHaveAttribute('aria-checked', 'false');
  const redactedDownloadPromise = page.waitForEvent('download');
  await page.getByTestId('backup-export-btn').click();
  const redactedBackup = JSON.parse(await readFile(await (await redactedDownloadPromise).path(), 'utf8'));
  expect(redactedBackup.format).toBe('tavre-backup');
  expect(redactedBackup.data.webdavConfig).toBeUndefined();
  expect(redactedBackup.data.webdavSyncState).toBeUndefined();
  expect(redactedBackup.data.translationConfig.apiKey).toBe('');

  // Opt-in toggle ON: plaintext translation API keys exported, WebDAV credentials still excluded
  await secretSwitch.click();
  await expect(secretSwitch).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.backup-secret-row .is-warning')).toBeVisible();
  const plaintextDownloadPromise = page.waitForEvent('download');
  await page.getByTestId('backup-export-btn').click();
  const plaintextBackup = JSON.parse(await readFile(await (await plaintextDownloadPromise).path(), 'utf8'));
  expect(plaintextBackup.data.webdavConfig).toBeUndefined();
  expect(plaintextBackup.data.translationConfig.apiKey).toBe('sk-local-secret');

  // Importing redacted backup preserves existing local key
  redactedBackup.data.settings.openNewTab = true;
  await page.locator('input[accept="application/json,.json"]').setInputFiles({
    name: 'redacted.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(redactedBackup)),
  });
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('tavre_config')).settings.openNewTab))
    .toBe(true);
  let restored = await page.evaluate(() => JSON.parse(localStorage.getItem('tavre_config')));
  expect(restored.webdavConfig.password).toBe('dav-secret');
  expect(restored.translationConfig.apiKey).toBe('sk-local-secret');

  // Clearing local key then importing plaintext backup restores the key
  await page.evaluate(() => {
    const config = JSON.parse(localStorage.getItem('tavre_config'));
    config.translationConfig.apiKey = '';
    localStorage.setItem('tavre_config', JSON.stringify(config));
  });
  await page.locator('input[accept="application/json,.json"]').setInputFiles({
    name: 'plaintext.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(plaintextBackup)),
  });
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('tavre_config')).translationConfig.apiKey))
    .toBe('sk-local-secret');
  restored = await page.evaluate(() => JSON.parse(localStorage.getItem('tavre_config')));
  expect(restored.webdavConfig.password).toBe('dav-secret');
});

test('OpenAI-compatible translation setup supports custom URL, model, prompt, and Ctrl/Cmd+Enter', async ({ page }) => {
  let body;
  await page.route('https://llm.example.com/v1/chat/completions', async (route) => {
    body = route.request().postDataJSON();
    await route.fulfill({
      json: { choices: [{ message: { content: '你好，工作区' } }] },
      headers: { 'access-control-allow-origin': '*' },
    });
  });
  await seed(page);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.locator('.setting-dialog');
  await settings.getByRole('button', { name: 'Translate', exact: true }).click();
  await settings.getByTestId('translation-base-url').fill('https://llm.example.com/v1');
  await settings.getByTestId('translation-model').fill('custom-translator');
  await settings.locator('[data-testid="translation-api-key"] input').fill('test-key');
  await settings.locator('.prompt-input').fill('Custom translation from {{sourceLang}} to {{targetLang}}');
  await settings.locator('.translation-config-actions button').first().click();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('tavre_config')).translationConfig?.systemPrompt))
    .toContain('Custom translation');
  await page.keyboard.press('Escape');
  await page.locator('.dock-translation-btn').click();
  await expect(page.locator('.translation-dialog .panel-head').nth(1)).toContainText('custom-translator');
  const sourceInput = page.locator('.translation-textarea').first();
  await sourceInput.fill('Hello workspace');
  await sourceInput.press('ControlOrMeta+Enter');
  await expect(page.locator('.translation-textarea.result')).toHaveValue('你好，工作区');
  expect(body.model).toBe('custom-translator');
  expect(body.messages[0].content).toBe('Custom translation from detected source language to Chinese');
});

test('static demo loads without errors', async ({ page }) => {
  const root = resolve('dist-demo');
  const mime = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.ico': 'image/x-icon',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
  };
  const server = createServer(async (req, res) => {
    try {
      const path = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
      if (!path.startsWith(root + sep)) throw new Error('Invalid path');
      const data = await readFile(path);
      res.writeHead(200, { 'content-type': mime[extname(path)] || 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  const samplePng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2mQAAAAASUVORK5CYII=',
    'base64'
  );
  await page.route(/^https:\/\/(?:www\.google\.com\/s2\/|(?:[^/]+\.)?favicon\.im\/)/, (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: samplePng })
  );
  await page.setViewportSize({ width: 1920, height: 1080 });
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
    await expect(page.locator('.canvas-item').first()).toBeVisible();
    await expect(page.locator('.workspace-dot').first()).toBeVisible();
    await expect(page.locator('.canvas-item .bookmark-icon-image').first()).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const items = [...document.querySelectorAll('.canvas-item')].map((el) => el.getBoundingClientRect());
          const minLeft = Math.min(...items.map((r) => r.left));
          const maxRight = Math.max(...items.map((r) => r.right));
          return Math.abs((minLeft + maxRight) / 2 - 960);
        })
      )
      .toBeLessThan(20);
    const noOverlap = await page.evaluate(() => {
      const search = document.querySelector('.board-search').getBoundingClientRect();
      return [...document.querySelectorAll('.canvas-item')].every((el) => {
        const r = el.getBoundingClientRect();
        return r.right <= search.left || r.left >= search.right || r.bottom <= search.top || r.top >= search.bottom;
      });
    });
    expect(noOverlap).toBe(true);
    expect(errors).toEqual([]);
  } finally {
    await new Promise((resolveClose) => server.close(resolveClose));
  }
});

test('Live Tabs popover, staging workspace Smart Resume & Promote, Unified Command Bar, and 360px/390px layout', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('tavre_config')) {
      localStorage.setItem(
        'tavre_config',
        JSON.stringify({
          schemaVersion: 3,
          workspaceSettings: { activeWorkspaceId: 'daily' },
          workspaces: [
            {
              id: 'daily',
              name: 'Daily',
              updatedAt: 10,
              items: [
                {
                  instanceId: 'youtube',
                  bookmarkId: 'demo-youtube',
                  cachedTitle: 'YouTube',
                  cachedUrl: 'https://www.youtube.com/',
                  x: 1,
                  y: 1,
                  size: 'icon',
                },
                {
                  instanceId: 'spotify',
                  bookmarkId: 'demo-spotify',
                  cachedTitle: 'Spotify',
                  cachedUrl: 'https://open.spotify.com/',
                  x: 10,
                  y: 0,
                  size: 'wide',
                },
              ],
            },
          ],
          settings: { language: 'en' },
        })
      );
    }
  });
  await page.route(/^https:\/\/(?:www\.google\.com\/s2\/|(?:[^/]+\.)?favicon\.im\/)/, (route) => route.abort());
  await page.goto('/newtab.html');
  await expect(page.locator('.canvas-item')).toHaveCount(2);

  // Strict live presence from demo tabs + duplicate indicator inside paired top-center island
  await expect(page.locator('[data-item-id="youtube"]')).toHaveAttribute('data-live-tab', 'true');
  await expect(page.locator('[data-item-id="spotify"]')).toHaveAttribute('data-live-tab', 'true');
  const islandGroup = page.getByTestId('top-island-group');
  await expect(islandGroup.locator('.workspace-switcher')).toBeVisible();
  await expect(islandGroup.getByTestId('live-tabs-trigger')).toBeVisible();
  await expect(page.locator('.canvas-actions').getByTestId('live-tabs-trigger')).toHaveCount(0);
  await expect
    .poll(async () =>
      islandGroup.evaluate((group) => {
        const sw = group.querySelector('.workspace-switcher')?.getBoundingClientRect();
        const lv = group.querySelector('[data-testid="live-tabs-trigger"]')?.getBoundingClientRect();
        if (!sw || !lv) return false;
        return (
          Math.abs(sw.height - lv.height) <= 1 &&
          Math.abs(sw.top + sw.height / 2 - (lv.top + lv.height / 2)) <= 1 &&
          lv.left > sw.right
        );
      })
    )
    .toBe(true);
  await expect(page.getByTestId('live-tabs-dup-badge')).toContainText('1 dup');

  // Unified Command Bar: search live open tabs & run '>' commands
  const searchInput = page.locator('.search-input');
  await searchInput.fill('Notion');
  await expect(page.locator('.result-row[data-result-kind="tab"]').first()).toBeVisible();
  await searchInput.fill('> theme');
  await expect(page.locator('.result-row[data-result-kind="command"]')).toHaveCount(1);
  await searchInput.press('Enter');
  await expect(page.locator('html')).toHaveClass(/dark/);
  await searchInput.fill('> theme');
  await searchInput.press('Enter');
  await expect(page.locator('html')).toHaveClass(/light/);

  // Deduplicate via top-right pill & verify mobile viewport containment
  await page.getByTestId('live-tabs-trigger').click();
  await expect(page.locator('.live-tabs-panel')).toBeVisible();
  await page.getByTestId('dedupe-tabs-btn').click();
  await expect(page.getByTestId('live-tabs-dup-badge')).toHaveCount(0);

  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const box = await page.locator('.live-tabs-panel').boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  }

  // Sweep demo open tabs into staging workspace -> contextual recovery bar, workspace switch DOM persistence, 1-click resume, and promote
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => {
    window.__tavreSearchEl = document.querySelector('.search-input');
  });
  await page.getByTestId('sweep-tabs-btn').click();
  await expect(page.locator('.workspace-dot[data-staging="true"]')).toHaveCount(1);
  await expect(page.getByTestId('live-tabs-trigger')).toContainText('0');
  await expect(page.getByTestId('staging-bar')).toBeVisible();
  await expect(page.getByTestId('staging-bar')).toContainText('4 unopened');

  // Switch between workspaces: board items swap without unmounting Search / SearchInput
  await page.getByRole('tab', { name: 'Daily', exact: true }).click();
  await expect(page.getByTestId('staging-bar')).toHaveCount(0);
  expect(await page.evaluate(() => document.querySelector('.search-input') === window.__tavreSearchEl)).toBe(true);

  // Unified Command Bar indexes closed standalone workspace links & locates across workspaces
  await searchInput.fill('Kyoto');
  const workspaceLinkRow = page.locator('.result-row[data-result-kind="workspace-link"]').first();
  await expect(workspaceLinkRow).toBeVisible();
  await expect(workspaceLinkRow).toContainText('Kyoto');
  await workspaceLinkRow.hover();
  await workspaceLinkRow.locator('.mini-action').click();
  await expect(page.getByTestId('staging-bar')).toBeVisible();
  expect(await page.evaluate(() => document.querySelector('.search-input') === window.__tavreSearchEl)).toBe(true);

  // Right-clicking a temporary non-bookmark tile shows a grayed-out disabled Edit entry with hover tooltip
  const sweptArticleTile = page.locator('.canvas-item', { hasText: 'Kyoto' }).first();
  await sweptArticleTile.click({ button: 'right' });
  const disabledEditBtn = page.getByTestId('canvas-edit-disabled-btn');
  await expect(disabledEditBtn).toBeVisible();
  await expect(disabledEditBtn).toBeDisabled();
  await expect(disabledEditBtn).toHaveAttribute('aria-disabled', 'true');
  await expect(disabledEditBtn).toHaveAttribute('data-tooltip', /Temporary links cannot be edited/);
  await disabledEditBtn.hover();
  await disabledEditBtn.click({ force: true });
  await expect(disabledEditBtn).toBeVisible();
  await page.mouse.click(10, 10);
  await expect(disabledEditBtn).toHaveCount(0);

  // Mobile layout check with staging bar visible
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  // 1-click resume from contextual staging bar
  await page.getByTestId('staging-resume-btn').click();
  await expect(page.getByTestId('live-tabs-trigger')).toContainText('4');
  await expect(page.getByTestId('staging-resume-btn')).toBeDisabled();

  // Promote workspace via 1-click button
  await page.getByTestId('staging-promote-btn').click();
  await expect(page.locator('.workspace-dot[data-staging="true"]')).toHaveCount(0);
  await expect(page.getByTestId('staging-bar')).toHaveCount(0);

  // Regular workspace right-click menu still exposes Smart Resume when it contains HTTP links
  await page.getByRole('tab', { name: 'Daily', exact: true }).click({ button: 'right' });
  await expect(page.getByTestId('workspace-smart-resume-btn')).toBeVisible();
});
