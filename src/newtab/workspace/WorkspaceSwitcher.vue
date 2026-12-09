<template>
  <div v-glass-lens class="workspace-switcher glass-chrome glass-pill">
    <div class="workspace-dots-scroll">
      <div ref="dotsRef" class="workspace-dots" role="tablist">
        <span class="workspace-pill" aria-hidden="true">
          <span class="workspace-pill-fill" :class="pillMotion" :style="pillStyle"></span>
        </span>
        <button
          v-for="workspace in workspaces"
          :key="workspace.id"
          :ref="(element) => setDot(workspace.id, element)"
          type="button"
          class="workspace-dot glass-row"
          :class="{ active: workspace.id === activeWorkspaceId, 'is-staging': !!workspace.isStaging }"
          :data-staging="workspace.isStaging ? 'true' : undefined"
          :title="workspace.name"
          role="tab"
          :aria-selected="workspace.id === activeWorkspaceId"
          @click="$emit('select', workspace.id)"
          @contextmenu.prevent="$emit('menu', workspace, $event)"
        >
          <span class="dot-mark"></span>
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
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';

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

defineEmits(['select', 'create', 'import-folder', 'menu']);

// One pill marks the current workspace and flows to the next one: its leading edge arrives first
// and the trailing edge follows, so it stretches and settles like a drop of liquid.
const dotsRef = ref(null);
const dots = new Map();
const setDot = (id, element) => (element ? dots.set(id, element) : dots.delete(id));
const pill = ref(null);
const pillMotion = ref('');
const place = () => {
  const dot = dots.get(props.activeWorkspaceId);
  const track = dotsRef.value;
  if (!dot || !track) {
    pill.value = null;
    return;
  }
  const next = { left: dot.offsetLeft, right: track.clientWidth - dot.offsetLeft - dot.offsetWidth };
  const previous = pill.value;
  pillMotion.value = !previous
    ? ''
    : next.left > previous.left
      ? 'to-right'
      : next.left < previous.left
        ? 'to-left'
        : '';
  pill.value = next;
  dot.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
};
const pillStyle = computed(() =>
  pill.value
    ? { '--pill-left': `${pill.value.left}px`, '--pill-right': `${pill.value.right}px` }
    : { visibility: 'hidden' }
);
watch(
  () => [props.activeWorkspaceId, props.workspaces.map((workspace) => workspace.name).join('\u0000')],
  () => nextTick(place)
);
let observer = null;
onMounted(() => {
  place();
  observer = new ResizeObserver(() => {
    pillMotion.value = '';
    place();
  });
  observer.observe(dotsRef.value);
});
onUnmounted(() => observer?.disconnect());
</script>

<style scoped lang="less">
.workspace-switcher {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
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
  border-radius: 999px;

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
  min-height: 34px;
}

@property --pill-left {
  syntax: '<length>';
  inherits: false;
  initial-value: 0px;
}

@property --pill-right {
  syntax: '<length>';
  inherits: false;
  initial-value: 0px;
}

/* The fill is clipped from two registered lengths, so only paint changes while it flows; the outer
   layer's drop-shadows follow the clipped shape as its outline and lift. */
.workspace-pill {
  position: absolute;
  inset: 3px 0;
  pointer-events: none;
  filter: drop-shadow(0 0 0.5px var(--glass-pill-outline)) drop-shadow(0 1px 3px var(--glass-pill-shadow));
}

.workspace-pill-fill {
  position: absolute;
  inset: 0;
  background-color: var(--glass-row-selected);
  clip-path: inset(0 var(--pill-right) 0 var(--pill-left) round 999px);

  &.to-right {
    transition:
      --pill-right 0.2s var(--glass-spring),
      --pill-left 0.28s var(--glass-ease) 0.03s;
  }

  &.to-left {
    transition:
      --pill-left 0.2s var(--glass-spring),
      --pill-right 0.28s var(--glass-ease) 0.03s;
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
}

.workspace-dot {
  height: 28px;
  min-width: 28px;
  border: 1px solid transparent;
  border-radius: 999px;
  color: var(--text-sub);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 8px;
  cursor: pointer;

  &:hover {
    color: var(--text-main);
  }

  &.active {
    .dot-mark {
      transform: scale(1);
      background: var(--text-main);
      border-color: var(--text-main);
    }
  }
}

.dot-mark {
  width: 10px;
  height: 8px;
  border-radius: 999px;
  border: 1px solid var(--text-muted);
  background: transparent;
  transform: scale(0.9);
  transition:
    width 0.16s ease,
    transform 0.16s ease,
    background-color 0.16s ease,
    border-color 0.16s ease;
}

.workspace-dot.active .dot-mark {
  width: 24px;
}

.workspace-dot.is-staging:not(.active) .dot-mark {
  border-style: dashed;
  border-color: var(--glass-live-dot);
}

.workspace-dot.is-staging.active .dot-mark {
  background: var(--glass-live-dot);
  border-color: var(--glass-live-dot);
  box-shadow: 0 0 8px var(--glass-live-dot-glow);
}

.dot-name {
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 600;
}

.workspace-divider {
  width: 1px;
  height: 14px;
  background: var(--glass-separator);
  flex-shrink: 0;
  margin: 0 2px;
}

.workspace-add,
.workspace-import {
  width: 28px;
  height: 28px;
  padding: 0;
  flex-shrink: 0;
  border: 1px solid transparent;
  border-radius: 999px;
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

@media (prefers-reduced-motion: reduce) {
  .dot-mark,
  .workspace-pill-fill,
  .workspace-add,
  .workspace-import {
    transition: none !important;
  }
}
</style>
