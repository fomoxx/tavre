import { test, expect } from '@playwright/test';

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
];

async function seed(page, theme, settings = {}, placed = items) {
  await page.addInitScript(
    ({ items, theme, settings }) => {
      localStorage.setItem(
        'tavre_config',
        JSON.stringify({
          schemaVersion: 3,
          theme,
          settings: { language: 'en', ...settings },
          workspaceSettings: { activeWorkspaceId: 'w' },
          workspaces: [{ id: 'w', name: 'Development', items, updatedAt: 10 }],
        })
      );
    },
    { items: placed, theme, settings }
  );
  await page.route(/^https:\/\/(?:www\.google\.com\/s2\/|(?:[^/]+\.)?favicon\.im\/)/, (route) => route.abort());
  await page.goto('/newtab.html');
  await expect(page.locator('.canvas-item')).toHaveCount(placed.length);
}

const material = (page, selector) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const style = getComputedStyle(el);
      const [r, g, b, a = 1] = style.backgroundColor.match(/[\d.]+/g).map(Number);
      const text = style.color
        .match(/[\d.]+/g)
        .map(Number)
        .slice(0, 3);
      return { backdrop: style.backdropFilter, rgb: [r, g, b], alpha: a, text };
    });
const luminance = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

test('floating surfaces share one translucent glass material', async ({ page }) => {
  await seed(page, 'light');
  for (const selector of ['.search-container', '.dock-shell', '.workspace-switcher', '.canvas-item', '.icon-btn']) {
    const surface = await material(page, selector);
    expect(surface.backdrop, selector).toContain('blur');
    expect(surface.alpha, selector).toBeLessThan(1);
  }
  await page.locator('.search-input').fill('Vue');
  const results = await material(page, '.canvas-results');
  // A surface without a lens keeps its blur.
  expect(results.backdrop).toContain('blur');
  // Text-dense panels stay dense enough to read over the Canvas.
  expect(results.alpha).toBeGreaterThan(0.7);
});

test('static chrome bends the backdrop at its rim in Chromium', async ({ page }) => {
  await seed(page, 'light');
  for (const selector of ['.search-container', '.dock-shell', '.workspace-switcher']) {
    await expect
      .poll(() => page.locator(selector).evaluate((el) => getComputedStyle(el).backdropFilter), { message: selector })
      .toMatch(/^blur\(2px\).*url\("#glass-lens-\d+"\)$/);
  }
  const lens = await page.locator('.search-container').evaluate((el) => {
    const id = getComputedStyle(el).backdropFilter.match(/#(glass-lens-\d+)/)[1];
    const filter = document.getElementById(id);
    return {
      maps: filter.querySelectorAll('feImage[href^="data:image/png"]').length,
      passes: filter.querySelectorAll('feDisplacementMap').length,
      width: Number(filter.getAttribute('width')),
      surface: el.offsetWidth,
    };
  });
  expect(lens).toEqual({ maps: 8, passes: 3, width: lens.surface, surface: lens.surface });
});

test('hovering or pressing a tile keeps it in place, wherever it sits', async ({ page }) => {
  await seed(page, 'light', {}, [{ ...items[0], x: 12, y: 3 }]);
  const tile = page.locator('.canvas-item');
  // The board eases into its fitted scale after load; measure once nothing is moving.
  await page.waitForTimeout(300);
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
  const before = await tile.boundingBox();
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.waitForTimeout(400);
  const hovered = await tile.boundingBox();
  expect(Math.abs(hovered.x - before.x)).toBeLessThan(1);
  expect(Math.abs(hovered.y - before.y)).toBeLessThan(1);
  await page.mouse.down();
  await page.waitForTimeout(300);
  const pressed = await tile.boundingBox();
  // A press shrinks the tile about its own centre.
  expect(Math.abs(pressed.x + pressed.width / 2 - (before.x + before.width / 2))).toBeLessThan(1);
  await page.mouse.up();
});

test('a tile names itself with a single label once the pointer rests', async ({ page }) => {
  await seed(page, 'light');
  const tile = page.locator('.canvas-item');
  // No native tooltip competes with the glass label.
  expect(await tile.getAttribute('title')).toBeNull();
  const label = tile.locator('.item-title');
  const box = await tile.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(150);
  expect(Number(await label.evaluate((el) => getComputedStyle(el).opacity))).toBeLessThan(0.1);
  await expect.poll(() => label.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1);
});

test('the tint setting thins clear glass but keeps panels readable', async ({ page }) => {
  await seed(page, 'light', { glassTint: { light: 0, dark: 1 } });
  await page.locator('.search-input').fill('Vue');
  expect((await material(page, '.dock-shell')).alpha).toBe(0);
  const results = await material(page, '.canvas-results');
  expect(results.alpha).toBeGreaterThan(0.3);
  expect(results.backdrop).toContain('blur');
});

test('Settings follow the dark theme instead of a fixed white sheet', async ({ page }) => {
  await seed(page, 'dark');
  await page.locator('.workspace-toolbar .icon-btn').click();
  const dialog = await material(page, '.setting-dialog .command-dialog');
  expect(luminance(dialog.rgb)).toBeLessThan(0.3);
  expect(luminance((await material(page, '.setting-label')).text)).toBeGreaterThan(0.7);
  // Native GlassSelect controls take their colors from the same glass tokens.
  expect(luminance((await material(page, '.glass-select-value')).text)).toBeGreaterThan(0.7);
});

test('increased contrast replaces glass with opaque surfaces', async ({ page }) => {
  await page.emulateMedia({ contrast: 'more' });
  await seed(page, 'light');
  for (const selector of ['.search-container', '.dock-shell', '.canvas-item']) {
    const surface = await material(page, selector);
    expect(surface.backdrop, selector).toBe('none');
    expect(surface.alpha, selector).toBe(1);
  }
});
