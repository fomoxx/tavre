<template>
  <div class="bookmark-search" data-workspace-reserved>
    <SearchInput
      ref="input"
      v-model:searchKey="query"
      :active="!!query.trim()"
      @enter-key="openSelected"
      @library="openLibrary"
      @keydown.down.prevent="move(1)"
      @keydown.up.prevent="move(-1)"
      @keydown.esc="query = ''"
    />
    <Transition name="results">
      <div v-if="query.trim()" class="canvas-results glass-panel" role="listbox" data-workspace-reserved>
        <template v-for="section in searchResult.sections" :key="section.id">
          <div class="result-section-label">{{ sectionTitle(section.id) }}</div>
          <template v-for="entry in section.items" :key="entry.key">
            <div
              v-if="entry.kind === 'command'"
              class="result-row glass-row"
              :class="{ selected: isRowSelected(entry) }"
              role="option"
              data-result-kind="command"
              :aria-selected="isRowSelected(entry)"
            >
              <button type="button" class="result-open" @click="executeEntry(entry, $event)">
                <span class="result-command-icon glass-chip" aria-hidden="true">&gt;_</span>
                <span class="result-main">
                  <span class="result-title-line">
                    <span class="result-title">{{ entry.command.label }}</span>
                  </span>
                  <span v-if="entry.command.hint" class="result-url">{{ entry.command.hint }}</span>
                </span>
              </button>
            </div>

            <div
              v-else-if="entry.kind === 'tab'"
              class="result-row glass-row"
              :class="{ selected: isRowSelected(entry) }"
              role="option"
              data-result-kind="tab"
              :aria-selected="isRowSelected(entry)"
            >
              <button type="button" class="result-open" @click="executeEntry(entry, $event)">
                <BookmarkIcon
                  class="result-icon"
                  :url="tabUrl(entry.tab)"
                  :label="entry.tab.title || getUrlDomain(tabUrl(entry.tab))"
                  :glow="false"
                  loading="lazy"
                />
                <span class="result-main">
                  <span class="result-title-line">
                    <span class="result-title">{{ entry.tab.title || getUrlDomain(tabUrl(entry.tab)) }}</span>
                    <span class="result-live-dot" aria-hidden="true"></span>
                  </span>
                  <span class="result-url">{{ getUrlDomain(tabUrl(entry.tab)) }}</span>
                </span>
              </button>
              <div class="result-tab-actions">
                <button type="button" class="mini-action glass-control glass-row-action" @click="executeEntry(entry)">
                  {{ $t('searchSwitchTab') }}
                </button>
                <button
                  type="button"
                  class="mini-icon-action glass-control glass-row-action"
                  :title="$t('liveTabsCloseTab')"
                  :aria-label="$t('liveTabsCloseTab')"
                  @click.stop="emit('close-tab', entry.tab.id)"
                >
                  ×
                </button>
              </div>
            </div>

            <div
              v-else-if="entry.kind === 'workspace'"
              class="result-row glass-row"
              :class="{ selected: isRowSelected(entry) }"
              role="option"
              data-result-kind="workspace"
              :aria-selected="isRowSelected(entry)"
            >
              <button type="button" class="result-open" @click="executeEntry(entry, $event)">
                <span
                  class="result-ws-badge glass-chip"
                  :class="{ staging: !!entry.workspace.isStaging }"
                  aria-hidden="true"
                >
                  <span class="result-ws-dot"></span>
                </span>
                <span class="result-main">
                  <span class="result-title-line">
                    <span class="result-title">{{ entry.workspace.name }}</span>
                  </span>
                  <span class="result-url">
                    {{ $t('searchWorkspaceMeta').replace('{count}', (entry.workspace.items || []).length) }}
                    <template v-if="entry.workspace.isStaging"> · {{ $t('searchStagingTag') }}</template>
                  </span>
                </span>
              </button>
              <span v-if="entry.workspace.id === activeWorkspaceId" class="result-current-tag glass-chip">
                {{ $t('searchWorkspaceCurrent') }}
              </span>
            </div>

            <div
              v-else
              class="result-row glass-row"
              :class="{ selected: isRowSelected(entry) }"
              role="option"
              :data-result-kind="entry.kind"
              :aria-selected="isRowSelected(entry)"
              @contextmenu="handleLinkContextMenu(entry, $event)"
            >
              <button type="button" class="result-open" @click="executeEntry(entry, $event)">
                <BookmarkIcon
                  class="result-icon"
                  :url="linkEntry(entry).url"
                  :label="linkEntry(entry).title || getUrlDomain(linkEntry(entry).url)"
                  :glow="false"
                  loading="lazy"
                />
                <span class="result-main">
                  <span class="result-title-line">
                    <span class="result-title">{{ linkEntry(entry).title }}</span>
                    <span v-if="isLiveBookmark(linkEntry(entry).url)" class="result-live-dot" aria-hidden="true"></span>
                  </span>
                  <span class="result-url">{{ linkSubtitle(entry) }}</span>
                </span>
              </button>
              <button
                type="button"
                class="mini-action glass-control glass-row-action"
                @click="handleLinkSecondary(entry)"
              >
                {{ linkActionLabel(entry) }}
              </button>
            </div>
          </template>
        </template>
        <div v-if="!flatResults.length" class="no-results">
          {{ $t(searchResult.mode === 'commands' ? 'searchNoCommands' : 'noSearchResults') }}
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { computed, inject, ref, watch, onMounted, onUnmounted } from 'vue';
import SearchInput from './SearchInput.vue';
import BookmarkIcon from '../shared/BookmarkIcon.vue';
import { normalizeBookmarkUrl } from './bookmarks.js';
import { flattenBookmarkTreeWithPath, searchUnified } from './search.js';
import { getTabUrl } from '../tabs/liveTabs.js';
import { getUrlDomain } from '../workspace/workspace.js';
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
  'select-workspace',
  'run-command',
]);

const allBookmarks = inject('allBookmarks', ref([]));
const settings = inject('settings', ref({}));
const openBookmark = inject('openBookmark');
const liveTabs = inject('liveTabs', null);

const query = ref('');
const input = ref(null);
const selected = ref(0);

const tabUrl = (tab) => getTabUrl(tab);
const isLiveBookmark = (url) => Boolean(liveTabs?.hasLiveTab?.(url));
const indexedBookmarks = computed(() => flattenBookmarkTreeWithPath(allBookmarks.value, []));

const indexedWorkspaceLinks = computed(() => {
  const workspaces = Array.isArray(props.workspaces) ? props.workspaces : [];
  if (!workspaces.length) return [];

  const bookmarkedIds = new Set();
  const bookmarkedUrls = new Set();
  for (const bookmark of indexedBookmarks.value) {
    if (bookmark?.id != null) bookmarkedIds.add(String(bookmark.id));
    const normalized = normalizeBookmarkUrl(bookmark?.url);
    if (normalized) bookmarkedUrls.add(normalized);
  }

  const ordered = [
    ...workspaces.filter((ws) => ws && !ws.deletedAt && ws.id === props.activeWorkspaceId),
    ...workspaces.filter((ws) => ws && !ws.deletedAt && ws.id !== props.activeWorkspaceId),
  ];

  const seenUrls = new Set();
  const links = [];
  for (const ws of ordered) {
    for (const item of ws.items || []) {
      if (!item || item.kind === 'widget') continue;
      if (item.bookmarkId && bookmarkedIds.has(String(item.bookmarkId))) continue;
      const url = String(item.cachedUrl || '').trim();
      const normalized = normalizeBookmarkUrl(url);
      if (!url || !normalized || bookmarkedUrls.has(normalized) || seenUrls.has(normalized)) continue;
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

const flatResults = computed(() => searchResult.value.flatItems || []);
const flatIndexByKey = computed(() => {
  const map = new Map();
  flatResults.value.forEach((entry, index) => {
    map.set(entry.key, index);
  });
  return map;
});

const isRowSelected = (entry) => flatIndexByKey.value.get(entry.key) === selected.value;

watch(flatResults, () => {
  selected.value = 0;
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
const linkSubtitle = (entry) => {
  const item = linkEntry(entry);
  if (!item) return '';
  const domain = getUrlDomain(item.url);
  const context = isWorkspaceLinkEntry(entry) ? item.workspaceName : item.folderPath;
  return context ? `${context} · ${domain}` : domain;
};

const placed = (bookmark) =>
  props.items.some(
    (item) => item?.kind !== 'widget' && normalizeBookmarkUrl(item.displayUrl) === normalizeBookmarkUrl(bookmark.url)
  );

const linkActionLabel = (entry) => {
  if (isWorkspaceLinkEntry(entry)) return t('canvasLocate');
  return t(placed(entry.bookmark) ? 'canvasLocate' : 'canvasAddToWorkspace');
};

const handleLinkContextMenu = (entry, event) => {
  if (isWorkspaceLinkEntry(entry)) return;
  event.preventDefault();
  emit('menu', entry.bookmark, event);
};

const move = (delta) => {
  if (!flatResults.value.length) return;
  selected.value = Math.max(0, Math.min(flatResults.value.length - 1, selected.value + delta));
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
  secondary(entry.bookmark);
};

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

const openSelected = () => {
  const entry = flatResults.value[selected.value];
  if (entry) {
    executeEntry(entry);
    return;
  }
  const trimmed = query.value.trim();
  if (trimmed && !trimmed.startsWith('>')) {
    openBookmark((settings.value.searchUrl || 'https://www.google.com/search?q=') + encodeURIComponent(trimmed));
  }
};

const focusSearch = (event) => {
  if (document.querySelector('.command-dialog-overlay')) return;
  if (event.target.closest?.('input, textarea, select, [contenteditable=true]')) return;
  if (event.key === '/' || event.key === 's') {
    event.preventDefault();
    input.value?.inputElement?.focus();
  }
};

onMounted(() => window.addEventListener('keydown', focusSearch));
onUnmounted(() => window.removeEventListener('keydown', focusSearch));

defineExpose({
  clear: () => {
    query.value = '';
  },
});
</script>

<style scoped lang="less">
.canvas-results {
  max-height: min(50vh, 520px);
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
  border-radius: 14px;
  color: var(--text-main);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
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
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 700;
  color: var(--text-sub);
}

.result-ws-dot {
  width: 10px;
  height: 10px;
  border-radius: 999px;
  border: 1.5px solid var(--text-sub);
}

.result-ws-badge.staging .result-ws-dot {
  border-style: dashed;
  border-color: var(--glass-live-dot);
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
  font-size: 13px;
  font-weight: 650;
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
  font-size: 11.5px;
  color: var(--text-sub);
}

.result-tab-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
}

.mini-action {
  height: 30px;
  border-radius: 999px;
  padding: 0 12px;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;

  &:disabled {
    opacity: 0.58;
    cursor: default;
    pointer-events: none;
  }
}

.mini-icon-action {
  width: 28px;
  height: 28px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  font-weight: 600;
  color: var(--text-sub);
  cursor: pointer;

  &:hover {
    color: var(--text-main);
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
.canvas-results {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  right: 0;
  z-index: 20;
}
.result-open {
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
/* Results unfold out of the Search bar and fold back into it. */
.results-enter-active,
.results-leave-active {
  transform-origin: 50% 0;
}
.results-enter-active {
  transition:
    opacity 160ms ease,
    transform 380ms var(--glass-spring);
}
.results-leave-active {
  transition:
    opacity 110ms ease,
    transform 110ms ease;
}
.results-enter-from,
.results-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.98);
}
@media (prefers-reduced-motion: reduce) {
  * {
    transition: none !important;
  }
}
</style>
