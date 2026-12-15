import { expect, test } from '@playwright/test';

test('search keeps the pointer, keyboard and transfer on one specific result', async ({ page }) => {
  await page.goto('/newtab.html');
  const input = page.locator('.search-input');
  await input.fill('not');
  const tabs = page.locator('[data-result-kind="tab"] .result-url');
  await expect(tabs).toHaveCount(2);
  expect(await tabs.first().innerText()).not.toBe(await tabs.last().innerText());
  const trip = page.locator('[data-result-kind="workspace-link"]');
  await trip.locator('.result-title').hover();
  await expect(trip).toHaveAttribute('aria-current', 'true');
  await input.press('ArrowUp');
  await expect(page.locator('.selected .result-url')).toHaveText(await tabs.last().innerText());
  await trip.locator('.route-action').click();
  await expect(page.locator('.route-head strong')).toContainText('Kyoto');
  await input.press('Escape');
  await expect(trip).toHaveAttribute('aria-current', 'true');
  for (const key of ['ArrowDown', 'Escape', 'Enter']) {
    expect(
      await input.evaluate(
        (el, key) =>
          el.dispatchEvent(new KeyboardEvent('keydown', { key, isComposing: true, bubbles: true, cancelable: true })),
        key
      )
    ).toBe(true);
  }
  await expect(trip).toHaveAttribute('aria-current', 'true');
  await input.fill('a');
  for (let i = 0; i < 15; i++) await input.press('ArrowDown');
  const scroll = () => page.locator('.canvas-results').evaluate((el) => el.scrollTop);
  expect(await scroll()).toBeGreaterThan(0);
  await input.fill('o');
  expect(await scroll()).toBe(0);
  await expect(page.locator('.result-row').first()).toHaveAttribute('aria-current', 'true');
});

async function manyBookmarks(page) {
  const children = Array.from({ length: 400 }, (_, i) => ({
    id: 'b' + i,
    title: 'Article ' + i,
    url: 'https://example.org/doc/' + i,
  }));
  const tree = [
    { id: '1', title: 'Research', children },
    { id: '2', title: 'Reading', children: [{ id: 'notes', title: 'Notebook', url: 'https://example.org/notes' }] },
  ];
  await page.route('**/src/newtab/bookmarks/demo.js*', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `export const demoBookmarks=${JSON.stringify(tree)}; export const demoWorkspaces=[]; export default demoBookmarks;`,
    })
  );
}

test('library returns to the same place after global search and arrow keys reach unmounted items', async ({ page }) => {
  await manyBookmarks(page);
  await page.goto('/newtab.html');
  const opener = page.locator('.dock-launchpad-btn');
  await opener.focus();
  await opener.press('Enter');
  const search = page.locator('.drawer-search input');
  await expect(search).toBeFocused();
  await page.locator('.drawer-sidebar [data-folder="1"]').click();
  const grid = page.locator('.drawer-content');
  await grid.evaluate((el) => (el.scrollTop = 3000));
  await expect(page.locator('.drawer-name').first()).not.toHaveText('Article 0');
  await search.fill('Notebook');
  await expect(page.locator('.drawer-title')).toHaveText('All Bookmarks');
  await expect(page.locator('.drawer-domain')).toContainText('Reading');
  await search.fill('');
  await expect(page.locator('.drawer-title')).toHaveText('Research');
  await expect.poll(() => grid.evaluate((el) => el.scrollTop)).toBe(3000);
  await search.press('ArrowUp');
  await expect(page.locator('.drawer-item:focus')).toHaveAttribute('title', 'Article 399');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.drawer-item:focus')).toHaveAttribute('title', 'Article 398');
  await page.keyboard.press('/');
  await expect(search).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
});

test.describe('touch in the library', () => {
  test.use({ hasTouch: true, viewport: { width: 900, height: 680 } });
  test('scrolling titles never drops a bookmark, icons can be filed and undone', async ({ page }) => {
    await page.goto('/newtab.html');
    await page.locator('.dock-launchpad-btn').tap();
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, x = 0, y = 0) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const first = page.locator('.drawer-item').first();
    const { x, y } = await first.boundingBox();
    await touch('touchStart', x + 100, y + 24);
    for (let i = 1; i <= 5; i++) await touch('touchMove', x + 100, y + 24 - i * 21);
    await touch('touchEnd');
    await expect.poll(() => page.locator('.drawer-content').evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expect(page.locator('.drawer-drag-preview')).toHaveCount(0);
    await page.locator('.drawer-sidebar [data-folder="1"]').tap();
    const icon = await page.locator('.touch-grip').first().boundingBox();
    const to = await page.locator('.drawer-sidebar [data-folder="2"]').boundingBox();
    await touch('touchStart', icon.x + 14, icon.y + 12);
    await touch('touchMove', to.x + 26, to.y + 20);
    await expect(page.locator('.drawer-sidebar .landing')).toHaveCount(1);
    await touch('touchEnd');
    await expect(page.locator('.drawer-entry')).toHaveCount(5);
    await page.locator('.receipt button').tap();
    await expect(page.locator('.drawer-entry')).toHaveCount(6);
    await expect(page.locator('.drawer-drag-preview,.landing')).toHaveCount(0);
  });
});

test('edge brushing scrolls only during a held gesture and Escape restores both scroll and selection', async ({
  page,
}) => {
  await manyBookmarks(page);
  await page.goto('/newtab.html#organize');
  await page.locator('[data-source=bookmarks]').click();
  const list = page.locator('.live-tabs-list');
  const box = await list.boundingBox();
  const first = page.locator('.pick').first();
  const { x, y, width, height } = await first.boundingBox();
  const start = async () => {
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();
  };
  await start();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('.picked')).toHaveCount(0);
  for (const cancel of [true, false]) {
    await start();
    await page.mouse.move(x + width / 2, box.y + box.height + 4, { steps: 3 });
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(185);
    await expect.poll(() => page.locator('.picked').count()).toBeGreaterThan(9);
    expect(await list.boundingBox()).toEqual(box);
    if (cancel) await page.keyboard.press('Escape');
    await page.mouse.up();
    if (cancel) {
      await expect(page.locator('.picked')).toHaveCount(0);
      expect(await list.evaluate((el) => el.scrollTop)).toBe(0);
    }
  }
  const top = await list.evaluate((el) => el.scrollTop);
  const review = page.locator('.selection-tools button');
  await review.click();
  await expect(page.locator('.review-heading')).toBeVisible();
  await review.click();
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(top);
});

test('selection does not move tab controls or a destination on small or wide windows', async ({ page }) => {
  await page.goto('/newtab.html#organize');
  for (const width of [1440, 775, 390]) {
    await page.setViewportSize({ width, height: 850 });
    const list = page.locator('.live-tabs-list'),
      destination = page.locator('.target').first();
    const bounds = await list.boundingBox(),
      dest = await destination.boundingBox();
    await page.locator('.pick').first().click();
    const after = await list.boundingBox();
    expect(
      Math.abs(after.height - bounds.height),
      'list at ' + width + ': ' + JSON.stringify([bounds, after])
    ).toBeLessThan(1);
    expect(await destination.boundingBox()).toEqual(dest);
    await page.keyboard.press('Escape');
  }
});

test('the search panel stays above the Dock after resizing and keeps five Japanese results readable', async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ locale: 'ja-JP', baseURL });
  try {
    await page.goto('/newtab.html');
    await page.locator('.search-input').fill('not');
    await expect(page.locator('.result-row')).toHaveCount(5);
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height });
      const panel = page.locator('.canvas-results');
      await expect
        .poll(() =>
          panel.evaluate(
            (el) =>
              el.scrollWidth <= el.clientWidth &&
              el.getBoundingClientRect().bottom < document.querySelector('.dock-shell').getBoundingClientRect().top
          )
        )
        .toBe(true);
      if (height >= 844) expect(await panel.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
    }
  } finally {
    await page.close();
  }
});
