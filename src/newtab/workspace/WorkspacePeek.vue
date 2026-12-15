<template>
  <Transition name="peek">
    <div
      v-if="destination"
      class="workspace-transfer-preview glass-panel"
      :class="{ 'is-blocked': forecast && !forecast.added }"
      :style="position"
      inert
      aria-hidden="true"
    >
      <div class="preview-title">
        <strong>{{ destination.name }}</strong>
        <span v-if="forecast && !forecast.added">{{ $t('organizeUnchanged') }}</span>
        <span v-else-if="forecast" class="increase">+{{ forecast.added }}</span>
        <span v-else>{{ destination.items.length }}</span>
      </div>
      <WorkspaceMini :items="forecast?.items || destination.items" :selected-ids="incoming" receiving />
    </div>
  </Transition>
</template>
<script setup>
import { computed, onUnmounted, ref, watch } from 'vue';
import WorkspaceMini from './WorkspaceMini.vue';
const props = defineProps({
  organizer: { type: Object, required: true },
  pending: { type: Object, default: null },
  hover: { type: String, default: '' },
});
const current = ref(''),
  position = ref({});
let delay;
function reveal(id) {
  const anchor = Array.from(document.querySelectorAll('[data-workspace-drop-id]')).find(
    (el) => el.dataset.workspaceDropId === id
  );
  if (!anchor) return;
  const { left, width, bottom } = anchor.getBoundingClientRect();
  const half = Math.min(155, window.innerWidth / 2 - 12);
  const top = bottom + (props.pending && !props.pending.native ? 88 : 12);
  const searchTop =
    document.querySelector('.canvas-search-shell .search-container')?.getBoundingClientRect().top ?? window.innerHeight;
  position.value = {
    height: Math.min(198, Math.max(138, searchTop - top - 14), window.innerHeight * 0.47) + 'px',
    left: Math.max(half + 10, Math.min(window.innerWidth - 10 - half, left + width / 2)) + 'px',
    top: top + 'px',
  };
  current.value = id;
}
// Releasing pointer capture can re-enter the destination tab. Keep Open and Undo reachable there.
const hoverTarget = computed(() =>
  props.organizer.visible && props.hover === props.organizer.destination?.id ? null : props.hover
);
watch([() => props.pending, hoverTarget, () => props.organizer.activeId], ([pending, hover, active]) => {
  clearTimeout(delay);
  current.value = '';
  if (pending) reveal(pending.targetId);
  else if (hover && hover !== active && matchMedia('(hover: hover)').matches)
    delay = setTimeout(() => reveal(hover), 380);
});
onUnmounted(() => clearTimeout(delay));
const destination = computed(() =>
  props.pending?.targetId === ''
    ? { name: forecast.value.name, stamp: forecast.value.stamp, items: [] }
    : current.value && props.organizer.spaces.find((s) => s.id === current.value)
);
const forecast = computed(() => (props.pending ? props.organizer.preview(props.pending) : null));
const incoming = computed(() => {
  if (!forecast.value?.added) return [];
  const before = new Set(destination.value.items.map((i) => i.instanceId));
  return forecast.value.items.filter((i) => !before.has(i.instanceId)).map((i) => i.instanceId);
});
</script>
<style scoped lang="less">
.workspace-transfer-preview {
  position: fixed;
  z-index: 101;
  width: min(310px, calc(100vw - 24px));
  height: min(198px, 47dvh);
  padding: 8px;
  border-radius: 22px;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  pointer-events: none;
  translate: -50% 0;
  transform-origin: top center;
  .workspace-mini {
    border-radius: 15px;
  }
}
.preview-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 2px 7px 10px;
  font-size: 13px;
  strong,
  span {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  span {
    font-size: 11px;
    color: var(--text-sub);
  }
  .increase {
    font-weight: 630;
    background: #3268d9;
    color: #fff;
    border-radius: 9px;
    padding: 2px 8px;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .peek-enter-active,
  .peek-leave-active {
    transition:
      opacity 0.14s,
      transform 0.23s var(--glass-spring);
  }
  .peek-enter-from,
  .peek-leave-to {
    opacity: 0;
    transform: translateY(-6px) scale(0.92);
  }
}
</style>
