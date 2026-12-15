import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateConfig, mergeWorkspaces } from '../src/newtab/workspace/migration.js';
import { getDockLayoutMetrics } from '../src/newtab/dock/layout.js';
import { deriveLayout, cellIntersectsRegions, findNearestFreeCell } from '../src/newtab/workspace/layout.js';
import { syncData } from '../src/newtab/sync/policy.js';

test('migrateConfig normalizes workspace schema and mergeWorkspaces applies per-workspace LWW', () => {
  const raw = {
    workspaces: [
      {
        id: 'w',
        name: 'Daily',
        updatedAt: 5,
        items: [{ instanceId: 'a', cachedUrl: 'https://example.org/a', x: 17, y: 1, size: 'icon' }],
      },
    ],
  };
  const migrated = migrateConfig(raw);
  assert.equal(migrated.schemaVersion, 3);
  assert.equal(migrated.workspaces[0].items[0].x, 17);
  assert.equal(migrateConfig(migrated), migrated);

  const merged = mergeWorkspaces(migrated.workspaces, [{ id: 'w', name: 'Daily Updated', updatedAt: 10, items: [] }]);
  assert.equal(merged.find((w) => w.id === 'w').name, 'Daily Updated');
  assert.equal('webdavConfig' in syncData({ webdavConfig: { password: 'secret' }, theme: 'dark' }), false);
});

test('Dock always fits, including border and all overflow access, at supported viewport widths', () => {
  for (const width of [280, 320, 360, 600, 820, 1080, 1440, 1920])
    for (const count of [0, 5, 10, 20]) {
      const m = getDockLayoutMetrics(width, count, 2);
      assert.ok(m.shellWidth <= m.maxWidth);
      assert.equal(m.visiblePinnedCount + m.overflowCount, count);
      assert.equal(m.itemCount, m.visiblePinnedCount + 2 + Number(m.overflowCount > 0));
      assert.ok(m.itemSize >= 32);
    }
});

test('center reservation prevents packing and explicit placement without mutating canonical coordinates', () => {
  const items = Array.from({ length: 20 }, (_, i) => ({
    instanceId: '' + i,
    x: i,
    y: 2,
    size: i % 2 ? 'wide' : 'icon',
  }));
  const copy = structuredClone(items);
  const regions = [{ left: 180, top: 120, right: 550, bottom: 240 }];
  const layout = deriveLayout(items, 700, 'comfortable', regions);
  for (const item of items)
    assert.equal(cellIntersectsRegions(layout.cells.get(item.instanceId), item.size, layout, regions), false);
  const cell = findNearestFreeCell({ x: 3, y: 2, items: [], isBlocked: layout.isBlocked });
  assert.equal(layout.isBlocked(cell, 'icon'), false);
  assert.deepEqual(items, copy);
});

test('the Dock reclaims its side gutters when wallpaper and action buttons are hidden', () => {
  const full = getDockLayoutMetrics(1120, 14, 2);
  const left = getDockLayoutMetrics(1120, 14, 2, { showActionBar: false });
  const clear = getDockLayoutMetrics(1120, 14, 2, { showWallpaperButton: false, showActionBar: false });
  assert.ok(full.visiblePinnedCount < left.visiblePinnedCount);
  assert.ok(left.visiblePinnedCount < clear.visiblePinnedCount);
  assert.equal(clear.overflowCount, 0);
  assert.ok(getDockLayoutMetrics(667, 14, 2, { short: true }).shellWidth <= 667 - 2 * 164);
});

test('a compact two-row strip stays centered and in reading order below Search', () => {
  const items = Array.from({ length: 6 }, (_, i) => ({ instanceId: String(i), x: i + 3, y: 4, size: 'icon' }));
  const regions = [
    { left: 6, top: 116, right: 354, bottom: 196 },
    { left: 80, top: 0, right: 280, bottom: 112 },
  ];
  const result = deriveLayout(items, 360, 'comfortable', regions, 314, 1200);
  const cells = items.map(({ instanceId }) => result.cells.get(instanceId));
  assert.equal(new Set(cells.map((cell) => cell.y)).size, 2);
  for (const [i, cell] of cells.entries()) {
    assert.equal(cell.x, cells[0].x + (i % 3));
    assert.equal(cell.y, cells[0].y + Math.floor(i / 3));
    assert.equal(result.isBlocked(cell, 'icon'), false);
  }
  assert.ok(Math.abs((result.origin.x + (cells[0].x + 1.5) * result.grid) * result.scale - 180) < 0.01);
});
