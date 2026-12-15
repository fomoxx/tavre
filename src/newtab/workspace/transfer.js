import { normalizeStrictTabUrl } from '../tabs/liveTabs.js';
import { nextStamp } from './stamps.js';
import { equal } from '../sync/protocol.js';
import { isWidgetItem } from '../widgets/registry.js';
import { MAX_FOLDER_IMPORT_ITEMS, resolveUniqueWorkspaceName } from './importExport.js';
import { createWorkspace, createWorkspaceItemFromBookmark, getItemSpan, resolveWorkspaceItem } from './workspace.js';

const copy = (data) => JSON.parse(JSON.stringify(data));
const stamp = (workspace, now) => Math.max(now, Number(workspace.updatedAt || 0) + 1);

// Canonical 12-column desk. Reserve the two search rows around the center. Actual
// screen dimensions (and any packing on a smaller screen) never enter a plan.
function footprint({ x, y, size }) {
  const { cols, rows } = getItemSpan(size);
  const cells = [];
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) cells.push(Math.round(y) + row + ':' + (Math.round(x) + col));
  return cells;
}
function place(items, added) {
  const occupied = new Set(items.flatMap(footprint));
  for (let y = 2; y < 4; y++) {
    const pad = 2;
    for (let x = pad; x < 12 - pad; x++) occupied.add(y + ':' + x);
  }
  const preferred = Math.max(0, Math.floor((12 - added.reduce((n, item) => n + getItemSpan(item.size).cols, 0)) / 2));
  const cells = [];
  for (const y of [4, 5, 0, 1, 2, 3, 6, 7, 8, 9]) {
    for (let x = 0; x < 12; x++) cells.push({ x: y === 4 ? (preferred + x) % 12 : x, y });
  }
  const placed = [];
  for (const item of added) {
    const { cols, rows } = getItemSpan(item.size);
    const free = (cell) =>
      cell.x + cols <= 12 &&
      cell.y + rows <= 10 &&
      footprint({ ...cell, size: item.size }).every((key) => !occupied.has(key));
    const cell = cells.find(free);
    if (!cell) continue;
    placed.push({ ...item, ...cell });
    for (const key of footprint({ ...item, ...cell })) occupied.add(key);
  }
  return placed;
}

export function planTransfer({
  workspaces = [],
  targetId = '',
  entries = [],
  name = '',
  bookmarkIndex,
  now = Date.now(),
} = {}) {
  const live = new Map(workspaces.filter((w) => !w.deletedAt).map((w) => [w.id, w]));
  const unchanged = { workspaces, targetId, added: 0, skipped: entries.length, undo: null };
  const target = targetId
    ? live.get(targetId)
    : createWorkspace({
        name: resolveUniqueWorkspaceName(name.trim() || 'Workspace', workspaces),
        order: live.size,
        stamp: nextStamp(workspaces),
        createdAt: now,
        updatedAt: now,
      });
  if (!target) return unchanged;
  const key = (item) => normalizeStrictTabUrl(resolveWorkspaceItem(item, bookmarkIndex).displayUrl);
  const urls = new Set(target.items.map(key));
  const ids = new Set(target.items.map((i) => i.instanceId));
  const candidates = [],
    sources = [];
  for (const entry of entries) {
    if (candidates.length >= MAX_FOLDER_IMPORT_ITEMS) break;
    if (!entry) continue;
    const source = live.get(entry.workspaceId);
    const moving = entry.workspaceId != null || entry.instanceId != null;
    if (moving && (!source || source === target || !entry.instanceId)) continue;
    const index = moving ? source.items.findIndex((i) => i.instanceId === entry.instanceId) : -1;
    const item = moving ? source.items[index] : createWorkspaceItemFromBookmark(entry);
    if (!item || item.locked || ids.has(item.instanceId)) continue;
    if (isWidgetItem(item)) {
      if (!item.widgetType) continue;
    } else {
      const url = key(item);
      if (!url || urls.has(url)) continue;
      urls.add(url);
    }
    ids.add(item.instanceId);
    candidates.push(item);
    if (moving) sources.push({ sourceId: source.id, index, item });
  }
  const additions = place(target.items, candidates);
  if (!additions.length) return unchanged;
  const placed = new Set(additions.map((item) => item.instanceId));
  const moves = sources.filter(({ item }) => placed.has(item.instanceId));
  const destination = {
    ...target,
    updatedAt: targetId ? stamp(target, now) : now,
    items: [...target.items, ...additions],
  };
  delete destination.isPlaceholder;
  const next = workspaces.map((w) => {
    if (w === target) return destination;
    const removed = new Set(moves.filter((m) => m.sourceId === w.id).map((m) => m.item.instanceId));
    return removed.size
      ? { ...w, updatedAt: stamp(w, now), items: w.items.filter((i) => !removed.has(i.instanceId)) }
      : w;
  });
  if (!targetId) next.push(destination);
  const undo = copy({
    targetId: destination.id,
    additions,
    moves,
    created: !targetId,
    name: destination.name,
    stamp: destination.stamp,
  });
  return {
    workspaces: next,
    targetId: destination.id,
    added: additions.length,
    skipped: entries.length - additions.length,
    undo,
  };
}

export function undoTransfer(workspaces, undo, now = Date.now()) {
  if (!undo?.additions?.length) return null;
  const live = new Map(workspaces.filter((w) => !w.deletedAt).map((w) => [w.id, w]));
  const target = live.get(undo.targetId);
  if (
    !target ||
    !undo.additions.every((item) =>
      equal(
        target.items.find((i) => i.instanceId === item.instanceId),
        item
      )
    )
  )
    return null;
  const added = new Set(undo.additions.map((i) => i.instanceId));
  const remaining = target.items.filter((i) => !added.has(i.instanceId));
  if (undo.created && (remaining.length || target.name !== undo.name || target.stamp !== undo.stamp)) return null;
  const changed = new Map();
  const updatedAt = stamp(target, now);
  changed.set(target.id, { ...target, items: remaining, updatedAt, ...(undo.created ? { deletedAt: updatedAt } : {}) });
  for (const { sourceId, index, item } of [...undo.moves].sort((a, b) => a.index - b.index)) {
    const source = changed.get(sourceId) || live.get(sourceId);
    if (!source) return null;
    const occupied = new Set(source.items.flatMap(footprint));
    if (footprint(item).some((k) => occupied.has(k)) || source.items.some((i) => i.instanceId === item.instanceId))
      return null;
    const items = source.items.slice();
    items.splice(index, 0, item);
    changed.set(sourceId, { ...source, items, updatedAt: stamp(live.get(sourceId), now) });
  }
  return workspaces.map((w) => changed.get(w.id) || w);
}
