<template>
  <div ref="overview" class="overview" :class="{ dragging: drag }" @dragend="endDrag">
    <OrganizerSources
      ref="sources"
      :canvas-items="canvasItems"
      :selected="selectedKeys"
      :selection="picked"
      @brush="picked = $event"
      @close="emit('close')"
      @pin-tab="emit('pin-tab', $event)"
      @locate="locatedUrl = $event"
      @select="toggle"
      @select-all="selectRows"
      @drag="startDrag"
    >
      <slot />
    </OrganizerSources>
    <div class="targets">
      <header>
        <h2>{{ $t('searchSectionWorkspaces') }}</h2>
        <span v-if="organizer.spaces.length > 1" class="total">{{ organizer.spaces.length }}</span>
        <input
          v-if="organizer.spaces.length > 4"
          v-model="destinationQuery"
          class="space-filter glass-field"
          type="search"
          :placeholder="$t('findSpace')"
          :aria-label="$t('findSpace')"
          @keydown="filterKey"
        />
        <button type="button" class="exit glass-row" :aria-label="$t('close')" @click="emit('close')">
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-width="1.7"
            aria-hidden="true"
          >
            <path d="m3 3 10 10M13 3 3 13" />
          </svg>
        </button>
      </header>
      <div
        ref="gallery"
        class="gallery"
        :class="{ solo: organizer.spaces.length === 1, pair: organizer.spaces.length === 2 }"
      >
        <span class="no-match" v-if="!matches.length" role="status">{{ $t('spaceNoMatch') }}</span>
        <section
          v-for="(space, index) in targets"
          :key="space.id"
          class="target"
          :class="{
            'is-current': space.id === organizer.activeId,
            empty: !space.id,
            ready: canReceive(space.id),
            receiving: hovered === space.id && !!forecast?.added,
            blocked: hovered === space.id && forecast?.added === 0,
          }"
          v-preview-row="space.id"
          :data-target="space.id || 'new'"
          @click="choose(space.id)"
          @mouseenter="enter(space.id)"
          @mouseleave="leave(space.id)"
          @focusin="
            reveal(space.id);
            enter(space.id);
          "
          @focusout="leave(space.id)"
          @dragover.prevent="over(space.id, $event)"
          @dragleave="dragLeave(space.id, $event)"
          @drop.stop.prevent="drop(space.id)"
        >
          <WorkspaceStamp v-if="space.id" :space="space" />
          <button type="button" class="target-label" :disabled="organizer.busy" :aria-description="targetLabel(space)">
            <svg
              v-if="!space.id"
              class="new-icon"
              width="20"
              height="20"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M10 3v14M3 10h14" />
            </svg>
            <span class="name" :title="space.name">{{ !space.id && drag ? $t('organizeNewHint') : space.name }}</span>
            <span v-if="space.id === organizer.activeId" class="current">{{ $t('searchWorkspaceCurrent') }}</span>
            <span v-if="space.id" class="quantity">{{ space.itemCount }}</span>
            <span v-if="hovered === space.id && forecast" class="delta">
              {{ forecast.added ? '+' + forecast.added : '—' }}
            </span>
            <kbd v-else-if="space.id && index < 9" aria-hidden="true">{{ index + 1 }}</kbd>
          </button>
          <div v-if="space.id && (mountedRows.has(space.id) || hovered === space.id)" class="mini-wrap">
            <span v-if="!itemsFor(space).length" class="empty-note">{{ $t('organizeEmpty') }}</span>
            <WorkspaceMini
              :strip="organizer.spaces.length > 1"
              :items="itemsFor(space)"
              :selected-ids="marked(space)"
              :highlight-url="entries.length ? '' : locatedUrl"
              :receiving="canReceive(space.id)"
              @item-drag="(item, event) => startDrag(tile(space.id, item), event)"
              @item-select="(item) => toggle(tile(space.id, item))"
            />
          </div>
        </section>
      </div>
      <footer aria-live="polite" :class="{ active: entries.length || organizer.notice }">
        <template v-if="entries.length">
          <div class="stack" aria-hidden="true">
            <span v-for="entry in entries.slice(0, 4)" :key="entry.key">
              <BookmarkIcon v-if="entry.url" :url="entry.url" :label="entry.title" :glow="false" loading="eager" />
              <svg v-else viewBox="0 0 20 20" width="16" fill="none" stroke="currentColor" stroke-width="1.6">
                <rect x="2" y="4" width="16" height="12" rx="3" />
                <path d="M8 4v12" />
              </svg>
            </span>
          </div>
          <strong>{{ $t('organizeCount').replace('{count}', entries.length) }}</strong>
          <span class="feedback">{{ prediction }}</span>
          <button class="foot-action glass-row" type="button" @click="clear">{{ $t('organizeClear') }}</button>
        </template>
        <template v-else-if="organizer.notice">
          <span class="feedback" role="status">{{ organizer.notice }}</span>
          <button
            v-if="organizer.canUndo"
            type="button"
            class="foot-action undo-transfer glass-row"
            @click="organizer.undo"
          >
            {{ $t('organizeUndo') }}
          </button>
        </template>
        <template v-else>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m5 3 15 7-7 2 4 7-3 2-4-7-4 6Z" />
          </svg>
          <span class="desktop-hint">{{ $t('organizeHint') }}</span>
          <span class="mobile-hint">{{ $t('organizePick') }}</span>
        </template>
      </footer>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, shallowRef, watch, nextTick, onMounted, onUnmounted } from 'vue';
import { setRoundedDragImage } from '../shared/dragImage.js';
import { MAX_FOLDER_IMPORT_ITEMS } from './importExport.js';
import { translate as t } from '../locales/index.js';
import WorkspaceStamp from './WorkspaceStamp.vue';
import OrganizerSources from '../tabs/OrganizerSources.vue';
import WorkspaceMini from './WorkspaceMini.vue';
import BookmarkIcon from '../shared/BookmarkIcon.vue';
import { CANVAS_BOOKMARK_DRAG_MIME, createBookmarkDragPayload } from './workspace.js';

const props = defineProps({
  organizer: { type: Object, required: true },
  canvasItems: { type: Array, required: true },
  seed: { type: Object, default: null },
});
const emit = defineEmits(['close', 'pin-tab']);
const sources = ref(null),
  overview = ref(null),
  gallery = ref(null);
const hovered = ref(null),
  picked = shallowRef([]),
  drag = shallowRef(null);
// Fixed-height targets and labels stay clickable and keyboard accessible.
// Only mount the icon strips when they approach the scroll viewport.
const mountedRows = ref(new Set());
let observer;
function reveal(id) {
  if (id) mountedRows.value.add(id);
}
const vPreviewRow = {
  mounted(el, { value: id }) {
    if (!id) return;
    if (typeof IntersectionObserver === 'undefined') return reveal(id);
    observer ??= new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          reveal(entry.target.dataset.target);
          observer.unobserve(entry.target);
        }
      },
      { root: el.parentElement, rootMargin: '110px 0px' }
    );
    observer.observe(el);
  },
  unmounted(el) {
    observer?.unobserve(el);
  },
};
onUnmounted(() => observer?.disconnect());
const destinationQuery = ref('');
const matches = computed(() => {
  const term = destinationQuery.value.trim().toLowerCase();
  const spaces = props.organizer.spaces;
  return !term || spaces.length <= 4 ? spaces : spaces.filter((s) => s.name.toLowerCase().includes(term));
});
watch(destinationQuery, () => {
  hovered.value = null;
  if (gallery.value) gallery.value.scrollTop = 0;
});
function filterKey(event) {
  if (event.isComposing || event.keyCode === 229) return;
  if (event.key === 'Enter' && !event.repeat && matches.value.length) {
    event.preventDefault();
    void choose(matches.value[0].id);
  } else if (event.key === 'Escape' && destinationQuery.value) {
    event.preventDefault();
    destinationQuery.value = '';
  }
}
const targets = computed(() => [...matches.value, { id: '', name: t('organizeNew'), items: [] }]);
const entries = computed(() => drag.value || picked.value);
const selectedKeys = computed(() => new Set(entries.value.map((entry) => entry.key)));
const locatedUrl = ref('');
const selectedIds = (id) => entries.value.filter((entry) => entry.workspaceId === id).map((entry) => entry.instanceId);
const tile = (workspaceId, item) => ({
  key: 'item:' + workspaceId + ':' + item.instanceId,
  workspaceId,
  instanceId: item.instanceId,
  title: item.displayTitle || item.props?.customLabel || item.props?.title || item.widgetType,
  url: item.displayUrl,
});
watch(
  () => props.seed,
  (item) => {
    if (item) picked.value = [tile(props.organizer.activeId, item)];
  },
  { immediate: true }
);
function selectRows(rows, include) {
  const map = new Map(picked.value.map((row) => [row.key, row]));
  for (const row of rows) {
    if (include) map.set(row.key, row);
    else map.delete(row.key);
  }
  picked.value = Array.from(map.values());
  hovered.value = null;
}
function toggle(row) {
  selectRows([row], !selectedKeys.value.has(row.key));
}
function clear() {
  picked.value = [];
  endDrag();
}
const canReceive = (id) => entries.value.length > 0 && entries.value.every((row) => row.workspaceId !== id);
const forecast = computed(() =>
  hovered.value === null || !canReceive(hovered.value)
    ? null
    : props.organizer.preview({ targetId: hovered.value, entries: entries.value })
);
function marked(space) {
  if (hovered.value !== space.id || !forecast.value?.added) return selectedIds(space.id);
  return forecast.value.items.slice(space.items.length).map((item) => item.instanceId);
}
function itemsFor(space) {
  return hovered.value === space.id && forecast.value?.added ? forecast.value.items : space.items;
}
const prediction = computed(() => {
  if (forecast.value?.added === 0) return t('organizeUnchanged');
  if (forecast.value?.skipped) return t('organizeSkipped').replace('{count}', forecast.value.skipped);
  if (hovered.value !== null && forecast.value)
    return t('organizeSend').replace('{name}', targets.value.find((s) => s.id === hovered.value)?.name);
  if (entries.value.length > MAX_FOLDER_IMPORT_ITEMS)
    return t('organizeLimit').replace('{count}', MAX_FOLDER_IMPORT_ITEMS);
  return t('organizeKeys');
});
function targetLabel(space) {
  if (!entries.value.length && !space.id) return t('canvasAddWorkspace');
  return t(entries.value.length ? 'organizeSend' : 'organizeOpen').replace('{name}', space.name);
}
function enter(id) {
  if (canReceive(id)) hovered.value = id;
}
function leave(id) {
  if (hovered.value === id) hovered.value = null;
}
function dragLeave(id, event) {
  if (!event.currentTarget.contains(event.relatedTarget)) leave(id);
}
function over(id, event) {
  if (!drag.value) return;
  enter(id);
  event.dataTransfer.dropEffect =
    !canReceive(id) || !forecast.value?.added ? 'none' : drag.value.some((e) => e.workspaceId) ? 'move' : 'copy';
}
function startDrag(row, event) {
  drag.value = selectedKeys.value.has(row.key) ? picked.value : [row];
  const dt = event.dataTransfer;
  dt.effectAllowed = drag.value.some((e) => e.workspaceId) ? 'move' : 'copy';
  if (drag.value.length === 1 && !row.workspaceId) {
    dt.setData(CANVAS_BOOKMARK_DRAG_MIME, createBookmarkDragPayload(row));
    sources.value.setDragImage(event);
    return;
  }
  dt.setData('application/tavre-selection', String(drag.value.length));
  // Use the same visible icon stack as the drag image for a multi-selection.
  const stack = overview.value.querySelector('.stack');
  if (stack && drag.value.length > 1) setRoundedDragImage(event, stack, { stack: true });
  else setRoundedDragImage(event, event.currentTarget);
}
function endDrag() {
  hovered.value = null;
  drag.value = null;
}
function drop(id) {
  if (drag.value) void choose(id);
  endDrag();
}
async function choose(id) {
  if (props.organizer.busy) return;
  if (!entries.value.length) {
    if (id) props.organizer.open(id);
    else props.organizer.create();
    emit('close');
    return;
  }
  if (!canReceive(id)) return;
  enter(id);
  if (!forecast.value?.added) return;
  const result = await props.organizer.transfer({ targetId: id, entries: entries.value });
  if (!result?.added) {
    if (!result) clear();
    return;
  }
  clear();
  if (!id) destinationQuery.value = '';
  await nextTick();
  const target = Array.from(gallery.value?.children || []).find((node) => node.dataset.target === result.targetId);
  target?.scrollIntoView({ block: 'nearest' });
  if (target && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    // Paint the rim only. The next drop can start before this one finishes.
    target.animate(
      [{ boxShadow: 'inset 0 0 0 2px var(--glass-live-dot)' }, { boxShadow: 'inset 0 0 0 2px transparent' }],
      { duration: 350, easing: 'ease-out' }
    );
  }
}
function handleKey(event) {
  if (event.isComposing || event.keyCode === 229 || event.defaultPrevented) return;
  const editing = event.target.matches('input');
  if (event.key === 'Escape') {
    if (sources.value?.cancelBrush()) {
      event.preventDefault();
      return;
    }
    if (drag.value) {
      endDrag();
      return;
    }
    event.preventDefault();
    if (entries.value.length) clear();
    else emit('close');
  } else if (
    !event.repeat &&
    !event.ctrlKey &&
    !event.metaKey &&
    (!editing || event.altKey) &&
    /^Digit[1-9]$/.test(event.code)
  ) {
    const target = matches.value[Number(event.code.slice(-1)) - 1];
    if (target && !drag.value) {
      event.preventDefault();
      void choose(target.id);
    }
  } else if (!editing && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !event.shiftKey) {
    event.preventDefault();
    if (props.organizer.canUndo) {
      clear();
      void props.organizer.undo();
    }
  } else if ((!editing && event.key === '/') || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k')) {
    event.preventDefault();
    sources.value.focus();
  }
}
defineExpose({ handleKey });
onMounted(() => {
  // A new gallery already starts at the first workspace. Don't flush layout to scroll to it.
  if (props.organizer.activeId !== targets.value[0].id)
    gallery.value.querySelector('.is-current')?.scrollIntoView({ block: 'nearest' });
});
</script>
<style scoped lang="less" src="./overview.less"></style>
