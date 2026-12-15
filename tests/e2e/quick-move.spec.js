import { test, expect } from '@playwright/test';
import { demoWorkspaces } from '../../src/newtab/bookmarks/demo.js';

async function pointAt(page, locator) {
  const box = await locator.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 });
}

async function holdOver(page, item, target) {
  await expect(item).toBeVisible();
  await item.hover();
  await page.mouse.down();
  await pointAt(page, target);
  await expect(target).toHaveAttribute('data-transfer-hover', '');
  const ghost = page.locator('.drag-ghost.landing .canvas-item');
  await expect(ghost).toBeVisible();
  await expect
    .poll(async () => {
      const [tile, tab] = await Promise.all([ghost.boundingBox(), target.boundingBox()]);
      return Math.abs(tile.x + tile.width / 2 - tab.x - tab.width / 2) < 3 && tile.y > tab.y + tab.height;
    })
    .toBe(true);
  await expect(page.locator('.drop-preview')).toHaveCount(0);
}

test('dragging a tile highlights only the destination, Escape cancels through pointer release', async ({ page }) => {
  await page.goto('/newtab.html');
  const item = page.locator('[data-item-id="demo-item-youtube"]');
  const daily = page.getByRole('tab', { name: 'Daily' });
  const work = page.getByRole('tab', { name: 'Work' });
  const travel = page.getByRole('tab', { name: 'Travel' });
  const preview = page.locator('.workspace-transfer-preview');
  await work.hover();
  await expect(preview.locator('.preview-title strong')).toHaveText('Work');
  await expect(preview.locator('.increase')).toHaveCount(0);
  const width = (await work.boundingBox()).width;
  await holdOver(page, item, work);
  await expect(preview.locator('.increase')).toHaveText('+1');
  expect((await work.boundingBox()).width).toBe(width);
  await pointAt(page, daily);
  await expect(page.locator('[data-transfer-hover]')).toHaveCount(0);
  await expect(preview).toHaveCount(0);
  await pointAt(page, travel);
  await expect(travel).toHaveAttribute('data-transfer-hover', '');
  await expect(preview.locator('.preview-title strong')).toHaveText('Travel');
  await page.keyboard.press('Escape');
  await expect(page.locator('.drag-ghost, [data-transfer-hover]')).toHaveCount(0);
  await expect(preview).toHaveCount(0);
  await pointAt(page, work);
  await page.mouse.up();
  await expect(daily).toHaveAttribute('aria-selected', 'true');
  await expect(item).toBeVisible();
  await expect(page.locator('.transfer-notice')).toHaveCount(0);
  await work.click({ button: 'right' });
  await expect(page.locator('.workspace-menu')).toBeVisible();
});

test('a duplicate shows a blocked preview and stays in its original workspace', async ({ page }) => {
  await page.goto('/newtab.html');
  const github = page.locator('[data-item-id="demo-item-github"]');
  const work = page.getByRole('tab', { name: 'Work' });
  await holdOver(page, github, work);
  await expect(page.locator('.workspace-transfer-preview.is-blocked')).toBeVisible();
  // A horizontal SVG stroke has a zero-height bounding box even when painted.
  await expect(work.locator('.space-icon')).toBeVisible();
  await expect(work.locator('.blocked-symbol')).toHaveCSS('display', 'block');
  await expect(work.locator('.drop-symbol')).toHaveCSS('display', 'none');
  await page.mouse.up();
  await expect(page.locator('.transfer-notice')).toBeVisible();
  await expect(page.locator('.undo-transfer')).toHaveCount(0);
  await expect(github).toBeVisible();
});

test('moving between workspaces on a packed board can be undone without changing saved cells', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/newtab.html');
  const item = page.locator('[data-item-id="demo-item-youtube"]');
  const work = page.getByRole('tab', { name: 'Work' });
  await holdOver(page, item, work);
  await expect(page.locator('.drag-ghost')).toHaveCSS('transition-duration', '0s');
  await page.mouse.up();
  await expect(page.locator('.undo-transfer')).toBeVisible();
  await expect(item).toHaveCount(0);
  await expect(work).toHaveAttribute('aria-selected', 'false');
  await page.locator('.undo-transfer').click();
  await expect(item).toBeVisible();
  await page.reload();
  await expect(item).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('tavre_config')).workspaces);
  const copies = saved.flatMap((space) => space.items).filter((entry) => entry.bookmarkId === 'demo-youtube');
  const { x, y, size } = demoWorkspaces[0].items.find((entry) => entry.bookmarkId === 'demo-youtube');
  expect(copies).toMatchObject([{ x, y, size }]);
});

test('a widget moves and retains its configuration, a Dock shortcut copies and stays pinned', async ({ page }) => {
  await page.clock.install();
  await page.goto('/newtab.html');
  const work = page.getByRole('tab', { name: 'Work' });
  const travel = page.getByRole('tab', { name: 'Travel' });
  await work.click();
  const clock = page.locator('[data-item-id="demo-wc-tokyo"]');
  await holdOver(page, clock, travel);
  await page.mouse.up();
  await expect(clock).toHaveCount(0);
  // Re-enter the drop target and let the delayed hover preview fire before using the notice.
  await page.mouse.move(0, 0);
  await expect(page.locator('.workspace-transfer-preview')).toHaveCount(0);
  await travel.hover();
  await page.clock.fastForward(500);
  await expect(page.locator('.transfer-notice')).toHaveCSS('pointer-events', 'auto');
  await page.locator('.open-transfer').click();
  await expect(travel).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.widget-item')).toContainText('Tokyo');
  const pin = page.locator('.dock-item[title="Discord"]');
  await pin.dragTo(work);
  await expect(page.locator('.open-transfer')).toBeVisible();
  await expect(page.locator('[data-transfer-hover]')).toHaveCount(0);
  await page.locator('.open-transfer').click();
  await expect(work).toHaveAttribute('aria-selected', 'true');
  await expect(pin).toBeVisible();
  await expect(page.locator('.canvas-item[aria-label="Discord"]')).toHaveCount(1);
});

test('a legacy card in the former clock area follows the pointer on a full-size board', async ({ page }) => {
  await page.setViewportSize({ width: 1675, height: 921 });
  await page.addInitScript(() => {
    if (localStorage.getItem('tavre_config')) return;
    localStorage.setItem(
      'tavre_config',
      JSON.stringify({
        schemaVersion: 3,
        settings: { showClock: true },
        workspaceSettings: { activeWorkspaceId: 'daily' },
        workspaces: [
          {
            id: 'daily',
            name: 'Daily',
            items: [
              {
                instanceId: 'legacy',
                x: 5,
                y: 0,
                size: 'icon',
                cachedUrl: 'https://fixture.test/link',
                cachedTitle: 'Fixture',
              },
            ],
          },
        ],
      })
    );
  });
  await page.goto('/newtab.html');
  const tile = page.locator('[data-item-id=legacy]');
  const plane = page.locator('.board-plane');
  await expect(tile).toBeVisible();
  await expect(plane).not.toHaveClass(/packed/);
  const grid = await plane.evaluate((el) => {
    const { x, y } = el.getBoundingClientRect(),
      style = getComputedStyle(el);
    return {
      x: x + parseFloat(style.getPropertyValue('--grid-origin-x')),
      y,
      size: parseFloat(style.getPropertyValue('--grid-size')),
    };
  });
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('tavre_config')).workspaces[0].items[0]);
  await expect.poll(async () => Math.round(((await tile.boundingBox()).x - grid.x) / grid.size)).toBe(5);
  expect(await stored()).toMatchObject({ x: 5, y: 0 });
  await tile.hover();
  await page.mouse.down();
  const x = grid.x + grid.size,
    y = grid.y + 2.5 * grid.size;
  await page.mouse.move(x, y, { steps: 8 });
  const preview = await page.locator('.drop-preview').boundingBox();
  expect(Math.abs(preview.x + preview.width / 2 - x)).toBeLessThan(1);
  expect(Math.abs(preview.y + preview.height / 2 - y)).toBeLessThan(1);
  await page.mouse.up();
  await expect.poll(stored).toMatchObject({ x: 0, y: 2 });
  await page.reload();
  await expect(tile).toBeVisible();
  expect(await stored()).toMatchObject({ x: 0, y: 2 });
});

for (const width of [1440, 390]) {
  test('card insertion previews, cancels and undoes the entire shift at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/newtab.html');
    const cards = ['google', 'youtube', 'github'].map((name) =>
      page.locator('[data-item-id="demo-item-' + name + '"]')
    );
    const [a, b, c] = cards;
    await expect(c).toBeVisible();
    await page.waitForTimeout(300);
    const boxes = await Promise.all(cards.map((card) => card.boundingBox()));
    const at = async (card, index) =>
      expect
        .poll(async () => {
          const r = await card.boundingBox(),
            target = boxes[index];
          return Math.hypot(r.x - target.x, r.y - target.y);
        })
        .toBeLessThan(1);
    const move = async (i) =>
      page.mouse.move(boxes[i].x + boxes[i].width / 2, boxes[i].y + boxes[i].height / 2, { steps: 6 });
    const saved = () => page.evaluate(() => localStorage.getItem('tavre_config'));
    const before = await saved();
    await a.hover();
    await page.mouse.down();
    await move(1);
    await at(b, 0);
    await move(2);
    await at(c, 1);
    await move(1);
    await at(c, 2);
    await at(b, 0);
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await at(b, 1);
    expect(await saved()).toEqual(before);
    await a.hover();
    await page.mouse.down();
    await move(2);
    await page.mouse.up();
    await at(a, 2);
    await at(b, 0);
    await at(c, 1);
    await expect(page.locator('.undo-transfer')).toBeVisible();
    await page.keyboard.press('Control+z');
    for (const [i, card] of cards.entries()) await at(card, i);
    await c.hover();
    await page.mouse.down();
    await move(0);
    await page.mouse.up();
    await at(c, 0);
    await expect(page.locator('.undo-transfer')).toBeVisible();
    await page.reload();
    await expect(a).toBeVisible();
    await at(c, 0);
    await at(a, 1);
    await at(b, 2);
  });
}
