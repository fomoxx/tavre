import { stamps } from '../workspace/stamps.js';
import { syncData } from './policy.js';

export const PROTOCOL_VERSION = 5;
export const MAX_CONFLICT_HISTORY = 20;
const compareText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export const stableStringify = (value) => JSON.stringify(sortValue(value));
function sortValue(value) {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortValue(value[key])])
    );
  return value;
}
export const equal = (a, b) => a === b || stableStringify(a) === stableStringify(b);

// Device references and view state are never part of a shared layout revision.
export function sharedData(config = {}) {
  const data = JSON.parse(JSON.stringify(syncData(config)));
  if (data.workspaceSettings)
    data.workspaceSettings = { gridDensity: data.workspaceSettings.gridDensity || 'comfortable' };
  if (data.workspaces)
    data.workspaces = data.workspaces
      .filter((w) => !w.isPlaceholder)
      .map((workspace) => ({
        ...workspace,
        items: (workspace.items || []).map((item) => {
          const next = { ...item };
          if (next.cachedUrl || next.bookmarkKey) delete next.bookmarkId;
          return next;
        }),
      }));
  if (data.pinnedBookmarks)
    data.pinnedBookmarks = data.pinnedBookmarks.map((pin) => {
      const next = { ...pin };
      if (next.url) delete next.id;
      return next;
    });
  return data;
}

export function units(data = {}) {
  const result = Object.create(null);
  for (const [key, value] of Object.entries(sharedData(data))) {
    if (key === 'schemaVersion') continue;
    if (key === 'workspaces') {
      for (const workspace of value) result[`workspace:${workspace.id}`] = workspace;
    } else if (key === 'settings' || key === 'translationConfig') {
      for (const [field, entry] of Object.entries(value || {})) result[`${key}:${field}`] = entry;
    } else result[key] = value;
  }
  return result;
}

export function fromUnits(entries) {
  const data = { schemaVersion: 3, workspaces: [] };
  for (const [key, value] of Object.entries(entries)) {
    if (value === undefined) continue;
    if (key.startsWith('workspace:')) data.workspaces.push(value);
    else if (key.startsWith('settings:') || key.startsWith('translationConfig:')) {
      const index = key.indexOf(':');
      const group = key.slice(0, index);
      data[group] ||= {};
      Object.defineProperty(data[group], key.slice(index + 1), {
        value,
        enumerable: true,
        configurable: true,
        writable: true,
      });
    } else data[key] = value;
  }
  data.workspaces.sort((a, b) => (a.order || 0) - (b.order || 0) || compareText(a.id, b.id));
  return data;
}

export function content(value) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.items)) return value;
  const { updatedAt: _updatedAt, deviceId: _deviceId, ...rest } = value;
  return rest;
}
export const sameContent = (a, b) => equal(content(a), content(b));
const compareStamp = (a = {}, b = {}) =>
  Number(a.counter || 0) - Number(b.counter || 0) || compareText(String(a.deviceId || ''), String(b.deviceId || ''));
function capConflicts(entries = []) {
  const unique = new Map();
  for (const entry of entries || []) {
    if (entry?.id) unique.set(entry.id, entry);
  }
  const list = [...unique.values()];
  if (list.length > MAX_CONFLICT_HISTORY) {
    list.sort((a, b) => compareStamp(b.stamp, a.stamp) || compareText(b.id, a.id));
    list.length = MAX_CONFLICT_HISTORY;
  }
  return list.sort((a, b) => compareText(a.id, b.id));
}
export const maxCounter = (...clocks) =>
  Math.max(
    0,
    ...clocks.flatMap((clock) =>
      Object.values(clock || {}).flatMap((stamp) => [Number(stamp.counter || 0), ...Object.values(stamp.vector || {})])
    )
  );

// A move revises two complete layouts. Mark both halves, including undo, without
// copying URLs, coordinates or item lists into the logical clocks.
function movedLayouts(keys, before, after) {
  const result = new Set();
  if (keys.length < 2) return result;
  const source = new Map();
  for (const key of keys) {
    for (const item of before[key]?.items || []) if (item.instanceId) source.set(item.instanceId, key);
  }
  for (const key of keys) {
    for (const item of after[key]?.items || []) {
      const origin = source.get(item.instanceId);
      if (origin && origin !== key && !after[origin]?.items.some((old) => old.instanceId === item.instanceId)) {
        result.add(origin);
        result.add(key);
      }
    }
  }
  return result;
}

export function recordChanges(before, after, state, deviceId) {
  const previous = units(before),
    next = units(after);
  const changed = [...new Set([...Object.keys(previous), ...Object.keys(next)])].filter(
    (key) => !sameContent(previous[key], next[key])
  );
  const clocks = { ...(state.clocks || {}) };
  const counter = Math.max(state.counter || 0, maxCounter(clocks)) + (changed.length ? 1 : 0);
  const moves = movedLayouts(
    changed.filter((key) => key.startsWith('workspace:')),
    previous,
    next
  );
  for (const key of changed) {
    const prior = clocks[key];
    const stamp = { counter, deviceId, vector: { ...versionVector(prior), [deviceId]: counter } };
    if (moves.has(key)) stamp.move = true;
    else if (
      key.startsWith('workspace:') &&
      previous[key] &&
      next[key] &&
      equal(previous[key].items, next[key].items)
    ) {
      // A rename, stamp or order change did not write a new layout. Retain
      // the vector of the layout it actually observed, even across renames.
      stamp.layout = prior?.layout || versionVector(prior);
      // Do not revive an already acknowledged transfer when a user renames
      // the desk later. Only carry an unpublished move through a local rename.
      if (prior?.move && !equal(prior, state.base?.clocks?.[key])) stamp.move = true;
    }
    clocks[key] = stamp;
  }
  return { ...state, deviceId, clocks, counter, dirty: state.dirty || !!changed.length };
}

// Merge whole workspace snapshots. Coordinates from different layouts are never spliced.
export function mergeDocuments(base, local, remote) {
  const b = units(base?.data),
    l = units(local.data),
    r = units(remote.data);
  const merged = Object.create(null),
    clocks = Object.create(null);
  const conflicts = new Map(
    [...(remote.conflicts || []), ...(local.conflicts || [])].map((entry) => [entry.id, entry])
  );
  const keys = new Set([
    ...Object.keys(b),
    ...Object.keys(l),
    ...Object.keys(r),
    ...Object.keys(local.clocks || {}),
    ...Object.keys(remote.clocks || {}),
  ]);
  for (const key of [...keys].sort()) {
    const lc = !sameContent(l[key], b[key]),
      rc = !sameContent(r[key], b[key]);
    let winner = !lc
      ? 'remote'
      : !rc
        ? 'local'
        : compareStamp(local.clocks?.[key], remote.clocks?.[key]) > 0
          ? 'local'
          : 'remote';
    if (lc && rc && !sameContent(l[key], r[key])) {
      const left = { value: l[key], stamp: local.clocks?.[key] || {} };
      const right = { value: r[key], stamp: remote.clocks?.[key] || {} };
      if (left.stamp.move || right.stamp.move) {
        winner = compareCandidates(left, right) > 0 ? 'local' : 'remote';
        const combined = withPresentation(left, right) || withPresentation(right, left);
        if (combined) {
          merged[key] = combined;
          clocks[key] = { ...(winner === 'local' ? left : right).stamp, vector: combinedVector([left, right]) };
          continue;
        }
      }
      // Deletion wins over concurrent editing; the edited snapshot remains recoverable.
      if (l[key]?.deletedAt || r[key]?.deletedAt) winner = l[key]?.deletedAt ? 'local' : 'remote';
      const loser = winner === 'local' ? r[key] : l[key];
      const stamp = (winner === 'local' ? remote : local).clocks?.[key] || {};
      const id = stableStringify([key, stamp, loser ?? null]);
      conflicts.set(id, { id, key, value: loser ?? null, stamp });
    }
    const source = winner === 'local' ? local : remote;
    merged[key] = winner === 'local' ? l[key] : r[key];
    // Equal content can still carry a later logical revision.
    clocks[key] =
      sameContent(l[key], r[key]) && compareStamp(local.clocks?.[key], remote.clocks?.[key]) > 0
        ? local.clocks?.[key]
        : source.clocks?.[key];
    if (!clocks[key]) delete clocks[key];
  }
  return {
    data: fromUnits(merged),
    clocks,
    conflicts: capConflicts(conflicts.values()),
  };
}

const isRecord = (value) => value && typeof value === 'object' && !Array.isArray(value);
const validKey = (key) =>
  /^(workspace|settings|translationConfig):.+$/.test(key) ||
  ['theme', 'pinnedBookmarks', 'workspaceSettings'].includes(key);
const validVector = (vector) =>
  isRecord(vector) && Object.values(vector).every((value) => Number.isSafeInteger(value) && value >= 0);
const validStamp = (stamp) =>
  isRecord(stamp) &&
  (stamp.counter === undefined || (Number.isSafeInteger(stamp.counter) && stamp.counter >= 0)) &&
  (stamp.deviceId === undefined || typeof stamp.deviceId === 'string') &&
  (stamp.move === undefined || typeof stamp.move === 'boolean') &&
  (stamp.layout === undefined || validVector(stamp.layout)) &&
  (stamp.vector === undefined || validVector(stamp.vector));
const validWorkspace = (workspace) =>
  isRecord(workspace) &&
  typeof workspace.id === 'string' &&
  workspace.id.length > 0 &&
  Array.isArray(workspace.items) &&
  workspace.items.every(isRecord);
export function parseDocument(text) {
  let document;
  try {
    document = JSON.parse(text);
  } catch {
    throw new Error('syncInvalidFile');
  }
  const data = document?.data || document;
  if (
    !isRecord(data) ||
    !Array.isArray(data.workspaces) ||
    !data.workspaces.every(validWorkspace) ||
    new Set(data.workspaces.map((w) => w.id)).size !== data.workspaces.length ||
    ['settings', 'translationConfig', 'workspaceSettings'].some(
      (key) => data[key] !== undefined && !isRecord(data[key])
    ) ||
    (data.pinnedBookmarks !== undefined &&
      (!Array.isArray(data.pinnedBookmarks) || !data.pinnedBookmarks.every(isRecord))) ||
    Number(document.version || 0) > PROTOCOL_VERSION ||
    (document.clocks !== undefined &&
      (!isRecord(document.clocks) ||
        Object.entries(document.clocks).some(([key, stamp]) => !validKey(key) || !validStamp(stamp)))) ||
    (document.conflicts !== undefined &&
      (!Array.isArray(document.conflicts) ||
        document.conflicts.some(
          (entry) =>
            !isRecord(entry) ||
            !validKey(entry.key) ||
            !validStamp(entry.stamp || {}) ||
            entry.id !== stableStringify([entry.key, entry.stamp || {}, entry.value ?? null]) ||
            (entry.key.startsWith('workspace:') &&
              entry.value !== null &&
              (!validWorkspace(entry.value) || entry.value.id !== entry.key.slice(10)))
        )))
  )
    throw new Error('syncInvalidFile');
  // An existing single-file backup can seed the first device snapshot.
  return {
    data: sharedData(data),
    clocks: document.clocks || {},
    conflicts: document.conflicts || [],
    version: Number(document.version || 0),
    revision: document.revision || '',
    updatedAt: document.updatedAt || null,
  };
}

function versionVector(stamp = {}) {
  return stamp.vector || (stamp.deviceId && stamp.counter ? { [stamp.deviceId]: stamp.counter } : {});
}
function dominates(a, b) {
  const left = versionVector(a),
    right = versionVector(b);
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return (
    [...keys].every((key) => (left[key] || 0) >= (right[key] || 0)) &&
    [...keys].some((key) => (left[key] || 0) > (right[key] || 0))
  );
}

// For a concurrent move and rename, take the entire moved grid and the
// other device's presentation. Never splice coordinates. If both changed
// their grid, keep the competing snapshot in the recoverable history.
function withPresentation(move, peer) {
  if (
    !move.stamp?.move ||
    !peer.stamp?.layout ||
    peer.stamp.move ||
    !move.value ||
    !peer.value ||
    move.value.deletedAt ||
    peer.value.deletedAt ||
    !dominates(move.stamp, { vector: peer.stamp.layout })
  )
    return null;
  return { ...peer.value, items: move.value.items, updatedAt: Math.max(move.value.updatedAt, peer.value.updatedAt) };
}

function combinedVector(entries) {
  const vector = Object.create(null);
  for (const entry of entries)
    for (const [device, counter] of Object.entries(versionVector(entry.stamp)))
      vector[device] = Math.max(vector[device] || 0, counter);
  return vector;
}

function compareCandidates(a, b) {
  const byRevision =
    Number(!!a.value?.deletedAt) - Number(!!b.value?.deletedAt) ||
    Number(!!a.stamp.move) - Number(!!b.stamp.move) ||
    compareStamp(a.stamp, b.stamp);
  if (byRevision) return byRevision;
  // 4.4.1 normalizes the same revision without the optional landscape.
  // A real later edit (including a clear) still takes precedence.
  if ((a.value?.stamp || b.value?.stamp) && equal(versionVector(a.stamp), versionVector(b.stamp))) {
    const byLandscape = Number(stamps.includes(a.value?.stamp)) - Number(stamps.includes(b.value?.stamp));
    if (byLandscape) return byLandscape;
  }
  return compareText(stableStringify(a.value) || '', stableStringify(b.value) || '');
}

// Each device is the only writer of its file. Merge causal revisions rather than
// treating a stale device snapshot as a fresh edit. Workspaces remain atomic.
export function mergeDeviceDocuments(documents) {
  const candidates = new Map(),
    history = new Map();
  for (const document of documents) {
    for (const entry of document.conflicts || []) history.set(entry.id, entry);
    const values = units(document.data);
    for (const key of new Set([...Object.keys(values), ...Object.keys(document.clocks || {})])) {
      const entries = candidates.get(key) || [];
      entries.push({ value: values[key], stamp: document.clocks?.[key] || {} });
      candidates.set(key, entries);
    }
  }
  const values = Object.create(null),
    clocks = Object.create(null);
  for (const [key, entries] of candidates) {
    const maximal = entries.filter((entry) => !entries.some((other) => dominates(other.stamp, entry.stamp)));
    maximal.sort(compareCandidates);
    const winner = maximal.at(-1);
    const vector = combinedVector(entries);
    const presentation = winner.stamp.move && maximal.findLast((entry) => withPresentation(winner, entry));
    values[key] = presentation ? withPresentation(winner, presentation) : winner.value;
    clocks[key] = { ...winner.stamp, vector };
    for (const entry of maximal) {
      if (entry === winner || entry === presentation || sameContent(entry.value, winner.value)) continue;
      // Schema normalization can change representation without creating a user
      // revision. Two representations of that revision are not concurrent edits.
      if (
        compareStamp(entry.stamp, winner.stamp) === 0 &&
        equal(versionVector(entry.stamp), versionVector(winner.stamp))
      )
        continue;
      const id = stableStringify([key, entry.stamp, entry.value ?? null]);
      history.set(id, { id, key, value: entry.value ?? null, stamp: entry.stamp });
    }
  }
  return { data: fromUnits(values), clocks, conflicts: capConflicts(history.values()) };
}
