<template>
  <div
    ref="viewportRef"
    class="board-viewport"
    :class="{ 'show-grid': !!drag?.moved || !!externalPoint }"
    :style="viewportStyle"
    @dragover.prevent="handleDragOver"
    @dragleave="externalPoint = null"
    @drop.stop.prevent="handleDrop"
  >
    <div ref="boardRef" class="board-space" :style="boardSpaceStyle">
      <div ref="searchRef" class="board-search"><slot name="search" /></div>
      <div
        class="board-plane"
        :class="{
          dragging: !!drag?.moved,
          settling: modeSettling,
          packed: layout.packed,
        }"
        :style="planeStyle"
      >
        <div v-if="preview" class="drop-preview" :style="preview" />
        <div :key="workspaceId" class="board-items">
          <TransitionGroup name="placement">
            <WorkspaceItem
              v-for="item in displayItems"
              :key="item.instanceId"
              :item="item"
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
      <div v-if="drag?.moved" class="drag-ghost" :style="ghostStyle">
        <WorkspaceItem
          :item="{ ...drag.item, x: 0, y: 0, dragging: true, dragTransform: 'scale(1.04)' }"
          :grid-density="gridDensity"
        />
      </div>
    </Teleport>
  </div>
</template>
<script setup>
import { computed, nextTick, ref, watch, onMounted, onUnmounted } from 'vue';
import WorkspaceItem from './WorkspaceItem.vue';
import {
  deriveLayout,
  getGridOrigin,
  getGridSize,
  isWorkspacePoint,
  pointToCell,
  resolvePointCell,
  canonicalDragCell,
  getItemSpan,
} from './layout.js';
import { hasBookmarkDragPayload } from './workspace.js';
const CANVAS_STAGE_BASE_WIDTH = 1200;
const props = defineProps({
  workspaceId: { type: String, default: '' },
  items: { type: Array, default: () => [] },
  gridDensity: { type: String, default: 'comfortable' },
  highlightedItemId: { type: String, default: '' },
  nudgedIds: { type: Array, default: () => [] },
  parkedIds: { type: Array, default: () => [] },
  reservedAreas: { type: Array, default: () => [] },
});
const emit = defineEmits(['open', 'menu', 'item-move', 'drop']);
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
const stageWidth = computed(() => {
  if (!(viewportWidth.value > 0)) return 0;
  const grid = getGridSize(props.gridDensity);
  const origin = getGridOrigin();
  const itemCols = Math.max(1, ...props.items.map((item) => Number(item.x || 0) + getItemSpan(item.size).cols));
  const requiredWidth = origin.x * 2 + itemCols * grid;
  return Math.min(viewportWidth.value, Math.max(CANVAS_STAGE_BASE_WIDTH, requiredWidth));
});
const derived = computed(() =>
  deriveLayout(props.items, stageWidth.value, props.gridDensity, reserved.value, height.value)
);
const layout = computed(() => drag.value?.layout || derived.value);
const displayItems = computed(() =>
  props.items.map((item) => ({ ...item, ...layout.value.cells.get(item.instanceId) }))
);
const boardSpaceStyle = computed(() => ({
  width: stageWidth.value > 0 ? `${stageWidth.value}px` : '100%',
}));
const viewportStyle = computed(() => {
  const renderedGrid = layout.value.grid * layout.value.scale;
  const stageOffsetX =
    viewportWidth.value > 0 && stageWidth.value > 0 ? (viewportWidth.value - stageWidth.value) / 2 : 0;
  const gridOffsetX = stageOffsetX + layout.value.origin.x * layout.value.scale;
  return {
    '--viewport-grid-size': `${renderedGrid}px`,
    '--viewport-grid-offset-x': `${gridOffsetX}px`,
  };
});
const planeStyle = computed(() => ({
  width: layout.value.width + 'px',
  height: layout.value.height + 'px',
  transform: 'scale(' + layout.value.scale + ')',
  '--grid-size': layout.value.grid + 'px',
  '--grid-origin-x': layout.value.origin.x + 'px',
}));
const pointAllowed = (x, y) =>
  isWorkspacePoint(x, y, boardRef.value?.getBoundingClientRect() || viewportRef.value?.getBoundingClientRect(), [
    ...props.reservedAreas,
    ...[...document.querySelectorAll('[data-workspace-reserved]')].map((element) => element.getBoundingClientRect()),
  ]);
const cellAt = (x, y, offset = {}) =>
  pointToCell({
    ...layout.value,
    ...offset,
    clientX: x,
    clientY: y,
    rect: boardRef.value.getBoundingClientRect(),
  });
const getDropTargetFromPoint = (x, y) => {
  if (!pointAllowed(x, y)) return null;
  const cell = cellAt(x, y);
  if (cell.x + 1 > layout.value.maxCols || cell.y + 1 > layout.value.maxRows || layout.value.isBlocked(cell, 'icon')) {
    return null;
  }
  return {
    cell,
    layout: placementConstraints(),
  };
};
const getPlacementTargetFromPoint = (x, y, size = 'icon') => ({
  cell: resolvePointCell({
    ...layout.value,
    clientX: x,
    clientY: y,
    rect: boardRef.value?.getBoundingClientRect(),
    size,
  }),
  layout: placementConstraints(),
});
const preview = computed(() => {
  const point = drag.value?.moved ? drag.value : externalPoint.value;
  if (!point || !pointAllowed(point.x, point.y)) return null;
  const cell = cellAt(point.x, point.y, drag.value ? { offsetX: drag.value.offsetX, offsetY: drag.value.offsetY } : {});
  const span = getItemSpan(drag.value?.item.size);
  if (
    cell.x + span.cols > layout.value.maxCols ||
    cell.y + span.rows > layout.value.maxRows ||
    layout.value.isBlocked(cell, drag.value?.item.size || 'icon')
  )
    return null;
  return {
    left: layout.value.origin.x + cell.x * layout.value.grid + 'px',
    top: cell.y * layout.value.grid + 'px',
    width: span.cols * layout.value.grid + 'px',
    height: span.rows * layout.value.grid + 'px',
  };
});
const ghostStyle = computed(() => ({
  left: drag.value.x - drag.value.offsetX * layout.value.scale + 'px',
  top: drag.value.y - drag.value.offsetY * layout.value.scale + 'px',
  transform: 'scale(' + layout.value.scale + ')',
}));
const isClickSuppressed = () => Date.now() <= suppressUntil;
const openItem = (item, event) => {
  if (!isClickSuppressed()) emit('open', item, event);
};
const stop = () => {
  window.removeEventListener('pointermove', moveDrag);
  window.removeEventListener('pointerup', finishDrag);
  window.removeEventListener('pointercancel', cancelDrag);
};
const cancelDrag = () => {
  if (drag.value?.moved) suppressUntil = Date.now() + 250;
  drag.value = null;
  stop();
};
const startDrag = (item, event) => {
  if (
    event.button !== 0 ||
    item.locked ||
    event.target?.closest?.('input, textarea, select, [contenteditable="true"], [data-widget-no-drag]')
  ) {
    return;
  }
  const rect = event.currentTarget.getBoundingClientRect();
  const pointerScale = boardRef.value.querySelector('.board-plane').getBoundingClientRect().width / layout.value.width;
  drag.value = {
    item: props.items.find((entry) => entry.instanceId === item.instanceId),
    rendered: { x: item.x, y: item.y },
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
    offsetX: (event.clientX - rect.left) / pointerScale,
    offsetY: (event.clientY - rect.top) / pointerScale,
    moved: false,
  };
  window.addEventListener('pointermove', moveDrag, { passive: false });
  window.addEventListener('pointerup', finishDrag);
  window.addEventListener('pointercancel', cancelDrag);
};
function moveDrag(event) {
  if (event.pointerId !== drag.value?.pointerId) return;
  const becameMoved =
    !drag.value.moved && Math.hypot(event.clientX - drag.value.startX, event.clientY - drag.value.startY) > 6;
  if (becameMoved) {
    try {
      drag.value.captureTarget?.setPointerCapture?.(event.pointerId);
    } catch {
      // Ignore capture errors when pointer is no longer active.
    }
  }
  drag.value = {
    ...drag.value,
    x: event.clientX,
    y: event.clientY,
    moved: drag.value.moved || becameMoved,
  };
  if (drag.value.moved) event.preventDefault();
}
function finishDrag(event) {
  const current = drag.value;
  if (!current || current.pointerId !== event.pointerId) return;
  if (current.moved) {
    suppressUntil = Date.now() + 250;
    if (pointAllowed(event.clientX, event.clientY) && preview.value) {
      const target = cellAt(event.clientX, event.clientY, { offsetX: current.offsetX, offsetY: current.offsetY });
      const cell = canonicalDragCell(current.item, current.rendered, target);
      emit('item-move', current.item, cell, placementConstraints());
    }
  }
  drag.value = null;
  stop();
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
    const board = boardRef.value?.getBoundingClientRect(),
      search = searchRef.value?.getBoundingClientRect();
    if (board && search)
      reserved.value = [
        {
          left: search.left - board.left - 12,
          right: search.right - board.left + 12,
          top: search.top - board.top - 12,
          bottom: search.bottom - board.top + 12,
        },
      ];
  });
};
watch(stageWidth, () => {
  void nextTick(resize);
});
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
  () => {
    if (drag.value && !props.items.some((item) => item.instanceId === drag.value.item.instanceId)) cancelDrag();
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
/* The canonical grid stays subtly visible at rest so glass rims refract it, and deepens while dragging. */
.board-viewport::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background-image:
    linear-gradient(var(--line-soft) 1px, transparent 1px),
    linear-gradient(90deg, var(--line-soft) 1px, transparent 1px);
  background-size: var(--viewport-grid-size, 96px) var(--viewport-grid-size, 96px);
  background-position: var(--viewport-grid-offset-x, 24px) 0;
  opacity: 0.48;
  transition: opacity 180ms ease;
}
.board-viewport.show-grid::before {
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
  top: clamp(48px, calc(50dvh - 96px - var(--canvas-top-safe)), 288px);
  left: 50%;
  transform: translate(-50%, -24px);
  width: min(680px, calc(100% - 48px));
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
.packed :deep(.canvas-item) {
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

  &::before {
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
  z-index: 100;
  pointer-events: none;
  transform-origin: top left;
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
  .board-viewport::before {
    animation: none !important;
    transition: none !important;
  }
}
</style>
