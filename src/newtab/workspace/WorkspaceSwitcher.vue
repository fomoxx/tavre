<template>
  <div v-glass-lens class="workspace-switcher glass-chrome">
    <div class="workspace-dots-scroll">
      <div ref="dotsRef" class="workspace-dots" role="tablist">
        <span ref="pill" class="workspace-pill-fill" aria-hidden="true"></span>
        <button
          v-for="(workspace, index) in workspaces"
          :key="workspace.id"
          :ref="(element) => setDot(workspace.id, element)"
          type="button"
          class="workspace-dot glass-row"
          :class="{ active: workspace.id === activeWorkspaceId, 'is-staging': !!workspace.isStaging }"
          :data-workspace-drop-id="workspace.id"
          :data-staging="workspace.isStaging ? 'true' : undefined"
          :title="workspace.id === activeWorkspaceId ? workspace.name : undefined"
          :aria-label="workspace.name"
          role="tab"
          draggable="true"
          @dragstart="startReorder(workspace.id, $event)"
          :aria-description="$t('spaceReorder')"
          :tabindex="workspace.id === activeWorkspaceId ? 0 : -1"
          :aria-keyshortcuts="index < 9 ? 'Alt+' + (index + 1) : undefined"
          @keydown="navigate($event, index)"
          :aria-selected="workspace.id === activeWorkspaceId"
          @pointerenter="!$event.buttons && $event.pointerType !== 'touch' && emit('peek', workspace.id)"
          @pointerleave="emit('peek', null)"
          @pointerdown="emit('peek', null)"
          @click="$emit('select', workspace.id)"
          @contextmenu.prevent="$emit('menu', workspace, $event)"
          @dragenter.stop="dragOver"
          @dragover.stop="dragOver"
          @dragleave="dragLeave"
          @drop.stop.prevent="dropBookmark(workspace.id, $event)"
        >
          <WorkspaceStamp v-if="!workspace.isStaging" :space="workspace" />
          <svg
            class="space-icon"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            fill="none"
            aria-hidden="true"
          >
            <path v-if="workspace.isStaging" d="M3 13h5l2 3h4l2-3h5M3 13l4-9h10l4 9v7H3Z" />
            <path class="drop-symbol" d="M12 3v11m-5-5 5 5 5-5M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
            <path class="blocked-symbol" d="M5 12h14" />
          </svg>
          <span class="dot-name glass-ink">{{ workspace.name }}</span>
        </button>
      </div>
    </div>
    <span class="workspace-divider" aria-hidden="true"></span>
    <button
      type="button"
      class="workspace-add glass-row"
      :title="$t('canvasAddWorkspace')"
      :aria-label="$t('canvasAddWorkspace')"
      data-workspace-drop-id=""
      @dragenter.stop="dragOver"
      @dragover.stop="dragOver"
      @dragleave="dragLeave"
      @drop.stop.prevent="dropBookmark('', $event)"
      @click="$emit('create')"
    >
      <svg
        class="glass-ink"
        viewBox="0 0 24 24"
        width="15"
        height="15"
        fill="none"
        stroke="currentColor"
        stroke-width="1.9"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 5v14M5 12h14" />
      </svg>
    </button>
    <button
      type="button"
      class="workspace-import glass-row"
      :title="$t('importFolderAsWorkspace')"
      :aria-label="$t('importFolderAsWorkspace')"
      data-testid="workspace-import-btn"
      @click="$emit('import-folder')"
    >
      <svg
        class="glass-ink"
        viewBox="0 0 24 24"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.85"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path
          d="M2 9V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-1"
        />
        <path d="M2 13h10" />
        <path d="m9 16 3-3-3-3" />
      </svg>
    </button>
  </div>
</template>

<script setup>
import WorkspaceStamp from './WorkspaceStamp.vue';
import { setRoundedDragImage } from '../shared/dragImage.js';
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { CANVAS_BOOKMARK_DRAG_MIME, hasBookmarkDragPayload, parseBookmarkDragPayload } from './workspace.js';

const props = defineProps({
  workspaces: {
    type: Array,
    default: () => [],
  },
  activeWorkspaceId: {
    type: String,
    default: '',
  },
});

const emit = defineEmits([
  'reorder',
  'select',
  'create',
  'import-folder',
  'menu',
  'transfer',
  'peek',
  'transfer-hover',
]);

function navigate(event, index) {
  if (event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
  const count = props.workspaces.length;
  const next = { ArrowLeft: (index + count - 1) % count, ArrowRight: (index + 1) % count, Home: 0, End: count - 1 }[
    event.key
  ];
  if (!Number.isInteger(next)) return;
  event.preventDefault();
  if (event.shiftKey) {
    const dest = event.key === 'ArrowLeft' ? index - 1 : event.key === 'ArrowRight' ? index + 1 : next;
    if (props.workspaces[dest]) emit('reorder', props.workspaces[index].id, props.workspaces[dest].id);
    return;
  }
  const id = props.workspaces[next].id;
  dots.get(id)?.focus();
  emit('select', id);
}
// Native dragover protects the payload. Read our own link once, while
// dragstart still permits it, and validate the actual drop independently.
let nativeLink, landing, movingId;
const reorderMime = 'application/tavre-workspace';
function startReorder(id, event) {
  if (props.workspaces.length < 2) {
    event.preventDefault();
    return;
  }
  emit('peek', null);
  movingId = id;
  event.dataTransfer.setData(reorderMime, id);
  event.dataTransfer.effectAllowed = 'move';
  setRoundedDragImage(event, event.currentTarget, { radius: 10 });
}

function readDrag(event) {
  if (hasBookmarkDragPayload(event.dataTransfer))
    nativeLink = parseBookmarkDragPayload(event.dataTransfer.getData(CANVAS_BOOKMARK_DRAG_MIME));
}
function leaveTarget() {
  if (!landing) return;
  landing.removeAttribute('data-insert');
  landing.removeAttribute('data-transfer-hover');
  landing = null;
  emit('transfer-hover', null);
}
function endDrag() {
  nativeLink = null;
  movingId = null;
  leaveTarget();
}
const dragOver = (event) => {
  if (movingId && event.dataTransfer.types.includes(reorderMime)) {
    const target = event.currentTarget.dataset.workspaceDropId;
    if (!target || movingId === target) {
      leaveTarget();
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (landing === event.currentTarget) return;
    leaveTarget();
    landing = event.currentTarget;
    const index = (id) => props.workspaces.findIndex((s) => s.id === id);
    landing.dataset.insert = index(movingId) < index(target) ? 'after' : 'before';
    return;
  }
  if (!hasBookmarkDragPayload(event.dataTransfer)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'copy';
  if (event.currentTarget === landing) return;
  leaveTarget();
  landing = event.currentTarget;
  landing.setAttribute('data-transfer-hover', '');
  if (nativeLink?.url)
    emit('transfer-hover', { targetId: landing.dataset.workspaceDropId, entries: [nativeLink], native: true });
};
const dragLeave = (event) => {
  if (landing === event.currentTarget && !landing.contains(event.relatedTarget)) leaveTarget();
};
const dropBookmark = (targetId, event) => {
  if (movingId && targetId && event.dataTransfer.getData(reorderMime) === movingId) emit('reorder', movingId, targetId);
  endDrag();
  if (!hasBookmarkDragPayload(event.dataTransfer)) return;
  const bookmark = parseBookmarkDragPayload(event.dataTransfer.getData(CANVAS_BOOKMARK_DRAG_MIME));
  if (bookmark?.url) emit('transfer', { targetId, entries: [bookmark] });
};

// Read the current presentation before retargeting. The selection can change
// direction mid-flight without moving or measuring the buttons on each frame.
const dotsRef = ref(null);
const dots = new Map();
const setDot = (id, element) => (element ? dots.set(id, element) : dots.delete(id));
const pill = ref(null);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let travel, destination;
const stopTravel = () => {
  travel?.cancel();
  travel = null;
};
function place(animate = false) {
  const indicator = pill.value;
  const dot = dots.get(props.activeWorkspaceId);
  if (!indicator || !dotsRef.value) return;
  if (!dot) {
    stopTravel();
    destination = null;
    indicator.hidden = true;
    return;
  }

  const track = dotsRef.value.getBoundingClientRect();
  const target = dot.getBoundingClientRect();
  const left = target.left - track.left;
  if (!animate && destination?.left === left && destination.width === target.width) return;
  destination = { left, width: target.width };
  const current = animate && !reducedMotion.matches ? indicator.getBoundingClientRect() : null;
  const from = current ? current.left - track.left : left;
  dot.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
  stopTravel();
  indicator.hidden = false;
  indicator.style.width = target.width + 'px';
  indicator.style.transform = 'translateX(' + left + 'px)';
  if (!current?.width || !target.width || Math.abs(left - from) < 1) return;

  // Change only transform and opacity during travel. Bound the stretch
  // when skipping across a long row or switching between very different names.
  const distance = left - from;
  const stretch = Math.min(22, Math.abs(distance) * 0.24);
  const midWidth = (target.width + current.width) / 2 + stretch;
  const midLeft = from + distance * 0.55 - stretch / 2;
  const frame = (x, width, opacity) => ({
    transform: 'translateX(' + x + 'px) scaleX(' + width / target.width + ')',
    opacity,
  });
  travel = indicator.animate(
    [frame(from, current.width, 1), frame(midLeft, midWidth, 0.68), frame(left, target.width, 1)],
    { duration: 248, easing: 'cubic-bezier(.22,.78,.22,1)' }
  );
}
watch(
  () => [props.activeWorkspaceId, props.workspaces.map((workspace) => [workspace.id, workspace.name])],
  ([next], [previous]) => place(next !== previous),
  { flush: 'post' }
);
let observer = null;
onMounted(() => {
  window.addEventListener('dragstart', readDrag);
  window.addEventListener('dragend', endDrag, true);
  window.addEventListener('drop', endDrag);
  place();
  reducedMotion.addEventListener('change', stopTravel);
  observer = new ResizeObserver(() => place());
  observer.observe(dotsRef.value);
});
onUnmounted(() => {
  observer?.disconnect();
  reducedMotion.removeEventListener('change', stopTravel);
  stopTravel();
  window.removeEventListener('dragstart', readDrag);
  window.removeEventListener('dragend', endDrag, true);
  window.removeEventListener('drop', endDrag);
});
</script>

<style scoped lang="less">
.workspace-switcher {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  --tab-radius: calc(var(--glass-radius-bar) - 5px);
  border-radius: var(--glass-radius-bar);
  corner-shape: round;
  max-width: 100%;
  height: 42px;
  min-height: 42px;
  padding: 4px;
}

.workspace-dots-scroll {
  min-width: 0;
  flex: 0 1 auto;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
  -ms-overflow-style: none;
  border-radius: var(--tab-radius);
  corner-shape: round;

  &::-webkit-scrollbar {
    display: none;
  }
}

.workspace-dots {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: flex-start;
  gap: 6px;
  min-width: max-content;
  min-height: 32px;
}

.workspace-pill-fill {
  position: absolute;
  inset: 0 auto 0 0;
  pointer-events: none;
  transform-origin: left center;
  border-radius: var(--tab-radius);
  corner-shape: round;
  background-color: var(--glass-row-selected);
  box-shadow: var(--glass-control-edge);
  @media (prefers-reduced-transparency: no-preference) and (prefers-contrast: no-preference) and (forced-colors: none) {
    background-image: linear-gradient(155deg, #ffffff38, transparent 52%, #c2dbff17);
  }
}

/* The pill is the selection, so the active tab draws no fill of its own. */
.workspace-dot.glass-row[aria-selected='true'] {
  position: relative;
  background-color: transparent;
  box-shadow: none;
}

.workspace-dot {
  position: relative;
  &[data-insert]::after {
    content: '';
    position: absolute;
    inset-block: 3px;
    width: 3px;
    border-radius: 2px;
    background: var(--action-ink);
    box-shadow: 0 0 0 1px var(--paper);
    pointer-events: none;
  }
  &[data-insert='before']::after {
    left: 0;
  }
  &[data-insert='after']::after {
    right: 0;
  }
  height: 32px;
  min-width: 36px;
  border: 1px solid transparent;
  border-radius: var(--tab-radius);
  corner-shape: round;
  color: var(--text-sub);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 11px 0 7px;
  cursor: pointer;

  &:hover {
    color: var(--text-main);
  }
}

.workspace-dot:not(.is-staging, [data-transfer-hover]) .space-icon,
.workspace-dot[data-transfer-hover] .space-stamp {
  display: none;
}
.space-icon {
  width: 21px;
  flex-shrink: 0;
}
.workspace-dot.is-staging .space-icon {
  color: var(--glass-live-dot);
}
.drop-symbol,
.blocked-symbol {
  display: none;
}

.canvas-workspace-view:has(.board-plane.dragging) .workspace-dot:not(.active, [data-transfer-hover]) {
  border: 1px dashed color-mix(in srgb, currentColor 48%, transparent);
}

// Show the same landing state for captured canvas pointers and native bookmark drags.
.workspace-switcher .workspace-dot.glass-row[data-transfer-hover] {
  color: #083c32;
  background-color: color-mix(in srgb, var(--glass-live-dot) 35%, white);
  text-shadow: none;
  outline: 1px solid currentColor;
  outline-offset: -2px;
  .dot-name {
    mix-blend-mode: normal;
  }
  .space-icon {
    color: inherit;
  }
  path:not(.drop-symbol) {
    display: none;
  }
  .drop-symbol {
    display: block;
    animation: receive 250ms var(--glass-spring);
  }
}

.canvas-workspace-view:has(.workspace-transfer-preview.is-blocked:not(.peek-leave-active))
  .workspace-dot[data-transfer-hover] {
  color: #434956;
  background-color: #e4e7ed;
  outline-style: dashed;
  .drop-symbol {
    display: none;
  }
  .blocked-symbol {
    display: block;
  }
}

@keyframes receive {
  from {
    transform: translateY(-6px);
    opacity: 0;
  }
}

@media (forced-colors: active) {
  .workspace-switcher .workspace-dot.glass-row[data-transfer-hover] {
    outline: 3px solid Highlight;
  }
}

.dot-name {
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 550;
}

.workspace-divider {
  width: 1px;
  height: 14px;
  background: var(--glass-separator);
  flex-shrink: 0;
  margin: 0 2px;
}

.workspace-switcher .workspace-add[data-transfer-hover] {
  outline: 2px solid var(--glass-live-dot);
  outline-offset: -2px;
  background: color-mix(in srgb, var(--glass-live-dot) 24%, transparent);
}
.workspace-add,
.workspace-import {
  width: 28px;
  height: 32px;
  padding: 0;
  flex-shrink: 0;
  border: 1px solid transparent;
  border-radius: var(--tab-radius);
  corner-shape: round;
  color: var(--text-sub);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
  cursor: pointer;
  transition:
    scale 0.34s var(--glass-spring),
    color 0.16s ease,
    background-color 0.16s ease;

  &:hover {
    color: var(--text-main);
  }

  &:active {
    scale: 0.92;
  }
}

@media (max-width: 620px) {
  .workspace-dot {
    padding-inline: 10px;
  }
  .workspace-dots,
  .workspace-switcher {
    gap: 2px;
  }
  .workspace-divider {
    margin-inline: 0;
  }
  .space-icon,
  .space-stamp {
    display: none;
  }
  .dot-name {
    font-size: 12px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .drop-symbol {
    animation: none !important;
  }
  .workspace-add,
  .workspace-import {
    transition: none !important;
  }
}
</style>
