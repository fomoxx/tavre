import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';

// Render the Tavre mark from its editable vector source at native sizes.
const svg = await readFile('public/img/logo.svg', 'utf8');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const size of [16, 32, 48, 128, 512]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>html,body{margin:0}svg{display:block;width:100%;height:100%}</style>${svg}`);
    const png = await page.screenshot({ omitBackground: true });
    await writeFile(size === 512 ? 'logo.png' : `public/img/logo-${size}.png`, png);
    if (size === 32) {
      // ICO supports a PNG payload; no extra native image dependency is needed.
      const header = Buffer.alloc(22);
      header.writeUInt16LE(1, 2);
      header.writeUInt16LE(1, 4);
      header[6] = size;
      header[7] = size;
      header.writeUInt16LE(1, 10);
      header.writeUInt16LE(32, 12);
      header.writeUInt32LE(png.length, 14);
      header.writeUInt32LE(22, 18);
      await writeFile('public/img/logo.ico', Buffer.concat([header, png]));
    }
  }
} finally {
  await browser.close();
}
