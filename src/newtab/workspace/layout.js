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

const getItemSpan = (size = 'icon') => CANVAS_ITEM_SPANS[size] || CANVAS_ITEM_SPANS.icon;

const getGridOrigin = () => ({ ...CANVAS_GRID_ORIGIN });

const layoutWorkspaceItems = ({ items = [], maxCols = 1, maxRows = 1, isBlocked = () => false }) => {
  const columnCount = Math.max(1, Math.floor(Number(maxCols) || 1));
  const visibleRowCount = Math.max(1, Math.floor(Number(maxRows) || 1));
  const occupied = new Set();
  const result = new Map();
  const orderedItems = (Array.isArray(items) ? items : [])
    .map((item, index) => ({ item, index }))
    .sort(
      (a, b) =>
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

  for (const { item } of orderedItems) {
    if (!item?.instanceId) continue;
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
  size = 'icon',
  items = [],
  ignoreInstanceId = '',
  maxCols = Infinity,
  maxRows = Infinity,
  isBlocked = () => false,
}) => {
  const occupied = getOccupiedCells(items, ignoreInstanceId);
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
  size = 'icon',
  items = [],
  ignoreInstanceId = '',
  maxCols = Infinity,
  maxRows = 80,
  isBlocked = () => false,
}) => {
  const startX = Math.max(0, Math.round(x));
  const startY = Math.max(0, Math.round(y));

  if (isCellAreaFree({ x: startX, y: startY, size, items, ignoreInstanceId, maxCols, maxRows, isBlocked })) {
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
        if (!isCellAreaFree({ x: nextX, y: nextY, size, items, ignoreInstanceId, maxCols, maxRows, isBlocked }))
          continue;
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
        if (
          isCellAreaFree({ x: nextX, y: nextY, size, items, ignoreInstanceId, maxCols, maxRows: Infinity, isBlocked })
        ) {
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

export function deriveLayout(
  items = [],
  availableWidth = 0,
  density = 'comfortable',
  regions = [],
  availableHeight = 0
) {
  const grid = getGridSize(density);
  const origin = getGridOrigin();
  const cols = Math.max(1, ...items.map((item) => Number(item.x || 0) + getItemSpan(item.size).cols));
  const itemRows = Math.max(2, ...items.map((item) => Number(item.y || 0) + getItemSpan(item.size).rows));
  const requiredWidth = origin.x * 2 + cols * grid;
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
    maxCols: Math.max(widest, Math.floor((availableWidth / currentScale - origin.x * 2) / grid)),
    maxRows: heightMeasured
      ? Math.max(tallest, Math.floor((availableHeight / currentScale - origin.y) / grid))
      : Math.max(80, ...items.map((item) => Number(item.y || 0) + getItemSpan(item.size).rows + 2)),
  });
  let { maxCols, maxRows } = computeCapacity(scale);
  let isBlocked = (cell, size) => cellIntersectsRegions(cell, size, { scale, grid, origin }, regions);
  const obstructed = !unmeasured && items.some((item) => isBlocked(item, item.size));
  let cells =
    packed || obstructed
      ? layoutWorkspaceItems({ items, maxCols, maxRows, isBlocked })
      : new Map(items.map((item) => [item.instanceId, { x: item.x, y: item.y }]));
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
      isBlocked = (cell, size) => cellIntersectsRegions(cell, size, { scale, grid, origin }, regions);
      cells = layoutWorkspaceItems({ items, maxCols, maxRows, isBlocked });
      usedRows = Math.max(
        2,
        ...items.map((item) => (cells.get(item.instanceId)?.y || 0) + getItemSpan(item.size).rows)
      );
      if (usedRows * grid * scale <= availableHeight) break;
    }
  }

  const screenRows = heightMeasured ? Math.max(2, Math.floor((availableHeight / scale - origin.y) / grid)) : 0;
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
    width: Math.max(packed ? 0 : requiredWidth, origin.x * 2 + maxCols * grid),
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
  size = 'icon',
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
