const CANVAS_GRID_SIZES = {
  compact: 80,
  comfortable: 96,
  spacious: 112,
};

const CANVAS_ITEM_SPANS = {
  icon: { cols: 1, rows: 1 },
  wide: { cols: 2, rows: 1 },
  large: { cols: 2, rows: 2 },
};

const CANVAS_GRID_ORIGIN = {
  x: 24,
  y: 0,
};

const getGridSize = (density = 'comfortable') => CANVAS_GRID_SIZES[density] || CANVAS_GRID_SIZES.comfortable;

const getItemSpan = (size = 'wide') => CANVAS_ITEM_SPANS[size] || CANVAS_ITEM_SPANS.wide;

const getGridOrigin = () => ({ ...CANVAS_GRID_ORIGIN });

const layoutWorkspaceItems = ({
  items = [],
  maxCols = 1,
  maxRows = 1,
  isBlocked = () => false,
  preserveFree = false,
  expanded = null,
}) => {
  const columnCount = Math.max(1, Math.floor(Number(maxCols) || 1));
  const visibleRowCount = Math.max(1, Math.floor(Number(maxRows) || 1));
  const occupied = new Set();
  const result = new Map();
  const orderedItems = (Array.isArray(items) ? items : [])
    .map((item, index) => ({ item, index }))
    .sort(
      (a, b) =>
        (expanded ? Number(expanded.has(a.item?.instanceId)) - Number(expanded.has(b.item?.instanceId)) : 0) ||
        Number(a.item?.y || 0) - Number(b.item?.y || 0) ||
        Number(a.item?.x || 0) - Number(b.item?.x || 0) ||
        a.index - b.index
    );

  const normalizeCell = (item) => {
    const span = getItemSpan(item?.size);
    return {
      x: Math.min(Math.max(0, Math.round(Number(item?.x || 0))), Math.max(0, columnCount - span.cols)),
      y: Math.min(Math.max(0, Math.round(Number(item?.y || 0))), Math.max(0, visibleRowCount - span.rows)),
    };
  };

  const isAvailable = (cell, size) => {
    const span = getItemSpan(size);
    if (cell.x < 0 || cell.y < 0 || cell.x + span.cols > columnCount || isBlocked(cell, size)) return false;
    for (let x = 0; x < span.cols; x += 1) {
      for (let y = 0; y < span.rows; y += 1) {
        if (occupied.has(`${cell.x + x}:${cell.y + y}`)) return false;
      }
    }
    return true;
  };

  const reserve = (cell, size) => {
    const span = getItemSpan(size);
    for (let x = 0; x < span.cols; x += 1) {
      for (let y = 0; y < span.rows; y += 1) {
        occupied.add(`${cell.x + x}:${cell.y + y}`);
      }
    }
  };

  const findCell = (preferred, size) => {
    if (isAvailable(preferred, size)) return preferred;
    const searchRadius = Math.max(20, orderedItems.length * 2);
    for (let radius = 1; radius <= searchRadius; radius += 1) {
      const candidates = [];
      for (let dy = -radius; dy <= radius; dy += 1) {
        for (let dx = -radius; dx <= radius; dx += 1) {
          if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
          candidates.push({ x: preferred.x + dx, y: preferred.y + dy });
        }
      }
      candidates.sort((a, b) => a.y - b.y || a.x - b.x);
      const available = candidates.find((cell) => isAvailable(cell, size));
      if (available) return available;
    }

    for (let y = 0; y < visibleRowCount + orderedItems.length * 2 + 20; y += 1) {
      for (let x = 0; x < columnCount; x += 1) {
        if (isAvailable({ x, y }, size)) return { x, y };
      }
    }
    return preferred;
  };

  // The search field can cover one legacy cell on a full-size
  // desktop. Keep the unobstructed neighbours in place before relocating it.
  if (preserveFree) {
    for (const { item } of orderedItems) {
      if (!item?.instanceId || !isAvailable(item, item.size)) continue;
      result.set(item.instanceId, { x: item.x, y: item.y });
      reserve(item, item.size);
    }
  }
  for (const { item } of orderedItems) {
    if (!item?.instanceId || result.has(item.instanceId)) continue;
    const cell = findCell(normalizeCell(item), item.size);
    result.set(item.instanceId, cell);
    reserve(cell, item.size);
  }

  return result;
};

const getOccupiedCells = (items = [], ignoreInstanceId = '') => {
  const occupied = new Set();

  for (const item of items) {
    if (!item || item.instanceId === ignoreInstanceId) continue;
    const span = getItemSpan(item.size);
    const cellX = Math.max(0, Math.round(Number(item.x || 0)));
    const cellY = Math.max(0, Math.round(Number(item.y || 0)));
    for (let x = 0; x < span.cols; x += 1) {
      for (let y = 0; y < span.rows; y += 1) {
        occupied.add(`${cellX + x}:${cellY + y}`);
      }
    }
  }

  return occupied;
};

const isCellAreaFree = ({
  x,
  y,
  size = 'wide',
  occupied,
  maxCols = Infinity,
  maxRows = Infinity,
  isBlocked = () => false,
}) => {
  const span = getItemSpan(size);

  if (x < 0 || y < 0 || x + span.cols > maxCols || y + span.rows > maxRows || isBlocked({ x, y }, size)) {
    return false;
  }

  for (let col = 0; col < span.cols; col += 1) {
    for (let row = 0; row < span.rows; row += 1) {
      if (occupied.has(`${x + col}:${y + row}`)) {
        return false;
      }
    }
  }

  return true;
};

const findNearestFreeCell = ({
  x = 0,
  y = 0,
  size = 'wide',
  items = [],
  ignoreInstanceId = '',
  maxCols = Infinity,
  maxRows = 80,
  isBlocked = () => false,
}) => {
  const occupied = getOccupiedCells(items, ignoreInstanceId);
  const startX = Math.max(0, Math.round(x));
  const startY = Math.max(0, Math.round(y));

  if (isCellAreaFree({ x: startX, y: startY, size, occupied, maxCols, maxRows, isBlocked })) {
    return { x: startX, y: startY };
  }

  let best = null;
  const searchLimit = Math.max(Number.isFinite(maxRows) ? maxRows : 0, Number.isFinite(maxCols) ? maxCols : 0, 20);
  for (let radius = 1; radius <= searchLimit; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
        const nextX = startX + dx;
        const nextY = startY + dy;
        if (nextX < 0 || nextY < 0) continue;
        if (!isCellAreaFree({ x: nextX, y: nextY, size, occupied, maxCols, maxRows, isBlocked })) continue;
        const distance = Math.abs(dx) + Math.abs(dy);
        if (!best || distance < best.distance || nextY < best.y) {
          best = { x: nextX, y: nextY, distance };
        }
      }
    }
    if (best) return { x: best.x, y: best.y };
  }

  // Last-resort fallback beyond maxRows so an overflowed desk still avoids stacking two items on the same cell.
  if (Number.isFinite(maxRows)) {
    const scanCols = Number.isFinite(maxCols) ? maxCols : 16;
    for (let nextY = Math.max(0, maxRows); nextY < maxRows + 24; nextY += 1) {
      for (let nextX = 0; nextX < scanCols; nextX += 1) {
        if (isCellAreaFree({ x: nextX, y: nextY, size, occupied, maxCols, maxRows: Infinity, isBlocked })) {
          return { x: nextX, y: nextY };
        }
      }
    }
  }

  return { x: startX, y: startY + maxRows + 1 };
};

export const MIN_RENDER_SCALE = 0.8;
export const cellIntersectsRegions = (cell, size, { scale, grid, origin }, regions = []) => {
  const span = getItemSpan(size);
  const left = (origin.x + cell.x * grid) * scale,
    top = (origin.y + cell.y * grid) * scale;
  return regions.some(
    (area) =>
      left < area.right &&
      left + span.cols * grid * scale > area.left &&
      top < area.bottom &&
      top + span.rows * grid * scale > area.top
  );
};

// A centered, filled strip should stay centered as it shrinks and wrap in
// reading order on phones. Sparse, manually arranged boards keep normal packing.
function centeredStrip(items, columns, right) {
  if (!columns || items.length < 2 || items.some((item) => getItemSpan(item.size).rows !== 1)) return null;
  const left = columns - right;
  if (left < 0 || Math.min(...items.map((item) => item.x)) !== left) return null;
  const ordered = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  let x = left,
    y = ordered[0].y;
  for (const item of ordered) {
    if (item.x !== x || item.y !== y) return null;
    x += getItemSpan(item.size).cols;
    if (x === right) {
      x = left;
      y++;
    }
  }
  return x === left ? { ordered, width: right - left } : null;
}

function wrapStrip(strip, maxCols, maxRows, isBlocked, preferredWidth) {
  const total = strip.ordered.reduce((sum, item) => sum + getItemSpan(item.size).cols, 0);
  const unit = strip.ordered.every((item) => getItemSpan(item.size).cols === 2) ? 2 : 1;
  const capacity = Math.floor(Math.min(strip.width, preferredWidth) / unit) * unit;
  if (!capacity) return null;
  const rows = Math.ceil(total / capacity);
  const width = Math.ceil(total / rows / unit) * unit;
  const left = Math.floor((maxCols - width) / 2);
  const top = Math.min(strip.ordered[0].y, maxRows - rows);
  for (let start = top; start <= maxRows - rows; start++) {
    let x = 0,
      y = start;
    const cells = new Map();
    for (const item of strip.ordered) {
      const span = getItemSpan(item.size).cols;
      if (x + span > width) {
        y++;
        x = 0;
      }
      const cell = { x: left + x, y };
      if (y >= maxRows || span > width || isBlocked(cell, item.size)) break;
      cells.set(item.instanceId, cell);
      x += span;
    }
    if (cells.size === strip.ordered.length && start >= 0) return { cells, width };
  }
  return null;
}

export function deriveLayout(
  items = [],
  availableWidth = 0,
  density = 'comfortable',
  regions = [],
  availableHeight = 0,
  canonicalWidth = 0
) {
  const grid = getGridSize(density);
  const inset = getGridOrigin();
  let origin = inset;
  const cols = Math.max(1, ...items.map((item) => Number(item.x || 0) + getItemSpan(item.size).cols));
  const itemRows = Math.max(2, ...items.map((item) => Number(item.y || 0) + getItemSpan(item.size).rows));
  const strip = centeredStrip(items, Math.floor((canonicalWidth - origin.x * 2) / grid), cols);
  const requiredWidth = strip ? canonicalWidth : origin.x * 2 + cols * grid;
  const requiredHeight = origin.y + itemRows * grid;
  // Width 0 means the board is not measured yet. Packing it would clamp every icon into the left column.
  const unmeasured = !(availableWidth > 0);
  const heightMeasured = availableHeight > 0;
  const idealScaleX = unmeasured ? 1 : availableWidth / requiredWidth;
  const idealScaleY = heightMeasured ? availableHeight / requiredHeight : 1;
  const idealScale = unmeasured ? 1 : Math.min(1, idealScaleX, idealScaleY);
  const packed = !unmeasured && idealScale < MIN_RENDER_SCALE;
  let scale = unmeasured ? 1 : Math.max(MIN_RENDER_SCALE, idealScale);
  const widest = Math.max(1, ...items.map((item) => getItemSpan(item.size).cols));
  const tallest = Math.max(1, ...items.map((item) => getItemSpan(item.size).rows));
  const computeCapacity = (currentScale) => ({
    maxCols: Math.max(widest, Math.floor((availableWidth / currentScale - inset.x * 2) / grid + 1e-8)),
    maxRows: heightMeasured
      ? Math.max(tallest, Math.floor((availableHeight / currentScale - origin.y) / grid + 1e-8))
      : Math.max(80, ...items.map((item) => Number(item.y || 0) + getItemSpan(item.size).rows + 2)),
  });
  let { maxCols, maxRows } = computeCapacity(scale);
  // The minimum inset determines capacity. Split the unused pixels evenly
  // before testing reserved regions, including after a packed scale change.
  const centerColumns = () => {
    if (!unmeasured) origin = { ...inset, x: Math.max(0, (availableWidth / scale - maxCols * grid) / 2) };
  };
  centerColumns();
  const isBlocked = (cell, size) => cellIntersectsRegions(cell, size, { scale, grid, origin }, regions);

  const preferredWidth = maxCols;
  const place = () => {
    const obstructed = !unmeasured && items.some((item) => isBlocked(item, item.size));
    if (strip && !unmeasured) {
      const wrapped = wrapStrip(strip, maxCols, maxRows, isBlocked, preferredWidth);
      if (wrapped) {
        // Center the occupied columns, then check against the final origin.
        const columns = maxCols - ((maxCols - wrapped.width) % 2);
        const centered = { ...origin, x: (availableWidth / scale - columns * grid) / 2 };
        const clear = items.every(
          (item) =>
            !cellIntersectsRegions(
              wrapped.cells.get(item.instanceId),
              item.size,
              { scale, grid, origin: centered },
              regions
            )
        );
        if (clear) {
          maxCols = columns;
          origin = centered;
          return wrapped.cells;
        }
      }
    }
    return packed || obstructed
      ? layoutWorkspaceItems({ items, maxCols, maxRows, isBlocked, preserveFree: !packed })
      : new Map(items.map((item) => [item.instanceId, { x: item.x, y: item.y }]));
  };
  let cells = place();
  let usedRows = Math.max(
    2,
    ...items.map((item) => (cells.get(item.instanceId)?.y || 0) + getItemSpan(item.size).rows)
  );

  // When packed at 80% still exceeds one screen vertically, fit scale smoothly so all items stay within one screen.
  if (!unmeasured && heightMeasured && usedRows * grid * scale > availableHeight) {
    for (let step = 0; step < 3; step += 1) {
      const nextScale = Math.max(0.45, Math.min(scale, availableHeight / (usedRows * grid)));
      if (Math.abs(nextScale - scale) < 0.005) break;
      scale = nextScale;
      ({ maxCols, maxRows } = computeCapacity(scale));
      centerColumns();
      cells = place();
      usedRows = Math.max(
        2,
        ...items.map((item) => (cells.get(item.instanceId)?.y || 0) + getItemSpan(item.size).rows)
      );
      if (usedRows * grid * scale <= availableHeight) break;
    }
  }

  const screenRows = heightMeasured ? Math.max(2, Math.floor((availableHeight / scale - origin.y) / grid + 1e-8)) : 0;
  const rows = heightMeasured ? Math.max(usedRows, screenRows) : usedRows;
  return {
    cells,
    packed,
    scale,
    grid,
    origin,
    maxCols,
    maxRows: heightMeasured ? screenRows : Infinity,
    isBlocked,
    width: Math.max(packed || strip ? 0 : requiredWidth, origin.x * 2 + maxCols * grid),
    height: rows * grid,
  };
}

// One shared screen-space boundary for the centered Search/Slots and other reserved UI.
export const isWorkspacePoint = (x, y, rect, reserved = []) =>
  !!rect &&
  x >= rect.left &&
  x < rect.right &&
  y >= rect.top &&
  y < rect.bottom &&
  !reserved.some((area) => x >= area.left && x < area.right && y >= area.top && y < area.bottom);

export function pointToCell({ clientX, clientY, rect, scale, grid, origin, offsetX = grid / 2, offsetY = grid / 2 }) {
  return {
    x: Math.max(0, Math.round(((clientX - rect.left) / scale - origin.x - offsetX) / grid)),
    y: Math.max(0, Math.round(((clientY - rect.top) / scale - origin.y - offsetY) / grid)),
  };
}

export function resolvePointCell({
  clientX,
  clientY,
  rect,
  scale,
  grid,
  origin,
  maxCols = Infinity,
  maxRows = Infinity,
  packed = false,
  size = 'wide',
}) {
  if (!rect) return { x: 0, y: 0 };
  const raw = pointToCell({ clientX, clientY, rect, scale, grid, origin });
  if (packed) return raw;
  const span = getItemSpan(size);
  return {
    x: Number.isFinite(maxCols) ? Math.min(raw.x, Math.max(0, maxCols - span.cols)) : raw.x,
    y: Number.isFinite(maxRows) ? Math.min(raw.y, Math.max(0, maxRows - span.rows)) : raw.y,
  };
}

// A packed drag edits only this item's canonical delta, never the derived arrangement.
export function canonicalDragCell(original, rendered, target) {
  return { x: Math.max(0, original.x + target.x - rendered.x), y: Math.max(0, original.y + target.y - rendered.y) };
}
export { CANVAS_GRID_SIZES, getGridSize, getItemSpan, getGridOrigin, layoutWorkspaceItems, findNearestFreeCell };

// The map contains slot owners, never responsive coordinates. The same
// permutation can therefore preview packed cells and commit saved positions.
export function cardInsertion(cards, fromId, toId) {
  if (!toId || fromId === toId) return null;
  const movable = cards.filter((item) => item.kind !== 'widget' && !item.locked && item.size === 'wide');
  const from = movable.find((item) => item.instanceId === fromId);
  const to = movable.find((item) => item.instanceId === toId);
  if (!from || !to) return null;

  // Insert in reading order inside one contiguous group. Across a gap,
  // exchange just the endpoints so distant groups keep their arrangement.
  const byCell = new Map(movable.map((item) => [item.x + ':' + item.y, item]));
  const group = new Set([from]);
  for (const { x, y } of group) {
    for (const [dx, dy] of [
      [-2, 0],
      [2, 0],
      [0, -1],
      [0, 1],
    ]) {
      const neighbour = byCell.get(x + dx + ':' + (y + dy));
      if (neighbour) group.add(neighbour);
    }
  }
  const slots = group.has(to) ? [...group].sort((a, b) => a.y - b.y || a.x - b.x) : [from, to];
  const first = slots.indexOf(from),
    last = slots.indexOf(to),
    step = Math.sign(last - first);
  const moves = new Map([[fromId, toId]]);
  for (let i = first; i !== last; i += step) moves.set(slots[i + step].instanceId, slots[i].instanceId);
  return moves;
}
