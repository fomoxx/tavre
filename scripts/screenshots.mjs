import { chromium } from '@playwright/test';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'vite';

const dataUrl = (buf) => `data:image/png;base64,${buf.toString('base64')}`;

const escapeHtml = (str = '') =>
  String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const baseSlideCss = (dark = false) => `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1280px;
    height: 800px;
    overflow: hidden;
    font-family: Inter, -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif;
    background: ${
      dark
        ? `radial-gradient(960px 560px at 18% 12%, rgba(96, 165, 250, 0.14), transparent 72%),
           radial-gradient(840px 520px at 85% 88%, rgba(52, 211, 153, 0.11), transparent 76%),
           linear-gradient(145deg, #0d1118 0%, #161b26 100%)`
        : `radial-gradient(950px 560px at 18% 15%, rgba(255,255,255,0.42), rgba(255,255,255,0) 74%),
           radial-gradient(820px 540px at 85% 85%, rgba(148,163,184,0.14), transparent 76%),
           linear-gradient(145deg, #f2f0eb 0%, #e6e4de 100%)`
    };
    color: ${dark ? '#f8fafc' : '#0f172a'};
    -webkit-font-smoothing: antialiased;
  }
  .editorial {
    display: flex;
    flex-direction: column;
    height: 100%;
    padding: 36px 48px 34px;
    gap: 22px;
  }
  .eyebrow-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }
  .eyebrow-brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.02em;
    color: ${dark ? '#cbd5e1' : '#334155'};
  }
  .eyebrow-brand img {
    width: 26px;
    height: 26px;
    border-radius: 7px;
  }
  .callout-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .callout {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border-radius: 999px;
    background: ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.78)'};
    border: 1px solid ${dark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.95)'};
    box-shadow: ${dark ? '0 4px 12px rgba(0,0,0,0.28)' : '0 4px 12px rgba(15,23,42,0.05)'};
    font-size: 12.5px;
    font-weight: 620;
    color: ${dark ? '#e2e8f0' : '#1e293b'};
  }
  .callout .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #10b981;
  }
  .header-copy {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .header-copy h2 {
    font-size: 34px;
    font-weight: 780;
    letter-spacing: -0.03em;
    line-height: 1.12;
  }
  .header-copy p {
    font-size: 15.5px;
    line-height: 1.45;
    color: ${dark ? '#94a3b8' : '#475569'};
    font-weight: 500;
    max-width: 820px;
  }
  .frame {
    border-radius: 18px;
    padding: 7px;
    background: ${dark ? 'rgba(28,32,44,0.82)' : 'rgba(255,255,255,0.72)'};
    border: 1px solid ${dark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.95)'};
    box-shadow: ${
      dark
        ? '0 26px 60px rgba(0,0,0,0.5), 0 4px 16px rgba(0,0,0,0.3)'
        : '0 22px 52px rgba(15,23,42,0.14), 0 4px 14px rgba(15,23,42,0.06)'
    };
    overflow: hidden;
  }
  .frame img {
    width: 100%;
    height: 100%;
    display: block;
    border-radius: 12px;
    object-fit: cover;
  }
`;

const buildHeroSlide = ({ logoUrl, lightUrl, darkUrl }) => `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><style>
  ${baseSlideCss(false)}
  body {
    display: grid;
    grid-template-columns: 472px 1fr;
    align-items: center;
    padding: 54px 62px;
    gap: 34px;
  }
  .left {
    display: flex;
    flex-direction: column;
    gap: 20px;
    z-index: 3;
  }
  .brand-row {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .brand-logo {
    width: 62px;
    height: 62px;
    object-fit: contain;
  }
  .brand-badge {
    display: inline-flex;
    align-items: center;
    padding: 6px 13px;
    border-radius: 999px;
    background: rgba(255,255,255,0.82);
    border: 1px solid rgba(255,255,255,0.95);
    box-shadow: 0 4px 12px rgba(15,23,42,0.06);
    font-size: 12.5px;
    font-weight: 650;
    color: #374151;
  }
  h1 {
    font-size: 58px;
    font-weight: 820;
    letter-spacing: -0.04em;
    line-height: 1.02;
    color: #0f172a;
  }
  .subtitle {
    font-size: 17.5px;
    line-height: 1.52;
    color: #475569;
    font-weight: 500;
  }
  .pills {
    display: flex;
    flex-wrap: wrap;
    gap: 9px;
    margin-top: 2px;
  }
  .pill {
    padding: 8px 13px;
    border-radius: 12px;
    background: rgba(255,255,255,0.74);
    border: 1px solid rgba(255,255,255,0.95);
    box-shadow: 0 4px 14px rgba(15,23,42,0.05), inset 0 1px 0 rgba(255,255,255,0.95);
    font-size: 13px;
    font-weight: 620;
    color: #1e293b;
  }
  .stage {
    position: relative;
    height: 680px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .shot-frame {
    position: absolute;
    width: 664px;
    height: 415px;
    border-radius: 20px;
    overflow: hidden;
    padding: 8px;
    background: rgba(255,255,255,0.68);
    border: 1px solid rgba(255,255,255,0.94);
    box-shadow: 0 28px 60px rgba(15,23,42,0.18), 0 4px 16px rgba(15,23,42,0.08);
  }
  .shot-frame img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    border-radius: 13px;
    display: block;
  }
  .shot-dark {
    top: 40px;
    right: -10px;
    transform: rotate(2.4deg) scale(0.95);
    background: rgba(24,28,38,0.82);
    border-color: rgba(255,255,255,0.18);
    box-shadow: 0 28px 64px rgba(0,0,0,0.34);
  }
  .shot-light {
    bottom: 42px;
    left: 0;
    transform: rotate(-1.8deg);
    z-index: 2;
  }
</style></head>
<body>
  <div class="left">
    <div class="brand-row">
      <img class="brand-logo" src="${logoUrl}" alt="Tavre" />
      <span class="brand-badge">Open-Source · Local-First · No Account</span>
    </div>
    <h1>Tavre</h1>
    <p class="subtitle">
      A Living Browser Desk for your Chrome New Tab — live open-tab awareness, one-click tab sweep, unified search, and WebDAV sync.
    </p>
    <div class="pills">
      <span class="pill">Strict Live Presence Dots</span>
      <span class="pill">Top Dual-Capsule Island</span>
      <span class="pill">1-Click Sweep &amp; Resume</span>
      <span class="pill">Unified Search &amp; &gt; Commands</span>
      <span class="pill">Automatic WebDAV Sync</span>
      <span class="pill">EN · 中文 · 日本語</span>
    </div>
  </div>
  <div class="stage">
    <div class="shot-frame shot-dark">
      <img src="${darkUrl}" alt="Tavre Dark Workspace" />
    </div>
    <div class="shot-frame shot-light">
      <img src="${lightUrl}" alt="Tavre Light Workspace" />
    </div>
  </div>
</body>
</html>`;

const buildEditorialTwoShotSlide = ({
  logoUrl,
  title,
  subtitle,
  callouts,
  mainImg,
  insetImg,
  insetLabel,
  dark = false,
  sideBySide = false,
  leftLabel = '',
  rightLabel = '',
}) => `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><style>
  ${baseSlideCss(dark)}
  .stage-wrap {
    flex: 1;
    min-height: 0;
    position: relative;
    display: ${sideBySide ? 'grid' : 'block'};
    ${sideBySide ? 'grid-template-columns: 1fr 1fr; gap: 24px; align-items: center;' : ''}
  }
  .main-shot {
    ${
      sideBySide
        ? 'display: flex; flex-direction: column; gap: 10px;'
        : 'width: 840px; height: 525px; position: relative;'
    }
  }
  .main-shot .frame {
    ${sideBySide ? 'height: auto;' : 'height: 525px;'}
  }
  .main-shot .frame img {
    ${sideBySide ? 'height: auto; object-fit: contain;' : 'object-fit: cover;'}
  }
  .card-caption {
    font-size: 12.5px;
    font-weight: 680;
    color: ${dark ? '#cbd5e1' : '#334155'};
    padding-left: 4px;
  }
  .inset-card {
    position: absolute;
    right: 0;
    bottom: 6px;
    width: 472px;
    border-radius: 18px;
    padding: 10px 10px 12px;
    background: ${dark ? 'rgba(24,28,38,0.92)' : 'rgba(255,255,255,0.92)'};
    border: 1px solid ${dark ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.98)'};
    box-shadow: 0 28px 60px rgba(15,23,42,0.22), 0 6px 18px rgba(15,23,42,0.08);
    display: flex;
    flex-direction: column;
    gap: 8px;
    z-index: 4;
  }
  .inset-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    align-self: flex-start;
    padding: 4px 10px;
    border-radius: 999px;
    background: ${dark ? 'rgba(16,185,129,0.16)' : '#ecfdf5'};
    color: ${dark ? '#34d399' : '#047857'};
    font-size: 11.5px;
    font-weight: 700;
  }
  .inset-img-box {
    border-radius: 12px;
    overflow: hidden;
    border: 1px solid rgba(15,23,42,0.08);
    background: #eef1f6;
  }
  .inset-img-box img {
    width: 100%;
    height: auto;
    display: block;
  }
</style></head>
<body>
  <div class="editorial">
    <div class="eyebrow-row">
      <span class="eyebrow-brand"><img src="${logoUrl}" alt="Tavre" />Tavre · Living Browser Desk</span>
      <div class="callout-row">
        ${callouts.map((text) => `<span class="callout"><span class="dot"></span>${escapeHtml(text)}</span>`).join('')}
      </div>
    </div>
    <div class="header-copy">
      <h2>${escapeHtml(title)}</h2>
      <p>${escapeHtml(subtitle)}</p>
    </div>
    ${
      sideBySide
        ? `<div class="stage-wrap">
             <div class="main-shot">
               <div class="card-caption">${escapeHtml(leftLabel)}</div>
               <div class="frame"><img src="${mainImg}" alt="" /></div>
             </div>
             <div class="main-shot">
               <div class="card-caption">${escapeHtml(rightLabel)}</div>
               <div class="frame"><img src="${insetImg}" alt="" /></div>
             </div>
           </div>`
        : `<div class="stage-wrap">
             <div class="main-shot"><div class="frame"><img src="${mainImg}" alt="" /></div></div>
             ${
               insetImg
                 ? `<div class="inset-card">
                      <span class="inset-badge">${escapeHtml(insetLabel)}</span>
                      <div class="inset-img-box"><img src="${insetImg}" alt="" /></div>
                    </div>`
                 : ''
             }
           </div>`
    }
  </div>
</body>
</html>`;

const buildSingleFocusSlide = ({ logoUrl, title, subtitle, callouts, mainImg, dark = true }) => `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><style>
  ${baseSlideCss(dark)}
  .stage-single {
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .stage-single .frame {
    width: 912px;
    height: 560px;
  }
</style></head>
<body>
  <div class="editorial">
    <div class="eyebrow-row">
      <span class="eyebrow-brand"><img src="${logoUrl}" alt="Tavre" />Tavre · Liquid Glass Craft</span>
      <div class="callout-row">
        ${callouts.map((text) => `<span class="callout"><span class="dot"></span>${escapeHtml(text)}</span>`).join('')}
      </div>
    </div>
    <div class="header-copy">
      <h2>${escapeHtml(title)}</h2>
      <p>${escapeHtml(subtitle)}</p>
    </div>
    <div class="stage-single">
      <div class="frame"><img src="${mainImg}" alt="" /></div>
    </div>
  </div>
</body>
</html>`;

const promoHtml = (logoUrl, w, h, large) => `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: ${w}px; height: ${h}px; overflow: hidden;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background:
        radial-gradient(85% 90% at 18% 12%, rgba(255,255,255,0.34), rgba(255,255,255,0) 72%),
        radial-gradient(70% 80% at 86% 88%, rgba(148,163,184,0.14), transparent 74%),
        linear-gradient(135deg, #f2f0eb 0%, #e6e4de 100%);
      color: #16171a;
      display: flex; align-items: center; justify-content: space-between;
      padding: ${large ? '64px 88px' : '24px 28px'};
    }
    .copy { display: flex; flex-direction: column; gap: ${large ? '16px' : '8px'}; max-width: ${large ? '540px' : '192px'}; z-index: 2; }
    .brand { display: flex; align-items: center; gap: ${large ? '14px' : '8px'}; }
    .brand img { width: ${large ? '58px' : '32px'}; height: ${large ? '58px' : '32px'}; }
    h1 { font-size: ${large ? '62px' : '28px'}; font-weight: 820; letter-spacing: -0.035em; line-height: 1.05; color: #111827; }
    p { font-size: ${large ? '20px' : '11px'}; line-height: 1.45; color: #4b5563; font-weight: 500; }
    .cards {
      display: grid; grid-template-columns: repeat(2, 1fr); gap: ${large ? '16px' : '8px'};
      transform: rotate(-3deg);
    }
    .card {
      background: rgba(255,255,255,0.74);
      border: 1px solid rgba(255,255,255,0.95);
      box-shadow: 0 14px 32px rgba(15,23,42,0.08), inset 0 1px 0 rgba(255,255,255,0.95);
      border-radius: ${large ? '22px' : '12px'};
      padding: ${large ? '20px 22px' : '10px 11px'};
      display: flex; flex-direction: column; gap: ${large ? '8px' : '3px'};
      min-width: ${large ? '216px' : '84px'};
    }
    .card-label { font-size: ${large ? '13px' : '8.5px'}; font-weight: 600; color: #6b7280; display: flex; align-items: center; gap: 5px; }
    .card-dot { width: ${large ? '7px' : '5px'}; height: ${large ? '7px' : '5px'}; border-radius: 50%; background: #10b981; }
    .card-val { font-size: ${large ? '24px' : '11px'}; font-weight: 750; letter-spacing: -0.02em; color: #111827; font-variant-numeric: tabular-nums; }
    .card-sub { font-size: ${large ? '12px' : '8px'}; color: #9ca3af; font-weight: 500; }
  </style>
</head>
<body>
  <div class="copy">
    <div class="brand">
      <img src="${logoUrl}" alt="Tavre" />
      <h1>Tavre</h1>
    </div>
    <p>Living Browser Desk, Live Tab Sweep &amp; Account-Free WebDAV Sync.</p>
  </div>
  <div class="cards">
    <div class="card">
      <span class="card-label"><span class="card-dot"></span>Live Island</span>
      <span class="card-val">5 Open Tabs</span>
      <span class="card-sub">Focus · No dupes</span>
    </div>
    <div class="card">
      <span class="card-label">1-Click Sweep</span>
      <span class="card-val">Staging Space</span>
      <span class="card-sub">Open unopened</span>
    </div>
    <div class="card">
      <span class="card-label">Unix Epoch</span>
      <span class="card-val">1796099280</span>
      <span class="card-sub">2×2 Two-way tool</span>
    </div>
    <div class="card">
      <span class="card-label">WebDAV Sync</span>
      <span class="card-val">No Account</span>
      <span class="card-sub">Your own server</span>
    </div>
  </div>
</body>
</html>`;

const server = await createServer({
  server: { host: '127.0.0.1', port: 0 },
  logLevel: 'silent',
});
await server.listen();
const address = server.httpServer.address();
const url = `http://127.0.0.1:${address.port}/newtab.html`;

const waitForFavicons = async (page) => {
  await page
    .waitForFunction(
      () => {
        const imgs = [...document.querySelectorAll('.bookmark-icon-image')];
        const pending = document.querySelectorAll('.bookmark-icon.loading');
        return pending.length === 0 && imgs.length > 0 && imgs.every((img) => img.complete && img.naturalWidth > 0);
      },
      undefined,
      { timeout: 12000 }
    )
    .catch(async () => {
      const broken = await page.evaluate(() =>
        [...document.querySelectorAll('.bookmark-icon-image')]
          .filter((img) => !img.complete || img.naturalWidth === 0)
          .map((img) => img.src)
      );
      if (broken.length) console.warn('Unloaded favicons:', broken);
    });
};

const seedGoogleFavicons = (page) =>
  page.addInitScript(() => {
    localStorage.setItem(
      'tavre_config',
      JSON.stringify({
        schemaVersion: 3,
        theme: 'light',
        settings: { language: 'en', faviconProvider: 'google' },
      })
    );
  });

const browser = await chromium.launch();
try {
  // 1. Capture clean 1280x800 Light & Dark README screenshots with colorful favicons
  const readmePage = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  await readmePage.clock.install({ time: new Date('2026-12-01T04:28:00Z') });
  await seedGoogleFavicons(readmePage);
  await readmePage.goto(url, { waitUntil: 'networkidle' });
  await readmePage.locator('.canvas-item').first().waitFor();
  const safeDemo = await readmePage.evaluate(
    () =>
      !globalThis.chrome?.runtime?.id && document.querySelector('.canvas-item[data-item-id="demo-wc-tokyo"]') !== null
  );
  if (!safeDemo) throw new Error('Screenshots require the isolated synthetic demo workspace.');
  await waitForFavicons(readmePage);
  await readmePage.waitForTimeout(450);
  await readmePage.evaluate(() => document.activeElement?.blur());
  await mkdir('docs/screenshots', { recursive: true });
  await readmePage.screenshot({ path: 'docs/screenshots/workspace.png' });

  await readmePage.emulateMedia({ colorScheme: 'dark' });
  await readmePage.evaluate(() => {
    document.documentElement.className = 'dark';
    document.documentElement.setAttribute('data-theme', 'dark');
  });
  await readmePage.waitForTimeout(450);
  await readmePage.screenshot({ path: 'docs/screenshots/workspace-dark.png' });
  await readmePage.close();

  if (process.env.STORE_ASSETS === '1') {
    const { version } = JSON.parse(await readFile('package.json', 'utf8'));
    const outDir = `releases/store-${version}`;
    await mkdir(outDir, { recursive: true });
    await copyFile('public/img/logo-128.png', `${outDir}/store-icon-128.png`);

    // 2. Capture crisp 2x buffers for Chrome Web Store editorial feature slides
    const hdCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 2,
      reducedMotion: 'reduce',
    });
    const hdPage = await hdCtx.newPage();
    await hdPage.clock.install({ time: new Date('2026-12-01T04:28:00Z') });
    await seedGoogleFavicons(hdPage);
    await hdPage.goto(url, { waitUntil: 'networkidle' });
    await hdPage.locator('.canvas-item').first().waitFor();
    await waitForFavicons(hdPage);
    await hdPage.waitForTimeout(450);
    await hdPage.evaluate(() => document.activeElement?.blur());

    const lightCanvasBuf = await hdPage.screenshot();

    // Dark canvas buffer
    await hdPage.emulateMedia({ colorScheme: 'dark' });
    await hdPage.evaluate(() => {
      document.documentElement.className = 'dark';
      document.documentElement.setAttribute('data-theme', 'dark');
    });
    await hdPage.waitForTimeout(400);
    const darkCanvasBuf = await hdPage.screenshot();

    // Restore light theme for Live Tabs & Sweep capture
    await hdPage.emulateMedia({ colorScheme: 'light' });
    await hdPage.evaluate(() => {
      document.documentElement.className = 'light';
      document.documentElement.setAttribute('data-theme', 'light');
    });
    await hdPage.waitForTimeout(300);

    // Slide 2 captures: Live Island Popover + Staging Recovery Bar
    await hdPage.getByTestId('live-tabs-trigger').click();
    await hdPage.locator('.live-tabs-panel').waitFor({ state: 'visible' });
    await waitForFavicons(hdPage);
    await hdPage.waitForTimeout(400);
    const livePopoverBuf = await hdPage.screenshot();

    await hdPage.getByTestId('sweep-tabs-btn').click();
    await hdPage.getByTestId('staging-bar').waitFor({ state: 'visible' });
    await waitForFavicons(hdPage);
    await hdPage.waitForTimeout(400);
    await hdPage.evaluate(() => {
      const host = document.querySelector('.glass-toast-host');
      if (host) host.style.display = 'none';
    });
    const stagingBarBox = await hdPage.getByTestId('staging-bar').boundingBox();
    const islandBox = await hdPage.getByTestId('top-island-group').boundingBox();
    const stagingClipY = Math.max(0, Math.floor((islandBox?.y ?? 16) - 10));
    const stagingClipBottom = Math.ceil((stagingBarBox?.y ?? 360) + (stagingBarBox?.height ?? 42) + 22);
    const stagingBarBuf = await hdPage.screenshot({
      clip: { x: 300, y: stagingClipY, width: 680, height: Math.max(240, stagingClipBottom - stagingClipY) },
    });

    // Resume demo tabs & return to Daily workspace for Slide 3 Search captures
    await hdPage.getByTestId('staging-resume-btn').click();
    await hdPage.waitForTimeout(200);
    await hdPage.getByRole('tab', { name: 'Daily', exact: true }).click();
    await hdPage.waitForTimeout(350);
    await hdPage.evaluate(() => {
      const host = document.querySelector('.glass-toast-host');
      if (host) host.style.display = 'none';
    });

    const searchInput = hdPage.locator('.search-input');
    await searchInput.fill('Notion');
    await hdPage.locator('.canvas-results').waitFor({ state: 'visible' });
    await waitForFavicons(hdPage);
    await hdPage.waitForTimeout(250);
    const searchUnifiedBuf = await hdPage.screenshot();

    await searchInput.fill('>');
    await hdPage.locator('.canvas-results').waitFor({ state: 'visible' });
    await hdPage.waitForTimeout(250);
    const searchZoneBox = await hdPage.locator('.canvas-search-zone').boundingBox();
    const resultsBox = await hdPage.locator('.canvas-results').boundingBox();
    const cmdX = Math.max(0, Math.floor((searchZoneBox?.x ?? 320) - 18));
    const cmdY = Math.max(0, Math.floor((searchZoneBox?.y ?? 250) - 16));
    const cmdW = Math.min(1280 - cmdX, Math.ceil((searchZoneBox?.width ?? 640) + 36));
    const cmdH = Math.min(800 - cmdY, Math.ceil((resultsBox?.y ?? 320) + (resultsBox?.height ?? 320) - cmdY + 20));
    const searchCommandsBuf = await hdPage.screenshot({
      clip: { x: cmdX, y: cmdY, width: cmdW, height: cmdH },
    });

    await hdPage.keyboard.press('Escape');
    await hdPage.waitForTimeout(200);
    await hdPage.evaluate(() => document.activeElement?.blur());

    // Slide 4 capture: Dark Liquid Glass + In-Place 2x2 Timestamp Widget at (9,0..1)
    await hdPage.emulateMedia({ colorScheme: 'dark' });
    await hdPage.evaluate(() => {
      document.documentElement.className = 'dark';
      document.documentElement.setAttribute('data-theme', 'dark');
    });
    await hdPage.waitForTimeout(250);
    for (const id of ['demo-item-canva', 'demo-item-pinterest']) {
      await hdPage.locator(`[data-item-id="${id}"]`).click({ button: 'right' });
      await hdPage.locator('.canvas-menu').waitFor({ state: 'visible' });
      await hdPage.locator('.canvas-menu button', { hasText: 'Remove from workspace' }).click();
      await hdPage.waitForTimeout(150);
    }
    await hdPage.locator('[data-item-id="demo-ts-widget"]').click({ button: 'right' });
    await hdPage.locator('.canvas-menu').waitFor({ state: 'visible' });
    await hdPage.locator('.canvas-menu button', { hasText: /2×2/ }).click();
    await hdPage.waitForTimeout(380);
    const darkWidgetsBuf = await hdPage.screenshot();

    // Slide 5 captures: Settings Appearance & WebDAV Sync
    await hdPage.emulateMedia({ colorScheme: 'light' });
    await hdPage.evaluate(() => {
      document.documentElement.className = 'light';
      document.documentElement.setAttribute('data-theme', 'light');
    });
    await hdPage.waitForTimeout(250);
    await hdPage.getByRole('button', { name: 'Settings', exact: true }).click();
    const dialog = hdPage.locator('.setting-dialog .command-dialog');
    await dialog.waitFor({ state: 'visible' });
    await dialog.getByRole('button', { name: 'Appearance', exact: true }).click();
    await hdPage.waitForTimeout(250);
    await hdPage.evaluate(() => document.activeElement?.blur());
    const dialogBox = await dialog.boundingBox();
    const settingsAppearanceBuf = await hdPage.screenshot({ clip: dialogBox });

    await dialog.getByRole('button', { name: 'WebDAV Sync', exact: true }).click();
    await hdPage.waitForTimeout(250);
    await hdPage.evaluate(() => document.activeElement?.blur());
    const settingsWebdavBuf = await hdPage.screenshot({ clip: dialogBox });
    await hdCtx.close();

    // 3. Render final opaque 24-bit RGB 1280x800 Store slides + promo tiles
    const logoUrl = dataUrl(await readFile('public/img/logo-128.png'));
    const renderHtmlShot = async (html, width, height, destPath) => {
      const p = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      await p.setContent(html, { waitUntil: 'load' });
      await p.screenshot({ path: destPath });
      await p.close();
    };

    await renderHtmlShot(
      buildHeroSlide({
        logoUrl,
        lightUrl: dataUrl(lightCanvasBuf),
        darkUrl: dataUrl(darkCanvasBuf),
      }),
      1280,
      800,
      `${outDir}/1-hero-living-desk.png`
    );

    await renderHtmlShot(
      buildEditorialTwoShotSlide({
        logoUrl,
        title: 'Live Tab Island & One-Click Sweep',
        subtitle:
          'Focus open tabs with strict Live Dots, clean duplicates cleanly, or sweep open tabs into a WebDAV-synced staging workspace.',
        callouts: ['Strict Live Presence', '1-Click Duplicate Cleanup', 'Contextual Staging Bar'],
        mainImg: dataUrl(livePopoverBuf),
        insetImg: dataUrl(stagingBarBuf),
        insetLabel: 'Staging Workspace · Reopen Unopened Tabs Anytime',
      }),
      1280,
      800,
      `${outDir}/2-live-island-sweep.png`
    );

    await renderHtmlShot(
      buildEditorialTwoShotSlide({
        logoUrl,
        title: 'Unified Command Bar & Local Pinyin Search',
        subtitle:
          'Press / to search open tabs, workspaces, standalone workspace links, and bookmark folders — or type > to run quick actions.',
        callouts: ['Tabs + Temp Links + Bookmarks', 'Local Pinyin Initials', '> Built-In Actions'],
        mainImg: dataUrl(searchUnifiedBuf),
        insetImg: dataUrl(searchCommandsBuf),
        insetLabel: '> Command Palette · Offline, Fast & Keyboard-First',
      }),
      1280,
      800,
      `${outDir}/3-unified-command-bar.png`
    );

    await renderHtmlShot(
      buildSingleFocusSlide({
        logoUrl,
        title: 'Liquid Glass Dark Mode & Interactive Time Widgets',
        subtitle:
          'Refractive clear glass surfaces meet a 1-screen adaptive grid with offline World Time, 2×2 Unix Timestamp converter, and Timezone Countdown.',
        callouts: ['World Time + DST', '2×2 Timestamp Tool', 'Timezone Countdown'],
        mainImg: dataUrl(darkWidgetsBuf),
        dark: true,
      }),
      1280,
      800,
      `${outDir}/4-dark-liquid-glass-widgets.png`
    );

    await renderHtmlShot(
      buildEditorialTwoShotSlide({
        logoUrl,
        title: 'Own Your Sync & Customize Every Detail',
        subtitle:
          'No Tavre account or developer servers — sync workspaces through your own WebDAV server, pick ambient wallpapers, and tune icons or AI translation.',
        callouts: ['No Account Required', 'Self-Hosted WebDAV', 'Wallpapers & Local Backup'],
        mainImg: dataUrl(settingsAppearanceBuf),
        insetImg: dataUrl(settingsWebdavBuf),
        sideBySide: true,
        leftLabel: 'Ambient Wallpapers, Glass Tuning & Local Uploads',
        rightLabel: 'Account-Free Sync via Your Own WebDAV Server',
      }),
      1280,
      800,
      `${outDir}/5-sync-customization.png`
    );

    await renderHtmlShot(promoHtml(logoUrl, 440, 280, false), 440, 280, `${outDir}/promo-small-440x280.png`);
    await renderHtmlShot(promoHtml(logoUrl, 1400, 560, true), 1400, 560, `${outDir}/promo-marquee-1400x560.png`);
  }
} finally {
  await browser.close();
  await server.close();
}
