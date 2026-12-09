import { test, expect } from '@playwright/test';

const initialItems = [
  {
    instanceId: 'vue',
    bookmarkId: 'demo-vue',
    cachedTitle: 'Vue Documentation',
    cachedUrl: 'https://vuejs.org/',
    x: 0,
    y: 0,
    size: 'icon',
  },
];

async function seed(page, { items = initialItems, lang = 'en', mockOnline = true } = {}) {
  await page.addInitScript(
    ({ items, lang }) => {
      localStorage.setItem(
        'tavre_config',
        JSON.stringify({
          schemaVersion: 3,
          workspaceSettings: { activeWorkspaceId: 'w' },
          workspaces: [{ id: 'w', name: 'Development', items, updatedAt: 10 }],
          settings: { language: lang },
        })
      );
      localStorage.setItem('tavre_lang', lang);
    },
    { items, lang }
  );
  await page.route(/^https:\/\/(?:www\.google\.com\/s2\/|(?:[^/]+\.)?favicon\.im\/)/, (route) => route.abort());
  await page.route(/^https:\/\/geocoding-api\.open-meteo\.com\/v1\/search/, (route) => {
    if (!mockOnline) return route.abort();
    const url = new URL(route.request().url());
    const name = (url.searchParams.get('name') || '').toLowerCase();
    const results = name.includes('reykjavik')
      ? [
          {
            id: 3413829,
            name: 'Reykjavik',
            country: 'Iceland',
            admin1: 'Capital Region',
            timezone: 'Atlantic/Reykjavik',
          },
        ]
      : [];
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ results }),
    });
  });
  await page.goto('/newtab.html');
  await expect(page.locator('.canvas-item')).toHaveCount(items.length);
}

const storedItems = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('tavre_config')).workspaces[0].items);

test('adds World Time widget from Settings, resizes 2x1 <-> 2x2, drags on grid and rejects Search region', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await seed(page);
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Widgets', exact: true }).click();
  await expect(page.locator('.widget-card-title')).toHaveText(['World Time', 'Timestamp', 'Countdown']);
  await page
    .locator('.widget-card')
    .filter({ hasText: 'World Time' })
    .getByRole('button', { name: 'Add to Workspace', exact: true })
    .click();
  await expect(page.locator('.placed-row')).toHaveCount(1);
  await page.keyboard.press('Escape');

  const widget = page.locator('.canvas-item.widget-item');
  await expect(widget).toHaveCount(1);
  await expect(widget).toHaveClass(/wide/);
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);

  // 2x1 default size at comfortable 96px grid with 6px inset = 180 x 84
  const wideBox = await widget.boundingBox();
  expect(Math.round(wideBox.width)).toBe(180);
  expect(Math.round(wideBox.height)).toBe(84);

  // Shares liquid glass tile surface (translucent + backdrop blur)
  const surface = await widget.evaluate((el) => {
    const style = getComputedStyle(el);
    const [, , , a = 1] = style.backgroundColor.match(/[\d.]+/g).map(Number);
    return { backdrop: style.backdropFilter, alpha: a };
  });
  expect(surface.backdrop).toContain('blur');
  expect(surface.alpha).toBeLessThan(1);

  // Right-click menu has widget actions and no URL Open action
  await widget.click({ button: 'right' });
  const menu = page.locator('.canvas-menu');
  await expect(menu.getByRole('button', { name: 'Configure widget', exact: true })).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Resize to 2×2', exact: true })).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Open', exact: true })).toHaveCount(0);
  await menu.getByRole('button', { name: 'Resize to 2×2', exact: true }).click();

  await expect(widget).toHaveClass(/large/);
  const largeBox = await widget.boundingBox();
  expect(Math.round(largeBox.width)).toBe(180);
  expect(Math.round(largeBox.height)).toBe(180);

  await expect.poll(async () => (await storedItems(page)).find((item) => item.kind === 'widget')?.size).toBe('large');

  // Drag widget by 2 grid cells horizontally
  const startBox = await widget.boundingBox();
  const beforeItem = (await storedItems(page)).find((item) => item.kind === 'widget');
  await page.mouse.move(startBox.x + 30, startBox.y + 30);
  await page.mouse.down();
  await page.mouse.move(startBox.x + 30 + 96 * 2, startBox.y + 30, { steps: 8 });
  await page.mouse.up();

  await expect
    .poll(async () => (await storedItems(page)).find((item) => item.kind === 'widget')?.x)
    .toBe(beforeItem.x + 2);

  // Dragging onto Search reserved region drops nowhere and restores origin
  const movedBox = await widget.boundingBox();
  const afterDrag = (await storedItems(page)).find((item) => item.kind === 'widget');
  const searchBox = await page.locator('.search-input').boundingBox();
  await page.mouse.move(movedBox.x + 30, movedBox.y + 30);
  await page.mouse.down();
  await page.mouse.move(searchBox.x + 30, searchBox.y + 20, { steps: 8 });
  await expect(page.locator('.drop-preview')).toHaveCount(0);
  await page.mouse.up();

  const afterRejected = (await storedItems(page)).find((item) => item.kind === 'widget');
  expect(afterRejected.x).toBe(afterDrag.x);
  expect(afterRejected.y).toBe(afterDrag.y);
  expect(errors).toEqual([]);
});

test('configures World Time properties via local + synthetic Open-Meteo online search and persists props', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await seed(page, {
    items: [
      ...initialItems,
      {
        instanceId: 'wc-1',
        kind: 'widget',
        widgetType: 'world-clock',
        x: 1,
        y: 0,
        size: 'wide',
        props: { cityId: 'beijing', timezone: 'Asia/Shanghai', hour12: false, showSeconds: false },
      },
    ],
  });
  await page.setViewportSize({ width: 1440, height: 900 });

  const widget = page.locator('[data-item-id="wc-1"]');
  await widget.click({ button: 'right' });
  await page.getByRole('button', { name: 'Configure widget', exact: true }).click();

  const dialog = page.locator('.widget-config-dialog');
  await expect(dialog).toBeVisible();

  // Search local city and verify pressing Enter inside search selects instead of closing dialog
  const citySearch = page.locator('#wc-city-search');
  await citySearch.fill('Tokyo');
  await citySearch.press('Enter');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.wc-preview-city')).toHaveText('Tokyo');

  // Search online via synthetic Open-Meteo mock
  await citySearch.fill('Reykjavik');
  const onlineOption = dialog.locator('.wc-city-row').filter({ hasText: 'Reykjavik' }).filter({ hasText: 'Online' });
  await expect(onlineOption).toBeVisible();
  await onlineOption.click();
  await expect(dialog.locator('.wc-preview-tz')).toContainText('Atlantic/Reykjavik');

  // Custom label + show seconds + 12h clock
  await page.locator('#wc-custom-label').fill('North Studio');
  const switches = dialog.locator('.wc-options .glass-switch');
  await switches.nth(0).click(); // toggle 24h off -> 12h on
  await switches.nth(1).click(); // toggle showSeconds on
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();

  await expect(dialog).toHaveCount(0);
  await expect(widget.locator('.wc-city')).toHaveText('North Studio');
  await expect(widget.locator('.wc-seconds')).toBeVisible();
  await expect(widget.locator('.wc-period')).toBeVisible();

  const saved = (await storedItems(page)).find((item) => item.instanceId === 'wc-1');
  expect(saved.props.timezone).toBe('Atlantic/Reykjavik');
  expect(saved.props.customLabel).toBe('North Studio');
  expect(saved.props.hour12).toBe(true);
  expect(saved.props.showSeconds).toBe(true);
  expect(errors).toEqual([]);
});

test('supports multiple World Time widgets, offline local fallback, narrow packing, and widget removal', async ({
  page,
}) => {
  await seed(page, { mockOnline: false });
  await page.setViewportSize({ width: 1280, height: 840 });

  // Add two World Time widgets from Settings
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Widgets', exact: true }).click();
  const addBtn = page
    .locator('.widget-card')
    .filter({ hasText: 'World Time' })
    .getByRole('button', { name: 'Add to Workspace', exact: true });
  await addBtn.click();
  await addBtn.click();
  await expect(page.locator('.placed-row')).toHaveCount(2);

  // Configure first widget from Settings directly (stacked CommandDialog)
  await page.locator('.placed-row').first().getByRole('button', { name: 'Configure widget', exact: true }).click();
  const configDialog = page.locator('.widget-config-dialog');
  await expect(configDialog).toBeVisible();
  await page.locator('#wc-city-search').fill('London');
  await configDialog.locator('.wc-city-row').filter({ hasText: 'London' }).first().click();
  await configDialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(configDialog).toHaveCount(0);

  // Settings dialog remains open after closing stacked config dialog
  await expect(page.locator('.setting-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.setting-dialog')).toHaveCount(0);

  await expect(page.locator('.canvas-item.widget-item')).toHaveCount(2);

  // Packed narrow viewport keeps zero horizontal scroll and restores canonical positions
  const canonicalBefore = await storedItems(page);
  await page.setViewportSize({ width: 360, height: 800 });
  await expect
    .poll(() => page.locator('.board-viewport').evaluate((el) => el.scrollWidth <= el.clientWidth))
    .toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await storedItems(page)).toEqual(canonicalBefore);

  // Remove one widget from context menu
  await page.setViewportSize({ width: 1280, height: 840 });
  await page.locator('.canvas-item.widget-item').first().click({ button: 'right' });
  await page.getByRole('button', { name: 'Remove from workspace', exact: true }).click();
  await expect(page.locator('.canvas-item.widget-item')).toHaveCount(1);
});

test('supports interactive Timestamp widget: 2x1 click-to-copy, drag without accidental copy, and 2x2 conversion', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await seed(page);
  await page.setViewportSize({ width: 1440, height: 900 });

  // Add Timestamp widget from Settings -> Widgets
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Widgets', exact: true }).click();
  await page
    .locator('.widget-card')
    .filter({ hasText: 'Timestamp' })
    .getByRole('button', { name: 'Add to Workspace', exact: true })
    .click();
  await expect(page.locator('.placed-row')).toHaveCount(1);
  await page.keyboard.press('Escape');

  const widget = page.locator('.canvas-item.widget-item');
  await expect(widget).toHaveCount(1);
  await expect(widget).toHaveClass(/wide/);
  await expect(widget.locator('.ts-wide-value')).toHaveText(/^\d{10}$/);

  // Clicking 2x1 widget copies live 10-digit timestamp and shows Copied indicator
  const liveBeforeCopy = (await widget.locator('.ts-wide-value').textContent()).trim();
  await widget.locator('.ts-wide-trigger').click();
  await expect(widget.locator('.ts-wide-status')).toHaveText('Copied');
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/^\d{10}$/);
  const copiedLive = await page.evaluate(() => navigator.clipboard.readText());
  expect(Math.abs(Number(copiedLive) - Number(liveBeforeCopy))).toBeLessThanOrEqual(2);

  // Dragging 2x1 widget across cells moves widget WITHOUT triggering accidental copy click
  await page.evaluate(() => navigator.clipboard.writeText('sentinel-before-drag'));
  const beforeItem = (await storedItems(page)).find((item) => item.kind === 'widget');
  const box = await widget.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 192, box.y + box.height / 2 + 96, { steps: 12 });
  await page.mouse.up();

  await expect
    .poll(async () => {
      const moved = (await storedItems(page)).find((item) => item.kind === 'widget');
      return moved && (moved.x !== beforeItem.x || moved.y !== beforeItem.y);
    })
    .toBe(true);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('sentinel-before-drag');

  // Right-click -> Resize to 2x2 reveals input converter
  await widget.click({ button: 'right' });
  await page.getByRole('button', { name: 'Resize to 2×2', exact: true }).click();
  await expect(widget).toHaveClass(/large/);

  const input = widget.locator('.ts-input');
  await expect(input).toBeVisible();
  await expect(widget.locator('.ts-unit-pill')).toHaveText('s');
  await expect(widget.locator('.ts-stage-hero')).toHaveText(/^\d{10}$/);

  // Clicking central stage in idle mode copies live 10-digit timestamp
  await widget.locator('.ts-stage-btn').click();
  await expect(widget.locator('.ts-copied-text')).toHaveText('Copied');
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/^\d{10}$/);

  await input.click();
  await page.keyboard.type('s/');
  await expect(input).toBeFocused();
  await expect(page.locator('.bookmark-search input')).not.toBeFocused();
  await expect(page.locator('.canvas-results')).toHaveCount(0);
  await expect(widget.locator('.ts-stage-error')).toHaveText('Invalid timestamp');

  // Clear button restores idle live clock stage, then test 10-digit seconds conversion
  await widget.locator('.ts-clear-btn').click();
  await expect(widget.locator('.ts-stage-hero')).toHaveText(/^\d{10}$/);
  await input.fill('1700000000');

  const expectedSec = await page.evaluate(() => {
    const d = new Date(1700000000 * 1000);
    const pad = (n) => String(n).padStart(2, '0');
    return {
      date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      time: `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`,
      full: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`,
    };
  });
  await expect(widget.locator('.ts-stage-hero.is-time')).toHaveText(expectedSec.time);
  await expect(widget.locator('.ts-stage-detected')).toHaveText('s');
  await expect(widget.locator('.ts-stage-sub')).toContainText(`${expectedSec.date} · UTC`);

  // Header compact live chip remains clickable to copy live timestamp while converted
  await expect(widget.locator('.ts-live-chip')).toHaveText(/^\d{10}$/);
  await widget.locator('.ts-live-chip').click();
  await expect(widget.locator('.ts-live-chip')).toHaveText('Copied');
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/^\d{10}$/);

  // Dragging/selecting inside .ts-input does not move the widget
  const beforeInputDrag = (await storedItems(page)).find((item) => item.kind === 'widget');
  const inBox = await input.boundingBox();
  await page.mouse.move(inBox.x + 12, inBox.y + inBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(inBox.x + 120, inBox.y + inBox.height / 2 + 80, { steps: 10 });
  await page.mouse.up();
  const afterInputDrag = (await storedItems(page)).find((item) => item.kind === 'widget');
  expect(afterInputDrag.x).toBe(beforeInputDrag.x);
  expect(afterInputDrag.y).toBe(beforeInputDrag.y);

  // Test 13-digit milliseconds conversion & click-to-copy full formatted string from central stage
  await input.fill('1700000000123');
  const expectedMs = await page.evaluate(() => {
    const d = new Date(1700000000123);
    const pad2 = (n) => String(n).padStart(2, '0');
    const pad3 = (n) => String(n).padStart(3, '0');
    return {
      date: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
      time: `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}.${pad3(d.getMilliseconds())}`,
      full: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}.${pad3(d.getMilliseconds())}`,
    };
  });
  await expect(widget.locator('.ts-stage-hero.is-time')).toHaveText(expectedMs.time);
  await expect(widget.locator('.ts-stage-detected')).toHaveText('ms');
  await expect(widget.locator('.ts-stage-sub')).toContainText(`${expectedMs.date} · UTC`);

  await widget.locator('.ts-stage-btn').click();
  await expect(widget.locator('.ts-copied-text')).toHaveText('Copied');
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(expectedMs.full);

  // Configure widget via context menu: switch unit to Milliseconds (13 digits) & custom label
  await widget.click({ button: 'right' });
  await page.getByRole('button', { name: 'Configure widget', exact: true }).click();
  const dialog = page.locator('.widget-config-dialog');
  await expect(dialog).toBeVisible();
  await page.locator('#ts-custom-label').fill('API Server');
  await dialog.getByRole('radio', { name: 'Milliseconds (13 digits)', exact: true }).click();
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(dialog).toHaveCount(0);

  await expect(widget.locator('.ts-stage-title')).toHaveText('API Server');
  await expect(widget.locator('.ts-live-chip')).toHaveText(/^\d{13}$/);
  await widget.locator('.ts-clear-btn').click();
  await expect(widget.locator('.ts-stage-hero')).toHaveText(/^\d{13}$/);
  await expect(widget.locator('.ts-unit-pill')).toHaveText('ms');

  const saved = (await storedItems(page)).find((item) => item.kind === 'widget');
  expect(saved.size).toBe('large');
  expect(saved.props).toEqual({ unit: 'milliseconds', customLabel: 'API Server' });
  expect(errors).toEqual([]);
});

test('adds Countdown widget, configures weekly timezone schedule, resizes 2x1 <-> 2x2, and persists props', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await seed(page);
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Widgets', exact: true }).click();
  await page
    .locator('.widget-card')
    .filter({ hasText: 'Countdown' })
    .getByRole('button', { name: 'Add to Workspace', exact: true })
    .click();
  await expect(page.locator('.placed-row')).toHaveCount(1);
  await page.keyboard.press('Escape');

  const widget = page.locator('.canvas-item.widget-item');
  await expect(widget).toHaveCount(1);
  await expect(widget).toHaveClass(/wide/);
  await expect(widget.locator('.cd-title')).toHaveText('Countdown');
  await expect(widget.locator('.cd-wide-value')).toContainText('m');

  // Right-click -> Configure weekly schedule in America/Los_Angeles
  await widget.click({ button: 'right' });
  await page.getByRole('button', { name: 'Configure widget', exact: true }).click();
  const dialog = page.locator('.widget-config-dialog');
  await expect(dialog).toBeVisible();

  await page.locator('#cd-title-input').fill('Weekly Release');
  await dialog.getByRole('radio', { name: 'Weekly', exact: true }).click();
  await dialog.getByRole('radio', { name: 'Thu', exact: true }).click();
  await page.locator('#cd-target-time').fill('15:00');

  // Search timezone and press Enter to select without closing dialog
  const tzSearch = page.locator('#cd-tz-search');
  await tzSearch.fill('America/Los_Angeles');
  await tzSearch.press('Enter');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.cd-current-tz')).toHaveText('America/Los_Angeles');
  await expect(dialog.locator('.wc-preview-city')).toHaveText('Weekly Release');

  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(dialog).toHaveCount(0);

  await expect(widget.locator('.cd-title')).toHaveText('Weekly Release');
  await expect(widget.locator('.cd-wide-badge')).toHaveText('Every Thu');
  await expect(widget.locator('.cd-wide-value')).toContainText('m');

  // Resize to 2x2 and verify target details + timezone offset
  await widget.click({ button: 'right' });
  await page.getByRole('button', { name: 'Resize to 2×2', exact: true }).click();
  await expect(widget).toHaveClass(/large/);
  await expect(widget.locator('.cd-schedule')).toContainText('Every Thu · 15:00');
  await expect(widget.locator('.cd-target-primary')).toContainText('15:00');
  await expect(widget.locator('.cd-offset')).toHaveText(/^UTC-[78]$/);

  // Enable seconds toggle and confirm seconds display
  await widget.click({ button: 'right' });
  await page.getByRole('button', { name: 'Configure widget', exact: true }).click();
  await dialog.locator('.wc-options .glass-switch').click();
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(widget.locator('.cd-large-hero-wrap')).toContainText('s');

  const saved = (await storedItems(page)).find((item) => item.kind === 'widget');
  expect(saved.widgetType).toBe('countdown');
  expect(saved.size).toBe('large');
  expect(saved.props.title).toBe('Weekly Release');
  expect(saved.props.timezone).toBe('America/Los_Angeles');
  expect(saved.props.repeat).toBe('weekly');
  expect(saved.props.weekday).toBe(4);
  expect(saved.props.targetTime).toBe('15:00');
  expect(saved.props.showSeconds).toBe(true);
  expect(errors).toEqual([]);
});

test('renders Countdown widget cleanly in Chinese locale with custom title and repeat badge', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await seed(page, {
    lang: 'zh',
    items: [
      ...initialItems,
      {
        instanceId: 'cd-zh',
        kind: 'widget',
        widgetType: 'countdown',
        x: 1,
        y: 0,
        size: 'wide',
        props: {
          title: '每周版本发布',
          timezone: 'UTC',
          repeat: 'weekly',
          weekday: 4,
          targetTime: '15:00',
          showSeconds: false,
        },
      },
    ],
  });
  await page.setViewportSize({ width: 1280, height: 840 });

  const widget = page.locator('[data-item-id="cd-zh"]');
  await expect(widget.locator('.cd-title')).toHaveText('每周版本发布');
  await expect(widget.locator('.cd-wide-badge')).toHaveText('每周四');
  await expect(widget.locator('.cd-wide-value')).toContainText('分');
  expect(errors).toEqual([]);
});
