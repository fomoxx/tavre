import { test, expect } from '@playwright/test';
import { demoWorkspaces } from '../../src/newtab/bookmarks/demo.js';

const entry = (page, id) => page.locator('[data-entry="tab:' + id + '"]');
const target = (page, name) => page.locator('[data-target="demo-' + name + '"]');
async function brushTo(page, id) {
  const { x, y, width, height } = await entry(page, id).locator('.pick').boundingBox();
  await page.mouse.move(x + width / 2, y + height / 2, { steps: 4 });
}
test('scrubbing the selection rail is reversible, cancellation restores the original set and target geometry stays fixed', async ({
  page,
}) => {
  await page.goto('/newtab.html#organize');
  const work = target(page, 'work');
  await expect(work).toBeVisible();
  const bounds = await work.boundingBox();
  await brushTo(page, 101);
  await page.mouse.down();
  await brushTo(page, 105);
  await expect(page.locator('.picked')).toHaveCount(5);
  await brushTo(page, 103);
  await expect(page.locator('.picked')).toHaveCount(3);
  await page.mouse.up();
  await expect(page.locator('.picked')).toHaveCount(3);
  await brushTo(page, 102);
  await page.mouse.down();
  await brushTo(page, 103);
  await expect(page.locator('.picked')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('.picked')).toHaveCount(3);
  await work.hover();
  await expect(work.locator('.delta')).toHaveText('+2');
  expect(await work.boundingBox()).toEqual(bounds);
  await page.keyboard.press('2');
  await expect(work.locator('.mini-item')).toHaveCount(11);
  await entry(page, 104).locator('.pick').click();
  await page.keyboard.press('3');
  await expect(target(page, 'travel').locator('.mini-item')).toHaveCount(6);
  for (const n of [6, 5]) {
    await page.locator('.undo-transfer').click();
    if (n === 6) await expect(target(page, 'travel').locator('.mini-item')).toHaveCount(5);
  }
  await expect(work.locator('.mini-item')).toHaveCount(9);
});
test('group, review and trim across sources without losing the source list', async ({ page }) => {
  await page.goto('/newtab.html#organize');
  await entry(page, 102).locator('.family').click();
  await expect(page.locator('.picked')).toHaveCount(2);
  await page.locator('[data-source=bookmarks]').click();
  await page.locator('.live-tabs-filter-input').fill('Engineering');
  await page.locator('.family').first().click();
  await page.locator('.selection-tools button').click();
  await expect(page.locator('.picked')).toHaveCount(5);
  await entry(page, 102).locator('.pick').click();
  await expect(page.locator('.picked')).toHaveCount(4);
  await page.locator('.selection-tools button').click();
  await expect(page.locator('.live-tabs-filter-input')).toHaveValue('Engineering');
  await expect(page.locator('.picked')).toHaveCount(3);
});
test('send from search without a workspace switch and undo with the keyboard', async ({ page }) => {
  await page.goto('/newtab.html');
  const search = page.locator('.search-input');
  await search.fill('MDN');
  await search.press('Alt+Enter');
  await expect(page.locator('.route-row')).toHaveCount(4);
  await search.press('Escape');
  await expect(search).toHaveValue('MDN');
  await page.locator('.route-action').click();
  await search.press('2');
  await expect(page.locator('.open-transfer')).toContainText('Work');
  await expect(page.locator('.workspace-dot.active')).toHaveText('Daily');
  await page.keyboard.press('Control+z');
  await expect(page.locator('.open-transfer')).toHaveCount(0);
  await page.reload();
  await page.getByRole('tab', { name: 'Work' }).click();
  await expect(page.locator('.canvas-item')).toHaveCount(9);
});
test('landmark choices follow the workspace through reload and keyboard navigation', async ({ page }) => {
  await page.goto('/newtab.html');
  const work = page.getByRole('tab', { name: 'Work' });
  await work.click({ button: 'right' });
  await page.getByRole('button', { name: 'Glacier' }).click();
  await expect(work.locator('svg[data-stamp]')).toHaveAttribute('data-stamp', 'ice');
  await page.reload();
  await expect(work.locator('svg[data-stamp]')).toHaveAttribute('data-stamp', 'ice');
  await work.focus();
  await page.keyboard.press('End');
  await expect(page.locator('.workspace-dot.active')).toHaveText('Travel');
});
test('empty destination, long title, missing icons and 48 items fit on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.addInitScript((spaces) => {
    spaces[1].name = '仕事と参考資料'.repeat(32);
    spaces[1].items = Array.from({ length: 48 }, (_, i) => ({
      cachedTitle: '无图标'.repeat(40),
      cachedUrl: 'https://example.test/' + i,
      x: i % 12,
      y: Math.floor(i / 12),
      instanceId: 'link-' + i,
    }));
    spaces[2].items = [];
    localStorage.setItem(
      'tavre_config',
      JSON.stringify({
        schemaVersion: 3,
        workspaceSettings: { activeWorkspaceId: spaces[1].id },
        workspaces: spaces,
        settings: { language: 'ja' },
      })
    );
  }, demoWorkspaces);
  await page.goto('/newtab.html#organize');
  await expect(target(page, 'work').locator('.mini-item')).toHaveCount(48);
  await expect(target(page, 'travel').locator('.empty-note')).toBeVisible();
  expect(
    await page
      .locator('html,.overview,.gallery,.target,.target-label,.live-tabs-panel')
      .evaluateAll((nodes) => nodes.filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.className))
  ).toEqual([]);
});

test('file a bookmark, undo, and edit its title in the demo without touching browser data', async ({ page }) => {
  await page.goto('/newtab.html');
  await page.locator('.search-library-button').click();
  const link = page.locator('.drawer-item[title="Figma"]');
  const folder = page.locator('[data-folder="1"]');
  await link.dragTo(folder, { steps: 10 });
  await expect(page.locator('.receipt')).toContainText('Daily');
  await folder.click();
  await expect(link).toBeVisible();
  await page.locator('.receipt button').click();
  await expect(link).toHaveCount(0);
  await page.locator('[data-folder="5"]').click();
  await link.click({ button: 'right' });
  await page.locator('.context-menu').getByText('Edit', { exact: true }).click();
  await page.locator('#title').fill('Design review');
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await page.reload();
  await page.locator('.search-input').fill('Design review');
  await expect(page.locator('[data-result-kind=bookmark]')).toHaveCount(1);
});
test('settings finder opens the matching section, Escape closes, and the dialog returns focus', async ({ page }) => {
  await page.goto('/newtab.html');
  const toggle = page.getByRole('button', { name: 'Settings', exact: true });
  await toggle.click();
  const finder = page.getByRole('searchbox', { name: 'Find a setting' });
  await finder.fill('wallpaper');
  await finder.press('Enter');
  await expect(page.locator('.wallpaper-gallery')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
});

test('settings mounts pages on demand, keeps in-dialog drafts and drops them on close', async ({ page }) => {
  await page.goto('/newtab.html');
  const settings = page.getByRole('button', { name: 'Settings', exact: true });
  await settings.click();
  const dialog = page.locator('.setting-dialog');
  const host = dialog.getByRole('textbox', { name: 'WebDAV Host' });
  await expect(dialog.locator('.wallpaper-gallery, .webdav-content')).toHaveCount(0);
  const finder = dialog.getByRole('searchbox');
  await finder.fill('WebDAV Host');
  await finder.press('Enter');
  await expect(host).toBeInViewport();
  await host.fill('https://draft.example/');
  await dialog.getByRole('button', { name: 'General' }).click();
  await dialog.getByRole('button', { name: 'WebDAV Sync' }).click();
  await expect(host).toHaveValue('https://draft.example/');
  await page.keyboard.press('Escape');
  await settings.click();
  await expect(dialog.locator('.webdav-content')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'WebDAV Sync' }).click();
  await expect(host).toHaveValue('');
});

test('a fresh desktop follows UTC sunlight across workspaces and themes without opening the atlas', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-03-21T03:59:30Z') });
  await page.goto('/newtab.html');
  await expect(page.locator('html')).toHaveAttribute('data-landscape', 'orbit');
  const mask = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--sun-mask'));
  await expect.poll(mask).toContain('data:image/png');
  const start = await mask();
  await page.getByRole('tab', { name: 'Work' }).hover();
  await expect(page.locator('.workspace-transfer-preview .mini-scene')).toBeVisible();
  await page.keyboard.press('Alt+2');
  await expect(page.locator('.workspace-dot.active')).toHaveText('Work');
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await mask()).toBe(start);
  await page.clock.fastForward(31000);
  await expect.poll(mask).not.toBe(start);
  await page.clock.fastForward(12 * 3600000);
  await expect(page.locator('.orbit-dayside')).toHaveCount(1);
  expect(await mask()).not.toBe(start);
  await expect(page.locator('.atlas')).toHaveCount(0);
});

test('dropping on plus creates only the intended items and can be undone from the original space', async ({ page }) => {
  await page.goto('/newtab.html');
  const add = page.locator('.workspace-add');
  const item = page.locator('[data-item-id="demo-item-youtube"]');
  const preview = page.locator('.workspace-transfer-preview .increase');
  const pin = page.locator('.dock-item[title="Discord"]');
  for (const source of [item, pin]) {
    await source.hover();
    await page.mouse.down();
    const box = await add.boundingBox();
    await page.mouse.move(box.x + 5, box.y + 8, { steps: 9 });
    await page.mouse.move(box.x + 7, box.y + 9);
    await expect(preview).toHaveText('+1');
    await page.mouse.up();
    await expect(page.getByRole('tab')).toHaveCount(4);
    await expect(page.locator('.workspace-dot.active')).toHaveText('Daily');
    await expect(item).toHaveCount(source === item ? 0 : 1);
    await expect(pin).toBeVisible();
    await expect(page.locator('[data-transfer-hover], .drag-ghost')).toHaveCount(0);
    await page.locator('.undo-transfer').click();
    await expect(page.getByRole('tab')).toHaveCount(3);
    await expect(item).toBeVisible();
  }
});

test('a canvas drop uses its preview position and undo restores the original cell', async ({ page }) => {
  await page.goto('/newtab.html');
  const item = page.locator('[data-item-id="demo-item-youtube"]');
  await expect(item).toBeVisible();
  await page.waitForTimeout(350);
  const start = await item.boundingBox();
  await page.mouse.move(start.x + 12, start.y + 18);
  await page.mouse.down();
  await page.mouse.move(start.x - 184, start.y + 17, { steps: 6 });
  const ghost = await page.locator('.drag-ghost .canvas-item').boundingBox();
  expect(Math.abs(ghost.x + 12 - (start.x - 184))).toBeLessThan(2);
  const preview = await page.locator('.drop-preview').boundingBox();
  await page.mouse.up();
  await expect(page.locator('.undo-transfer')).toBeVisible();
  await expect
    .poll(async () => Math.abs((await item.boundingBox()).x + start.width / 2 - preview.x - preview.width / 2))
    .toBeLessThan(2);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => Math.abs((await item.boundingBox()).x - start.x)).toBeLessThan(1);
});

test('workspace order follows a drop or Shift + arrow and survives reload without switching desks', async ({
  page,
}) => {
  await page.goto('/newtab.html');
  const daily = page.getByRole('tab', { name: 'Daily' });
  const travel = page.getByRole('tab', { name: 'Travel' });
  const labels = page.locator('.workspace-dot');
  await daily.dragTo(travel);
  await expect(labels).toHaveText(['Work', 'Travel', 'Daily']);
  await daily.press('Shift+ArrowLeft');
  await expect(labels).toHaveText(['Work', 'Daily', 'Travel']);
  await page.reload();
  await expect(labels).toHaveText(['Work', 'Daily', 'Travel']);
  await expect(daily).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('[data-insert]')).toHaveCount(0);
});

test('large collections can filter destinations, assign by the visible number and undo', async ({ page }) => {
  await page.addInitScript((spaces) => {
    for (let i = 3; i < 23; i++)
      spaces.push({ ...spaces[2], id: 'space-' + i, order: i, items: [], name: 'Studio ' + i });
    localStorage.setItem(
      'tavre_config',
      JSON.stringify({ schemaVersion: 3, workspaceSettings: { activeWorkspaceId: spaces[0].id }, workspaces: spaces })
    );
  }, demoWorkspaces);
  await page.goto('/newtab.html#organize');
  await entry(page, 101).locator('.pick').click();
  const filter = page.locator('.space-filter');
  await filter.fill('no matches');
  await expect(page.locator('.no-match')).toBeVisible();
  await filter.press('Escape');
  await expect(page.locator('.picked')).toHaveCount(1);
  await filter.fill('studio 21');
  await filter.press('Alt+1');
  const link = page.locator('[data-target=space-21] .mini-item');
  await expect(link).toHaveCount(1);
  await page.locator('.undo-transfer').click();
  await expect(link).toHaveCount(0);
});

test('the opening frame accepts presses on both panes, including the far edges', async ({ page }) => {
  await page.goto('/newtab.html');
  await page.waitForSelector('.live-tabs-trigger');
  const hits = await page.evaluate(async () => {
    document.querySelector('.live-tabs-trigger').click();
    await new Promise(requestAnimationFrame);
    return ['.pick', '[data-target=demo-work]', '.exit'].map((selector) => {
      const node = document.querySelector('.live-tabs-panel ' + selector);
      const box = node.getBoundingClientRect();
      return node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
    });
  });
  expect(hits).toEqual([true, true, true]);
});

test('the library keeps nested counts and search context while only rendering a window of a large folder', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const links = Array.from({ length: 1200 }, (_, i) => ({
      id: 'item-' + i,
      title: 'Entry ' + i,
      url: 'https://www.google.com/group/' + Math.floor(i / 2) + '#' + i,
    }));
    localStorage.setItem(
      'tavre.demo.bookmarks',
      JSON.stringify([
        {
          id: 'root',
          title: 'Archive',
          children: [
            { id: 'internal', title: 'Local', children: [{ id: 'local', url: 'chrome://newtab/', title: 'Internal' }] },
            { id: 'valid', title: 'Group', children: links },
          ],
        },
      ])
    );
  });
  await page.goto('/newtab.html');
  await page.locator('.search-library-button').click();
  await expect(page.locator('.drawer-name').first()).toHaveText('Internal');
  await expect(page.locator('.drawer-name').nth(1)).toHaveText('Entry 0');
  expect(await page.locator('.drawer-entry').count()).toBeLessThan(100);
  await page.locator('button[data-folder=root]').click();
  await expect(page.locator('.drawer-entry[data-folder=internal] [data-testid=folder-row-import-btn]')).toHaveCount(0);
  await expect(page.getByTestId('import-folder-btn')).toHaveAttribute('title', 'First 48 of 600 links');
  await page.locator('.drawer-entry[data-folder=valid] .drawer-item').click();
  await expect(page.getByTestId('import-folder-btn')).toHaveAttribute('title', 'First 48 of 600 links');
  await page.locator('.drawer-search input').fill('Entry 1199');
  await expect(page.locator('.drawer-name')).toHaveText('Entry 1199');
  await expect(page.locator('.drawer-domain')).toHaveText('Group · google.com');
});

test('organizer extends before the scroll edge and keeps keyboard and bulk selection across batches', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const links = Array.from({ length: 120 }, (_, i) => ({
      id: 'link-' + i,
      title: 'Link ' + i,
      url: 'https://www.google.com/path/' + i,
    }));
    links.push({ id: 'internal', title: 'System', url: 'chrome://newtab/' });
    localStorage.setItem('tavre.demo.bookmarks', JSON.stringify([{ id: 'links', title: 'Links', children: links }]));
  });
  await page.goto('/newtab.html#organize');
  const tab = page.locator('[data-source=bookmarks]');
  await expect(tab.locator('span')).toHaveText('120');
  await tab.click();
  const items = page.locator('.live-tab-row');
  const list = page.locator('.live-tabs-list');
  await expect(items).toHaveCount(16);
  await list.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(items).toHaveCount(32);
  const find = page.locator('.live-tabs-filter-input');
  await find.focus();
  for (let i = 0; i < 34; i++) await page.keyboard.press('ArrowDown');
  await expect(page.locator('[data-entry="bookmark:link-33"]')).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.locator('.picked')).toHaveCount(1);
  await page.locator('.select-all').click();
  await expect(page.locator('.overview footer')).toContainText('120 selected');
  await page.locator('.selection-tools button').click();
  await expect(page.locator('.review-heading span')).toHaveText('120');
  await page.locator('.selection-tools button').click();
  await expect(page.locator('[data-entry="bookmark:link-33"]')).toBeInViewport();
  await page.locator('.select-all').click();
  await expect(page.locator('.picked')).toHaveCount(0);
});
