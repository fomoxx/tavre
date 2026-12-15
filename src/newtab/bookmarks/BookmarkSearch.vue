<template>
  <div ref="searchRoot" class="bookmark-search" data-workspace-reserved @keydown.capture="routeKey">
    <SearchInput
      ref="input"
      v-model:searchKey="query"
      :active="!!query.trim()"
      @enter-key="openSelected"
      @library="openLibrary"
    />
    <Transition name="results">
      <div
        v-if="query.trim()"
        class="canvas-results glass-panel"
        role="group"
        :aria-label="$t('searchBookmark')"
        data-workspace-reserved
      >
        <template v-if="routing">
          <div class="route-head">
            <button type="button" class="glass-row" :aria-label="$t('organizeReturn')" @click="backToResults">
              <svg viewBox="0 0 20 20" width="18" aria-hidden="true"><path d="m12 4-6 6 6 6" /></svg>
            </button>
            <BookmarkIcon :url="routing.url" :label="routing.title" :glow="false" />
            <strong>{{ routing.title }}</strong
            ><span>{{ $t('organizeRoute') }}</span>
          </div>
          <button
            v-for="(space, i) in destinations"
            :key="space.id"
            type="button"
            class="route-row glass-row"
            :aria-current="routeIndex === i"
            :aria-disabled="space.exists"
            :class="{ selected: routeIndex === i }"
            @pointermove="!space.exists && moved($event) && (routeIndex = i)"
            @focus="!space.exists && (routeIndex = i)"
            @click="send(space)"
          >
            <WorkspaceStamp v-if="space.id" :space="space" />
            <svg v-else width="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v14M3 10h14" /></svg>
            <strong>{{ space.name }}</strong>
            <small v-if="space.exists">{{ $t('organizeExists') }}</small>
            <small v-else-if="space.id === activeWorkspaceId">{{ $t('searchWorkspaceCurrent') }}</small>
            <kbd v-if="i < 9">{{ i + 1 }}</kbd>
          </button>
        </template>
        <template v-else>
          <template v-for="section in sections" :key="section.id">
            <div v-if="section.id !== 'web'" class="result-section-label">{{ sectionTitle(section.id) }}</div>
            <div
              v-for="entry in section.items"
              :key="entry.key"
              class="result-row glass-row"
              :class="{ selected: isRowSelected(entry), 'web-result': entry.kind === 'web' }"
              role="group"
              :data-result-kind="entry.kind"
              :draggable="!!entry.source"
              :aria-current="isRowSelected(entry)"
              @pointermove="pointAt($event, entry)"
              @focusin="selectEntry(entry)"
              @dragstart="startDrag($event, entry.source)"
              @contextmenu="handleLinkContextMenu(entry, $event)"
            >
              <button type="button" class="result-open" @click="executeEntry(entry, $event)">
                <WorkspaceStamp v-if="entry.workspace" class="result-ws-badge" :space="entry.workspace" />
                <span v-else-if="entry.command" class="result-command-icon glass-chip" aria-hidden="true">&gt;_</span>
                <span v-else-if="entry.kind === 'web'" class="result-command-icon glass-chip" aria-hidden="true">
                  <svg width="17" viewBox="0 0 24 24">
                    <circle cx="10.5" cy="10.5" r="7.5" />
                    <path d="m16 16 5 5" />
                  </svg>
                </span>
                <BookmarkIcon
                  v-else
                  class="result-icon"
                  :url="entry.source.url"
                  :label="entry.title"
                  :glow="false"
                  loading="lazy"
                />
                <span class="result-main">
                  <span class="result-title-line">
                    <span class="result-title">{{ entry.title }}</span>
                    <span v-if="entry.live" class="result-live-dot" aria-hidden="true"></span>
                  </span>
                  <span v-if="entry.detail" class="result-url">{{ entry.detail }}</span>
                </span>
                <kbd v-if="entry.tab" class="glass-row-action">{{ $t('searchSwitchTab') }} ↵</kbd>
                <kbd v-else-if="!entry.source" class="glass-row-action" aria-hidden="true">↵</kbd>
              </button>
              <span v-if="entry.workspace?.id === activeWorkspaceId" class="result-current-tag glass-chip">
                {{ $t('searchWorkspaceCurrent') }}
              </span>
              <button
                v-if="entry.source && !entry.tab"
                type="button"
                class="mini-action glass-row-action"
                @click="handleLinkSecondary(entry)"
              >
                {{ linkActionLabel(entry) }}
              </button>
              <button
                v-if="entry.transfer"
                type="button"
                class="route-action glass-row-action"
                aria-keyshortcuts="Alt+Enter"
                :title="$t('organizeRoute') + ' · Alt ↵'"
                :aria-label="$t('organizeRoute') + ' · ' + entry.title"
                @click="route(entry)"
              >
                <svg width="16" viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M2.5 10v6.5h15V10M10 3v9m-4-4 4 4 4-4" />
                </svg>
                <span>{{ $t('organizeRoute') }}</span>
              </button>
              <button
                v-if="entry.tab"
                type="button"
                class="mini-icon-action glass-row-action"
                :title="$t('liveTabsCloseTab')"
                :aria-label="$t('liveTabsCloseTab')"
                @click.stop="emit('close-tab', entry.tab.id)"
              >
                <svg width="14" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" /></svg>
              </button>
            </div>
          </template>
          <div v-if="!flatResults.length" class="no-results">{{ $t('searchNoCommands') }}</div>
        </template>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { computed, inject, ref, watch, onMounted, onUnmounted, nextTick } from 'vue';
import SearchInput from './SearchInput.vue';
import BookmarkIcon from '../shared/BookmarkIcon.vue';
import { normalizeBookmarkUrl } from './bookmarks.js';
import { searchUnified } from './search.js';
import { setRoundedDragImage } from '../shared/dragImage.js';
import WorkspaceStamp from '../workspace/WorkspaceStamp.vue';
import { getTabUrl, normalizeStrictTabUrl } from '../tabs/liveTabs.js';
import {
  resolveWorkspaceItem,
  getUrlDomain,
  CANVAS_BOOKMARK_DRAG_MIME,
  createBookmarkDragPayload,
} from '../workspace/workspace.js';
import { translate as t } from '../locales/index.js';

const props = defineProps({
  items: { type: Array, default: () => [] },
  workspaces: { type: Array, default: () => [] },
  activeWorkspaceId: { type: String, default: '' },
  commands: { type: Array, default: () => [] },
});

const emit = defineEmits([
  'add',
  'locate',
  'locate-workspace-item',
  'menu',
  'library',
  'focus-tab',
  'close-tab',
  'transfer',
  'select-workspace',
  'run-command',
]);

const indexedBookmarks = inject('indexedBookmarks');
const bookmarkIndex = inject('bookmarkIndex');
const settings = inject('settings', ref({}));
const openBookmark = inject('openBookmark');
const liveTabs = inject('liveTabs', null);

const query = ref('');
const input = ref(null);
const selected = ref(0);

const tabUrl = (tab) => getTabUrl(tab);
const isLiveBookmark = (url) => Boolean(liveTabs?.hasLiveTab?.(url));

const indexedWorkspaceLinks = computed(() => {
  const workspaces = Array.isArray(props.workspaces) ? props.workspaces : [];
  if (!workspaces.length) return [];

  const { byId, byNormalizedUrl } = bookmarkIndex.value;
  const ordered = [
    ...workspaces.filter((ws) => ws && !ws.deletedAt && ws.id === props.activeWorkspaceId),
    ...workspaces.filter((ws) => ws && !ws.deletedAt && ws.id !== props.activeWorkspaceId),
  ];

  const seenUrls = new Set();
  const links = [];
  for (const ws of ordered) {
    for (const item of ws.items || []) {
      if (!item || item.kind === 'widget') continue;
      if (item.bookmarkId && byId.has(String(item.bookmarkId))) continue;
      const url = String(item.cachedUrl || '').trim();
      const normalized = normalizeBookmarkUrl(url);
      if (!url || !normalized || byNormalizedUrl.has(normalized) || seenUrls.has(normalized)) continue;
      seenUrls.add(normalized);
      links.push({
        instanceId: item.instanceId || '',
        url,
        title: String(item.cachedTitle || '').trim() || getUrlDomain(url),
        workspaceId: ws.id,
        workspaceName: ws.name || '',
        isStaging: Boolean(ws.isStaging),
      });
    }
  }
  return links;
});

const searchResult = computed(() =>
  searchUnified({
    query: query.value,
    tabs: liveTabs?.allOpenTabs?.value || [],
    workspaces: props.workspaces,
    workspaceLinks: indexedWorkspaceLinks.value,
    bookmarks: indexedBookmarks.value,
    commands: props.commands,
  })
);

const webResult = computed(() => {
  const text = query.value.trim();
  if (!text || text.startsWith('>')) return null;
  const entry = { kind: 'web', key: 'web', query: text };
  if (/^https?:\/\/\S+$/i.test(text) && URL.canParse(text)) {
    const parsed = new URL(text);
    if (!parsed.username && !parsed.password) entry.link = { url: parsed.href, title: getUrlDomain(parsed.href) };
  }
  return entry;
});
function describeEntry(entry) {
  const { workspace, command, tab } = entry;
  if (workspace) {
    const count = t('searchWorkspaceMeta').replace('{count}', workspace.items?.length || 0);
    return {
      ...entry,
      title: workspace.name,
      detail: workspace.isStaging ? count + ' · ' + t('searchStagingTag') : count,
    };
  }
  if (command) return { ...entry, title: command.label, detail: command.hint };
  const source = tab ? { title: tab.title, url: tabUrl(tab) } : entry.bookmark || entry.link;
  const domain = source ? getUrlDomain(source.url) : '';
  const title = entry.kind === 'web' ? entry.query : source.title || domain;
  let detail;
  if (tab) {
    detail = liveTabs.describeTab(tab, domain);
  } else if (entry.kind === 'web') {
    detail = t(entry.link ? 'canvasOpen' : 'searchWeb');
  } else {
    const context = source.workspaceName || source.folderPath;
    detail = context ? `${context} · ${domain}` : domain;
  }
  // Never forward an instanceId. Sending a search result must leave the original in place.
  const transfer =
    source && normalizeStrictTabUrl(source.url)
      ? { id: source.id || '', title: source.title || domain, url: source.url }
      : null;
  return {
    ...entry,
    source,
    title,
    detail,
    transfer,
    live: !!tab || (entry.kind !== 'web' && isLiveBookmark(source.url)),
  };
}

const sections = computed(() => {
  if (!query.value.trim()) return [];
  const result = [...searchResult.value.sections];
  if (webResult.value) result.push({ id: 'web', items: [webResult.value] });
  return result.map(({ id, items }) => ({ id, items: items.map(describeEntry) }));
});
const flatResults = computed(() => sections.value.flatMap((section) => section.items));
const current = computed(() => flatResults.value[selected.value]);
const isRowSelected = (entry) => entry === current.value;
function selectEntry(entry) {
  selected.value = flatResults.value.indexOf(entry);
}
function pointAt(event, entry) {
  if (moved(event)) selectEntry(entry);
}
let pointerX, pointerY;
function moved(event) {
  if (event.pointerType === 'touch' || event.buttons) return false;
  if (event.clientX === pointerX && event.clientY === pointerY) return false;
  pointerX = event.clientX;
  pointerY = event.clientY;
  return true;
}

watch([query, flatResults], ([text, next], [lastText, previous]) => {
  if (text !== lastText) {
    selected.value = 0;
    routing.value = null;
    nextTick(() => searchRoot.value?.querySelector('.canvas-results')?.scrollTo(0, 0));
    return;
  }
  const retained = next.findIndex((entry) => entry.key === previous[selected.value]?.key);
  selected.value = retained >= 0 ? retained : Math.max(0, Math.min(next.length - 1, selected.value));
});

const sectionTitle = (sectionId) => {
  if (sectionId === 'tabs') return t('searchSectionTabs');
  if (sectionId === 'workspaces') return t('searchSectionWorkspaces');
  if (sectionId === 'workspaceLinks') return t('searchSectionWorkspaceLinks');
  if (sectionId === 'bookmarks') return t('searchSectionBookmarks');
  if (sectionId === 'commands') return t('searchSectionCommands');
  return '';
};

const isWorkspaceLinkEntry = (entry) => entry?.kind === 'workspace-link';
const linkEntry = (entry) => (isWorkspaceLinkEntry(entry) ? entry.link : entry?.bookmark);
const placed = (bookmark) =>
  props.items.some(
    (item) => item?.kind !== 'widget' && normalizeBookmarkUrl(item.displayUrl) === normalizeBookmarkUrl(bookmark.url)
  );

const linkActionLabel = (entry) => {
  if (isWorkspaceLinkEntry(entry)) return t('canvasLocate');
  return t(placed(entry.source) ? 'canvasLocate' : 'canvasAddToWorkspace');
};

const handleLinkContextMenu = (entry, event) => {
  if (entry.kind !== 'bookmark') return;
  event.preventDefault();
  emit('menu', entry.bookmark, event);
};

const move = (delta) => {
  if (!flatResults.value.length) return;
  selected.value = Math.max(0, Math.min(flatResults.value.length - 1, selected.value + delta));
  nextTick(() => searchRoot.value?.querySelector('.canvas-results .selected')?.scrollIntoView({ block: 'nearest' }));
};

const secondary = (bookmark) => {
  emit(placed(bookmark) ? 'locate' : 'add', bookmark);
  query.value = '';
};

const handleLinkSecondary = (entry) => {
  if (isWorkspaceLinkEntry(entry)) {
    emit('locate-workspace-item', entry.link);
    query.value = '';
    return;
  }
  secondary(entry.source);
};

function startDrag(event, link) {
  if (!link?.url || !event.dataTransfer) return;
  setRoundedDragImage(event, event.currentTarget.querySelector('.result-open'));
  event.dataTransfer.effectAllowed = 'copy';
  event.dataTransfer.setData(CANVAS_BOOKMARK_DRAG_MIME, createBookmarkDragPayload(link));
}

const openLibrary = () => {
  query.value = '';
  emit('library');
};

const openOrFocusUrl = (url, event = null) => {
  if (!url) return;
  const forceNew = Boolean(event?.ctrlKey || event?.metaKey || event?.shiftKey);
  if (!forceNew) {
    const match = liveTabs?.findLiveTab?.(url);
    if (match) {
      emit('focus-tab', match);
      query.value = '';
      return;
    }
  }
  openBookmark(url, { background: !!(event?.ctrlKey || event?.metaKey) });
};

const executeEntry = (entry, event = null) => {
  if (!entry) return;
  if (entry.kind === 'web') {
    if (entry.link) {
      openOrFocusUrl(entry.link.url, event);
      return;
    }
    openBookmark((settings.value.searchUrl || 'https://www.google.com/search?q=') + encodeURIComponent(entry.query), {
      background: !!(event?.ctrlKey || event?.metaKey),
    });
    return;
  }
  if (entry.kind === 'command') {
    emit('run-command', entry.command.id);
    query.value = '';
    return;
  }
  if (entry.kind === 'tab') {
    emit('focus-tab', entry.tab);
    query.value = '';
    return;
  }
  if (entry.kind === 'workspace') {
    emit('select-workspace', entry.workspace.id);
    query.value = '';
    return;
  }
  if (entry.kind === 'workspace-link' || entry.kind === 'bookmark') {
    openOrFocusUrl(linkEntry(entry)?.url, event);
  }
};

const routing = ref(null);
const routeIndex = ref(0);
const destinations = computed(() => {
  if (!routing.value) return [];
  const url = normalizeStrictTabUrl(routing.value.url);
  return [
    ...props.workspaces.map((space) => ({
      ...space,
      exists: space.items.some(
        (item) =>
          item.kind !== 'widget' &&
          normalizeStrictTabUrl(resolveWorkspaceItem(item, bookmarkIndex.value).displayUrl) === url
      ),
    })),
    { id: '', name: t('organizeNew') },
  ];
});
function route(entry) {
  if (!entry?.transfer) return;
  routing.value = entry.transfer;
  routeIndex.value = destinations.value.findIndex((space) => !space.exists);
  input.value?.inputElement?.focus();
  revealRoute();
}
function revealRoute() {
  nextTick(() => searchRoot.value?.querySelector('.route-row.selected')?.scrollIntoView({ block: 'nearest' }));
}
function backToResults() {
  routing.value = null;
  input.value?.inputElement?.focus();
  nextTick(() => searchRoot.value?.querySelector('.result-row.selected')?.scrollIntoView({ block: 'nearest' }));
}
function send(space) {
  if (!space || space.exists || !routing.value) return;
  emit('transfer', { targetId: space.id, entries: [routing.value] });
  query.value = '';
  input.value?.inputElement?.blur();
}
function routeKey(event) {
  if (event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey) return;
  if (!routing.value) {
    if (!query.value.trim()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      query.value = '';
      input.value?.inputElement?.focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      input.value?.inputElement?.focus();
      move(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.altKey && event.key === 'Enter' && current.value?.transfer) {
      event.preventDefault();
      event.stopPropagation();
      route(current.value);
    }
    return;
  }
  if (event.key === 'Escape') backToResults();
  else if (event.key === 'Enter' && event.target.tagName === 'INPUT') send(destinations.value[routeIndex.value]);
  else if (/^[1-9]$/.test(event.key)) send(destinations.value[Number(event.key) - 1]);
  else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    const n = destinations.value.length,
      step = event.key === 'ArrowDown' ? 1 : -1;
    do {
      routeIndex.value = (routeIndex.value + step + n) % n;
    } while (destinations.value[routeIndex.value].exists);
    input.value?.inputElement?.focus();
    revealRoute();
  } else return;
  event.preventDefault();
  event.stopPropagation();
}
const openSelected = (event) => {
  const entry = flatResults.value[selected.value];
  if (entry) executeEntry(entry, event);
};

const focusSearch = (event) => {
  if (
    event.isComposing ||
    event.keyCode === 229 ||
    document.querySelector(
      '.command-dialog-overlay, .bookmark-drawer-layer, .organizer-layer:not([inert]), .canvas-workspace-view.quiet'
    )
  )
    return;
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    input.value?.inputElement?.focus();
    input.value?.inputElement?.select();
    return;
  }
  if (event.metaKey || event.ctrlKey || event.altKey) return;

  if (event.target.closest?.('input, textarea, select, [contenteditable=true]')) return;
  if (event.key === '/' || event.key === 's') {
    event.preventDefault();
    input.value?.inputElement?.focus();
  }
};

const searchRoot = ref(null);
function closeOutside(event) {
  if (!searchRoot.value?.contains(event.target) && !event.target.closest('.context-menu')) query.value = '';
}
onMounted(() => {
  window.addEventListener('keydown', focusSearch);
  window.addEventListener('pointerdown', closeOutside);
});
onUnmounted(() => {
  window.removeEventListener('keydown', focusSearch);
  window.removeEventListener('pointerdown', closeOutside);
});

defineExpose({
  focus: () => input.value?.inputElement?.focus(),
  clear: () => {
    query.value = '';
  },
});
</script>

<style scoped lang="less">
.canvas-results {
  position: absolute;
  top: calc(100% + 8px);
  inset-inline: 0;
  z-index: 20;
  overscroll-behavior: contain;
  scroll-padding-block: 8px;
  &:has(.route-head) {
    scroll-padding-top: 52px;
  }
  max-height: min(calc(100dvh - var(--search-height) - var(--canvas-dock-safe) - 38px), 520px);
  overflow-y: auto;
  padding: 6px;
  border-radius: var(--glass-radius-lg);
  scrollbar-width: none;
  -ms-overflow-style: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

.result-section-label {
  padding: 6px 12px 3px;
  font-size: 11px;
  font-weight: 650;
  color: var(--text-muted);
  letter-spacing: 0.02em;
}

.result-row {
  width: 100%;
  min-height: 52px;
  border: none;
  border-radius: var(--glass-radius-field);
  color: var(--text-main);
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 8px;
  text-align: left;
  cursor: pointer;
}

.result-icon,
.result-command-icon,
.result-ws-badge {
  width: 34px;
  height: 34px;
  font-size: 14px;
  flex: 0 0 34px;
}

.result-command-icon,
.result-ws-badge {
  border-radius: var(--glass-radius-field);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 700;
  color: var(--text-sub);
}

.result-main {
  min-width: 0;
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 3px;
}

.result-title-line {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.result-title,
.result-url {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.result-title {
  font-size: 14px;
  font-weight: 600;
}

.result-live-dot {
  flex: 0 0 6px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--glass-live-dot);
  box-shadow: 0 0 6px var(--glass-live-dot-glow);
}

.result-url {
  font-size: 12px;
  color: var(--text-sub);
}

svg {
  stroke: currentColor;
  fill: none;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}
@media (hover: hover) and (pointer: fine) {
  .canvas-results .result-row:not(.selected, :focus-within) .glass-row-action {
    opacity: 0;
    transition: none;
  }
}
.canvas-results .glass-row:not(.selected):hover {
  background-color: transparent;
}
.canvas-results .glass-row.selected {
  background-color: color-mix(in srgb, var(--action-ink) 10%, transparent);
  box-shadow: none;
}
.result-row {
  transition: none;
  kbd {
    color: var(--text-sub);
    font: inherit;
    font-size: 12px;
    white-space: nowrap;
  }
}
.mini-action,
.route-action,
.mini-icon-action {
  border: none;
  border-radius: 7px;
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  height: 32px;
  min-width: 32px;
  background: transparent;
  font-size: 12px;
  font-weight: 550;
  color: var(--action-ink);
  gap: 5px;
  cursor: pointer;
  padding: 0 7px;
  &:hover,
  &:focus-visible {
    background: var(--glass-row-selected);
  }
}
.mini-icon-action {
  color: var(--text-sub);
  &:hover {
    color: var(--status-error);
  }
}
@media (max-width: 660px) {
  .result-section-label {
    padding-block: 4px 2px;
  }
  .result-row,
  .result-row .result-open {
    min-height: 46px;
  }
  .result-row .result-open {
    padding-block: 4px;
  }
  .result-title-line {
    line-height: 17px;
  }
  .result-url {
    line-height: 15px;
  }
  .route-action span,
  .result-row kbd {
    display: none;
  }
  .result-row {
    gap: 0;
  }
}
.result-current-tag {
  flex: 0 0 auto;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 650;
  color: var(--text-sub);
}

.no-results {
  padding: 20px;
  color: var(--text-sub);
  text-align: center;
  font-size: 13px;
}

.bookmark-search {
  position: relative;
  width: 100%;
}
.result-open {
  padding: 6px 5px;
  min-height: 52px;
  min-width: 0;
  flex: 1;
  display: flex;
  gap: 12px;
  text-align: left;
  align-items: center;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.results-enter-active {
  transition: opacity 110ms ease-out;
}
.results-leave-active {
  transition: opacity 85ms ease-out;
  pointer-events: none;
}
.results-enter-from,
.results-leave-to {
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  * {
    transition: none !important;
  }
}
.canvas-results {
  .route-head,
  .route-row {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 8px 12px;
    border: 0;
    min-width: 0;
    font-size: 13px;
    strong,
    span {
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    strong {
      font-weight: 550;
    }
    kbd {
      font:
        500 11px Inter,
        sans-serif;
      border: 1px solid var(--glass-separator);
      padding: 3px 5px;
      border-radius: 5px;
      white-space: nowrap;
    }
  }
  .route-head {
    position: sticky;
    z-index: 1;
    background: rgb(var(--glass-panel-rgb));
  }
  .route-head {
    top: -6px;
    border-bottom: 1px solid var(--glass-separator);
    padding-left: 4px;
    .bookmark-icon {
      width: 24px;
      height: 24px;
    }
    button {
      width: 32px;
      height: 32px;
      border: none;
      display: grid;
      place-items: center;
    }
    span {
      margin-left: auto;
      flex: none;
      color: var(--text-sub);
      font-size: 12px;
    }
  }
  .route-row {
    min-height: 44px;
    border-radius: 9px;
    small {
      color: var(--text-sub);
      font-size: 12px;
      white-space: nowrap;
    }
    kbd {
      margin-left: auto;
    }
    &[aria-disabled='true'] {
      cursor: default;
      color: var(--text-sub);
    }
  }
}
@media (pointer: coarse) {
  .canvas-results kbd {
    display: none;
  }
}
</style>
