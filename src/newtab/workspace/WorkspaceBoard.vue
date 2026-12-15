<template>
  <div
    ref="viewportRef"
    class="board-viewport"
    :class="{ 'show-grid': (drag?.moved && !drag.tab) || !!externalPoint }"
    @dragover.prevent="handleDragOver"
    @dragleave="externalPoint = null"
    @drop.stop.prevent="handleDrop"
  >
    <div ref="boardRef" class="board-space">
      <div ref="searchRef" class="board-search"><slot name="search" /></div>
      <div
        class="board-plane"
        @pointerover="titles.enter"
        @pointerout="titles.leave"
        @focusin="titles.enter"
        @focusout="titles.leave"
        @pointerdown.capture="titles.hide"
        @contextmenu.capture="titles.hide"
        :inert="quiet"
        :class="{
          dragging: !!drag?.moved,
          settling: modeSettling,
          packed: layout.packed,
        }"
        :style="planeStyle"
      >
        <div v-if="preview" class="drop-preview" :class="{ large: drag?.item.size === 'large' }" :style="preview" />
        <!-- Mount the group at its measured origin so existing cards skip the add animation. -->
        <div v-if="viewportWidth" :key="workspaceId" class="board-items">
          <TransitionGroup name="placement">
            <WorkspaceItem
              v-for="item in displayItems"
              :key="item.instanceId"
              :item="item"
              :origin-x="layout.origin.x"
              :grid-density="gridDensity"
              :highlighted="item.instanceId === highlightedItemId"
              :nudged="nudgedIds.includes(item.instanceId)"
              :parked="parkedIds.includes(item.instanceId)"
              :data-item-id="item.instanceId"
              :is-click-suppressed="isClickSuppressed"
              :style="{ visibility: drag?.moved && drag.item.instanceId === item.instanceId ? 'hidden' : undefined }"
              @open="openItem"
              @menu="(item, event) => emit('menu', item, event)"
              @pointer-start="startDrag"
            />
          </TransitionGroup>
        </div>
      </div>
    </div>
    <Teleport to="body">
      <span ref="titleTip" class="canvas-title-tip glass-label" hidden aria-hidden="true"></span>
      <div v-if="drag?.moved" class="drag-ghost" :class="{ landing: !!drag.tab }" :style="ghostStyle" inert>
        <WorkspaceItem :item="ghostItem" :grid-density="gridDensity" />
      </div>
    </Teleport>
  </div>
</template>
<script setup>
import { computed, ref, watch, onMounted, onUnmounted } from 'vue';
import WorkspaceItem from './WorkspaceItem.vue';
import { useCanvasTitle } from './useCanvasTitle.js';
import {
  deriveLayout,
  isWorkspacePoint,
  pointToCell,
  resolvePointCell,
  canonicalDragCell,
  cardInsertion,
  findNearestFreeCell,
  getItemSpan,
} from './layout.js';
import { hasBookmarkDragPayload } from './workspace.js';
const CANVAS_STAGE_BASE_WIDTH = 1200;
const props = defineProps({
  quiet: Boolean,
  workspaceId: { type: String, default: '' },
  items: { type: Array, default: () => [] },
  gridDensity: { type: String, default: 'comfortable' },
  highlightedItemId: { type: String, default: '' },
  nudgedIds: { type: Array, default: () => [] },
  parkedIds: { type: Array, default: () => [] },
  reservedAreas: { type: Array, default: () => [] },
});
const emit = defineEmits(['open', 'menu', 'item-move', 'drop', 'transfer', 'transfer-hover']);
const titleTip = ref(null);
const titles = useCanvasTitle(titleTip);
watch([() => props.workspaceId, () => props.items, () => props.quiet], titles.hide);
const viewportRef = ref(null),
  boardRef = ref(null),
  searchRef = ref(null),
  reserved = ref([]),
  viewportWidth = ref(0),
  height = ref(0),
  drag = ref(null),
  externalPoint = ref(null);
const modeSettling = ref(false);
let observer,
  resizeFrame,
  settleTimer,
  suppressUntil = 0;
const derived = computed(() =>
  deriveLayout(
    props.items,
    viewportWidth.value,
    props.gridDensity,
    reserved.value,
    height.value,
    CANVAS_STAGE_BASE_WIDTH
  )
);
const layout = computed(() => drag.value?.layout || derived.value);
const restingItems = computed(() =>
  props.items.map((item) => ({ ...item, ...layout.value.cells.get(item.instanceId) }))
);
const occupiedItems = computed(() => [
  ...props.items,
  ...restingItems.value.filter((item, i) => item.x !== props.items[i].x || item.y !== props.items[i].y),
]);
// Resolve against the frozen slots, not the animated elements under the
// pointer. Crossing a card once must not repeatedly swap the same two items.
const cardSlots = computed(() => {
  const slots = new Map();
  for (const item of restingItems.value) {
    if (item.kind === 'widget' || item.locked) continue;
    slots.set(item.x + ':' + item.y, item.instanceId);
    slots.set(item.x + 1 + ':' + item.y, item.instanceId);
  }
  return slots;
});
const hoverCard = computed(() => {
  const current = drag.value;
  if (!current?.moved || current.tab || current.item.kind === 'widget') return null;
  const {
    x,
    y,
    layout: { grid, origin, scale },
    rect,
  } = current;
  const px = (x - rect.left) / scale - origin.x;
  const py = (y - rect.top) / scale - origin.y;
  const id = cardSlots.value.get(Math.floor(px / grid) + ':' + Math.floor(py / grid));
  return id && id !== current.item.instanceId ? id : null;
});
// Ignore flyovers on the way to a distant cell. A release always resolves
// immediately, even if the pointer has not rested long enough to animate.
const activeTarget = ref(null);
watch(
  hoverCard,
  (id, _, onCleanup) => {
    if (!id) {
      activeTarget.value = null;
      return;
    }
    const timer = setTimeout(() => {
      activeTarget.value = id;
    }, 75);
    onCleanup(() => clearTimeout(timer));
  },
  { flush: 'sync' }
);
const insertionFor = (id) => id && cardInsertion(restingItems.value, drag.value.item.instanceId, id);
const insertion = computed(() => insertionFor(activeTarget.value));
const displayItems = computed(() => {
  const moves = insertion.value;
  if (!moves) return restingItems.value;
  return restingItems.value.map((item) => {
    const slot = moves.get(item.instanceId);
    return slot ? { ...item, ...layout.value.cells.get(slot) } : item;
  });
});
const planeStyle = computed(() => ({
  width: layout.value.width + 'px',
  height: layout.value.height + 'px',
  transform: 'scale(' + layout.value.scale + ')',
  '--grid-size': layout.value.grid + 'px',
  '--grid-width': layout.value.maxCols * layout.value.grid + 'px',
  '--grid-height': Math.min(layout.value.maxRows * layout.value.grid, layout.value.height) + 'px',
  '--grid-origin-x': layout.value.origin.x + 'px',
}));
// The painted grid, hit test and drop preview share one scaled rectangle.
const pointAllowed = (x, y) => {
  const rect = boardRef.value?.getBoundingClientRect();
  if (!rect) return false;
  const { origin, scale, grid, maxCols, maxRows } = layout.value;
  const left = rect.left + origin.x * scale;
  const bounds = {
    left,
    top: rect.top,
    right: left + maxCols * grid * scale,
    bottom: rect.top + maxRows * grid * scale,
  };
  return isWorkspacePoint(x, y, bounds, [
    ...props.reservedAreas,
    ...[...document.querySelectorAll('[data-workspace-reserved]')].map((element) => element.getBoundingClientRect()),
  ]);
};
const cellAt = (x, y, offset = {}) => {
  const { maxCols, maxRows } = layout.value;
  const cell = pointToCell({
    ...layout.value,
    ...offset,
    clientX: x,
    clientY: y,
    rect: boardRef.value.getBoundingClientRect(),
  });
  // Grabbing the leading edge of a wide card still lets its trailing edge
  // snap to the final column, without requiring an exact grip.
  const span = getItemSpan(drag.value?.item.size);
  return { x: Math.min(cell.x, maxCols - span.cols), y: Math.min(cell.y, maxRows - span.rows) };
};
const getDropTargetFromPoint = (x, y) => {
  if (!pointAllowed(x, y)) return null;
  const cell = cellAt(x, y);
  if (cell.x < 0 || cell.y < 0 || layout.value.isBlocked(cell, 'wide')) {
    return null;
  }
  return {
    cell,
    layout: placementConstraints(),
  };
};
const getPlacementTargetFromPoint = (x, y, size = 'wide') => ({
  cell: resolvePointCell({
    ...layout.value,
    clientX: x,
    clientY: y,
    rect: boardRef.value?.getBoundingClientRect(),
    size,
  }),
  layout: placementConstraints(),
});
// An empty-space drop keeps the original grab offset and packed delta.
function dropCell(point) {
  if (!point || point.tab || !pointAllowed(point.x, point.y)) return null;
  // The ghost uses the painted edge. The grid includes the gutter on both sides.
  const cell = cellAt(point.x, point.y, drag.value?.gridOffset);
  if (cell.x < 0 || cell.y < 0 || layout.value.isBlocked(cell, drag.value?.item.size || 'wide')) return null;
  const moving = drag.value;
  const target = moving && layout.value.packed ? canonicalDragCell(moving.item, moving.rendered, cell) : cell;
  return findNearestFreeCell({
    ...target,
    size: moving?.item.size || 'wide',
    // A displaced neighbour still owns its saved cell when the strip breaks.
    items: layout.value.packed ? props.items : occupiedItems.value,
    ignoreInstanceId: moving?.item.instanceId,
    ...placementConstraints(),
  });
}
const previewCell = computed(() => {
  if (hoverCard.value) return layout.value.cells.get(hoverCard.value);
  const point = drag.value?.moved ? drag.value : externalPoint.value;
  const target = dropCell(point);
  if (!target) return null;
  return drag.value && layout.value.packed
    ? {
        x: drag.value.rendered.x + target.x - drag.value.item.x,
        y: drag.value.rendered.y + target.y - drag.value.item.y,
      }
    : target;
});
const preview = computed(() => {
  const cell = previewCell.value;
  if (!cell) return null;
  const span = getItemSpan(drag.value?.item.size);
  if (
    cell.x < 0 ||
    cell.y < 0 ||
    cell.x + span.cols > layout.value.maxCols ||
    cell.y + span.rows > layout.value.maxRows ||
    layout.value.isBlocked(cell, drag.value?.item.size || 'wide')
  )
    return null;
  return {
    left: layout.value.origin.x + cell.x * layout.value.grid + 'px',
    top: cell.y * layout.value.grid + 'px',
    width: span.cols * layout.value.grid + 'px',
    height: span.rows * layout.value.grid + 'px',
  };
});
const ghostItem = computed(() => ({ ...drag.value.item, x: 0, y: 0, dragging: true, dragTransform: 'none' }));
const ghostStyle = computed(() => {
  const { x, y, offsetX, offsetY, tab, captureTarget } = drag.value;
  const { scale } = layout.value;
  if (tab) {
    // Dock just below the target so the name stays readable even for 2×2 widgets.
    const rect = tab.getBoundingClientRect();
    const width = captureTarget.offsetWidth;
    const fit = Math.min(scale * 0.76, (rect.width + 16) / width, 68 / captureTarget.offsetHeight);
    const left = rect.left + (rect.width - width * fit) / 2;
    return { transform: `translate3d(${left}px, ${rect.bottom + 10}px, 0) scale(${fit})` };
  }
  return { transform: `translate3d(${x - offsetX * scale}px, ${y - offsetY * scale}px, 0) scale(${scale})` };
});
// Pointer capture keeps event.target on the source tile, even above the switcher.
const workspaceTabAt = (x, y) => {
  const tab = document.elementFromPoint(x, y)?.closest('[data-workspace-drop-id]');
  return tab && tab.dataset.workspaceDropId !== props.workspaceId ? tab : null;
};
const transferRequest = (tab) => ({
  targetId: tab.dataset.workspaceDropId,
  entries: [{ workspaceId: props.workspaceId, instanceId: drag.value.item.instanceId }],
});
const setTransferTab = (tab) => {
  if (!drag.value || drag.value.tab === tab) return;
  drag.value.tab?.removeAttribute('data-transfer-hover');
  drag.value.tab = tab;
  tab?.setAttribute('data-transfer-hover', '');
  emit('transfer-hover', tab ? transferRequest(tab) : null);
};
const isClickSuppressed = () => Date.now() <= suppressUntil;
const openItem = (item, event) => {
  if (!isClickSuppressed()) emit('open', item, event);
};
const stop = () => {
  setTransferTab(null);
  window.removeEventListener('pointermove', moveDrag);
  window.removeEventListener('pointerup', finishDrag);
  window.removeEventListener('pointercancel', cancelDrag);
  window.removeEventListener('blur', cancelDrag);
  window.removeEventListener('keydown', handleDragKey, true);
};
const cancelDrag = () => {
  if (drag.value?.moved || drag.value?.cancelled) suppressUntil = Date.now() + 250;
  stop();
  drag.value = null;
};
const handleDragKey = (event) => {
  if (event.key !== 'Escape' || !drag.value?.moved) return;
  event.preventDefault();
  event.stopPropagation();
  // Retain capture until pointerup to suppress the click even if the user keeps holding.
  setTransferTab(null);
  drag.value = { ...drag.value, moved: false, cancelled: true };
};
const startDrag = (item, event) => {
  // A new press is intentional even during the previous release's click guard.
  if (event.isPrimary) suppressUntil = 0;
  if (
    drag.value ||
    event.button !== 0 ||
    item.locked ||
    event.target?.closest?.('input, textarea, select, [contenteditable="true"], [data-widget-no-drag]')
  ) {
    return;
  }
  const rect = event.currentTarget.getBoundingClientRect();
  const pointerScale = boardRef.value.querySelector('.board-plane').getBoundingClientRect().width / layout.value.width;
  const offsetX = (event.clientX - rect.left) / pointerScale;
  const offsetY = (event.clientY - rect.top) / pointerScale;
  const style = getComputedStyle(event.currentTarget);
  drag.value = {
    item: props.items.find((entry) => entry.instanceId === item.instanceId),
    rendered: { x: item.x, y: item.y },
    rect: boardRef.value.getBoundingClientRect(),
    layout: {
      ...layout.value,
      scale: pointerScale,
    },
    captureTarget: event.currentTarget,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    x: event.clientX,
    y: event.clientY,
    offsetX,
    offsetY,
    gridOffset: { offsetX: offsetX + parseFloat(style.marginLeft), offsetY: offsetY + parseFloat(style.marginTop) },
    moved: false,
    tab: null,
  };
  window.addEventListener('pointermove', moveDrag, { passive: false });
  window.addEventListener('pointerup', finishDrag);
  window.addEventListener('pointercancel', cancelDrag);
  window.addEventListener('blur', cancelDrag);
  window.addEventListener('keydown', handleDragKey, true);
};
function moveDrag(event) {
  if (event.pointerId !== drag.value?.pointerId || drag.value.cancelled) return;
  const becameMoved =
    !drag.value.moved && Math.hypot(event.clientX - drag.value.startX, event.clientY - drag.value.startY) > 6;
  if (becameMoved) {
    try {
      drag.value.captureTarget?.setPointerCapture?.(event.pointerId);
    } catch {
      // Ignore capture errors when pointer is no longer active.
    }
  }
  const moved = drag.value.moved || becameMoved;
  if (moved) setTransferTab(workspaceTabAt(event.clientX, event.clientY));
  // A pointer move only invalidates the ghost and the drop preview.
  // Replacing the drag object also invalidates every tile's frozen layout.
  drag.value.x = event.clientX;
  drag.value.y = event.clientY;
  drag.value.moved = moved;
  if (drag.value.moved) event.preventDefault();
}
function finishDrag(event) {
  const current = drag.value;
  if (!current || current.pointerId !== event.pointerId) return;
  if (current.moved) {
    const tab = workspaceTabAt(event.clientX, event.clientY);
    if (tab) {
      emit('transfer', transferRequest(tab));
    } else {
      current.x = event.clientX;
      current.y = event.clientY;
      setTransferTab(null);
      const moves = insertionFor(hoverCard.value);
      if (moves) {
        emit('item-move', current.item, null, moves);
      } else {
        const cell = dropCell(current);
        if (cell) emit('item-move', current.item, cell);
      }
    }
  }
  cancelDrag();
}
const handleDragOver = (event) => {
  event.dataTransfer.dropEffect =
    hasBookmarkDragPayload(event.dataTransfer) && pointAllowed(event.clientX, event.clientY) ? 'copy' : 'none';
  externalPoint.value = { x: event.clientX, y: event.clientY };
};
const handleDrop = (event) => {
  externalPoint.value = null;
  const target = getDropTargetFromPoint(event.clientX, event.clientY);
  if (target && hasBookmarkDragPayload(event.dataTransfer)) emit('drop', target.cell, target.layout, event);
};
const resize = () => {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(() => {
    viewportWidth.value = viewportRef.value?.clientWidth || 0;
    height.value = viewportRef.value?.clientHeight || 0;
    const board = boardRef.value?.getBoundingClientRect();
    if (board && searchRef.value) {
      const search = searchRef.value.getBoundingClientRect();
      reserved.value = [
        {
          left: search.left - board.left - 12,
          right: search.right - board.left + 12,
          top: search.top - board.top - 12,
          bottom: search.bottom - board.top + 12,
        },
      ];
    }
  });
};
watch(
  () => derived.value.packed,
  () => {
    modeSettling.value = true;
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      modeSettling.value = false;
    }, 160);
  }
);
watch(
  () => props.workspaceId,
  () => {
    if (drag.value) cancelDrag();
    externalPoint.value = null;
  }
);
watch(
  () => props.items,
  (items, before) => {
    // Optimistic saves can replace the array with identical geometry.
    if (!drag.value) return;
    if (
      items.length !== before.length ||
      items.some((item, i) => {
        const prev = before[i];
        return (
          item.instanceId !== prev.instanceId ||
          item.size !== prev.size ||
          item.x !== prev.x ||
          item.y !== prev.y ||
          item.locked !== prev.locked
        );
      })
    )
      cancelDrag();
  }
);
onMounted(() => {
  viewportWidth.value = viewportRef.value.clientWidth;
  height.value = viewportRef.value.clientHeight;
  observer = new ResizeObserver(resize);
  observer.observe(viewportRef.value);
  observer.observe(boardRef.value);
  observer.observe(searchRef.value);
  resize();
});
onUnmounted(() => {
  stop();
  observer?.disconnect();
  cancelAnimationFrame(resizeFrame);
  clearTimeout(settleTimer);
});
const placementConstraints = () => ({
  maxCols: layout.value.packed ? Infinity : layout.value.maxCols,
  maxRows: layout.value.packed ? Infinity : layout.value.maxRows,
  isBlocked: layout.value.packed ? () => false : layout.value.isBlocked,
});
defineExpose({
  getDropTargetFromPoint,
  getPlacementTargetFromPoint,
  placementConstraints,
  locate: (id) => {
    const node = [...(boardRef.value?.querySelectorAll('[data-item-id]') || [])].find((el) => el.dataset.itemId === id);
    node?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
  },
});
</script>
<style scoped>
.board-viewport {
  width: 100%;
  height: 100%;
  overflow: hidden;
  position: relative;
}
/* Reveal the placement grid only during a drag. */
.board-plane::before {
  content: '';
  position: absolute;
  top: 0;
  left: var(--grid-origin-x);
  width: var(--grid-width);
  height: var(--grid-height);
  box-shadow: inset -1px -1px var(--line-soft);
  z-index: 0;
  pointer-events: none;
  background-image:
    linear-gradient(var(--line-soft) 1px, transparent 1px),
    linear-gradient(90deg, var(--line-soft) 1px, transparent 1px);
  background-size: var(--grid-size) var(--grid-size);
  opacity: 0;
  transition: opacity 180ms ease;
}
.board-viewport.show-grid .board-plane::before {
  opacity: 1;
}
.board-space {
  position: relative;
  width: 100%;
  height: 100%;
  margin: 0 auto;
}
.board-search {
  position: absolute;
  top: calc(var(--search-height, 44dvh) - var(--canvas-top-safe));
  left: 50%;
  transform: translate(-50%, -30px);
  width: min(648px, calc(100% - 36px));
  z-index: 7;
}
.board-plane {
  position: relative;
  transform-origin: top left;
  transition: transform 150ms ease;
}

.board-items {
  position: absolute;
  inset: 0;
  animation: board-swap-in 120ms ease-out;
}

@keyframes board-swap-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
.board-plane.dragging {
  transition: none;
}
.settling {
  animation: layout-settle 160ms ease;
}
.settling :deep(.canvas-item) {
  transition: none;
}
.packed:not(.dragging) :deep(.canvas-item) {
  transition: none;
}
@keyframes layout-settle {
  from {
    opacity: 0.55;
  }
  to {
    opacity: 1;
  }
}
/* Matches the inset tile, while the element itself still covers the whole cell. */
.drop-preview {
  position: absolute;
  pointer-events: none;

  &.large::before {
    border-radius: var(--glass-radius-lg);
  }
  &::before {
    corner-shape: var(--glass-curve, round);
    content: '';
    position: absolute;
    inset: 6px;
    border: 1px dashed var(--glass-preview-border);
    border-radius: var(--glass-radius-tile);
    background: var(--glass-preview-bg);
    box-shadow: inset 0 1px 0 0 var(--glass-highlight);
  }
}
.drag-ghost {
  position: fixed;
  left: 0;
  top: 0;
  z-index: 100;
  pointer-events: none;
  transform-origin: top left;
}
.drag-ghost.landing {
  transition: transform 220ms var(--glass-spring);
}
.canvas-title-tip {
  position: fixed;
  z-index: 40;
  width: max-content;
  max-width: min(360px, calc(100vw - 24px));
  max-height: calc(100dvh - 24px);
  overflow: auto;
  overflow-wrap: anywhere;
  padding: 7px 11px;
  font-size: 13px;
  line-height: 1.5;
  font-weight: 500;
  border-radius: var(--glass-radius-sm);
  @media (prefers-reduced-motion: no-preference) {
    animation: title-in 110ms ease-out;
  }
}
@keyframes title-in {
  from {
    opacity: 0;
  }
}
/* The ghost is placed from the tile's painted corner, so it drops the in-cell inset. */
.drag-ghost :deep(.canvas-item) {
  margin: 0;
}
.placement-enter-active {
  animation: item-add 160ms ease;
}
.placement-leave-active {
  transition:
    opacity 140ms,
    scale 140ms;
  pointer-events: none;
}
.placement-leave-to {
  opacity: 0;
  scale: 0.96;
}
@keyframes item-add {
  from {
    opacity: 0;
    scale: 0.96;
  }
  to {
    opacity: 1;
    scale: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  *,
  :deep(*),
  .board-plane::before {
    animation: none !important;
    transition: none !important;
  }
}
</style>
