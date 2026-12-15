import test from 'node:test';
import assert from 'node:assert/strict';
import { miniLayout } from '../src/newtab/workspace/miniLayout.js';

const tile = (instanceId, x, y, size = 'icon') => ({ instanceId, x, y, size });
const overlaps = (a, b) =>
  a.left + a.width > b.left + 1e-8 &&
  b.left + b.width > a.left + 1e-8 &&
  a.top + a.height > b.top + 1e-8 &&
  b.top + b.height > a.top + 1e-8;

test('preview preserves saved positions, spacing and widget spans on the reference desktop', () => {
  const items = [tile('icon', 0, 4), tile('wide', 1, 4, 'wide'), tile('large', 9, 4, 'large')];
  const [icon, wide, large] = miniLayout(items);
  assert.equal(icon.item, items[0]);
  assert.equal(wide.left, icon.left + icon.width);
  assert.equal(wide.width, 2 * icon.width);
  assert.equal(large.width, wide.width);
  assert.equal(large.top, icon.top);
  assert.ok(Math.abs(large.height - 2 * icon.height) < 1e-8);
});

test('preview leaves the upper cells free and reserves search', () => {
  const items = [tile('top', 5, 0), tile('middle', 5, 2)];
  const before = structuredClone(items);
  const clock = { left: 0.38, top: 0.1, width: 0.24, height: 0.18 };
  const search = { left: 0.23, top: 0.413, width: 0.54, height: 0.104 };
  const [top, middle] = miniLayout(items, 'comfortable');
  assert.equal(overlaps(top, clock), true);
  assert.ok(!overlaps(middle, search));
  assert.ok(!overlaps(top, middle));
  assert.deepEqual(items, before);
});

test('preview keeps even the last row of densely packed widgets visible and distinguishable', () => {
  const items = Array.from({ length: 48 }, (_, i) => tile(String(i), (i % 6) * 2, Math.floor(i / 6) * 2, 'large'));
  const before = structuredClone(items);
  const entries = miniLayout(items);
  assert.equal(entries.length, items.length);
  for (const [i, entry] of entries.entries()) {
    assert.ok(entry.left >= 0 && entry.left + entry.width <= 1 + 1e-8);
    assert.ok(entry.top >= 0 && entry.top + entry.height <= 1 + 1e-8);
    assert.ok(entry.width > 0 && entry.height > 0);
    assert.ok(!entries.slice(i + 1).some((other) => overlaps(entry, other)));
  }
  assert.deepEqual(items, before);
});
