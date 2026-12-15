import { test, expect } from '@playwright/test';

test('orbital dawn defers GPU assets, supports globe navigation and returns to the workspace without a desktop clock', async ({
  page,
}) => {
  await page.addInitScript(
    () =>
      !localStorage.getItem('tavre_config') &&
      localStorage.setItem(
        'tavre_config',
        JSON.stringify({ settings: { orbitCity: 'shanghai', wallpaper: { presetId: 'orbit' } } })
      )
  );
  const errors = [],
    textures = new Set();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    const asset = r.url().match(/orbit\/(night|clouds|water|day)\.webp/);
    if (asset) textures.add(asset[1]);
  });
  await page.clock.setFixedTime(new Date('2026-05-18T05:00:00Z'));
  await page.goto('/newtab.html');
  await expect(page.locator('html')).toHaveAttribute('data-landscape', 'orbit');
  expect(textures.size).toBe(0);
  await page.mouse.dblclick(1096, 675);
  const globe = page.locator('.atlas');
  await expect(globe).toHaveAttribute('data-state', 'ready', { timeout: 10000 });
  expect(textures.size).toBe(4);
  await expect(globe.locator('.city-time')).toHaveText('13:00');
  const pin = globe.locator('.pin.selected');
  const first = await pin.boundingBox();
  await page.mouse.move(880, 460);
  await page.mouse.down();
  await page.mouse.move(790, 425, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await pin.boundingBox()).x).toBeLessThan(first.x - 30);
  await globe.locator('input[type=range]').fill('360');
  await expect(globe.locator('.city-time')).toHaveText('19:00');
  await globe.getByRole('button', { name: 'Now', exact: true }).click();
  await globe.getByRole('button', { name: 'Choose a city' }).click();
  const query = globe.getByRole('textbox', { name: 'Find a city' });
  await query.fill('London');
  await query.press('Enter');
  await expect(globe.locator('.city-time')).toHaveText('06:00');
  await expect(globe.locator('.distance')).toContainText('km');
  await expect(globe.locator('.flight-path path')).toHaveAttribute('d', /M.+L/);
  await globe.getByRole('button', { name: 'Set as starting city' }).click();
  await expect(globe.locator('.star')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(globe).toHaveCount(0);
  await expect(page.locator('.desk-clock')).toHaveCount(0);
  await page.reload();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Explore Earth' }).click();
  await expect(globe.locator('.city-switch')).toHaveText('London');
  await expect(globe.locator('.city-time')).toHaveText('06:00');
  await expect(globe.locator('input[type=range]')).toBeInViewport();
  await expect.poll(() => globe.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy();
  await page.setViewportSize({ width: 360, height: 640 });
  await expect
    .poll(() =>
      globe.evaluate((el) => {
        const bounds = (selector) => el.querySelector(selector).getBoundingClientRect();
        return (
          el.querySelector('canvas').width === 360 &&
          el.scrollWidth <= el.clientWidth &&
          bounds('.navigation').bottom < bounds('.timeline input').top
        );
      })
    )
    .toBeTruthy();
  await globe.getByRole('button', { name: 'Back to workspace' }).click();
  await expect(globe).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the atlas clock remains useful when WebGL is unavailable, with a keyboard exit', async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...options) {
      return type === 'webgl2' ? null : get.call(this, type, ...options);
    };
  });
  await page.goto('/newtab.html');
  await page.locator('.search-input').fill('>earth');
  await page.locator('.search-input').press('Enter');
  await expect(page.locator('.atlas')).toHaveAttribute('data-state', 'unavailable');
  await expect(page.locator('.city-time')).toBeVisible();
  await page.getByRole('button', { name: 'Find a city' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.picker')).toBeHidden();
  await expect(page.locator('.atlas')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.atlas')).toHaveCount(0);
});

test('language changes move both exposures and the terminator in the same minute', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-03-21T05:15:00Z'));
  await page.goto('/newtab.html');
  const snapshot = () =>
    page.evaluate(() => ({
      night: getComputedStyle(document.body, '::before').backgroundImage,
      day: getComputedStyle(document.querySelector('.orbit-dayside'), '::before').backgroundImage,
      mask: document.documentElement.style.getPropertyValue('--sun-mask'),
    }));
  await page.locator('.orbit-dayside').waitFor({ state: 'attached' });
  const start = await snapshot();
  expect(start.night).toContain('/orbit/unlit-en.webp');
  expect(start.day).toContain('/orbit/lit-en.webp');
  await page.locator('.workspace-toolbar .icon-btn').click();
  let previous = start;
  for (const [label, lang, suffix] of [
    ['中文', 'zh', ''],
    ['日本語', 'ja', '-ja'],
    ['English', 'en', '-en'],
  ]) {
    await page.locator('.command-dialog [role=combobox]').first().click();
    await page.getByRole('option', { name: label, exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    const frame = await snapshot();
    expect(frame.night).toContain('/orbit/unlit' + suffix + '.webp');
    expect(frame.day).toContain('/orbit/lit' + suffix + '.webp');
    expect(frame.mask).not.toBe(previous.mask);
    previous = frame;
  }
  expect(previous).toEqual(start);
});

for (const [language, city] of [
  ['zh', '上海'],
  ['ja', '東京'],
  ['en', 'Berlin'],
]) {
  test('first atlas destination follows ' + language, async ({ page }) => {
    await page.addInitScript(
      (language) => localStorage.setItem('tavre_config', JSON.stringify({ settings: { language } })),
      language
    );
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/newtab.html');
    await page.locator('.explore').click();
    await expect(page.locator('.city-switch')).toHaveText(city);
  });
}
