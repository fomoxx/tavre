import test from 'node:test';
import assert from 'node:assert/strict';
import { createBookmarkIndex } from '../src/newtab/bookmarks/bookmarks.js';
import { MAX_FOLDER_IMPORT_ITEMS } from '../src/newtab/workspace/importExport.js';
import { planTransfer, undoTransfer } from '../src/newtab/workspace/transfer.js';
import { normalizeWorkspaces } from '../src/newtab/workspace/workspace.js';

const link = (id, x = 0, y = 0) => ({ instanceId: id, cachedUrl: 'https://example.com/' + id, x, y });
const widget = {
  instanceId: 'timer',
  kind: 'widget',
  widgetType: 'timestamp',
  size: 'large',
  x: 2,
  y: 3,
  props: { unit: 'ms' },
};
const spaces = (a = [], b = []) =>
  normalizeWorkspaces([
    { id: 'a', name: 'Daily', items: a },
    { id: 'b', items: b },
  ]);
const move = (instanceId) => ({ workspaceId: 'a', instanceId });

test('transfer preserves existing items, skips duplicates and locked items, and moves whole widgets', () => {
  const workspaces = spaces(
    [link('one'), link('two', 1), widget, { ...link('three', 2), locked: true }],
    [link('two')]
  );
  const original = structuredClone(workspaces);
  const result = planTransfer({
    workspaces,
    targetId: 'b',
    entries: [move('timer'), move('one'), move('two'), move('three'), move('one'), move('missing')],
  });
  assert.equal(result.added, 2);
  assert.equal(result.skipped, 4);
  assert.deepEqual(workspaces, original);
  assert.deepEqual(
    result.workspaces[0].items.map((i) => i.instanceId),
    ['two', 'three']
  );
  const [existing, timer] = result.workspaces[1].items;
  assert.deepEqual(existing, workspaces[1].items[0]);
  assert.deepEqual(timer.props, workspaces[0].items[2].props);
  const next = normalizeWorkspaces(result.workspaces);
  next[1].name = 'Renamed';
  next[0].items.push(link('later', 10, 3));
  const restored = undoTransfer(next, result.undo);
  assert.deepEqual(restored[0].items, [...workspaces[0].items, link('later', 10, 3)]);
  assert.deepEqual(restored[1].items, workspaces[1].items);
  assert.equal(restored[1].name, 'Renamed');
});

test('transfer checks bookmark references and strict URLs including SPA routes and queries', () => {
  const workspaces = spaces([], [{ bookmarkId: 'known' }]);
  const url = 'https://example.com/doc';
  const bookmarkIndex = createBookmarkIndex([{ id: 'known', url }]);
  const result = planTransfer({
    workspaces,
    bookmarkIndex,
    targetId: 'b',
    entries: [
      { url: url + '#section' },
      { url: url + '?q=1', id: 'x' },
      { url: url + '?q=1' },
      { url: 'file:///tmp/' },
      { url: 'https://app.com/#/a' },
      { url: 'https://app.com/#/b' },
    ],
  });
  assert.equal(result.added, 3);
  assert.equal(result.workspaces[1].items[1].bookmarkId, 'x');
});

test('creates a uniquely named regular workspace, tombstones it on undo and refuses conflicting changes', () => {
  const workspaces = spaces([link('one')]);
  const result = planTransfer({ workspaces, entries: [move('one')], name: 'Daily' });
  const next = normalizeWorkspaces(result.workspaces);
  const created = next.at(-1);
  assert.equal(created.name, 'Daily 2');
  assert.ok(!created.isStaging);
  assert.ok(undoTransfer(next, result.undo).at(-1).deletedAt);
  next[0].items.push(link('blocker'));
  assert.equal(undoTransfer(next, result.undo), null);
  next[0].items.pop();
  created.items.push(link('later'));
  assert.equal(undoTransfer(next, result.undo), null);
  created.items.pop();
  created.items[0].customTitle = 'Changed';
  assert.equal(undoTransfer(next, result.undo), null);
});

test('large selections stop at the import cap and leave the rest untouched', () => {
  const entries = Array.from({ length: 10000 }, (_, i) => ({ url: 'https://example.com/' + i }));
  const result = planTransfer({ workspaces: spaces(), targetId: 'b', entries });
  assert.equal(result.added, MAX_FOLDER_IMPORT_ITEMS);
  assert.equal(result.skipped, entries.length - result.added);
  const cells = new Set();
  for (const { x, y } of result.workspaces[1].items) {
    assert.ok(y < 2 || y >= 4 || x === 0 || x >= 10);
    cells.add(x + 1 + ':' + y);
    cells.add(x + ':' + y);
  }
  assert.equal(cells.size, result.added * 2);
});

test('only items that fit leave the source, and full or stale targets are no-ops', () => {
  const full = Array.from({ length: 59 }, (_, i) => link('cell' + i, (i % 6) * 2, Math.floor(i / 6)));
  const workspaces = spaces([widget, link('one')], full);
  const result = planTransfer({ workspaces, targetId: 'b', entries: [move('timer'), move('one')] });
  assert.equal(result.added, 1);
  assert.deepEqual(result.workspaces[0].items, [workspaces[0].items[0]]);
  for (const targetId of ['b', 'removed', 'a']) {
    const next = planTransfer({ workspaces: result.workspaces, targetId, entries: [move('timer')] });
    assert.equal(next.workspaces, result.workspaces);
    assert.equal(next.undo, null);
  }
});

test('new spaces preview an unused landscape, and undo protects later personalization', () => {
  const workspaces = spaces([link('one')]);
  workspaces[1].stamp = 'summit';
  const plan = () => planTransfer({ workspaces, entries: [move('one')] });
  const first = plan().workspaces.at(-1);
  const actual = plan();
  const created = actual.workspaces.at(-1);
  assert.equal(created.stamp, 'dune');
  assert.equal(first.stamp, created.stamp);
  created.stamp = 'moon';
  assert.equal(undoTransfer(actual.workspaces, actual.undo), null);
});
