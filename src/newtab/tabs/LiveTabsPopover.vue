<template>
  <div class="live-tabs">
    <button
      ref="trigger"
      v-glass-lens
      type="button"
      class="live-tabs-trigger glass-chrome glass-hover"
      :class="{ 'is-open': open, 'is-pulsing': pulsing }"
      data-testid="live-tabs-trigger"
      :title="$t('liveTabsTitle')"
      :aria-description="$t('liveTabsTitle')"
      :aria-expanded="open"
      aria-haspopup="dialog"
      @pointerdown.left="prepare"
      @keydown.space="prepare"
      @keyup.space="expire"
      @blur="abandon"
      @click.stop="toggle"
    >
      <span class="live-tabs-trigger-inner">
        <span class="live-tabs-dot" :class="{ idle: totalTabCount === 0 }" aria-hidden="true"></span>
        <span class="live-tabs-count-wrap">
          <Transition :name="countDirection === 'up' ? 'count-up' : 'count-down'" mode="out-in">
            <span :key="countRevision" class="live-tabs-count">{{ totalTabCount }}</span>
          </Transition>
        </span>
        <span class="live-tabs-label">{{ $t('liveTabsShort') }}</span>
        <Transition name="island-dup">
          <span v-if="duplicateCount > 0" class="live-tabs-dup" data-testid="live-tabs-dup-badge">
            · {{ $t('liveTabsDuplicateChip').replace('{count}', duplicateCount) }}
          </span>
        </Transition>
        <svg
          class="live-tabs-chevron"
          viewBox="0 0 12 12"
          width="11"
          height="11"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M2.75 4.5 6 7.75 9.25 4.5" />
        </svg>
      </span>
    </button>

    <Teleport to="body">
      <div v-if="present || preparing" class="organizer-layer" :class="{ preparing }" :inert="!open">
        <div class="desk-shade glass-scrim" aria-hidden="true" @click="close"></div>
        <section
          ref="panel"
          class="live-tabs-panel glass-panel-content"
          aria-modal="true"
          role="dialog"
          data-workspace-reserved
          :aria-label="$t('organizeSpaces')"
          tabindex="-1"
          @click.stop
          @dragover.prevent
          @drop.prevent
          @keydown.stop="handlePanelKey"
        >
          <div ref="sheet" v-glass-lens class="organizer-sheet glass-panel glass-modal" aria-hidden="true"></div>
          <WorkspaceOverview
            v-if="ready"
            ref="content"
            :organizer="organizer"
            :seed="seed"
            :canvas-items="canvasItems"
            @close="close"
            @pin-tab="emit('pin-tab', $event)"
          >
            <div class="live-tabs-controls">
              <div class="live-tabs-action-row">
                <GlassButton :disabled="!sweepableCount" data-testid="sweep-tabs-btn" @click="handleSweep">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="1.5"
                    aria-hidden="true"
                  >
                    <path d="M3 10v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5M10 2v10m-4-4 4 4 4-4" />
                  </svg>
                  {{ $t('liveTabsSweepAction') }}
                  <span class="sweep-count">{{
                    sweepableCount > MAX_FOLDER_IMPORT_ITEMS
                      ? MAX_FOLDER_IMPORT_ITEMS + ' / ' + sweepableCount
                      : sweepableCount
                  }}</span>
                </GlassButton>
                <GlassButton v-if="duplicateCount > 0" data-testid="dedupe-tabs-btn" @click="handleDedupe">
                  {{ $t('liveTabsDedupeAction').replace('{count}', duplicateCount) }}
                </GlassButton>
              </div>
              <div class="live-tabs-toggle-row">
                <span>{{ $t('liveTabsCloseAfterSweep') }}</span>
                <GlassSwitch
                  v-model:checked="closeAfterSweep"
                  :aria-label="$t('liveTabsCloseAfterSweep')"
                  data-testid="sweep-close-switch"
                />
              </div>
            </div>
          </WorkspaceOverview>
        </section>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { usePanelContent } from '../shared/usePanelContent.js';
import { computed, inject, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import GlassButton from '../shared/GlassButton.vue';
import GlassSwitch from '../shared/GlassSwitch.vue';
import { toast } from '../shared/glassToast.js';
import { translate as t } from '../locales/index.js';
import WorkspaceOverview from '../workspace/WorkspaceOverview.vue';
import { MAX_FOLDER_IMPORT_ITEMS } from '../workspace/importExport.js';
import { selectSweepableTabs } from './liveTabs.js';

defineProps({
  canvasItems: { type: Array, default: () => [] },
  organizer: { type: Object, required: true },
});
const emit = defineEmits(['sweep', 'pin-tab', 'open-change']);
const liveTabs = inject('liveTabs');

const open = ref(false);
// Keep the same controls alive through a reversal, then release the entire gallery.
const present = ref(false);
// A press can prepare layout before release without opening, taking focus,
// or mounting hidden dialogs on every new tab. A click remains authoritative.
const preparing = ref(false);
let expiry;
const ready = usePanelContent(() => preparing.value || present.value);
function abandon() {
  clearTimeout(expiry);
  window.removeEventListener('pointerup', expire);
  window.removeEventListener('pointercancel', abandon);
  window.removeEventListener('blur', abandon);
  preparing.value = false;
}
function expire() {
  clearTimeout(expiry);
  expiry = setTimeout(abandon, 100);
}
function prepare(event) {
  if (present.value || preparing.value || event.repeat || event.isPrimary === false) return;
  preparing.value = true;
  window.addEventListener('pointerup', expire);
  window.addEventListener('pointercancel', abandon);
  window.addEventListener('blur', abandon);
  expiry = setTimeout(abandon, 1500);
}
let keyboardOpen = false;
const closeAfterSweep = ref(true);
const seed = ref(null);
const trigger = ref(null);
const panel = ref(null);
const sheet = ref(null);
const content = ref(null);
// The first browser snapshot is not a change from zero. Reuse the
// initial text node rather than playing an exit transition on startup.
const countRevision = ref(0);
const countDirection = ref('up');
const pulsing = ref(false);
let pulseTimer = null;

const currentTabs = computed(() => liveTabs?.currentWindowTabs?.value || []);
const otherTabs = computed(() => liveTabs?.otherWindowTabs?.value || []);
const totalTabCount = computed(() => currentTabs.value.length + otherTabs.value.length);
const duplicateCount = computed(() => liveTabs?.duplicateInfo?.value?.closableTabIds?.length || 0);

const sweepableCount = computed(
  () =>
    selectSweepableTabs(liveTabs?.tabs?.value || [], {
      currentTabId: liveTabs?.currentTabId?.value,
      currentWindowId: liveTabs?.currentWindowId?.value,
    }).uniqueTabs.length
);

const triggerPulse = () => {
  pulsing.value = false;
  void nextTick(() => {
    pulsing.value = true;
    clearTimeout(pulseTimer);
    pulseTimer = setTimeout(() => {
      pulsing.value = false;
    }, 360);
  });
};

watch(open, async (visible, _, onCleanup) => {
  emit('open-change', visible);
  if (visible) return;

  // An interrupted close reverses the existing CSS transitions. Only the latest close
  // may dispose of the gallery. Reduced motion has no animations to wait for.
  let cancelled = false;
  onCleanup(() => {
    cancelled = true;
  });
  await nextTick();
  if (cancelled || !sheet.value) return;
  await Promise.allSettled(sheet.value.getAnimations().map((animation) => animation.finished));
  if (!cancelled) present.value = false;
});

watch([totalTabCount, duplicateCount, liveTabs.loaded], ([nextCount], [prevCount, , wasLoaded]) => {
  if (!wasLoaded) return;
  if (nextCount !== prevCount) {
    countRevision.value++;
    countDirection.value = nextCount > prevCount ? 'up' : 'down';
  }
  triggerPulse();
});

const close = () => {
  open.value = false;
  seed.value = null;
  trigger.value?.focus({ preventScroll: true, focusVisible: keyboardOpen });
};

const toggle = async (event) => {
  if (open.value) return close();
  keyboardOpen = event?.detail === 0;
  present.value = true;
  abandon();
  open.value = true;
  await nextTick();
  if (open.value) panel.value?.focus({ preventScroll: true });
};

defineExpose({
  show(item) {
    seed.value = item || null;
    if (!open.value) void toggle();
  },
});
const handleDedupe = async () => {
  const closed = await liveTabs?.closeDuplicateTabs?.();
  if (closed > 0) {
    toast.success(t('liveTabsDedupeDone').replace('{count}', closed));
  }
};

const handleSweep = () => {
  close();
  emit('sweep', { closeTabs: closeAfterSweep.value });
};

const handlePanelKey = (event) => {
  if (!content.value) {
    if (event.key === 'Escape') return close();
    ready.value = true;
    if (event.key === 'Tab') event.preventDefault();
    return nextTick(() => {
      if (open.value && content.value) handlePanelKey(event);
    });
  }
  if (event.key !== 'Tab') return content.value?.handleKey(event);
  const controls = [...panel.value.querySelectorAll('button:enabled, input:enabled')].filter(
    (el) => el.tabIndex >= 0 && el.getClientRects().length
  );
  const edge = event.shiftKey ? controls[0] : controls.at(-1);
  if (event.target === edge || event.target === panel.value || event.target === document.body) {
    event.preventDefault();
    controls.at(event.shiftKey ? -1 : 0)?.focus();
  }
};

// Removing a row, a selection or Undo can return focus to the document.
const handleOrphanKey = (event) => {
  if (open.value && panel.value && event.target === document.body) handlePanelKey(event);
};
onMounted(() => {
  window.addEventListener('keydown', handleOrphanKey);
});

onUnmounted(() => {
  abandon();
  clearTimeout(pulseTimer);
  window.removeEventListener('keydown', handleOrphanKey);
});
</script>

<style scoped lang="less">
.live-tabs {
  position: relative;
  min-width: 0;
}

.live-tabs-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 42px;
  min-width: 42px;
  padding: 0 14px;
  border-radius: var(--glass-radius-bar);
  corner-shape: round;
  color: var(--text-sub);
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  transition: color 0.18s ease;

  &:hover {
    color: var(--text-main);
  }

  @media (prefers-reduced-motion: no-preference) {
    &:active .live-tabs-trigger-inner {
      scale: 0.96;
      transition-duration: 70ms;
    }
  }

  &.is-open {
    --glass-lift: var(--glass-lift-max);
    color: var(--text-main);
  }
}

.live-tabs-trigger-inner {
  transition: scale 180ms var(--glass-ease);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  white-space: nowrap;
}

.live-tabs-trigger.is-pulsing .live-tabs-trigger-inner {
  animation: island-bump 340ms var(--glass-spring);
}

@keyframes island-bump {
  0% {
    transform: scale(1);
  }
  45% {
    transform: scale(1.06, 0.96);
  }
  100% {
    transform: scale(1);
  }
}

.live-tabs-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: 0 0 7px;
  background: var(--glass-live-dot);
  box-shadow: none;

  &.idle {
    background: var(--text-muted);
    box-shadow: none;
  }
}

.live-tabs-count-wrap {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1ch;
  height: 18px;
  overflow: hidden;
  line-height: 18px;
}

.count-up-enter-active,
.count-up-leave-active,
.count-down-enter-active,
.count-down-leave-active {
  transition:
    transform 170ms var(--glass-ease),
    opacity 140ms ease;
}

.count-up-enter-from {
  transform: translateY(65%);
  opacity: 0;
}

.count-up-leave-to {
  transform: translateY(-65%);
  opacity: 0;
}

.count-down-enter-from {
  transform: translateY(-65%);
  opacity: 0;
}

.count-down-leave-to {
  transform: translateY(65%);
  opacity: 0;
}

.live-tabs-dup {
  overflow: hidden;
  max-width: 120px;
  color: var(--glass-warn-ink);
  font-weight: 650;
}

.island-dup-enter-active,
.island-dup-leave-active {
  transition:
    max-width 280ms var(--glass-ease),
    opacity 200ms ease,
    transform 280ms var(--glass-spring);
}

.island-dup-enter-from,
.island-dup-leave-to {
  max-width: 0;
  opacity: 0;
  transform: scale(0.85);
}

.live-tabs-chevron {
  flex: 0 0 auto;
  opacity: 0.7;
  transition:
    transform 340ms var(--glass-spring),
    opacity 180ms ease;
}

.live-tabs-trigger.is-open .live-tabs-chevron {
  opacity: 1;
  transform: rotate(180deg);
}

.organizer-layer {
  position: fixed;
  inset: 0;
  z-index: 41;
}
.organizer-layer.preparing {
  pointer-events: none;
  opacity: 0;
}
.desk-shade {
  position: absolute;
  inset: 0;
}
// Let an intentional drag reach the Canvas and workspace strip, never an ordinary press.
.organizer-layer:has(.overview.dragging) {
  pointer-events: none;

  .live-tabs-panel {
    pointer-events: auto;
  }
}
.live-tabs-panel {
  position: absolute;
  top: max(68px, calc(42dvh - 221px));
  --tab-tools-height: 79px;
  left: 50%;
  transform: translateX(-50%);
  width: min(918px, calc(100vw - 40px));
  height: min(526px, calc(100dvh - clamp(88px, 16dvh, 164px)));
  text-align: left;
  border-radius: var(--glass-radius-xl);
  corner-shape: var(--glass-curve, round);
  outline: none;
  padding: 1px;
}
// Paint both pane backgrounds and the divider on the moving surface. Sharing the
// grid keeps their boundary aligned with the content in all three layouts.
.organizer-sheet,
.overview {
  display: grid;
  grid-template-columns: minmax(322px, 46%) minmax(0, 1fr);
  overflow: hidden;
  border-radius: inherit;
  corner-shape: inherit;
}
.organizer-sheet {
  position: absolute;
  inset: 0;
  pointer-events: none;
  transform-origin: 50% 0;
  --_elev: 0 26px 76px -16px #09153642, 0 5px 18px #0b153514;
  &::before {
    content: '';
    background: var(--paper);
    border-right: 1px solid var(--glass-separator);
  }
  &::after {
    content: '';
    background: var(--glass-sidebar-bg);
  }
}
.overview {
  position: relative;
}

// Only the sheet moves. Text, controls and drop targets keep their final coordinates.
// Give the compositor separate surfaces instead of fading a full-viewport group.
.organizer-rest() {
  .desk-shade,
  .overview {
    opacity: 0;
  }
  .organizer-sheet {
    opacity: 0;
    transform: translateY(-12px) scale(0.94, 0.955);
  }
}
@media (prefers-reduced-motion: no-preference) {
  .desk-shade {
    transition: opacity 210ms ease-out;
  }
  .organizer-sheet {
    transition:
      transform 260ms cubic-bezier(0.22, 0.68, 0.22, 1),
      opacity 130ms cubic-bezier(0.16, 0.72, 0.2, 1);
  }
  .overview {
    transition: opacity 200ms cubic-bezier(0.32, 0.06, 0.2, 1);
  }

  @starting-style {
    .organizer-layer {
      .organizer-rest();
    }
  }

  .organizer-layer[inert] {
    .organizer-rest();
    .desk-shade {
      transition: opacity 165ms ease-in-out;
    }
    .organizer-sheet {
      transition:
        transform 165ms ease-in,
        opacity 165ms cubic-bezier(0.62, 0, 0.76, 0.42);
    }
    .overview {
      transition: opacity 115ms ease-in;
    }
  }
}

.live-tabs-controls {
  container-type: inline-size;
  min-height: var(--tab-tools-height);
  padding-top: 12px;
  border-top: 1px solid var(--glass-separator);
  font-size: 12px;
}
.live-tabs-action-row,
.live-tabs-toggle-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.live-tabs-action-row {
  flex-wrap: nowrap;
}
.live-tabs-action-row > button {
  flex: auto;
  min-width: 0;
  font-size: 12px;
  padding: 0 9px;
  border-radius: var(--glass-radius-sm);
  min-height: 34px;
  color: var(--text-main);
  background-color: var(--glass-row-selected);
  box-shadow: var(--glass-row-shadow);
  &:hover:not(:disabled) {
    background-color: var(--pick-tint);
  }
  svg {
    margin-right: 7px;
  }
}
.sweep-count {
  color: var(--text-sub);
  margin-left: 7px;
  font-variant-numeric: tabular-nums;
}
.live-tabs-toggle-row {
  flex-wrap: nowrap;
  margin: 10px 3px 0;
  color: var(--text-sub);
}
@container (max-width: 362px) {
  .live-tabs-action-row > button {
    padding: 0 4px;
    font-size: 11.5px;
    svg {
      display: none;
    }
    .sweep-count {
      margin-left: 4px;
    }
  }
}
@media (max-width: 720px) and (min-height: 531px) {
  .organizer-sheet,
  .overview {
    grid-template-columns: 1fr;
    grid-template-rows: 47% 53%;
  }
  .organizer-sheet::before {
    border-right: 0;
    border-bottom: 1px solid var(--glass-separator);
  }
}
@media (max-width: 720px) and (max-height: 530px) {
  .organizer-sheet,
  .overview {
    grid-template-columns: 52% 48%;
  }
}
@media (max-width: 720px) {
  .live-tabs-panel {
    --tab-tools-height: 65px;
    top: min(110px, 15dvh);
    width: calc(100vw - 16px);
    height: calc(100dvh - min(110px, 15dvh) - 8px);
    border-radius: var(--glass-radius-xl);
  }
  .live-tabs-controls {
    padding-top: 6px;
  }
  .live-tabs-toggle-row {
    margin-top: 6px;
  }
  .live-tabs-action-row > button {
    min-height: 30px;
    font-size: 11.5px;
    padding: 0 6px;
  }
}
@media (max-width: 560px) {
  .live-tabs-label {
    display: none;
  }

  .live-tabs-trigger {
    padding: 0 11px;
  }
}

@media (max-width: 520px) {
  .live-tabs-trigger {
    padding-inline: 10px;
  }
  .live-tabs-dup {
    display: none;
  }
}
@media (forced-colors: active) {
  .desk-shade {
    background: Canvas;
    opacity: 0.75;
  }
}
@media (prefers-reduced-motion: reduce) {
  .live-tabs-trigger,
  .live-tabs-chevron,
  .live-tabs-trigger-inner,
  .count-up-enter-active,
  .count-up-leave-active,
  .count-down-enter-active,
  .count-down-leave-active,
  .island-dup-enter-active,
  .island-dup-leave-active {
    transition: none !important;
    animation: none !important;
  }
}
</style>
