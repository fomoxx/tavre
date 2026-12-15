// Rebuild each region’s fixed-camera exposure plates from the bundled globe textures.
// No WebGL context or globe textures are needed on the new tab itself.
import { orbitRegions } from '../src/newtab/ambient/orbitRegions.js';
import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';

const server = await createServer({
  plugins: [
    {
      name: 'orbit-exposure',
      enforce: 'pre',
      async load(id) {
        if (!id.includes('planet.glsl?')) return;
        const shader = await readFile('src/newtab/ambient/planet.glsl', 'utf8');
        return (
          'export default ' +
          JSON.stringify(
            shader
              .replace('float light = dot(n,uSun);', 'float light = uSun.z;')
              .replace('float glint = max(0.,dot(halfVector,n));', 'float glint = 0.;')
          )
        );
      },
    },
  ],
  server: { host: '127.0.0.1', port: 0 },
  logLevel: 'error',
});
await server.listen();
const browser = await chromium.launch({ channel: 'chromium' });
try {
  const p = await browser.newPage();
  await p.goto('http://127.0.0.1:' + server.httpServer.address().port + '/orbit/CREDITS.txt');
  for (const [lang, region] of Object.entries(orbitRegions)) {
    const plates = await p.evaluate(async ({ lat, lon }) => {
      const { camera, createPlanet } = await import('/src/newtab/ambient/planet.js');
      const { drawStarfield } = await import('/src/newtab/ambient/starfield.js');
      const out = document.createElement('canvas'),
        globe = document.createElement('canvas');
      const width = (out.width = globe.width = 2400),
        height = (out.height = globe.height = 1440);
      const base = document.createElement('base');
      base.href = '/';
      document.head.append(base);
      const render = await createPlanet(globe, new AbortController().signal);
      const view = camera(width, height, { lat, lon, orbit: 0, zoom: 1, date: new Date() });
      return [0.68, -0.8].map((light) => {
        drawStarfield(out);
        render({ ...view, sun: [0, 0.4, light] });
        out.getContext('2d').drawImage(globe, 0, 0);
        return out.toDataURL('image/webp', 0.91).split(',')[1];
      });
    }, region);
    const suffix = lang === 'zh' ? '' : '-' + lang;
    for (const [i, name] of ['lit', 'unlit'].entries())
      await writeFile('public/orbit/' + name + suffix + '.webp', Buffer.from(plates[i], 'base64'));
  }
} finally {
  await browser.close();
  await server.close();
}
