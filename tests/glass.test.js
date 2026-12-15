import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LENS,
  lensCorner,
  lensEdge,
  lensLayout,
  lensMaxOffset,
  lensOffset,
  lensRim,
  lensSlices,
  parseRadius,
} from '../src/newtab/shared/glassLens.js';
import { normalizeGlassTint } from '../src/newtab/shared/glassTint.js';
import { pointerWithin } from '../src/newtab/shared/glassPointer.js';
import { dockMagnification } from '../src/newtab/dock/layout.js';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const at = (slice, x, y) => {
  const i = (y * slice.width + x) * 4;
  return [slice.data[i], slice.data[i + 1]];
};

test('the rim is a third of the short side up to 44px, and small surfaces get no lens', () => {
  assert.equal(lensRim(31, 400), 0);
  assert.equal(lensRim(48, 680), 48 / 3.5);
  assert.equal(lensRim(400, 300), LENS.maxRim);
  assert.equal(lensRim(Number.NaN, 10), 0);
});

test('the slab looks furthest inward at the edge and is flat past the rim', () => {
  const rim = 20;
  assert.ok(lensOffset(0.5, rim) > lensOffset(5, rim));
  assert.ok(lensOffset(5, rim) > lensOffset(15, rim));
  assert.ok(lensOffset(0.01, rim) <= lensMaxOffset(rim));
  assert.equal(lensOffset(rim, rim), 0);
  assert.equal(lensOffset(rim + 4, rim), 0);
  assert.equal(lensOffset(0, rim), 0);
});

test('edges bend inward along one axis only, with 128 as no bend', () => {
  const top = lensEdge(14);
  assert.equal(top.width, 1);
  assert.equal(top.height, 14);
  const [r, g] = at(top, 0, 0);
  assert.equal(r, 128);
  assert.ok(g > 200, 'top edge looks down into the surface');
  assert.ok(at(top, 0, 13)[1] < 132, 'the inner end of the rim is nearly flat');

  const slices = lensSlices(24, 14);
  assert.ok(at(slices.bottom, 0, slices.bottom.height - 1)[1] < 56, 'bottom edge looks up');
  assert.ok(at(slices.left, 0, 0)[0] > 200, 'left edge looks right');
  assert.equal(at(slices.left, 0, 0)[1], 128);
  assert.ok(at(slices.right, slices.right.width - 1, 0)[0] < 56, 'right edge looks left');
});

test('corners follow the CSS radius and mirror into the other three corners', () => {
  const corner = lensCorner(24, 14);
  assert.equal(corner.width, 24);
  assert.deepEqual(at(corner, 0, 0), [128, 128], 'outside the rounded corner is neutral');
  const [r, g] = at(corner, 8, 8);
  assert.ok(r > 140 && g > 140, 'inside the arc it looks toward the middle');
  assert.ok(Math.abs(r - g) <= 1, 'on the diagonal both axes bend equally');

  const { tr, bl, br } = lensSlices(24, 14);
  assert.deepEqual(at(tr, 23 - 8, 8), [256 - r, g]);
  assert.deepEqual(at(bl, 8, 23 - 8), [r, 256 - g]);
  assert.deepEqual(at(br, 23 - 8, 23 - 8), [256 - r, 256 - g]);
});

test('reflections follow the bend, preserve the clear center and light opposite edges differently', () => {
  const { tl, top, bottom, tr, br } = lensSlices(24, 14);
  const reflection = (slice, x, y) => slice.data[(y * slice.width + x) * 4 + 2];
  assert.equal(reflection(tl, 0, 0), 0);
  assert.equal(reflection(top, 0, 13), 0);
  assert.ok(reflection(top, 0, 0) > reflection(bottom, 0, 13));
  assert.ok(reflection(tl, 7, 7) > reflection(br, 16, 16));
  assert.ok(reflection(br, 16, 16) > reflection(tr, 16, 7));
});

test('continuous corners bend along their own normal and join the same straight rim', () => {
  const round = lensCorner(24, 12);
  const smooth = lensSlices(24, 12, 2 ** 1.5);
  assert.deepEqual(at(round, 5, 5), [128, 128]);
  const [x, y] = at(smooth.tl, 5, 5);
  assert.ok(x > 128 && x === y);
  assert.deepEqual(at(smooth.tl, 0, 0), [128, 128]);
  assert.deepEqual(at(smooth.tl, 23, 3), at(smooth.top, 0, 3));
  const [side, down] = at(smooth.tl, 15, 2);
  assert.ok(down - 128 > (side - 128) * 4);
});

test('a wider rim than radius still turns smoothly from the corner into both edges', () => {
  const corner = lensCorner(8, 20);
  assert.equal(corner.width, 20);
  const nearTop = at(corner, 19, 2);
  assert.ok(nearTop[1] > 180 && Math.abs(nearTop[0] - 128) < 30, 'beside the top edge it bends mostly down');
});

test('a resize only moves the nine slices', () => {
  const layout = lensLayout(680, 48, 24, 14);
  assert.deepEqual(layout.tl, [0, 0, 24, 24]);
  assert.deepEqual(layout.br, [656, 24, 24, 24]);
  assert.deepEqual(layout.top, [24, 0, 632, 14]);
  assert.deepEqual(layout.bottom, [24, 34, 632, 14]);
  assert.deepEqual(layout.left, [0, 24, 14, 0]);
  assert.deepEqual(lensLayout(40, 40, 24, 14).top[2], 0);
});

test('radius parsing clamps pills and percentages to the surface', () => {
  assert.equal(parseRadius('999px', 680, 48), 24);
  assert.equal(parseRadius('14px', 96, 96), 14);
  assert.equal(parseRadius('50%', 38, 38), 19);
  assert.equal(parseRadius('', 38, 38), 0);
});

test('glass tint snaps to the three discrete steps (0, 0.5, 1) and defaults to 0', () => {
  assert.deepEqual(normalizeGlassTint(), { light: 0, dark: 0 });
  assert.deepEqual(normalizeGlassTint({ light: 0, dark: '0.5' }), { light: 0, dark: 0.5 });
  assert.deepEqual(normalizeGlassTint({ light: -2, dark: 9 }), { light: 0, dark: 1 });
  assert.deepEqual(normalizeGlassTint({ light: 'x', dark: null }), { light: 0, dark: 0 });
  assert.deepEqual(normalizeGlassTint(0.5), { light: 0.5, dark: 0.5 });
});

test('scoped styles never pair :global() with a descendant', () => {
  // Vue compiles `:global(:root.dark) .x` to the bare `:root.dark`, which would style the page root.
  const files = readdirSync('src', { recursive: true }).filter((file) => file.endsWith('.vue'));
  const offenders = files.filter((file) => /:global\([^)]*\)\s*[.#\w[:]/.test(readFileSync(join('src', file), 'utf8')));
  assert.deepEqual(offenders, []);
});

test('the pointer is located inside a surface as percentages and as -1..1 from its centre', () => {
  const rect = { left: 100, top: 50, width: 200, height: 100 };
  assert.deepEqual(pointerWithin(rect, 150, 75), { px: 25, py: 25, nx: -0.5, ny: -0.5 });
  assert.deepEqual(pointerWithin(rect, 0, 500), { px: 0, py: 100, nx: -1, ny: 1 });
  assert.deepEqual(pointerWithin({ left: 0, top: 0, width: 0, height: 0 }, 5, 5), { px: 50, py: 50, nx: 0, ny: 0 });
});

test('Dock magnification peaks under the pointer, fades within two items and never overlaps', () => {
  assert.equal(dockMagnification(0, 60, 20), 1.24);
  assert.ok(dockMagnification(0, 54, 14) < 1.24, 'a tight gap lowers the peak');
  assert.equal(dockMagnification(54 * 2.2, 54, 14), 1);
  assert.ok(dockMagnification(68, 54, 14) > 1 && dockMagnification(68, 54, 14) < 1.24);
  // Every Dock size the layout produces, with the pointer anywhere between two items.
  for (const [size, gap] of [
    [60, 14],
    [54, 14],
    [52, 10],
    [44, 8],
    [40, 8],
  ]) {
    for (let offset = 0; offset <= size + gap; offset += 1) {
      const left = (dockMagnification(offset, size, gap) - 1) * (size / 2);
      const right = (dockMagnification(size + gap - offset, size, gap) - 1) * (size / 2);
      assert.ok(left + right < gap, `${size}/${gap} at ${offset}`);
    }
  }
});
