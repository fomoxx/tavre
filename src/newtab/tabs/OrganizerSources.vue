<template>
  <aside class="source-pane" :class="{ selecting: selected.size }">
    <div class="source-tabs">
      <button
        v-for="tab in ['tabs', 'bookmarks']"
        :key="tab"
        type="button"
        :data-source="tab"
        :aria-pressed="mode === tab && !review"
        @click="
          mode = tab;
          review = false;
        "
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          stroke-linejoin="round"
          stroke-width="1.5"
          aria-hidden="true"
        >
          <path v-if="tab === 'tabs'" d="M6 3h11v11m-14-7h10v10H3Z" />
          <path v-else d="M5 3h10v14l-5-3-5 3Z" />
        </svg>
        {{ $t(tab === 'tabs' ? 'searchSectionTabs' : 'searchSectionBookmarks') }}
        <span>{{ tab === 'tabs' ? tabs.length : bookmarkIndex.webLinkCount }}</span>
      </button>
    </div>
    <div v-if="review" class="review-heading">
      <strong>{{ $t('organizeReview') }}</strong>
      <span>{{ selected.size }}</span>
    </div>
    <div v-else class="filter-row">
      <label class="live-tabs-search">
        <svg
          viewBox="0 0 20 20"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          aria-hidden="true"
        >
          <circle cx="8.5" cy="8.5" r="5.5" />
          <path d="m13 13 4 4" />
        </svg>
        <input
          ref="input"
          v-model="query"
          type="search"
          class="live-tabs-filter-input"
          @keydown.down="moveCursor(1, $event)"
          @keydown.up="moveCursor(-1, $event)"
          :placeholder="$t('organizeFind')"
          :aria-label="$t('organizeFind')"
          @keydown.esc="clearFilter"
          @keydown.enter="pickFirst"
        />
        <kbd v-if="!query" aria-hidden="true">/</kbd>
      </label>
      <button
        v-if="rows.length"
        type="button"
        class="select-all glass-row"
        :aria-pressed="allPicked"
        @click="emit('select-all', rows, !allPicked)"
      >
        {{ $t(allPicked ? 'organizeClear' : 'organizeAll') }}
      </button>
    </div>
    <div ref="list" class="live-tabs-list" @scroll.passive="extendList" @dragstart.capture="blockBrushDrag">
      <template v-for="(row, i) in visible" :key="row.key">
        <div v-if="otherWindows && row.tab && (!i || row.other !== rows[i - 1].other)" class="window-name">
          {{ $t(row.other ? 'liveTabsOtherWindows' : 'liveTabsCurrentWindow') }}
        </div>
        <div
          class="live-tab-row glass-row"
          :class="{ picked: selected.has(row.key), pointed: cursor === i }"
          :data-index="i"
          :data-entry="row.key"
          draggable="true"
          @mouseenter="emit('locate', normalizeStrictTabUrl(row.url))"
          @mouseleave="emit('locate', '')"
          @focusin="emit('locate', normalizeStrictTabUrl(row.url))"
          @focusout="emit('locate', '')"
          @dragstart="emit('drag', row, $event)"
        >
          <button
            type="button"
            class="pick"
            :aria-label="$t('organizeSelect').replace('{name}', row.title)"
            :title="$t('organizeSelect').replace('{name}', row.title)"
            :aria-pressed="selected.has(row.key)"
            @pointerdown="beginBrush($event, i)"
            @pointermove="paint"
            @pointerup="finishBrush"
            @pointercancel="cancelBrush"
            @lostpointercapture="cancelBrush"
            @click="clickPick(row, i, $event)"
          >
            <svg viewBox="0 0 16 16" width="17" height="17" fill="none" stroke="currentColor" aria-hidden="true">
              <circle cx="8" cy="8" r="7" />
              <path
                v-if="selected.has(row.key)"
                d="m4.6 8 2.3 2.4 4.6-5"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </button>
          <button type="button" class="live-tab-main" :title="row.url" @click="activate(row, i, $event)">
            <BookmarkIcon class="live-tab-icon" :url="row.url" :label="row.title" :glow="false" />
            <span class="live-tab-copy">
              <strong>{{ row.title }}</strong>
              <span class="meta">
                <span>{{
                  row.tab ? liveTabs.describeTab(row.tab, getUrlDomain(row.url)) : row.path || getUrlDomain(row.url)
                }}</span>
                <small v-if="row.tab?.pinned">{{ $t('liveTabsPinnedTag') }}</small>
                <small v-if="row.tab && liveTabs.isDuplicateTabId(row.tab.id)" class="warn">{{
                  $t('liveTabsDupTag')
                }}</small>
              </span>
            </span>
          </button>
          <button
            v-if="related(row).length > 1"
            class="family glass-row"
            type="button"
            :aria-label="$t(row.tab ? 'organizeDomain' : 'organizeFolder') + ' · ' + related(row).length"
            :title="$t(row.tab ? 'organizeDomain' : 'organizeFolder')"
            @click="selectFamily(row)"
          >
            <svg
              viewBox="0 0 16 16"
              width="15"
              fill="none"
              stroke="currentColor"
              stroke-linejoin="round"
              stroke-width="1.4"
              aria-hidden="true"
            >
              <path d="M1 6 8 2l7 4-7 4zM1 10l7 4 7-4" />
            </svg>
            {{ related(row).length }}
          </button>
          <div v-if="row.tab && !selected.size" class="live-tab-actions">
            <button
              type="button"
              class="live-tab-action glass-row"
              :disabled="onCanvas(row)"
              :title="$t(onCanvas(row) ? 'liveTabsOnCanvas' : 'liveTabsPinToCanvas')"
              :aria-label="$t(onCanvas(row) ? 'liveTabsOnCanvas' : 'liveTabsPinToCanvas')"
              @click="emit('pin-tab', row.tab)"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path :d="onCanvas(row) ? 'm3 8 3.5 3.5 6.5-7' : 'M8 3v10M3 8h10'" />
              </svg>
            </button>
            <button
              type="button"
              class="live-tab-action glass-row"
              :title="$t('liveTabsCloseTab')"
              :aria-label="$t('liveTabsCloseTab')"
              @click="liveTabs.closeTab(row.tab.id)"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                aria-hidden="true"
              >
                <path d="m4 4 8 8M4 12l8-8" />
              </svg>
            </button>
          </div>
        </div>
      </template>
      <p v-if="!rows.length" class="empty">
        {{ $t(query || mode === 'bookmarks' ? 'noSearchResults' : 'liveTabsEmpty') }}
      </p>
      <button
        v-if="rows.length > limit && limit % PAGE_SIZE === 0"
        type="button"
        class="more glass-row"
        @click="limit += BATCH_SIZE"
      >
        {{ $t('organizeMore') }}
      </button>
    </div>
    <div v-if="selected.size || !showTabActions" class="selection-tools" :class="{ tall: showTabActions }">
      <span v-if="!selected.size">{{ $t('organizeBrush') }}</span>
      <template v-else>
        <button type="button" class="glass-row" :aria-pressed="review" @click="review = !review">
          <svg
            width="15"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path v-if="review" d="M8 4l-6 6 6 6M2 10h15" />
            <path v-else d="M3 5l2 2 3-4m-5 10 2 2 3-4m3-6h6m-6 8h6" />
          </svg>
          {{ $t(review ? 'organizeBack' : 'organizeReview') }}
        </button>
        <span v-if="!review" class="selection-summary">{{ selectionPreview }}</span>
      </template>
    </div>
    <slot v-else />
  </aside>
</template>

<script setup>
import { setRoundedDragImage } from '../shared/dragImage.js';
import { computed, inject, ref, watch, nextTick, onUnmounted } from 'vue';
import { isWebBookmarkUrl } from '../bookmarks/bookmarks.js';
import { scoreEntry, tokenizeQuery } from '../bookmarks/search.js';
import { getTabUrl, normalizeStrictTabUrl } from './liveTabs.js';
import { getUrlDomain } from '../workspace/workspace.js';
import BookmarkIcon from '../shared/BookmarkIcon.vue';
import { toast } from '../shared/glassToast.js';
import { translate as t } from '../locales/index.js';

const props = defineProps({
  canvasItems: { type: Array, required: true },
  selected: { type: Set, required: true },
  selection: { type: Array, required: true },
});
const emit = defineEmits(['brush', 'drag', 'locate', 'select', 'select-all', 'close', 'pin-tab']);
const liveTabs = inject('liveTabs');
const bookmarkIndex = inject('bookmarkIndex');
const indexedBookmarks = inject('indexedBookmarks');
// The panel shows 6–9 rows. Keep space ahead of scrolling, without mounting
// the whole page of favicons and selection controls on the first click.
const BATCH_SIZE = 16;
const PAGE_SIZE = 5 * BATCH_SIZE;
const query = ref(''),
  mode = ref(liveTabs.allOpenTabs.value.length ? 'tabs' : 'bookmarks');
const input = ref(null),
  list = ref(null),
  limit = ref(BATCH_SIZE);
const showTabActions = computed(() => mode.value === 'tabs' && !query.value.trim());
const selectionPreview = computed(() => {
  const counts = new Map();
  for (const item of props.selection.slice(0, 3)) counts.set(item.title, (counts.get(item.title) || 0) + 1);
  const titles = [...counts].map(([title, count]) => (count > 1 ? title + ' × ' + count : title));
  return titles.join(' · ') + (props.selection.length > 3 ? ' …' : '');
});
const otherWindows = computed(() => liveTabs.otherWindowTabs.value.length > 0);
const tabs = computed(() =>
  liveTabs.allOpenTabs.value.map((tab) => {
    const url = getTabUrl(tab);
    return {
      key: 'tab:' + tab.id,
      tab,
      id: '',
      title: tab.title || getUrlDomain(url),
      url,
      other: tab.windowId !== liveTabs.currentWindowId.value,
    };
  })
);
const bookmarks = computed(() =>
  indexedBookmarks.value
    .filter((item) => isWebBookmarkUrl(item.url))
    .map((item) => ({
      key: 'bookmark:' + item.id,
      id: item.id,
      title: item.title || getUrlDomain(item.url),
      url: item.url,
      path: item.folderPath,
      parentId: item.parentId,
    }))
);
const canvasUrls = computed(
  () => new Set(props.canvasItems.map((item) => normalizeStrictTabUrl(item.displayUrl)).filter(Boolean))
);
const onCanvas = (row) => canvasUrls.value.has(normalizeStrictTabUrl(row.url));
const review = ref(false),
  cursor = ref(-1);
watch(
  () => props.selected.size,
  (size) => {
    if (!size) review.value = false;
  }
);
const rows = computed(() => {
  if (review.value) return props.selection;
  const tokens = tokenizeQuery(query.value);
  const source = mode.value === 'tabs' ? tabs.value : bookmarks.value;
  return tokens.length ? source.filter((row) => scoreEntry(tokens, row) > 0) : source;
});
const allPicked = computed(() => rows.value.length > 0 && rows.value.every((row) => props.selected.has(row.key)));
const visible = computed(() => rows.value.slice(0, limit.value));
const groupKey = (row) => (row.tab ? 't:' + getUrlDomain(row.url) : 'b:' + (row.parentId || row.path));
const groups = computed(() => {
  const map = new Map();
  for (const row of rows.value) {
    if (row.workspaceId || (!row.tab && !row.path)) continue;
    const key = groupKey(row);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }
  return map;
});
const related = (row) => groups.value.get(groupKey(row)) || [];
function selectFamily(row) {
  const family = related(row);
  emit('select-all', family, !family.every((item) => props.selected.has(item.key)));
}
let brushFrame = 0,
  brush = null,
  ignoreClick = false;
function extendList({ currentTarget: el }) {
  // Keep the existing 80-row page boundary stable for the explicit More action.
  if (
    !brush &&
    limit.value % PAGE_SIZE &&
    limit.value < rows.value.length &&
    el.scrollHeight - el.clientHeight - el.scrollTop < 160
  )
    limit.value += BATCH_SIZE;
}
function blockBrushDrag(event) {
  if (brush) {
    event.preventDefault();
    event.stopPropagation();
  }
}
function beginBrush(event, index) {
  if (event.button !== 0 || !event.isPrimary || event.shiftKey || review.value) return;
  ignoreClick = false;
  const control = event.currentTarget;
  control.setPointerCapture(event.pointerId);
  brush = {
    index,
    to: index,
    id: event.pointerId,
    start: event.clientY,
    y: event.clientY,
    scrollTop: list.value.scrollTop,
    original: props.selection,
    rows: rows.value,
    include: !props.selected.has(rows.value[index].key),
  };
  window.addEventListener('blur', cancelBrush);
}
function paint(event) {
  if (!brush || event.pointerId !== brush.id || (Math.abs(event.clientY - brush.start) < 4 && !brush.changed)) return;
  brush.y = event.clientY;
  updateBrush();
}

// Run only while a held pointer is inside an edge band. Distances are in
// pixels per second so a fast display doesn't select more rows.
function updateBrush(now = 0) {
  if (!brush || !list.value) return;
  const el = list.value;
  const box = el.getBoundingClientRect();
  const band = Math.min(34, box.height / 5);
  if (!band) return;
  const clamp = (value) => Math.min(1, Math.max(0, value));
  const speed = clamp(1 - (box.bottom - brush.y) / band) ** 2 - clamp(1 - (brush.y - box.top) / band) ** 2;
  if (now && speed) el.scrollTop += speed * Math.min(32, now - (brush.time || now - 16)) * 0.76;
  if (now) brush.time = now;
  const remaining = el.scrollHeight - el.clientHeight - el.scrollTop;
  const extend = speed > 0 && remaining < 52 && limit.value < brush.rows.length;
  if (extend) limit.value += BATCH_SIZE;
  const canScroll = speed < 0 ? el.scrollTop > 0 : speed > 0 && (remaining > 1 || extend);
  if (canScroll && !brushFrame)
    brushFrame = requestAnimationFrame((time) => {
      brushFrame = 0;
      updateBrush(time);
    });
  const y = Math.min(box.bottom - 5, Math.max(box.top + 5, brush.y));
  const node = document.elementFromPoint(box.left + 20, y)?.closest('[data-index]');
  let index;
  if (node && el.contains(node)) index = Number(node.dataset.index);
  else if (speed > 0 && remaining < 12) index = visible.value.length - 1;
  else if (speed < 0 && el.scrollTop < 12) index = 0;
  else return;
  if (brush.changed && index === brush.to) return;
  brush.changed = true;
  brush.to = index;
  const chosen = new Map(brush.original.map((row) => [row.key, row]));
  for (const row of brush.rows.slice(Math.min(brush.index, index), Math.max(brush.index, index) + 1)) {
    if (brush.include) chosen.set(row.key, row);
    else chosen.delete(row.key);
  }
  emit('brush', [...chosen.values()]);
}
function finishBrush(event) {
  if (!brush || (event && event.pointerId !== brush.id)) return;
  cancelAnimationFrame(brushFrame);
  brushFrame = 0;
  ignoreClick = !!brush.changed;
  if (brush.changed) anchor = brush.rows[brush.to];
  brush = null;
  window.removeEventListener('blur', cancelBrush);
}
function cancelBrush() {
  if (!brush) return false;
  if (brush.changed) emit('brush', brush.original);
  if (list.value) list.value.scrollTop = brush.scrollTop;
  brush.changed = false;
  finishBrush();
  ignoreClick = true;
  return true;
}
onUnmounted(finishBrush);
function clickPick(row, i, event) {
  if (!ignoreClick || !event.detail) pick(row, i, event);
  ignoreClick = false;
}
function moveCursor(step, event) {
  if (event.isComposing || event.keyCode === 229 || !rows.value.length) return;
  event.preventDefault();
  cursor.value = Math.max(0, Math.min(rows.value.length - 1, cursor.value + step));
  if (cursor.value >= limit.value) limit.value += BATCH_SIZE;
  nextTick(() => list.value?.querySelector('.pointed')?.scrollIntoView({ block: 'nearest' }));
}
let anchor = null;
let previousList;
watch([mode, query], () => {
  previousList = null;
  review.value = false;
});
watch([mode, query, review], ([, , reviewing], [, , wasReviewing]) => {
  cancelBrush();
  if (reviewing && !wasReviewing)
    previousList = { top: list.value?.scrollTop || 0, limit: limit.value, cursor: cursor.value, anchor };
  const saved = !reviewing && wasReviewing ? previousList : null;
  cursor.value = saved?.cursor ?? -1;
  emit('locate', '');
  limit.value = saved?.limit || BATCH_SIZE;
  anchor = saved?.anchor || null;
  nextTick(() => {
    if (list.value) list.value.scrollTop = saved?.top || 0;
  });
});
watch(rows, (current) => {
  if (brush && brush.rows !== current) cancelBrush();
});
function pick(row, i, event) {
  const last = rows.value.indexOf(anchor);
  if (event.shiftKey && last !== -1)
    emit('select-all', rows.value.slice(Math.min(last, i), Math.max(last, i) + 1), true);
  else {
    anchor = row;
    emit('select', row);
  }
}
function clearFilter(event) {
  if (event.isComposing || event.keyCode === 229 || !query.value) return;
  event.preventDefault();
  event.stopPropagation();
  query.value = '';
}
function pickFirst(event) {
  if (event.isComposing || event.keyCode === 229 || !rows.value.length) return;
  event.preventDefault();
  const i = Math.max(0, Math.min(cursor.value, rows.value.length - 1));
  pick(rows.value[i], i, event);
}
function setDragImage(event) {
  setRoundedDragImage(event, event.currentTarget.querySelector('.live-tab-main'));
}
async function activate(row, i, event) {
  if (props.selected.size || !row.tab || event.shiftKey || event.metaKey || event.ctrlKey) {
    pick(row, i, event);
    return;
  }
  const result = await liveTabs.focusTab(row.tab);
  emit('close');
  if (result?.demo) toast.info(t('liveTabsDemoSwitched').replace('{title}', row.title));
}
function focus() {
  review.value = false;
  nextTick(() => input.value?.focus());
}
defineExpose({ cancelBrush, focus, setDragImage });
</script>

<style scoped lang="less">
.source-pane {
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
  padding: 20px 22px 18px;
  gap: 12px;
}
button {
  cursor: pointer;
  border: 0;
  background: transparent;
  padding: 0;
  &:focus-visible {
    outline: 2px solid var(--glass-focus-outline);
  }
}
.source-tabs {
  display: flex;
  gap: 19px;
  min-height: 36px;
  button {
    display: flex;
    align-items: center;
    gap: 7px;
    color: var(--text-sub);
    font-size: 13.5px;
    font-weight: 590;
    padding: 0 2px;
    border-radius: 6px;
    position: relative;
    span {
      font-size: 11.5px;
      padding: 1px 6px;
      background: var(--glass-inset-bg);
      border-radius: 7px;
      font-weight: 540;
      font-variant-numeric: tabular-nums;
    }
    &[aria-pressed='true'] {
      color: var(--text-main);
      &::after {
        content: '';
        position: absolute;
        bottom: 0;
        left: 2px;
        right: 2px;
        height: 2px;
        border-radius: 2px;
        background: currentColor;
      }
    }
  }
}
.filter-row,
.live-tabs-search,
.live-tab-row,
.live-tab-main,
.live-tab-actions,
.meta {
  display: flex;
  align-items: center;
}
.live-tabs-search {
  color: var(--text-sub);
  gap: 8px;
  border-radius: var(--glass-radius-field);
  corner-shape: var(--glass-curve, round);
  height: 36px;
  background: var(--glass-control-bg);
  border: 1px solid var(--glass-separator);
  kbd {
    font: inherit;
    font-size: 11px;
    width: 18px;
    text-align: center;
    line-height: 18px;
    border: 1px solid var(--glass-inset-border);
    border-radius: 5px;
  }
  &:focus-within kbd {
    display: none;
  }
  padding: 0 11px;
  flex: 1;
  min-width: 0;
  &:focus-within {
    background: var(--glass-field-focus-bg);
    border-color: var(--pick-line);
    box-shadow: 0 0 0 2px var(--pick-tint);
  }
}
.live-tabs-filter-input {
  min-width: 0;
  flex: 1;
  height: 100%;
  background: none;
  border: 0;
  outline: none;
  font-size: 13px;
  color: var(--text-main);
  &::placeholder {
    color: var(--text-sub);
  }
}
.select-all,
.more {
  font-size: 12px;
  font-weight: 560;
  padding: 8px;
  border-radius: 10px;
  color: var(--pick-ink);
}
.more {
  width: 100%;
}
.select-all {
  margin-left: 4px;
}
.live-tabs-list {
  flex: 1;
  min-height: 0;
  overflow: auto;
  overflow-x: hidden;
  margin: -3px -13px 0 -7px;
  padding-right: 6px;
  scrollbar-gutter: stable;
  mask-image: linear-gradient(black calc(100% - 10px), transparent);
  padding-bottom: 10px;
  &:not(:hover, :focus-within) {
    scrollbar-color: transparent transparent;
  }
  overscroll-behavior: contain;
}
@row-radius: 14px;
.live-tab-row {
  position: relative;
  padding: 2px 6px;
  border: 1px solid transparent;
  border-radius: @row-radius;
  cursor: grab;
  &.pointed {
    outline: 1.5px solid var(--action-ink);
    outline-offset: -2px;
  }
  &.picked {
    background: var(--pick-tint);
    border-color: var(--pick-line);
  }
  & + .live-tab-row {
    margin-top: 2px;
  }
}
.live-tab-main {
  min-width: 0;
  flex: 1;
  gap: 12px;
  cursor: grab;
  padding: 5px 0;
  text-align: left;
}
.live-tab-main.source-drag-preview {
  position: fixed;
  left: -100vw;
  top: 0;
  padding: 0 11px;
  border-radius: @row-radius;
  clip-path: inset(0 round @row-radius);
  background: rgb(var(--glass-panel-rgb));
  border: 1px solid var(--glass-separator);
  color: var(--glass-ink);
  --text-sub: var(--glass-ink-2);
}
.live-tab-copy {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 3px;
  min-width: 0;
  strong {
    font-weight: 570;
    font-size: 13.5px;
    line-height: 17px;
  }
  strong,
  .meta span {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}
.live-tab-icon {
  width: 31px;
  height: 31px;
  flex: 0 0 31px;
  font-size: 13px;
}
.pick {
  touch-action: none;
  display: grid;
  place-items: center;
  flex: 0 0 32px;
  margin: 0 6px 0 -6px;
  cursor: crosshair;
  height: 40px;
  border-radius: 12px;
  svg {
    pointer-events: none;
    background: rgb(var(--glass-panel-rgb));
    border-radius: 50%;
    color: var(--text-sub);
    box-shadow: var(--glass-row-shadow);
  }
  &[aria-pressed='true'] {
    circle {
      fill: var(--pick-color);
      stroke: var(--pick-color);
    }
    path {
      stroke: white;
    }
  }
}
.live-tab-action {
  display: grid;
  place-items: center;
  color: var(--text-sub);
  border-radius: 9px;
  width: 28px;
  height: 28px;
  &:disabled {
    cursor: default;
  }
}
.live-tab-actions {
  gap: 2px;
  padding-left: 5px;
}
@media (hover: hover) and (pointer: fine) {
  .live-tab-row:not(.picked, :hover, :focus-within) .pick svg {
    opacity: 0.56;
  }
  .live-tab-row:not(:hover, :focus-within) .family {
    opacity: 0;
  }
  .live-tab-row:not(:hover, :focus-within) .live-tab-actions {
    pointer-events: none;
    opacity: 0;
  }
  .pick:hover svg {
    color: var(--pick-color);
  }
  .live-tab-action:hover:not(:disabled) {
    background-color: var(--glass-row-selected);
    box-shadow: var(--glass-row-shadow);
    color: var(--text-main);
  }
}
@media (hover: none), (pointer: coarse) {
  .live-tabs-search kbd {
    display: none;
  }
  .live-tabs-filter-input {
    font-size: 16px;
    &::placeholder {
      font-size: 13px;
    }
  }
  .live-tab-action {
    width: 40px;
    height: 40px;
  }
}
.meta {
  gap: 6px;
  font-size: 11.5px;
  color: var(--text-sub);
}
.meta small {
  white-space: nowrap;
  font-size: 11px;
}
.warn {
  color: var(--glass-warn-ink);
  background: var(--glass-warn-bg);
  padding: 1px 4px;
  border-radius: 5px;
}
.window-name,
.empty {
  padding: 9px 7px 6px;
  font-size: 11.5px;
  font-weight: 540;
  color: var(--text-sub);
}
.empty {
  text-align: center;
}
@media (max-width: 720px) {
  .source-pane {
    padding: 10px 14px;
    gap: 8px;
  }
  .source-tabs {
    min-height: 32px;
    gap: 13px;
    button {
      font-size: 12.5px;
      gap: 4px;
    }
  }
  .live-tab-row {
    padding-block: 0;
  }
  .live-tabs-search {
    height: 32px;
  }
}
@media (max-height: 600px) {
  .source-pane {
    padding: 8px;
    gap: 6px;
  }
  .live-tab-main {
    padding: 0;
  }
}
.family,
.selection-tools,
.selection-tools button {
  display: flex;
  align-items: center;
  gap: 5px;
  color: var(--text-sub);
  font-size: 12px;
}
.family {
  flex: none;
  padding: 6px;
  border-radius: 7px;
  font-variant-numeric: tabular-nums;
}
.selection-tools {
  justify-content: space-between;
  flex: none;
  min-height: 40px;
  &.tall {
    min-height: var(--tab-tools-height);
  }
  gap: 10px;
  border-top: 1px solid var(--glass-separator);
}
.selection-tools button {
  flex: none;
  color: var(--action-ink);
  background: var(--pick-tint);
  padding: 8px 10px;
  border-radius: 9px;
}
.selection-summary {
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.review-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  flex: none;
  font-size: 13px;
  color: var(--pick-ink);
}

@media (max-width: 720px), (max-height: 600px) {
  .selection-tools,
  .review-heading {
    min-height: 32px;
    height: 32px;
  }

  .selection-tools button {
    padding-block: 5px;
  }
  .pick {
    margin-right: 0;
  }
  .live-tab-main {
    gap: 7px;
  }
  .live-tab-actions {
    padding-left: 0;
  }
}
</style>
