import { test, expect } from '@playwright/test';
import { demoWorkspaces } from '../../src/newtab/bookmarks/demo.js';

const open = async (page) => {
  await page.goto('/newtab.html');
  await page.getByTestId('live-tabs-trigger').click();
  await expect(page.locator('.overview')).toBeVisible();
};
const space = (page, id) => page.locator('[data-target="demo-' + id + '"]');
const item = (page, id) => page.locator('[data-entry="' + id + '"]');
const saved = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('tavre_config')).workspaces.filter((s) => !s.deletedAt));

test('a single workspace gets a full-width preview above a compact, usable drop target', async ({ page }) => {
  await page.addInitScript((daily) => {
    localStorage.setItem(
      'tavre_config',
      JSON.stringify({
        schemaVersion: 3,
        theme: 'light',
        settings: { language: 'zh', wallpaper: { presetId: 'default' } },
        workspaceSettings: { activeWorkspaceId: daily.id },
        workspaces: [daily],
      })
    );
  }, demoWorkspaces[0]);
  await open(page);
  for (const viewport of [
    { width: 360, height: 740 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    const overflow = await page
      .locator('html, .live-tabs-panel, .overview, .gallery')
      .evaluateAll((nodes) => nodes.some((el) => el.scrollWidth > el.clientWidth));
    expect(overflow).toBe(false);
  }
  const create = page.locator('[data-target=new]');
  const preview = await space(page, 'daily').locator('.workspace-mini').boundingBox();
  const gallery = await page.locator('.gallery').boundingBox();
  const button = await create.boundingBox();
  expect(preview.width).toBeGreaterThan(gallery.width * 0.9);
  expect(button.y).toBeGreaterThanOrEqual(preview.y + preview.height);
  expect(button.height).toBeLessThan(preview.height / 2);
  const matched = space(page, 'daily').locator('.mini-item.located');
  await item(page, 'tab:102').hover();
  await expect(matched).toHaveAttribute('data-mini-id', 'demo-item-notion');
  await item(page, 'tab:105').hover();
  await expect(matched).toHaveCount(0);
  await item(page, 'tab:105').dragTo(create, { steps: 10 });
  await expect(page.locator('.overview .undo-transfer')).toBeVisible();
  const created = (await saved(page)).find((s) => s.id !== 'demo-daily');
  expect(created).toMatchObject({ items: [{ cachedTitle: 'Kyoto — Wikipedia' }] });
});

test('single rows use a rounded drag image outside the glass panel and groups keep their stack', async ({ page }) => {
  await open(page);
  // Native drag images are composited outside the page and are absent from page screenshots.
  await page.evaluate(() => {
    const original = DataTransfer.prototype.setDragImage;
    window.previews = [];
    DataTransfer.prototype.setDragImage = function (node, x, y) {
      window.previews.push({
        isolated: node.parentElement === document.body,
        clip: getComputedStyle(node).clipPath,
        title: node.querySelector('strong')?.textContent,
        stack: node.classList.contains('stack'),
      });
      original.call(this, node, x, y);
    };
  });
  const work = space(page, 'work');
  const notion = item(page, 'tab:102');
  await notion.locator('.pick').click();
  await notion.dragTo(work, { steps: 8 });
  await page.locator('.undo-transfer').click();
  await page.locator('[data-source=bookmarks]').click();
  await page.locator('.live-tabs-filter-input').fill('Engineering node');
  await item(page, 'bookmark:demo-nodejs').dragTo(work, { steps: 8 });
  await page.locator('.undo-transfer').click();
  await page.locator('[data-source=tabs]').click();
  await page.locator('.live-tabs-filter-input').clear();
  await notion.locator('.pick').click();
  await item(page, 'tab:105').locator('.pick').click();
  await notion.dragTo(work, { steps: 8 });
  await expect(work.locator('.mini-item')).toHaveCount(11);
  const rounded = { isolated: true, clip: 'inset(0px round 14px)' };
  expect(await page.evaluate(() => window.previews)).toMatchObject([
    { ...rounded, title: 'Notion' },
    rounded,
    { stack: true },
  ]);
  await expect(page.locator('.source-drag-preview')).toHaveCount(0);
});

test('mixed selection previews the deduplicated result and undoes only that transfer', async ({ page }) => {
  await open(page);
  await item(page, 'tab:102').locator('.pick').click();
  await item(page, 'tab:103').locator('.live-tab-main').click();
  await expect(page.getByTestId('sweep-tabs-btn')).toHaveCount(0);
  await page.locator('[data-source=bookmarks]').click();
  await page.locator('.live-tabs-filter-input').fill('Engineering node');
  await item(page, 'bookmark:demo-nodejs').locator('.live-tab-main').click();
  await expect(page.locator('.overview footer')).toContainText('3 selected');
  const work = space(page, 'work');
  await work.hover();
  await expect(work.locator('.delta')).toHaveText('+2');
  await expect(work.locator('.mini-item')).toHaveCount(11);
  await expect(page.locator('.workspace-dot.active')).toHaveText('Daily');
  await work.click();
  await expect(page.locator('.overview footer')).toContainText('1 skipped');
  await expect(page.getByTestId('live-tabs-trigger')).toContainText('5');
  const data = await saved(page);
  expect(data.find((s) => s.id === 'demo-work').items.slice(-2)).toMatchObject([
    { bookmarkId: '', cachedTitle: 'Notion' },
    { bookmarkId: 'demo-nodejs' },
  ]);
  await page.locator('.undo-transfer').click();
  await expect(work.locator('.mini-item')).toHaveCount(9);
  await page.reload();
  expect((await saved(page)).find((s) => s.id === 'demo-work').items).toHaveLength(9);
});
test('dragging from the mini canvas works in both directions, with undo and keyboard dismiss', async ({ page }) => {
  await open(page);
  const clock = page.locator('[data-mini-id=demo-wc-tokyo]');
  await clock.dragTo(space(page, 'daily'), { steps: 8 });
  await expect(space(page, 'daily').locator('[data-mini-id=demo-wc-tokyo]')).toHaveCount(1);
  await expect(page.locator('[data-item-id=demo-wc-tokyo]')).toBeVisible();
  await page.locator('.undo-transfer').click();
  await expect(space(page, 'work').locator('[data-mini-id=demo-wc-tokyo]')).toHaveCount(1);
  await item(page, 'tab:105').dragTo(space(page, 'work'), { steps: 8 });
  await expect(space(page, 'work').locator('.mini-item')).toHaveCount(10);
  await page.locator('.overview .undo-transfer').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.overview')).toHaveCount(0);
  await page.getByTestId('live-tabs-trigger').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.overview')).toHaveCount(0);
});
test('create from a selection on a phone, then undo without leaving a ghost workspace', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page);
  await item(page, 'tab:101').locator('.pick').click();
  await page.locator('[data-target=new]').click();
  await expect(page.locator('.workspace-dot')).toHaveCount(4);
  await expect(page.locator('.gallery .target')).toHaveCount(5);
  const overflow = await page
    .locator('.overview')
    .evaluate((el) => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight);
  expect(overflow).toBe(false);
  await page.locator('.undo-transfer').click();
  await expect(page.locator('.workspace-dot')).toHaveCount(3);
  await page.reload();
  await expect(page.locator('.workspace-dot.active')).toHaveText('Daily');
  expect(await saved(page)).toHaveLength(3);
});
test('search results can be dragged into another space and context menu preselects the right item', async ({
  page,
}) => {
  await page.goto('/newtab.html');
  const work = page.getByRole('tab', { name: 'Work', exact: true });
  await work.hover();
  await expect(page.locator('.workspace-transfer-preview .mini-item')).toHaveCount(9);
  await page.locator('.search-input').fill('MDN');
  await page.locator('[data-result-kind=bookmark]').first().dragTo(work);
  await expect(page.locator('.open-transfer')).toBeVisible();
  await page.locator('.undo-transfer').click();
  await page.locator('.search-input').fill('');
  await page.locator('[data-item-id=demo-item-youtube]').click({ button: 'right' });
  await page.getByRole('button', { name: 'Move to workspace', exact: true }).click();
  await expect(page.locator('[data-mini-id=demo-item-youtube]')).toHaveAttribute('aria-pressed', 'true');
  await space(page, 'travel').click();
  await expect(page.locator('[data-item-id=demo-item-youtube]')).toHaveCount(0);
  await page.locator('.undo-transfer').click();
  await expect(page.locator('[data-item-id=demo-item-youtube]')).toBeVisible();
});

test('demo overview link opens the real organizer with the original canvas intact', async ({ page }) => {
  await page.goto('/newtab.html#organize');
  await expect(page.locator('.overview')).toBeVisible();
  await expect(space(page, 'work').locator('.mini-item')).toHaveCount(9);
  await page.keyboard.press('Escape');
  await expect(page.locator('.overview')).toHaveCount(0);
  await expect(page.locator('.canvas-item')).toHaveCount(6);
  await page.locator('.search-input').fill('> organize');
  await page.locator('[data-result-kind=command] .result-open').first().click();
  await expect(page.getByTestId('live-tabs-trigger')).toHaveAttribute('aria-expanded', 'true');
  await item(page, 'tab:101').locator('.pick').click();
  await expect(page.locator('.overview footer')).toContainText('1 selected');
});

test('the organizer covers the whole desk while the sheet unfolds behind stationary controls', async ({ page }) => {
  await page.goto('/newtab.html');
  await page.getByTestId('live-tabs-trigger').waitFor();
  const stages = await page.evaluate(async () => {
    document.querySelector('.live-tabs-trigger').click();
    await new Promise(requestAnimationFrame);
    const panel = document.querySelector('.live-tabs-panel');
    const sheet = panel.querySelector('.organizer-sheet');
    const shade = document.querySelector('.desk-shade');
    const content = panel.querySelector('.overview');
    const animations = panel.parentElement.getAnimations({ subtree: true });
    for (const a of animations) a.pause();
    const capture = (fraction) => {
      for (const a of animations) a.currentTime = a.effect.getTiming().duration * fraction;
      const rect = sheet.getBoundingClientRect();
      return {
        top: rect.top,
        width: rect.width,
        shade: Number(getComputedStyle(shade).opacity),
        content: Number(getComputedStyle(content).opacity),
        controls: ['.pick', '.exit', '.target-label'].map((s) =>
          panel.querySelector(s).getBoundingClientRect().toJSON()
        ),
      };
    };
    const samples = [0, 0.4, 1].map(capture);
    for (const a of animations) a.finish();
    return samples;
  });
  const [start, middle, end] = stages;
  for (const key of ['top', 'width', 'shade', 'content']) {
    expect(start[key], key).toBeLessThan(middle[key]);
    expect(middle[key], key).toBeLessThan(end[key]);
  }
  expect(start.controls).toEqual(end.controls);
  expect(middle.controls).toEqual(end.controls);

  const shade = page.locator('.desk-shade');
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 740 },
  ]) {
    await page.setViewportSize(viewport);
    expect(await shade.boundingBox()).toEqual({ x: 0, y: 0, ...viewport });
    await expect(shade).toHaveCSS('background-image', 'none');
    await expect(shade).toHaveCSS('mask-image', 'none');
    expect(await shade.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
  }
  const settings = await page.locator('.workspace-toolbar .icon-btn').boundingBox();
  await page.mouse.click(settings.x + settings.width / 2, settings.y + settings.height / 2);
  await expect(shade).toHaveCount(0);
  await expect(page.locator('.command-dialog')).toHaveCount(0);
  await expect(page.getByTestId('live-tabs-trigger')).toBeFocused();
});

test('fast reopening reverses dismissal and reduced motion skips the organizer transition', async ({ page }) => {
  await open(page);
  const first = page.locator('.live-tabs-panel');
  await expect.poll(() => first.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
  const same = await first.evaluate(async (el) => {
    const trigger = document.querySelector('.live-tabs-trigger');
    el.querySelector('.exit').click();
    await new Promise(requestAnimationFrame);
    const leaving = el.querySelector('.organizer-sheet').getAnimations().length;
    trigger.click();
    await new Promise(requestAnimationFrame);
    return leaving > 0 && document.querySelector('.live-tabs-panel') === el;
  });
  expect(same).toBe(true);
  await expect(first).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(first.locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Tab');
  await expect(first.locator('[data-source=tabs]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(first).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByTestId('live-tabs-trigger').press('Enter');
  await expect(first).toBeFocused();
  expect(await first.evaluate((el) => el.parentElement.getAnimations({ subtree: true }).length)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(first).toHaveCount(0);
  await expect(page.getByTestId('live-tabs-trigger')).toBeFocused();
});

test('a drag can pass through the shade to a workspace and the next click only dismisses', async ({ page }) => {
  await open(page);
  const work = page.locator('.workspace-dot').filter({ hasText: 'Work' });
  const count = space(page, 'work').locator('.mini-item');
  await expect(count).toHaveCount(9);
  // The destination only becomes reachable after the browser fires dragstart.
  const box = await work.boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await item(page, 'tab:105').hover();
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 10 });
  await page.mouse.move(x + 1, y);
  await page.mouse.up();
  await expect(count).toHaveCount(10);
  await page.locator('.overview .undo-transfer').click();
  await expect(count).toHaveCount(9);
  await page.mouse.click(x, y);
  await expect(page.locator('.overview')).toHaveCount(0);
  await expect(page.locator('.workspace-dot.active')).toHaveText('Daily');
});

test('a large gallery mounts nearby previews without moving targets or losing keyboard access', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'tavre_config',
      JSON.stringify({
        schemaVersion: 3,
        workspaceSettings: { activeWorkspaceId: 'w0' },
        workspaces: Array.from({ length: 24 }, (_, i) => ({
          id: 'w' + i,
          order: i,
          name: 'Desk ' + i,
          items: [
            {
              instanceId: 'desk-item-' + i,
              cachedTitle: 'Doc ' + i,
              cachedUrl: 'https://fixture.test/' + i,
              x: 0,
              y: 0,
            },
          ],
        })),
      })
    );
  });
  await page.goto('/newtab.html');
  await page.getByTestId('live-tabs-trigger').click();
  const rows = page.locator('.gallery .target');
  await expect(rows).toHaveCount(25);
  await expect(rows.first().locator('.mini-item')).toHaveCount(1);
  expect(await page.locator('.gallery .mini-item').count()).toBeLessThan(12);
  const last = page.locator('[data-target="w23"]');
  const height = (await last.boundingBox()).height;
  await last.scrollIntoViewIfNeeded();
  await expect(last.locator('[data-mini-id="desk-item-23"]')).toBeVisible();
  expect((await last.boundingBox()).height).toBe(height);
  await rows.nth(12).locator('.target-label').focus();
  await expect(rows.nth(12).locator('.mini-item')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.gallery')).toHaveCount(0);
});

test('pressing the organizer prepares an inert sheet and releasing elsewhere discards it', async ({ page }) => {
  await page.goto('/newtab.html');
  const trigger = page.getByTestId('live-tabs-trigger');
  await trigger.hover();
  await page.mouse.down();
  await expect(page.locator('.organizer-layer[inert]')).toHaveCSS('opacity', '0');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await page.mouse.move(30, 220);
  await page.mouse.up();
  await expect(page.locator('.organizer-layer')).toHaveCount(0);
  await trigger.click();
  await expect(page.locator('.live-tabs-panel')).toBeFocused();
  await expect(page.locator('.organizer-layer')).not.toHaveAttribute('inert', '');
  await page.keyboard.press('Escape');
  await expect(page.locator('.organizer-layer')).toHaveCount(0);
});
