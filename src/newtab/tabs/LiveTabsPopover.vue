<template>
  <div class="live-tabs">
    <button
      ref="trigger"
      v-glass-lens
      type="button"
      class="live-tabs-trigger glass-chrome glass-pill glass-hover"
      :class="{ 'is-open': open, 'is-pulsing': pulsing }"
      data-testid="live-tabs-trigger"
      :title="$t('liveTabsTitle')"
      :aria-label="$t('liveTabsTitle') + ': ' + totalTabCount"
      :aria-expanded="open"
      aria-haspopup="dialog"
      @click.stop="toggle"
    >
      <span class="live-tabs-trigger-inner">
        <span class="live-tabs-dot" :class="{ idle: totalTabCount === 0 }" aria-hidden="true"></span>
        <span class="live-tabs-count-wrap">
          <Transition :name="countDirection === 'up' ? 'count-up' : 'count-down'" mode="out-in">
            <span :key="totalTabCount" class="live-tabs-count">{{ totalTabCount }}</span>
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
      <Transition name="island-morph">
        <section
          v-if="open"
          ref="panel"
          class="live-tabs-panel glass-panel"
          :style="{ '--island-origin-x': `${panelOriginX}px` }"
          role="dialog"
          data-workspace-reserved
          :aria-label="$t('liveTabsTitle')"
          tabindex="-1"
          @click.stop
          @keydown.esc.stop="close"
        >
          <div class="live-tabs-heading">
            <strong>{{ $t('liveTabsTitle') }}</strong>
            <span class="live-tabs-heading-count glass-chip">{{ totalTabCount }}</span>
            <button type="button" class="live-tabs-panel-close glass-row" :aria-label="$t('close')" @click="close">
              <svg
                width="14"
                height="14"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                aria-hidden="true"
              >
                <path d="m4 4 8 8m0-8-8 8" />
              </svg>
            </button>
          </div>

          <div class="live-tabs-controls glass-inset">
            <div class="live-tabs-action-row">
              <GlassButton
                :type="sweepableCount > 0 ? 'primary' : 'default'"
                class="live-tabs-sweep-btn"
                :disabled="sweepableCount === 0"
                data-testid="sweep-tabs-btn"
                @click="handleSweep"
              >
                {{ $t('liveTabsSweepAction') }} ({{ sweepableCount }})
              </GlassButton>
              <GlassButton
                v-if="duplicateCount > 0"
                class="live-tabs-dedupe-btn"
                data-testid="dedupe-tabs-btn"
                @click="handleDedupe"
              >
                {{ $t('liveTabsDedupeAction').replace('{count}', duplicateCount) }}
              </GlassButton>
            </div>
            <div class="live-tabs-toggle-row">
              <span class="live-tabs-toggle-label">{{ $t('liveTabsCloseAfterSweep') }}</span>
              <GlassSwitch
                v-model:checked="closeAfterSweep"
                :aria-label="$t('liveTabsCloseAfterSweep')"
                data-testid="sweep-close-switch"
              />
            </div>
          </div>

          <label class="live-tabs-search">
            <svg
              class="live-tabs-search-icon"
              viewBox="0 0 16 16"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              stroke-width="1.65"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <circle cx="7.2" cy="7.2" r="4.6" />
              <path d="m10.6 10.6 3 3" />
            </svg>
            <input
              v-model="filterQuery"
              type="text"
              class="live-tabs-filter-input"
              :placeholder="$t('liveTabsFilterPlaceholder')"
            />
            <button
              v-if="filterQuery"
              type="button"
              class="live-tabs-filter-clear"
              :aria-label="$t('clearSearch')"
              @click.prevent="filterQuery = ''"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
                aria-hidden="true"
              >
                <path d="m4 4 8 8m0-8-8 8" />
              </svg>
            </button>
          </label>

          <div class="live-tabs-list">
            <template v-if="filteredCurrentTabs.length">
              <div v-if="filteredOtherTabs.length" class="live-tabs-section-title">
                {{ $t('liveTabsCurrentWindow') }} ({{ filteredCurrentTabs.length }})
              </div>
              <div
                v-for="tab in filteredCurrentTabs"
                :key="tab.id"
                class="live-tab-row glass-row"
                draggable="true"
                @dragstart="handleDragStart(tab, $event)"
              >
                <button type="button" class="live-tab-main" @click="focusTabAndClose(tab)">
                  <BookmarkIcon
                    class="live-tab-icon"
                    :url="tabUrl(tab)"
                    :label="tab.title || getUrlDomain(tabUrl(tab))"
                    :glow="false"
                    loading="lazy"
                  />
                  <span class="live-tab-copy">
                    <span class="live-tab-title">{{ tab.title || getUrlDomain(tabUrl(tab)) }}</span>
                    <span class="live-tab-meta">
                      <span class="live-tab-domain">{{ getUrlDomain(tabUrl(tab)) }}</span>
                      <span v-if="tab.pinned" class="live-tab-badge glass-chip">{{ $t('liveTabsPinnedTag') }}</span>
                      <span v-if="isDuplicate(tab.id)" class="live-tab-badge is-warn">
                        {{ $t('liveTabsDupTag') }}
                      </span>
                    </span>
                  </span>
                </button>
                <div class="live-tab-actions">
                  <button
                    type="button"
                    class="live-tab-action glass-control"
                    :disabled="isOnCanvas(tab)"
                    :title="$t(isOnCanvas(tab) ? 'liveTabsOnCanvas' : 'liveTabsPinToCanvas')"
                    :aria-label="$t(isOnCanvas(tab) ? 'liveTabsOnCanvas' : 'liveTabsPinToCanvas')"
                    @click.stop="emit('pin-tab', tab)"
                  >
                    {{ isOnCanvas(tab) ? '✓' : '+' }}
                  </button>
                  <button
                    type="button"
                    class="live-tab-action live-tab-close glass-control"
                    :title="$t('liveTabsCloseTab')"
                    :aria-label="$t('liveTabsCloseTab')"
                    @click.stop="handleCloseTab(tab)"
                  >
                    ×
                  </button>
                </div>
              </div>
            </template>

            <template v-if="filteredOtherTabs.length">
              <div class="live-tabs-section-title">
                {{ $t('liveTabsOtherWindows') }} ({{ filteredOtherTabs.length }})
              </div>
              <div
                v-for="tab in filteredOtherTabs"
                :key="tab.id"
                class="live-tab-row glass-row"
                draggable="true"
                @dragstart="handleDragStart(tab, $event)"
              >
                <button type="button" class="live-tab-main" @click="focusTabAndClose(tab)">
                  <BookmarkIcon
                    class="live-tab-icon"
                    :url="tabUrl(tab)"
                    :label="tab.title || getUrlDomain(tabUrl(tab))"
                    :glow="false"
                    loading="lazy"
                  />
                  <span class="live-tab-copy">
                    <span class="live-tab-title">{{ tab.title || getUrlDomain(tabUrl(tab)) }}</span>
                    <span class="live-tab-meta">
                      <span class="live-tab-domain">{{ getUrlDomain(tabUrl(tab)) }}</span>
                      <span v-if="isDuplicate(tab.id)" class="live-tab-badge is-warn">
                        {{ $t('liveTabsDupTag') }}
                      </span>
                    </span>
                  </span>
                </button>
                <div class="live-tab-actions">
                  <button
                    type="button"
                    class="live-tab-action glass-control"
                    :disabled="isOnCanvas(tab)"
                    :title="$t(isOnCanvas(tab) ? 'liveTabsOnCanvas' : 'liveTabsPinToCanvas')"
                    :aria-label="$t(isOnCanvas(tab) ? 'liveTabsOnCanvas' : 'liveTabsPinToCanvas')"
                    @click.stop="emit('pin-tab', tab)"
                  >
                    {{ isOnCanvas(tab) ? '✓' : '+' }}
                  </button>
                  <button
                    type="button"
                    class="live-tab-action live-tab-close glass-control"
                    :title="$t('liveTabsCloseTab')"
                    :aria-label="$t('liveTabsCloseTab')"
                    @click.stop="handleCloseTab(tab)"
                  >
                    ×
                  </button>
                </div>
              </div>
            </template>

            <div v-if="!filteredCurrentTabs.length && !filteredOtherTabs.length" class="live-tabs-empty">
              {{ $t('liveTabsEmpty') }}
            </div>
          </div>
        </section>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, inject, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import BookmarkIcon from '../shared/BookmarkIcon.vue';
import GlassButton from '../shared/GlassButton.vue';
import GlassSwitch from '../shared/GlassSwitch.vue';
import { scoreEntry, tokenizeQuery } from '../bookmarks/search.js';
import { toast } from '../shared/glassToast.js';
import { translate as t } from '../locales/index.js';
import { CANVAS_BOOKMARK_DRAG_MIME, createBookmarkDragPayload, getUrlDomain } from '../workspace/workspace.js';
import { getTabUrl, normalizeStrictTabUrl, selectSweepableTabs } from './liveTabs.js';

const props = defineProps({
  canvasItems: {
    type: Array,
    default: () => [],
  },
});

const emit = defineEmits(['sweep', 'pin-tab', 'open-change']);
const liveTabs = inject('liveTabs', null);

const open = ref(false);
const closeAfterSweep = ref(true);
const filterQuery = ref('');
const trigger = ref(null);
const panel = ref(null);
const countDirection = ref('up');
const pulsing = ref(false);
const panelOriginX = ref(0);
let pulseTimer = null;

const tabUrl = (tab) => getTabUrl(tab);
const isDuplicate = (id) => Boolean(liveTabs?.isDuplicateTabId?.(id));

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

const canvasUrlSet = computed(() => {
  const set = new Set();
  for (const item of props.canvasItems || []) {
    if (!item || item.kind === 'widget') continue;
    const strict = normalizeStrictTabUrl(item.displayUrl || item.cachedUrl || '');
    if (strict) set.add(strict);
  }
  return set;
});

const isOnCanvas = (tab) => {
  const strict = normalizeStrictTabUrl(tabUrl(tab));
  return strict ? canvasUrlSet.value.has(strict) : false;
};

const filterTabList = (list) => {
  const tokens = tokenizeQuery(filterQuery.value);
  if (!tokens.length) return list;
  return list.filter((tab) => scoreEntry(tokens, { title: tab.title || '', url: tabUrl(tab) }) > 0);
};

const filteredCurrentTabs = computed(() => filterTabList(currentTabs.value));
const filteredOtherTabs = computed(() => filterTabList(otherTabs.value));

const updatePanelOrigin = () => {
  const triggerRect = trigger.value?.getBoundingClientRect?.();
  if (!triggerRect || typeof window === 'undefined') {
    panelOriginX.value = 0;
    return;
  }
  const triggerCenter = triggerRect.left + triggerRect.width / 2;
  const viewportCenter = window.innerWidth / 2;
  const panelWidth = Math.min(404, window.innerWidth - 28);
  const maxOffset = Math.max(0, panelWidth / 2 - 24);
  panelOriginX.value = Math.max(-maxOffset, Math.min(maxOffset, Math.round(triggerCenter - viewportCenter)));
};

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

watch(open, (val) => {
  emit('open-change', val);
});

watch([totalTabCount, duplicateCount], ([nextCount], [prevCount]) => {
  if (nextCount !== prevCount) {
    countDirection.value = nextCount > prevCount ? 'up' : 'down';
  }
  triggerPulse();
  if (open.value) void nextTick(updatePanelOrigin);
});

const close = () => {
  open.value = false;
  trigger.value?.focus();
};

const toggle = async () => {
  if (!open.value) updatePanelOrigin();
  open.value = !open.value;
  if (open.value) {
    void liveTabs?.refreshTabs?.();
    await nextTick();
    updatePanelOrigin();
    panel.value?.focus();
  }
};

const focusTabAndClose = async (tab) => {
  const result = await liveTabs?.focusTab?.(tab);
  open.value = false;
  if (result?.demo) {
    toast.info(t('liveTabsDemoSwitched').replace('{title}', tab.title || getUrlDomain(tabUrl(tab))));
  }
};

const handleCloseTab = async (tab) => {
  if (!tab?.id) return;
  await liveTabs?.closeTab?.(tab.id);
};

const handleDedupe = async () => {
  const closed = await liveTabs?.closeDuplicateTabs?.();
  if (closed > 0) {
    toast.success(t('liveTabsDedupeDone').replace('{count}', closed));
  }
};

const handleSweep = () => {
  open.value = false;
  emit('sweep', { closeTabs: closeAfterSweep.value });
};

const handleDragStart = (tab, event) => {
  const url = tabUrl(tab);
  if (!url || !event?.dataTransfer) return;
  event.dataTransfer.effectAllowed = 'copy';
  event.dataTransfer.setData(
    CANVAS_BOOKMARK_DRAG_MIME,
    createBookmarkDragPayload({
      id: '',
      title: tab.title || getUrlDomain(url),
      url,
    })
  );
};

const handleEscape = (event) => {
  if (open.value && event.key === 'Escape') {
    event.stopPropagation();
    close();
  }
};

const handleOutsideClick = (event) => {
  if (open.value && !panel.value?.contains(event.target) && !trigger.value?.contains(event.target)) {
    open.value = false;
  }
};

const handlePanelResize = () => {
  if (open.value) updatePanelOrigin();
};

onMounted(() => {
  window.addEventListener('click', handleOutsideClick);
  window.addEventListener('keydown', handleEscape);
  window.addEventListener('resize', handlePanelResize);
});

onUnmounted(() => {
  clearTimeout(pulseTimer);
  window.removeEventListener('click', handleOutsideClick);
  window.removeEventListener('keydown', handleEscape);
  window.removeEventListener('resize', handlePanelResize);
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
  border-radius: 999px;
  color: var(--text-sub);
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  transition:
    scale 0.36s var(--glass-spring),
    --glass-lift 0.18s ease,
    color 0.18s ease;

  &:hover {
    color: var(--text-main);
  }

  &:active {
    scale: 0.94;
  }

  &.is-open {
    --glass-lift: var(--glass-lift-max);
    color: var(--text-main);
  }
}

.live-tabs-trigger-inner {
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
  box-shadow: 0 0 8px var(--glass-live-dot-glow);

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

.live-tabs-panel {
  position: fixed;
  top: 66px;
  left: 50%;
  transform: translateX(-50%);
  transform-origin: calc(50% + var(--island-origin-x, 0px)) -14px;
  width: min(404px, calc(100vw - 28px));
  max-height: min(540px, calc(100dvh - 88px));
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: var(--glass-radius-xl);
  color: var(--text-main);
  text-align: left;
  z-index: 25;
}

.island-morph-enter-active {
  transition:
    opacity 180ms ease,
    transform 420ms var(--glass-spring),
    border-radius 360ms var(--glass-ease);
}

.island-morph-leave-active {
  transition:
    opacity 160ms ease,
    transform 220ms cubic-bezier(0.32, 0.72, 0, 1),
    border-radius 200ms ease;
}

.island-morph-enter-from {
  opacity: 0;
  border-radius: 40px;
  transform: translateX(-50%) translateY(-18px) scale(0.46, 0.18);
}

.island-morph-leave-to {
  opacity: 0;
  border-radius: 40px;
  transform: translateX(-50%) translateY(-14px) scale(0.56, 0.22);
}

.island-morph-enter-active > * {
  transition:
    opacity 240ms ease 75ms,
    transform 320ms var(--glass-ease) 55ms;
}

.island-morph-enter-from > * {
  opacity: 0;
  transform: translateY(-6px) scale(0.97);
}

.live-tabs-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;

  strong {
    font-weight: 650;
  }
}

.live-tabs-heading-count {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  color: var(--text-sub);
}

.live-tabs-panel-close {
  display: flex;
  align-items: center;
  justify-content: center;
  margin-left: auto;
  width: 32px;
  height: 32px;
  padding: 0;
  border: none;
  border-radius: 50%;
  flex: 0 0 32px;
  color: var(--text-sub);
  cursor: pointer;

  &:hover {
    color: var(--text-main);
  }
}

.live-tabs-controls {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--glass-radius);
}

.live-tabs-action-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.live-tabs-sweep-btn {
  flex: 1 1 auto;
}

.live-tabs-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  border-top: 1px solid var(--glass-separator);
  padding-top: 10px;
}

.live-tabs-toggle-label {
  font-size: 12px;
  color: var(--text-sub);
}

.live-tabs-search {
  height: 36px;
  border-radius: 999px;
  padding: 0 10px 0 12px;
  display: flex;
  align-items: center;
  gap: 8px;
  background-color: var(--glass-inset-bg);
  border: 1px solid var(--glass-inset-border);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.04);
  transition:
    background-color var(--glass-dur) var(--glass-ease),
    border-color var(--glass-dur) var(--glass-ease),
    box-shadow var(--glass-dur) var(--glass-ease);

  &:hover {
    border-color: var(--glass-focus-border);
  }

  &:focus-within {
    background-color: var(--glass-field-focus-bg);
    border-color: var(--glass-focus-border);
    box-shadow: var(--glass-field-focus-shadow);
  }
}

.live-tabs-search-icon {
  flex-shrink: 0;
  color: var(--text-muted);
}

.live-tabs-filter-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text-main);
  font-size: 12.5px;

  &::placeholder {
    color: var(--text-muted);
    opacity: 1;
  }
}

.live-tabs-filter-clear {
  width: 22px;
  height: 22px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;

  &:hover {
    background-color: var(--glass-row-hover);
    color: var(--text-main);
  }
}

.live-tabs-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  display: flex;
  flex-direction: column;
  gap: 4px;
  scrollbar-width: none;
  -ms-overflow-style: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

.live-tabs-section-title {
  padding: 6px 8px 2px;
  font-size: 11px;
  font-weight: 650;
  color: var(--text-muted);
  letter-spacing: 0.02em;
}

.live-tab-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 12px;
}

.live-tab-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  border: 0;
  padding: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.live-tab-icon {
  width: 28px;
  height: 28px;
  flex: 0 0 28px;
  font-size: 12px;
}

.live-tab-copy {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.live-tab-title,
.live-tab-domain {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.live-tab-title {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-main);
}

.live-tab-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.live-tab-domain {
  font-size: 11px;
  color: var(--text-sub);
}

.live-tab-badge {
  flex: 0 0 auto;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 650;
  color: var(--text-sub);

  &.is-warn {
    color: var(--glass-warn-ink);
    background: var(--glass-warn-bg);
  }
}

.live-tab-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
}

.live-tab-action {
  width: 28px;
  height: 28px;
  padding: 0;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: 600;
  line-height: 1;
  color: var(--text-sub);
  cursor: pointer;

  &:hover:not(:disabled) {
    color: var(--text-main);
  }

  &:disabled {
    opacity: 0.52;
    cursor: default;
  }
}

.live-tabs-empty {
  padding: 20px 12px;
  text-align: center;
  font-size: 12.5px;
  color: var(--text-sub);
}

@media (max-width: 720px) {
  .live-tabs-panel {
    top: 112px;
    max-height: min(520px, calc(100dvh - 128px));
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

@media (prefers-reduced-motion: reduce) {
  .live-tabs-trigger,
  .live-tabs-chevron,
  .live-tabs-trigger-inner,
  .count-up-enter-active,
  .count-up-leave-active,
  .count-down-enter-active,
  .count-down-leave-active,
  .island-dup-enter-active,
  .island-dup-leave-active,
  .island-morph-enter-active,
  .island-morph-leave-active,
  .island-morph-enter-active > * {
    transition: none !important;
    animation: none !important;
  }
}
</style>
