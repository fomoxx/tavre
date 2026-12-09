import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveLayout,
  pointToCell,
  resolvePointCell,
  canonicalDragCell,
  isWorkspacePoint,
  findNearestFreeCell,
  getItemSpan,
} from '../src/newtab/workspace/layout.js';
import { migrateConfig, mergeWorkspaces } from '../src/newtab/workspace/migration.js';
import { syncData, LOCAL_ONLY_KEYS } from '../src/newtab/sync/policy.js';

const items = [
  { instanceId: 'a', bookmarkId: 'a', cachedUrl: 'https://example.org/a', x: 1, y: 1, size: 'icon' },
  { instanceId: 'b', bookmarkId: 'b', cachedUrl: 'https://example.org/b', x: 10, y: 3, size: 'wide' },
];
test('canonical geometry scales continuously, packs only below .8 and restores losslessly', () => {
  const before = structuredClone(items);
  const required = 24 * 2 + 12 * 96;
  for (const scale of [1, 0.98, 0.91, 0.86, 0.8]) {
    const layout = deriveLayout(items, required * scale);
    assert.ok(Math.abs(layout.scale - scale) < 1e-10);
    assert.equal(layout.packed, false);
    assert.deepEqual(
      [...layout.cells.values()],
      items.map(({ x, y }) => ({ x, y }))
    );
  }
  const small = deriveLayout(items, 500);
  assert.equal(small.packed, true);
  assert.equal(small.scale, 0.8);
  assert.notDeepEqual(
    [...small.cells.values()],
    items.map(({ x, y }) => ({ x, y }))
  );
  assert.deepEqual(items, before);
  assert.equal(deriveLayout(items, 1800).cells.get('b').x, 10);
  const unmeasured = deriveLayout(items, 0);
  assert.equal(unmeasured.packed, false);
  assert.equal(unmeasured.scale, 1);
  assert.deepEqual(
    [...unmeasured.cells.values()],
    items.map(({ x, y }) => ({ x, y }))
  );
});
test('vertical overflow does not shrink the board; removal preserves holes', () => {
  const one = [{ ...items[0], y: 50 }];
  assert.equal(deriveLayout(one, 1500).scale, 1);
  assert.equal(deriveLayout(one, 1500).cells.get('a').y, 50);
});
test('scaled pointer inversion preserves cursor-to-item offset', () => {
  const rect = { left: 20, top: 100 };
  for (const scale of [1, 0.93, 0.8]) {
    const cell = pointToCell({
      clientX: 20 + (24 + 4 * 96 + 15) * scale,
      clientY: 100 + (3 * 96 + 20) * scale,
      rect,
      scale,
      grid: 96,
      origin: { x: 24, y: 0 },
      offsetX: 15,
      offsetY: 20,
    });
    assert.deepEqual(cell, { x: 4, y: 3 });
  }
});
test('resolvePointCell maps blank-canvas clicks to exact cells and clamps viewport margins', () => {
  const rect = { left: 0, top: 64 };
  const origin = { x: 24, y: 0 };
  for (const scale of [1, 0.9, 0.8]) {
    assert.deepEqual(
      resolvePointCell({
        clientX: (24 + 6 * 96 + 48) * scale,
        clientY: 64 + (4 * 96 + 48) * scale,
        rect,
        scale,
        grid: 96,
        origin,
        maxCols: 14,
        maxRows: 7,
      }),
      { x: 6, y: 4 }
    );
  }
  assert.deepEqual(
    resolvePointCell({
      clientX: 1435,
      clientY: 890,
      rect,
      scale: 1,
      grid: 96,
      origin,
      maxCols: 14,
      maxRows: 7,
    }),
    { x: 13, y: 6 }
  );
  assert.deepEqual(resolvePointCell({ clientX: 200, clientY: 200, rect: null, scale: 1, grid: 96, origin }), {
    x: 0,
    y: 0,
  });
});
test('packed drag applies a delta only to the moved canonical item', () => {
  assert.deepEqual(canonicalDragCell({ x: 10, y: 4 }, { x: 2, y: 1 }, { x: 3, y: 2 }), { x: 11, y: 5 });
});
test('reserved UI is not a drop target', () => {
  const rect = { left: 0, top: 180, right: 1200, bottom: 800 };
  assert.equal(isWorkspacePoint(300, 110, rect), false);
  assert.equal(isWorkspacePoint(300, 220, rect), true);
  assert.equal(isWorkspacePoint(300, 220, rect, [{ left: 0, top: 200, right: 500, bottom: 240 }]), false);
});
test('packed wide items do not collide, even at extremely narrow widths', () => {
  const many = Array.from({ length: 50 }, (_, i) => ({ ...items[i % 2], instanceId: '' + i, x: i * 2, y: 0 }));
  for (const width of [160, 500, 800]) {
    const result = deriveLayout(many, width);
    const cells = new Set();
    for (const item of many) {
      const cell = result.cells.get(item.instanceId),
        span = getItemSpan(item.size);
      for (let x = 0; x < span.cols; x++) {
        const key = cell.x + x + ':' + cell.y;
        assert.ok(!cells.has(key));
        cells.add(key);
      }
    }
  }
});
test('explicit placement collision resolution does not mutate other coordinates', () => {
  const original = structuredClone(items);
  assert.notDeepEqual(findNearestFreeCell({ x: 1, y: 1, items }), { x: 1, y: 1 });
  assert.deepEqual(items, original);
});
test('2x2 large widgets pack without collisions and restore canonical positions losslessly', () => {
  const mixed = [
    { instanceId: 'w1', kind: 'widget', widgetType: 'world-clock', x: 6, y: 1, size: 'large' },
    { instanceId: 'b1', bookmarkId: 'b1', cachedUrl: 'https://example.org/1', x: 1, y: 1, size: 'icon' },
    { instanceId: 'b2', bookmarkId: 'b2', cachedUrl: 'https://example.org/2', x: 2, y: 1, size: 'wide' },
  ];
  const packed = deriveLayout(mixed, 320);
  assert.equal(packed.packed, true);
  const occupied = new Set();
  for (const item of mixed) {
    const cell = packed.cells.get(item.instanceId);
    const span = getItemSpan(item.size);
    for (let dx = 0; dx < span.cols; dx += 1) {
      for (let dy = 0; dy < span.rows; dy += 1) {
        const key = `${cell.x + dx}:${cell.y + dy}`;
        assert.equal(occupied.has(key), false, `collision at ${key}`);
        occupied.add(key);
      }
    }
  }
  const wide = deriveLayout(mixed, 1440);
  assert.equal(wide.packed, false);
  assert.deepEqual(wide.cells.get('w1'), { x: 6, y: 1 });
});
test('vertical layout fits within one screen without overflow and restores canonical coordinates', () => {
  const tallItems = [
    { instanceId: 'top', bookmarkId: 't1', cachedUrl: 'https://example.org/t', x: 0, y: 0, size: 'icon' },
    { instanceId: 'bottom-widget', kind: 'widget', widgetType: 'world-clock', x: 0, y: 4, size: 'large' },
  ];
  const fit = deriveLayout(tallItems, 1440, 'comfortable', [], 620);
  assert.equal(fit.scale, 1);
  assert.equal(fit.packed, false);
  assert.equal(fit.maxRows, 6);
  assert.equal(fit.height, 6 * 96);
  assert.ok(fit.height * fit.scale <= 620);

  const scaled = deriveLayout(tallItems, 1440, 'comfortable', [], 520);
  assert.equal(scaled.packed, false);
  assert.ok(Math.abs(scaled.scale - 520 / (6 * 96)) < 1e-10);
  assert.deepEqual(scaled.cells.get('bottom-widget'), { x: 0, y: 4 });
  assert.ok(scaled.height * scaled.scale <= 520.001);

  const packed = deriveLayout(tallItems, 1440, 'comfortable', [], 400);
  assert.equal(packed.packed, true);
  assert.ok(packed.height * packed.scale <= 400.001);
  assert.deepEqual(tallItems[1].y, 4);
});
test('findNearestFreeCell searches full width even when maxCols exceeds maxRows', () => {
  const fullLeft = [];
  for (let x = 0; x < 10; x += 1) {
    for (let y = 0; y < 6; y += 1) {
      fullLeft.push({ instanceId: `c-${x}-${y}`, x, y, size: 'icon' });
    }
  }
  const found = findNearestFreeCell({ x: 0, y: 0, items: fullLeft, maxCols: 14, maxRows: 6 });
  assert.equal(found.x, 10);
  assert.ok(found.y < 6);
});
test('migration is idempotent and preserves canonical coordinates', () => {
  const input = {
    workspaceSettings: { activeWorkspaceId: 'w' },
    workspaces: [{ id: 'w', name: 'Desk', updatedAt: 8, items }],
  };
  const next = migrateConfig(input);
  assert.equal(next.schemaVersion, 3);
  assert.deepEqual(
    next.workspaces[0].items.map(({ x, y, size }) => ({ x, y, size })),
    items.map(({ x, y, size }) => ({ x, y, size }))
  );
  assert.equal(migrateConfig(next), next);
  assert.equal(next.workspaceSettings.activeWorkspaceId, 'w');
});
test('per-workspace LWW retains deletion tombstones and independent desks', () => {
  const local = [
    { id: 'a', updatedAt: 10, items },
    { id: 'b', updatedAt: 20, items: [] },
  ];
  const remote = [
    { id: 'a', updatedAt: 30, deletedAt: 30, items: [] },
    { id: 'b', updatedAt: 5, items },
  ];
  const merged = mergeWorkspaces(local, remote);
  assert.equal(merged.find((w) => w.id === 'a').deletedAt, 30);
  assert.equal(merged.find((w) => w.id === 'b').items.length, 0);
  assert.equal(mergeWorkspaces(merged, local).find((w) => w.id === 'a').deletedAt, 30);
});
test('sync allowlist excludes local credentials and unknown keys', () => {
  const data = {
    ...migrateConfig({ workspaces: [{ id: 'a', items }] }),
    settings: { language: 'en' },
    webdavConfig: { password: 'test-only-password' },
    arbitrary: 'ignored',
  };
  const synced = syncData(data);
  const serialized = JSON.stringify(synced);
  for (const key of LOCAL_ONLY_KEYS) assert.equal(key in synced, false);
  assert.equal('arbitrary' in synced, false);
  assert.ok(!serialized.includes('test-only-password'));
  assert.equal(syncData(data).workspaces[0].items[1].x, 10);
});
