<template>
  <Transition name="drawer-shell" @after-leave="$emit('closed')">
    <div v-if="open" class="bookmark-drawer-layer" :class="{ dragging: dragActive }" @click.self="handleClose">
      <section class="bookmark-drawer glass-panel" role="dialog" :aria-label="$t('launchpadTitle')">
        <header class="drawer-header">
          <div class="drawer-title-group">
            <button
              v-if="folderStack.length"
              type="button"
              class="drawer-icon-btn glass-control"
              :title="$t('backToParent')"
              @click="goBack"
            >
              <span aria-hidden="true">‹</span>
            </button>
            <div class="drawer-heading">
              <div class="drawer-title">{{ activeFolder?.title || $t('launchpadTitle') }}</div>
              <nav class="drawer-breadcrumbs" :aria-label="$t('backToParent')">
                <button type="button" @click="openFolder(null)">{{ $t('viewAll') }}</button>
                <template v-for="(folder, index) in folderStack" :key="folder.id">
                  <span>/</span
                  ><button
                    type="button"
                    @click="
                      folderStack = folderStack.slice(0, index + 1);
                      searchQuery = '';
                    "
                  >
                    {{ folder.title }}
                  </button>
                </template>
                <span class="drawer-subtitle">{{ drawerSubtitle }}</span>
              </nav>
            </div>
          </div>
          <div class="drawer-tools">
            <GlassSelect
              :value="sortOrder"
              class="drawer-sort"
              :title="$t('bookmarkSort')"
              :aria-label="$t('bookmarkSort')"
              :options="sortOptions"
              @change="handleSortOrderChange"
            />
            <label class="drawer-search glass-field" :title="$t('drawerSearchPlaceholder')">
              <span aria-hidden="true">⌕</span>
              <input
                ref="searchInput"
                v-model="searchQuery"
                type="search"
                :placeholder="$t('drawerSearchPlaceholder')"
                @keydown.stop
                @keydown.esc.stop.prevent="handleClose"
              />
            </label>
            <button
              type="button"
              class="drawer-icon-btn glass-control close"
              :title="$t('cancel')"
              @click="handleClose"
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
        </header>

        <div class="drawer-body">
          <nav class="drawer-sidebar" :aria-label="$t('launchpadTitle')">
            <button type="button" class="glass-row" :class="{ active: !activeFolder }" @click="openFolder(null)">
              {{ $t('viewAll') }}<span>{{ allLeaves.length }}</span>
            </button>
            <button
              v-for="folder in folderShortcuts"
              :key="folder.id"
              type="button"
              class="glass-row"
              :class="{ active: activeFolder?.id === folder.id }"
              @click="openFolder(folder)"
            >
              <span class="folder-shortcut-title">{{ folder.title }}</span
              ><span>{{ flattenItems(folder.children).length }}</span>
            </button>
          </nav>
          <div class="drawer-main">
            <div v-if="activeFolder && !normalizedSearchQuery && eligibleFolderCount" class="folder-import-bar">
              <div class="folder-import-meta">
                <span class="folder-import-name">{{ activeFolder.title }}</span>
                <span class="folder-import-count">{{ folderImportMetaText }}</span>
              </div>
              <button
                type="button"
                class="folder-import-btn glass-control"
                data-testid="import-folder-btn"
                @click="emit('import-folder', activeFolder)"
              >
                <svg
                  viewBox="0 0 16 16"
                  width="12"
                  height="12"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.7"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" />
                  <rect x="9" y="2.5" width="4.5" height="4.5" rx="1" />
                  <rect x="2.5" y="9" width="4.5" height="4.5" rx="1" />
                  <path d="M11.25 8.8v4.9M8.8 11.25h4.9" />
                </svg>
                <span>{{ $t('importFolderAsWorkspace') }}</span>
              </button>
            </div>
            <div
              v-else-if="!activeFolder && !normalizedSearchQuery && hasAnyImportableFolder"
              class="folder-import-bar is-landing"
            >
              <div class="folder-import-meta">
                <span class="folder-import-hint">{{ $t('importFolderLibraryHint') }}</span>
              </div>
              <button
                type="button"
                class="folder-import-btn glass-control"
                data-testid="library-import-folder-picker-btn"
                @click="emit('open-folder-import')"
              >
                <svg
                  viewBox="0 0 16 16"
                  width="12"
                  height="12"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.7"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" />
                  <rect x="9" y="2.5" width="4.5" height="4.5" rx="1" />
                  <rect x="2.5" y="9" width="4.5" height="4.5" rx="1" />
                  <path d="M11.25 8.8v4.9M8.8 11.25h4.9" />
                </svg>
                <span>{{ $t('importFolderAsWorkspace') }}</span>
              </button>
            </div>
            <Transition :name="pageTransitionName" mode="out-in" @after-enter="syncContentMetrics">
              <div :key="drawerPageKey" ref="contentRef" class="drawer-content" @scroll.passive="onContentScroll">
                <div v-if="visibleItems.length" class="drawer-grid" :style="gridPaddingStyle">
                  <div
                    v-for="item in renderedItems"
                    :key="item.id || item.url || item.title"
                    class="drawer-entry glass-row"
                  >
                    <button
                      type="button"
                      class="drawer-item"
                      :title="getItemTitle(item)"
                      :class="{ dragging: pointerDrag?.item === item && pointerDrag.moved }"
                      :draggable="isDraggableBookmark(item)"
                      @click="handleItemClick(item, $event)"
                      @dragstart="handleNativeDragStart(item, $event)"
                      @dragend="handleNativeDragEnd"
                      @pointerdown="handlePointerDown(item, $event)"
                      @contextmenu.prevent="handleContextMenu(item, $event)"
                    >
                      <span v-if="item.children" class="drawer-icon glass-chip folder">
                        <span
                          v-for="preview in getFolderPreviewItems(item)"
                          :key="preview.id || preview.url"
                          class="folder-preview-cell"
                        >
                          <BookmarkIcon
                            class="folder-preview-icon"
                            :url="preview.url"
                            :label="preview.title || getDomain(preview.url)"
                            :glow="false"
                            loading="lazy"
                          />
                        </span>
                      </span>
                      <BookmarkIcon
                        v-else
                        class="drawer-icon"
                        :url="item.url"
                        :label="getItemTitle(item)"
                        :glow="false"
                        loading="lazy"
                      />
                      <span class="drawer-item-text"
                        ><span class="drawer-name">{{ getItemTitle(item) }}</span>
                        <span class="drawer-domain">{{
                          item.children ? getFolderCount(item) + ' ' + $t('items') : getDomain(item.url)
                        }}</span></span
                      >
                    </button>
                    <button
                      v-if="item.url"
                      type="button"
                      class="drawer-item-action glass-control glass-row-action"
                      @click="$emit(placed(item) ? 'locate' : 'add', item)"
                    >
                      {{ $t(placed(item) ? 'canvasLocate' : 'canvasAddToWorkspace') }}
                    </button>
                    <button
                      v-else-if="item.children && getFolderEligibleCount(item)"
                      type="button"
                      class="drawer-item-action glass-control glass-row-action"
                      data-testid="folder-row-import-btn"
                      @click.stop="emit('import-folder', item)"
                    >
                      {{ $t('importFolderActionShort') }}
                    </button>
                  </div>
                </div>
                <div v-else class="drawer-empty">
                  {{ $t('drawerNoResults') }}
                </div>
              </div>
            </Transition>
          </div>
        </div>
      </section>
      <div v-if="dragPreviewStyle" class="drawer-drag-preview glass-tile glass-raised" :style="dragPreviewStyle">
        <BookmarkIcon
          class="drawer-icon"
          :url="pointerDrag.item.url"
          :label="getItemTitle(pointerDrag.item)"
          :glow="false"
          loading="eager"
        />
        <span class="drawer-name">{{ getItemTitle(pointerDrag.item) }}</span>
        <span class="drawer-domain">{{ getDomain(pointerDrag.item.url) }}</span>
      </div>
    </div>
  </Transition>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import BookmarkIcon from '../shared/BookmarkIcon.vue';
import GlassSelect from '../shared/GlassSelect.vue';
import { normalizeBookmarkUrl } from './bookmarks.js';
import { countEligibleFolderBookmarks, MAX_FOLDER_IMPORT_ITEMS } from '../workspace/importExport.js';
import { translate as t } from '../locales/index.js';
import { CANVAS_BOOKMARK_DRAG_MIME, createBookmarkDragPayload } from '../workspace/workspace.js';
import { storage } from '../shared/index.js';

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  items: {
    type: Array,
    default: () => [],
  },
  draggable: {
    type: Boolean,
    default: true,
  },
  canvasItems: { type: Array, default: () => [] },
});

const emit = defineEmits([
  'update:open',
  'open-bookmark',
  'drag-end',
  'drop-bookmark',
  'contextmenu',
  'add',
  'locate',
  'closed',
  'import-folder',
  'open-folder-import',
]);
const searchInput = ref(null);
const contentRef = ref(null);
const folderStack = ref([]);
const searchQuery = ref('');
const dragActive = ref(false);
const pointerDrag = ref(null);
const suppressNextClick = ref(false);
const nativeDragActive = ref(false);
const pageTransitionName = ref('drawer-page-forward');
const sortOrder = ref('asc');
const contentWidth = ref(1000);
const contentHeight = ref(640);
const viewportWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1280);
const scrollRow = ref(0);
let unsubscribeStorage = null;
let contentObserver = null;
let scrollFrame = 0;
const DRAG_THRESHOLD = 6;
const VIRTUAL_THRESHOLD = 80;
const VIRTUAL_OVERSCAN = 4;

const parseDomain = (url = '') => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url || '';
  }
};

const flattenItems = (items, acc = []) => {
  for (const item of items || []) {
    if (item?.children) flattenItems(item.children, acc);
    else if (item?.url) acc.push(item);
  }
  return acc;
};

const preparedTree = computed(() => {
  const meta = new WeakMap();
  const leaves = [];

  const visit = (nodes = []) => {
    let count = 0;
    for (const node of nodes) {
      if (!node || typeof node !== 'object') continue;
      if (node.children) {
        const childCount = visit(node.children);
        meta.set(node, {
          title: node.title || '',
          domain: '',
          normalizedUrl: '',
          searchText: (node.title || '').toLowerCase(),
          leafCount: childCount,
          eligibleCount: countEligibleFolderBookmarks(node),
          previewItems: node.children.slice(0, 4),
        });
        count += childCount;
      } else if (node.url) {
        const domain = parseDomain(node.url);
        const title = node.title || domain || '';
        meta.set(node, {
          title,
          domain,
          normalizedUrl: normalizeBookmarkUrl(node.url),
          searchText: `${title} ${node.url} ${domain}`.toLowerCase(),
          leafCount: 1,
          previewItems: [],
        });
        leaves.push(node);
        count += 1;
      }
    }
    return count;
  };

  visit(props.items);
  return { meta, leaves };
});

const activeFolder = computed(() => folderStack.value[folderStack.value.length - 1] || null);
const eligibleFolderCount = computed(() => (activeFolder.value ? countEligibleFolderBookmarks(activeFolder.value) : 0));
const folderImportMetaText = computed(() => {
  const count = eligibleFolderCount.value;
  if (count > MAX_FOLDER_IMPORT_ITEMS) {
    return t('importFolderCappedCount').replace('{limit}', MAX_FOLDER_IMPORT_ITEMS).replace('{count}', count);
  }
  return t('importFolderCount').replace('{count}', count);
});
const allLeaves = computed(() => preparedTree.value.leaves);
const folderShortcuts = computed(() =>
  (props.items || []).flatMap((root) => (root.children ? [root, ...root.children.filter((item) => item.children)] : []))
);
const getFolderEligibleCount = (folder) =>
  preparedTree.value.meta.get(folder)?.eligibleCount ?? countEligibleFolderBookmarks(folder);
const hasAnyImportableFolder = computed(() =>
  folderShortcuts.value.some((folder) => getFolderEligibleCount(folder) > 0)
);
const scopedItems = computed(() => activeFolder.value?.children || allLeaves.value);
const canvasUrlSet = computed(() => {
  const urls = new Set();
  for (const item of props.canvasItems) {
    if (item?.kind !== 'widget' && item?.displayUrl) {
      urls.add(normalizeBookmarkUrl(item.displayUrl));
    }
  }
  return urls;
});
const placed = (bookmark) => {
  if (!bookmark?.url) return false;
  const cached = preparedTree.value.meta.get(bookmark);
  return canvasUrlSet.value.has(cached ? cached.normalizedUrl : normalizeBookmarkUrl(bookmark.url));
};
const openFolder = (folder) => {
  folderStack.value = folder ? [folder] : [];
  searchQuery.value = '';
};
const normalizedSearchQuery = computed(() => searchQuery.value.trim().toLowerCase());
const visibleItems = computed(() => {
  const query = normalizedSearchQuery.value;
  const { meta } = preparedTree.value;
  const items = query
    ? allLeaves.value.filter((item) => (meta.get(item)?.searchText || getSearchText(item)).includes(query))
    : scopedItems.value;
  return sortOrder.value === 'desc' ? [...items].reverse() : items;
});
const drawerSubtitle = computed(() => `${visibleItems.value.length} ${t('items')}`);
const drawerPageKey = computed(
  () => `${activeFolder.value?.id || 'root'}-${normalizedSearchQuery.value ? 'search' : 'browse'}`
);

const gridMetrics = computed(() => {
  const narrow = viewportWidth.value <= 720;
  const tiny = viewportWidth.value <= 480;
  const pad = narrow ? 8 : 12;
  const colGap = narrow ? 4 : 8;
  const minCol = narrow ? 250 : 260;
  const rowHeight = tiny ? 50 : 60;
  const rowGap = 4;
  const rowStride = rowHeight + rowGap;
  const innerWidth = Math.max(1, contentWidth.value - pad * 2);
  const columns = Math.max(1, Math.floor((innerWidth + colGap) / (minCol + colGap)));
  return { pad, rowStride, columns };
});

const virtualWindow = computed(() => {
  const total = visibleItems.value.length;
  if (total <= VIRTUAL_THRESHOLD) {
    return { active: false, startIndex: 0, endIndex: total, topPad: 0, bottomPad: 0 };
  }
  const { columns, rowStride } = gridMetrics.value;
  const totalRows = Math.ceil(total / columns);
  const visibleRows = Math.max(1, Math.ceil((contentHeight.value || 640) / rowStride));
  const startRow = Math.max(0, Math.min(totalRows - 1, scrollRow.value) - VIRTUAL_OVERSCAN);
  const endRow = Math.min(totalRows, Math.max(startRow + 1, scrollRow.value + visibleRows + VIRTUAL_OVERSCAN));
  return {
    active: true,
    startIndex: startRow * columns,
    endIndex: Math.min(total, endRow * columns),
    topPad: startRow * rowStride,
    bottomPad: Math.max(0, (totalRows - endRow) * rowStride),
  };
});

const renderedItems = computed(() => {
  const win = virtualWindow.value;
  return win.active ? visibleItems.value.slice(win.startIndex, win.endIndex) : visibleItems.value;
});

const gridPaddingStyle = computed(() => {
  const win = virtualWindow.value;
  if (!win.active) return undefined;
  const basePad = gridMetrics.value.pad;
  return {
    paddingTop: `${basePad + win.topPad}px`,
    paddingBottom: `${basePad + win.bottomPad}px`,
  };
});

const syncContentMetrics = () => {
  const el = contentRef.value;
  if (!el) return;
  viewportWidth.value = window.innerWidth;
  contentWidth.value = el.clientWidth || contentWidth.value;
  contentHeight.value = el.clientHeight || contentHeight.value;
};

const onContentScroll = () => {
  if (visibleItems.value.length <= VIRTUAL_THRESHOLD || scrollFrame) return;
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0;
    const el = contentRef.value;
    if (!el) return;
    const nextRow = Math.floor(el.scrollTop / gridMetrics.value.rowStride);
    if (nextRow !== scrollRow.value) scrollRow.value = nextRow;
  });
};

watch(drawerPageKey, () => {
  scrollRow.value = 0;
  if (contentRef.value) contentRef.value.scrollTop = 0;
});

watch(contentRef, (el) => {
  contentObserver?.disconnect();
  contentObserver = null;
  if (!el) return;
  syncContentMetrics();
  if (typeof ResizeObserver === 'function') {
    contentObserver = new ResizeObserver(syncContentMetrics);
    contentObserver.observe(el);
  }
});
const dragPreviewStyle = computed(() => {
  const drag = pointerDrag.value;
  if (!drag?.moved) return null;
  return {
    transform: `translate3d(${drag.currentX - drag.offsetX}px, ${drag.currentY - drag.offsetY}px, 0)`,
  };
});

const handleClose = () => {
  emit('update:open', false);
};

const sortOptions = computed(() => [
  { label: t('sortAscending'), value: 'asc' },
  { label: t('sortDescending'), value: 'desc' },
]);

const loadSortOrder = async () => {
  const settings = (await storage.get('settings')) || {};
  sortOrder.value = settings.bookmarkDrawerSortOrder === 'desc' ? 'desc' : 'asc';
};

const handleSortOrderChange = async (value) => {
  const nextOrder = value === 'desc' ? 'desc' : 'asc';
  sortOrder.value = nextOrder;
  const settings = (await storage.get('settings')) || {};
  await storage.set('settings', {
    ...settings,
    bookmarkDrawerSortOrder: nextOrder,
  });
};

const goBack = () => {
  pageTransitionName.value = 'drawer-page-back';
  folderStack.value = folderStack.value.slice(0, -1);
};

const handleItemClick = (item, event) => {
  if (suppressNextClick.value) {
    suppressNextClick.value = false;
    return;
  }
  if (item?.children) {
    pageTransitionName.value = 'drawer-page-forward';
    searchQuery.value = '';
    folderStack.value = [...folderStack.value, item];
    return;
  }
  if (item?.url) {
    emit('open-bookmark', item, event);
    handleClose();
  }
};

const isDraggableBookmark = (item) => props.draggable && !!item?.url && !item?.children;

const handleNativeDragStart = (item, event) => {
  if (!isDraggableBookmark(item)) {
    event.preventDefault();
    return;
  }
  nativeDragActive.value = true;
  dragActive.value = true;
  suppressNextClick.value = true;
  event.dataTransfer.effectAllowed = 'copy';
  event.dataTransfer.setData(CANVAS_BOOKMARK_DRAG_MIME, createBookmarkDragPayload(item));
  event.dataTransfer.setData('text/plain', item.url || item.id || '');
};

const handleNativeDragEnd = () => {
  nativeDragActive.value = false;
  dragActive.value = false;
  emit('drag-end');
  window.setTimeout(() => {
    suppressNextClick.value = false;
  }, 0);
};

const clearPointerDrag = () => {
  window.removeEventListener('pointermove', handlePointerMove);
  window.removeEventListener('pointerup', handlePointerUp);
  window.removeEventListener('pointercancel', handlePointerCancel);
};

const handlePointerDown = (item, event) => {
  if (!props.draggable || !item?.url || item.children || event.button !== 0) return;
  if (event.pointerType && event.pointerType !== 'touch') return;
  const rect = event.currentTarget?.getBoundingClientRect?.();
  pointerDrag.value = {
    item,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    currentX: event.clientX,
    currentY: event.clientY,
    offsetX: rect ? event.clientX - rect.left : 0,
    offsetY: rect ? event.clientY - rect.top : 0,
    moved: false,
  };
  event.currentTarget?.setPointerCapture?.(event.pointerId);
  window.addEventListener('pointermove', handlePointerMove);
  window.addEventListener('pointerup', handlePointerUp);
  window.addEventListener('pointercancel', handlePointerCancel);
};

const handlePointerMove = (event) => {
  const drag = pointerDrag.value;
  if (!drag || event.pointerId !== drag.pointerId || nativeDragActive.value) return;
  const distance = Math.abs(event.clientX - drag.startX) + Math.abs(event.clientY - drag.startY);
  const moved = drag.moved || distance > DRAG_THRESHOLD;
  pointerDrag.value = {
    ...drag,
    currentX: event.clientX,
    currentY: event.clientY,
    moved,
  };
  if (moved) {
    dragActive.value = true;
    event.preventDefault();
  }
};

const handlePointerUp = (event) => {
  const drag = pointerDrag.value;
  if (!drag || event.pointerId !== drag.pointerId || nativeDragActive.value) return;
  pointerDrag.value = null;
  clearPointerDrag();
  if (drag.moved) {
    suppressNextClick.value = true;
    emit('drop-bookmark', drag.item, { clientX: event.clientX, clientY: event.clientY });
    window.setTimeout(() => {
      suppressNextClick.value = false;
    }, 0);
  }
  dragActive.value = false;
  emit('drag-end');
};

const handlePointerCancel = () => {
  pointerDrag.value = null;
  clearPointerDrag();
  dragActive.value = false;
  emit('drag-end');
};

const handleContextMenu = (item, event) => {
  emit('contextmenu', item, event);
};

const getItemTitle = (item) => preparedTree.value.meta.get(item)?.title || item?.title || getDomain(item?.url) || '';

const getDomain = (url = '') => parseDomain(url);

const getFolderCount = (folder) =>
  preparedTree.value.meta.get(folder)?.leafCount ?? flattenItems(folder?.children).length;

const getFolderPreviewItems = (folder) =>
  preparedTree.value.meta.get(folder)?.previewItems || (folder?.children || []).slice(0, 4);

const getSearchText = (item) => `${getItemTitle(item)} ${item?.url || ''} ${getDomain(item?.url || '')}`.toLowerCase();

watch(
  () => props.open,
  (nextOpen) => {
    if (nextOpen) {
      scrollRow.value = 0;
      nextTick(() => {
        syncContentMetrics();
        searchInput.value?.focus({ preventScroll: true });
      });
    }
    if (!nextOpen) {
      folderStack.value = [];
      searchQuery.value = '';
      scrollRow.value = 0;
      dragActive.value = false;
      pointerDrag.value = null;
      nativeDragActive.value = false;
      pageTransitionName.value = 'drawer-page-forward';
    }
  }
);

onMounted(async () => {
  await loadSortOrder();
  unsubscribeStorage = storage.subscribe(({ keys }) => {
    if (keys.includes('settings')) loadSortOrder();
  });
});

onUnmounted(() => {
  clearPointerDrag();
  contentObserver?.disconnect();
  cancelAnimationFrame(scrollFrame);
  unsubscribeStorage?.();
});
</script>

<style scoped lang="less">
.bookmark-drawer-layer {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 0 18px 18px;
  background: linear-gradient(180deg, transparent 0%, var(--glass-scrim) 100%);
}

.bookmark-drawer-layer.dragging {
  pointer-events: none;
}

.bookmark-drawer {
  --_alpha: 0.93;
  --_filter: none;
  width: min(1280px, 100%);
  height: min(76vh, 760px);
  max-height: calc(100vh - 92px);
  border-radius: var(--glass-radius-xl);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  pointer-events: auto;
  transform-origin: 50% 100%;
}

@media (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active) {
  .bookmark-drawer {
    --_alpha: 1;
  }
}

.drawer-main {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.folder-import-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 9px 14px;
  min-width: 0;
  border-bottom: 1px solid var(--glass-separator);
  background: var(--glass-inset-bg);
}

.folder-import-meta {
  min-width: 0;
  flex: 1 1 140px;
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.folder-import-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-main);
  font-size: 12.5px;
  font-weight: 600;
}

.folder-import-hint {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-sub);
  font-size: 12px;
  font-weight: 550;
}

.folder-import-count {
  flex: 0 0 auto;
  color: var(--text-sub);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}

.folder-import-btn {
  flex: 0 0 auto;
  height: 28px;
  padding: 0 11px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-main);
  white-space: nowrap;
}

.drawer-header {
  min-height: 62px;
  padding: 10px 14px 10px 16px;
  border-bottom: 1px solid var(--glass-separator);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.drawer-title-group {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1 1 auto;
}

.drawer-heading {
  min-width: 0;
}

.drawer-title {
  color: var(--text-main);
  font-size: 15px;
  font-weight: 760;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.drawer-subtitle {
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.35;
}

.drawer-icon-btn {
  width: 34px;
  height: 34px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  font-size: 24px;
  line-height: 1;
  transition:
    background-color 0.16s ease,
    border-color 0.16s ease,
    color 0.16s ease,
    transform 0.16s ease;

  &:active {
    transform: scale(0.96);
  }
}

.drawer-icon-btn.close {
  font-size: 22px;
}

.drawer-tools {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 0 1 auto;
}

.drawer-sort {
  width: auto;
  min-width: 92px;
  flex: 0 0 auto;

  :deep(.glass-select-trigger) {
    height: 34px;
    min-height: 34px;
    border-radius: 999px;
    color: var(--text-sub);
    padding: 0 10px 0 12px;
    font-size: 12px;
  }
}

.drawer-search {
  width: min(230px, 28vw);
  height: 34px;
  border-radius: 999px;
  color: var(--text-muted);
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 12px;

  span {
    flex: 0 0 auto;
    font-size: 14px;
    line-height: 1;
  }

  input {
    min-width: 0;
    width: 100%;
    border: none;
    outline: none;
    background: transparent;
    color: var(--text-main);
    font-size: 12px;
  }
}

.drawer-content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  min-width: 0;
  contain: strict;
  will-change: scroll-position;
  scrollbar-width: none;
  -ms-overflow-style: none;

  &::-webkit-scrollbar {
    display: none;
    width: 0;
    height: 0;
  }
}

.drawer-grid {
  min-height: 100%;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
  align-content: start;
  gap: 4px 8px;
  padding: 12px;
}

.drawer-body {
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
.drawer-sidebar {
  width: 180px;
  flex-shrink: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 12px 8px;
  border-right: 1px solid var(--glass-separator);
  background: var(--glass-sidebar-bg);
  scrollbar-width: none;
  -ms-overflow-style: none;

  &::-webkit-scrollbar {
    display: none;
    width: 0;
    height: 0;
  }
}
.drawer-sidebar button {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-width: 0;
  padding: 10px;
  border: 0;
  text-align: left;
  color: var(--text-sub);
  cursor: pointer;
}
.drawer-sidebar button:hover {
  color: var(--text-main);
}
.folder-shortcut-title {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.drawer-breadcrumbs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: var(--text-muted);
}
.drawer-breadcrumbs button {
  border: 0;
  background: transparent;
  color: var(--text-sub);
  padding: 2px;
  font-size: inherit;
  cursor: pointer;
  max-width: 100%;
  overflow-wrap: anywhere;
}
.drawer-entry {
  display: flex;
  align-items: center;
  min-width: 0;
  height: 60px;
  border-radius: 14px;
  contain: layout style;
  transition: background-color 0.12s ease;
}

.drawer-icon :deep(.bookmark-icon-image) {
  filter: none;
}
.drawer-item-action {
  flex-shrink: 0;
  border-radius: 999px;
  padding: 5px 10px;
  margin-right: 6px;
  font-size: 11px;
}
.drawer-item-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  text-align: left;
}

.drawer-item {
  flex: 1;
  min-width: 0;
  border: 1px solid transparent;
  border-radius: 14px;
  background: transparent;
  color: var(--text-main);
  padding: 10px 6px;
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  user-select: none;
  touch-action: none;
  transition: opacity 0.16s ease;

  &.dragging {
    opacity: 0.34;
  }
}

.drawer-icon {
  width: 40px;
  height: 40px;
  font-size: 16px;
}

.drawer-icon.folder {
  border-radius: 12px;
  color: var(--text-sub);
  flex-shrink: 0;
  pointer-events: none;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 3px;
  padding: 5px;
}

.folder-preview-cell {
  min-width: 0;
  width: 100%;
  aspect-ratio: 1;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  overflow: visible;
}

.folder-preview-icon {
  width: 100%;
  height: 100%;
  font-size: 9px;
}

.drawer-name,
.drawer-domain {
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  pointer-events: none;
  user-select: none;
}

.drawer-name {
  font-size: 12px;
  font-weight: 650;
}

.drawer-domain {
  color: var(--text-muted);
  font-size: 10.5px;
}

.drawer-empty {
  height: 100%;
  min-height: 210px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
  font-size: 13px;
}

.drawer-drag-preview {
  position: fixed;
  left: 0;
  top: 0;
  z-index: 1300;
  width: 104px;
  border-radius: var(--glass-radius-tile);
  color: var(--text-main);
  padding: 10px 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  pointer-events: none;
  will-change: transform;
}

.drawer-shell-enter-active,
.drawer-shell-leave-active {
  transition: opacity 0.16s ease;
}

.drawer-shell-enter-active .bookmark-drawer {
  will-change: transform, opacity;
  transition:
    opacity 0.18s cubic-bezier(0.22, 1, 0.36, 1),
    transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
}

.drawer-shell-leave-active .bookmark-drawer {
  will-change: transform, opacity;
  transition:
    opacity 0.13s ease,
    transform 0.13s ease;
}

.drawer-shell-enter-from,
.drawer-shell-leave-to {
  opacity: 0;
}

.drawer-shell-enter-from .bookmark-drawer,
.drawer-shell-leave-to .bookmark-drawer {
  opacity: 0;
  transform: translate3d(0, 14px, 0);
}

.drawer-page-forward-enter-active,
.drawer-page-back-enter-active {
  transition:
    opacity 0.15s cubic-bezier(0.22, 1, 0.36, 1),
    transform 0.15s cubic-bezier(0.22, 1, 0.36, 1);
}

.drawer-page-forward-leave-active,
.drawer-page-back-leave-active {
  transition:
    opacity 0.09s ease,
    transform 0.09s ease;
}

.drawer-page-forward-enter-from,
.drawer-page-back-leave-to {
  opacity: 0;
  transform: translate3d(18px, 0, 0);
}

.drawer-page-forward-leave-to,
.drawer-page-back-enter-from {
  opacity: 0;
  transform: translate3d(-18px, 0, 0);
}

@media (max-width: 720px) {
  .bookmark-drawer-layer {
    padding: 0 10px 10px;
  }

  .bookmark-drawer {
    height: 78vh;
    max-height: calc(100vh - 72px);
    border-radius: 18px;
  }

  .drawer-header {
    align-items: stretch;
    flex-direction: column;
    gap: 10px;
  }

  .drawer-tools {
    width: 100%;
  }

  .drawer-search {
    width: auto;
    flex: 1;
  }

  .drawer-grid {
    grid-template-columns: repeat(auto-fill, minmax(min(250px, 100%), 1fr));
    gap: 4px;
    padding: 8px;
  }
  .drawer-sidebar {
    width: 124px;
  }
}
@media (max-width: 480px) {
  .folder-import-bar {
    padding: 8px 10px;
    gap: 6px 10px;
  }
  .drawer-sidebar {
    width: 92px;
    padding: 8px 4px;
    font-size: 11px;
  }
  .drawer-sidebar button {
    padding: 8px 6px;
    gap: 4px;
  }
  .drawer-entry {
    height: 50px;
  }
  .drawer-item-action {
    padding: 4px;
  }
  .drawer-icon {
    width: 28px;
    height: 28px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bookmark-drawer-layer,
  .bookmark-drawer,
  .drawer-item,
  .drawer-icon-btn,
  .drawer-content,
  .drawer-shell-enter-active .bookmark-drawer,
  .drawer-shell-leave-active .bookmark-drawer,
  .drawer-page-forward-enter-active,
  .drawer-page-forward-leave-active,
  .drawer-page-back-enter-active,
  .drawer-page-back-leave-active {
    animation: none !important;
    transition: none !important;
  }
}
</style>
