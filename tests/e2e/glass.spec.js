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
  await seed(page, 'light', { wallpaper: { presetId: 'default' } });
  for (const selector of ['.search-container', '.dock-shell', '.workspace-switcher', '.icon-btn']) {
    const surface = await material(page, selector);
    expect(surface.backdrop, selector).toContain('blur');
    expect(surface.alpha, selector).toBeLessThan(1);
  }
  const launcher = await material(page, '.canvas-item');
  expect(launcher.backdrop).toContain('blur');
  expect(launcher.alpha).toBe(0); // Clear tint retains the glass rim and blur.
  const icon = await material(page, '.canvas-item .bookmark-icon-frame');
  expect(icon.alpha).toBeGreaterThan(0);
  expect(icon.alpha).toBeLessThan(1);
  expect(icon.backdrop).toBe('none');
  expect(icon.backdrop).not.toContain('url');
  await expect(
    page.locator('.canvas-item .bookmark-icon-frame').evaluate((el) => getComputedStyle(el, '::after').boxShadow)
  ).resolves.not.toBe('none');
  await expect(page.locator('.canvas-item')).not.toHaveCSS('box-shadow', 'none');
  await expect(page.locator('.canvas-item')).not.toHaveCSS('background-image', 'none');
  await page.locator('.search-input').fill('Vue');
  const results = await material(page, '.canvas-results');
  // A surface without a lens keeps its blur.
  expect(results.backdrop).toContain('blur');
  // Text-dense panels stay dense enough to read over the Canvas.
  expect(results.alpha).toBeGreaterThan(0.7);
});

test('the curved rim, selection and Dock follow their actual insets', async ({ page }) => {
  await seed(page, 'light', { wallpaper: { presetId: 'default' } });
  for (const [outside, inside] of [
    ['.workspace-switcher', '.workspace-pill-fill'],
    ['.dock-shell', '.dock-item'],
  ]) {
    const dimensions = await page.locator(outside).evaluate((el, selector) => {
      const outer = getComputedStyle(el);
      const inner = getComputedStyle(el.querySelector(selector));
      return {
        inset: parseFloat(outer.paddingTop) + parseFloat(outer.borderTopWidth),
        delta: parseFloat(outer.borderTopLeftRadius) - parseFloat(inner.borderTopLeftRadius),
        shapes: [outer.cornerShape, inner.cornerShape, getComputedStyle(el, '::after').cornerShape],
        supported: CSS.supports('corner-shape', 'superellipse(1.5)'),
      };
    }, inside);
    expect(dimensions.delta).toBe(dimensions.inset);
    if (dimensions.supported)
      expect(dimensions.shapes).toEqual(
        Array(3).fill(outside === '.dock-shell' ? 'superellipse(1.5)' : 'superellipse(1)')
      );
  }
});

test('floating bars have semicircular ends and the settings target is circular', async ({ page }) => {
  await seed(page, 'light');
  for (const selector of [
    '.search-container',
    '.workspace-switcher',
    '.live-tabs-trigger',
    '.workspace-toolbar .icon-btn',
  ]) {
    const shape = await page.locator(selector).evaluate((el) => {
      const css = getComputedStyle(el);
      return [parseFloat(css.borderTopLeftRadius), el.offsetHeight / 2, css.cornerShape];
    });
    expect(shape[0], selector).toBe(shape[1]);
    if (shape[2]) expect(['round', 'superellipse(1)'], selector).toContain(shape[2]);
  }
});

test('Dock tools respond only inside their own hit area and stay centred through a press', async ({ page }) => {
  await seed(page, 'light');
  const tool = page.locator('.dock-launchpad-btn');
  const grid = tool.locator('.dock-launchpad-grid');
  const pin = page.locator('.dock-icon .bookmark-icon-frame').first();
  await expect(pin).toBeVisible();
  const button = await tool.boundingBox();
  const resting = await grid.boundingBox();
  const site = await pin.boundingBox();
  const settle = () =>
    page.locator('.dock-shell').evaluate(async (shell) => {
      await new Promise(requestAnimationFrame);
      await Promise.allSettled(shell.getAnimations({ subtree: true }).map((animation) => animation.finished));
    });
  await page.mouse.move(button.x + button.width + 3, button.y + button.height / 2);
  await settle();
  expect(await grid.boundingBox()).toEqual(resting);

  await tool.hover();
  await settle();
  const hover = await grid.boundingBox();
  expect(hover.width).toBeGreaterThan(resting.width);
  expect(hover.width).toBeLessThan(resting.width * 1.12);
  expect(await pin.boundingBox()).toEqual(site);
  const widths = await grid
    .locator('span')
    .evaluateAll((cells) => cells.map((cell) => cell.getBoundingClientRect().width));
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(0.01);

  await page.mouse.down();
  await settle();
  const press = await grid.boundingBox();
  expect(press.width).toBeLessThan(resting.width);
  expect(await tool.boundingBox()).toEqual(button);
  for (const box of [hover, press]) {
    expect(box.x + box.width / 2).toBeCloseTo(button.x + button.width / 2);
    expect(box.y + box.height / 2).toBeCloseTo(button.y + button.height / 2);
  }
  await page.mouse.move(0, 0);
  await page.mouse.up();
  await settle();
  expect(await grid.boundingBox()).toEqual(resting);

  await page.locator('.dock-item[draggable]').first().hover();
  await settle();
  expect((await pin.boundingBox()).width).toBeGreaterThan(site.width);
  expect(await grid.boundingBox()).toEqual(resting);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => pin.boundingBox()).toEqual(site);
  await tool.hover();
  expect(await grid.boundingBox()).toEqual(resting);
});

test('Dock dialogs restore the original focus indicator for mouse and keyboard', async ({ page }) => {
  await seed(page, 'dark');
  for (const [button, panel] of [
    ['.dock-launchpad-btn', '.drawer-search input'],
    ['.dock-translation-btn', '.translation-textarea'],
  ]) {
    const trigger = page.locator(button);
    const field = page.locator(panel).first();
    const clickAndDismiss = async () => {
      await trigger.click();
      await expect(field).toBeVisible();
      await page.mouse.move(0, 0);
      await page.keyboard.press('Escape');
      await expect(field).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await expect(trigger).toHaveCSS('outline-style', 'none');
    };

    await clickAndDismiss();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveCSS('outline-style', 'solid');
    await page.keyboard.press('Enter');
    await expect(field).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(field).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveCSS('outline-style', 'solid');

    // A click on the same focused button does not dispatch another focus event.
    await clickAndDismiss();
  }
});

test('large panels use one local lens and keep their controls still on entry', async ({ page }) => {
  await seed(page, 'dark');
  for (const [trigger, panel, plate = panel] of [
    ['.workspace-toolbar .icon-btn', '.command-dialog'],
    ['.search-library-button', '.bookmark-drawer'],
    ['.live-tabs-trigger', '.live-tabs-panel', '.organizer-sheet'],
  ]) {
    await page.locator(trigger).click();
    const surface = await material(page, plate);
    await expect.poll(async () => (await material(page, plate)).backdrop).toContain('glass-lens');
    expect(surface.alpha).toBeGreaterThan(0.7);
    expect(surface.alpha).toBeLessThan(1);
    const box = await page.locator(panel).boundingBox();
    await expect
      .poll(() =>
        page
          .locator(panel)
          .evaluate((el) => el.getAnimations({ subtree: true }).length + el.parentElement.getAnimations().length)
      )
      .toBe(0);
    expect(await page.locator(panel).boundingBox()).toEqual(box);
    await page.keyboard.press('Escape');
    await expect(page.locator(panel)).toHaveCount(0);
  }
});

test('static chrome bends the backdrop at its rim in Chromium', async ({ page }) => {
  await seed(page, 'light', { wallpaper: { presetId: 'orbit' } });
  for (const selector of ['.search-container', '.dock-shell', '.workspace-switcher']) {
    await expect
      .poll(() => page.locator(selector).evaluate((el) => getComputedStyle(el).backdropFilter), { message: selector })
      .toMatch(/^blur\((?:0\.75|1)px\).*url\("#glass-lens-\d+"\)$/);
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
  expect(lens).toEqual({ maps: 8, passes: 1, width: lens.surface, surface: lens.surface });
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

test('only truncated captions reveal a complete title on rest or keyboard focus', async ({ page }) => {
  const customTitle = '腾讯云推广大使_腾讯云推广者_腾讯云推广奖励_腾讯云推广活动'.repeat(3);
  await seed(page, 'light', {}, [
    { ...items[0], customTitle },
    { ...items[0], instanceId: 'short', x: 2, customTitle: '甲骨文Magpie' },
  ]);
  const tile = page.locator('[data-item-id="vue"]');
  const label = page.locator('.canvas-title-tip');
  await tile.hover();
  await page.waitForTimeout(150);
  await expect(label).toBeHidden();
  await expect(label).toBeVisible();
  await expect(label).toHaveText(customTitle);
  expect(await label.evaluate((el) => el.scrollHeight <= el.clientHeight && el.getBoundingClientRect().left >= 0)).toBe(
    true
  );
  const short = page.locator('[data-item-id="short"]');
  await short.hover();
  await page.waitForTimeout(500);
  await expect(label).toBeHidden();
  await short.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(label).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(label).toBeHidden();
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
  for (const selector of ['.search-container', '.dock-shell', '.canvas-item .bookmark-icon-frame']) {
    const surface = await material(page, selector);
    expect(surface.backdrop, selector).toBe('none');
    expect(surface.alpha, selector).toBe(1);
  }
});

test('card artwork avoids nested blur and changing contrast releases and restores the rim filters', async ({
  page,
}) => {
  await seed(page, 'light');
  const filters = page.locator('#glass-lens-defs filter');
  await expect.poll(() => filters.count()).toBeGreaterThan(0);
  expect((await material(page, '.canvas-item .bookmark-icon-frame')).backdrop).toBe('none');
  await page.emulateMedia({ contrast: 'more' });
  await expect(filters).toHaveCount(0);
  await expect.poll(async () => (await material(page, '.search-container')).backdrop).toBe('none');
  await page.emulateMedia({ contrast: 'no-preference' });
  await expect.poll(async () => (await material(page, '.search-container')).backdrop).toContain('glass-lens');
});

test('the moving reflection stays local and releases on drag and reduced motion', async ({ page }) => {
  await seed(page, 'dark');
  const search = page.locator('.search-container');
  await expect.poll(async () => (await material(page, '.search-container')).backdrop).toContain('glass-lens');
  const surface = await search.boundingBox();
  const lens = (await material(page, '.search-container')).backdrop;
  const move = (x, y) => page.mouse.move(surface.x + surface.width * x, surface.y + surface.height * y);
  const reflection = () =>
    search.evaluate((el) => {
      const light = getComputedStyle(el, '::before');
      return [
        parseFloat(light.getPropertyValue('--glass-px')),
        parseFloat(light.getPropertyValue('--glass-py')),
        light.backgroundImage !== 'none',
      ];
    });
  await move(0.25, 0.3);
  await expect(search).toHaveClass(/glass-lit/);
  const [x, y, visible] = await reflection();
  expect(visible).toBe(true);
  expect(Math.abs(x - 25)).toBeLessThan(1);
  expect(Math.abs(y - 30)).toBeLessThan(2);
  await move(0.73, 0.75);
  await expect.poll(async () => (await reflection())[0]).toBeGreaterThan(70);
  expect((await material(page, '.search-container')).backdrop).toBe(lens);
  expect(await search.boundingBox()).toEqual(surface);
  await page.mouse.down();
  await move(0.6, 0.6);
  await expect(page.locator('.glass-lit')).toHaveCount(0);
  await page.mouse.up();
  await move(0.5, 0.4);
  await expect(search).toHaveClass(/glass-lit/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.glass-lit')).toHaveCount(0);
  await move(0.65, 0.3);
  await expect(page.locator('.glass-lit')).toHaveCount(0);
});

test('workspace selection can reverse in flight without relayout or stale glass', async ({ page }) => {
  await page.goto('/newtab.html');
  const dots = page.locator('.workspace-dot');
  const pill = page.locator('.workspace-pill-fill');
  await expect(pill).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const result = await page.evaluate(async () => {
    const indicator = document.querySelector('.workspace-pill-fill');
    const tabs = [...document.querySelectorAll('.workspace-dot')];
    const positions = () => tabs.map((t) => t.getBoundingClientRect().left);
    const before = positions();
    const rect = () => {
      const r = indicator.getBoundingClientRect();
      return [r.left, r.width];
    };
    const pick = async (index) => {
      tabs[index].click();
      await Promise.resolve();
      await Promise.resolve();
    };
    await pick(2);
    const anim = indicator.getAnimations()[0];
    if (!anim) throw new Error('missing workspace travel');
    anim.pause();
    anim.currentTime = 61;
    const mid = rect();
    await pick(0);
    const reverse = indicator.getAnimations()[0];
    if (!reverse) throw new Error('missing reverse');
    reverse.pause();
    reverse.currentTime = 0;
    const resumed = rect();
    reverse.finish();
    return { before, after: positions(), mid, resumed, properties: Object.keys(anim.effect.getKeyframes()[0]) };
  });
  expect(result.before).toEqual(result.after);
  expect(result.properties).toContain('transform');
  expect(result.properties).not.toContain('width');
  expect(Math.abs(result.mid[0] - result.resumed[0])).toBeLessThan(0.1);
  expect(Math.abs(result.mid[1] - result.resumed[1])).toBeLessThan(0.1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await dots.nth(1).focus();
  await page.keyboard.press('Enter');
  await expect(dots.nth(1)).toHaveAttribute('aria-selected', 'true');
  expect(await pill.evaluate((el) => el.getAnimations().length)).toBe(0);
  const box = await dots.nth(1).boundingBox();
  const selected = await pill.boundingBox();
  expect(Math.abs(box.x - selected.x)).toBeLessThan(0.1);
  expect(Math.abs(box.width - selected.width)).toBeLessThan(0.1);
});

test('a pressed glass switch stretches without changing the thumb layout or hit area', async ({ page }) => {
  await seed(page, 'light');
  await page.locator('.workspace-toolbar .icon-btn').click();
  const button = page.locator('.setting-dialog .glass-switch').first();
  const thumb = button.locator('.glass-switch-thumb');
  await button.hover();
  const hit = await button.boundingBox();
  const width = await thumb.evaluate((el) => el.offsetWidth);
  await page.mouse.down();
  await expect.poll(async () => (await thumb.boundingBox()).width).toBeGreaterThan(width + 1);
  expect(await thumb.evaluate((el) => el.offsetWidth)).toBe(width);
  expect(await button.boundingBox()).toEqual(hit);
  await page.mouse.up();
  await expect(button).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Space');
  await expect(button).toHaveAttribute('aria-checked', 'false');
});

test('a failed rim decode retains the CSS material and the next resize recovers', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function () {
      if (!this.isConnected && this.src.startsWith('data:image/png') && !window.allowRim) {
        return Promise.reject(new Error('Unavailable lens image'));
      }
      return decode.call(this);
    };
  });
  await seed(page, 'light');
  const bar = page.locator('.search-container');
  await bar.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
  const { backdrop } = await material(page, '.search-container');
  expect(backdrop).toContain('blur');
  expect(backdrop).not.toContain('glass-lens');
  await bar.evaluate((el) => {
    window.allowRim = true;
    el.style.width = '90%';
  });
  await expect.poll(async () => (await material(page, '.search-container')).backdrop).toContain('glass-lens');
  expect(errors).toEqual([]);
});

test('dark Mist keeps fallback letters legible on a glass card', async ({ page }) => {
  await seed(page, 'dark', { wallpaper: { presetId: 'default' }, glassTint: 1 });
  const frame = page.locator('.item-icon.monogram .bookmark-icon-frame');
  await expect(frame).toHaveCSS('color', 'rgb(36, 56, 83)');
  expect((await material(page, '.item-icon.monogram .bookmark-icon-frame')).alpha).toBeGreaterThan(0.8);
  const tile = page.locator('.canvas-item');
  await tile.hover();
  await expect(tile).not.toHaveCSS('background-image', 'none');
  await expect(tile).not.toHaveCSS('box-shadow', 'none');
  await expect(tile).not.toHaveCSS('backdrop-filter', 'none');
});

test('orbit uses matching launchers and transparent widgets without a lens per item', async ({ page }) => {
  const placed = [
    items[0],
    { ...items[0], instanceId: 'git', bookmarkId: 'demo-github', cachedUrl: 'https://github.com/', x: 0 },
    {
      instanceId: 'time',
      kind: 'widget',
      widgetType: 'timestamp',
      size: 'large',
      x: 0,
      y: 3,
      props: { unit: 'seconds' },
    },
  ];
  await seed(page, 'light', { wallpaper: { presetId: 'orbit' } }, placed);
  const plates = page.locator('.canvas-item .bookmark-icon-frame');
  await expect(page.locator('.canvas-item .monogram')).toHaveCount(1);
  await expect(page.locator('.canvas-item .bundled-mark')).toHaveCount(1);
  const shapes = await plates.evaluateAll((els) =>
    els.map((el) => [
      el.offsetWidth,
      el.offsetHeight,
      getComputedStyle(el).borderRadius,
      getComputedStyle(el).backgroundImage,
    ])
  );
  expect(shapes[0]).toEqual(shapes[1]);
  expect(shapes[0].slice(0, 2)).toEqual([40, 40]);
  const widget = await material(page, '.widget-item');
  expect(widget.alpha).toBeGreaterThan(0.25);
  expect(widget.alpha).toBeLessThan(0.5);
  expect(luminance(widget.text)).toBeGreaterThan(0.9);
  expect(widget.backdrop).toContain('blur');
  expect(widget.backdrop).not.toContain('url');
  expect((await material(page, '.canvas-item:not(.widget-item)')).backdrop).toContain('blur');
  await page.emulateMedia({ contrast: 'more' });
  await expect.poll(async () => (await material(page, '.widget-item')).backdrop).toBe('none');
});
