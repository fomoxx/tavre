<template>
  <Transition name="drawer-shell" @after-leave="$emit('closed')">
    <div v-if="open" class="bookmark-drawer-layer" :class="{ dragging: dragActive }" @click.self="handleClose">
      <section
        ref="drawer"
        v-glass-lens
        class="bookmark-drawer glass-panel glass-modal"
        role="dialog"
        aria-modal="true"
        @keydown.stop="onDrawerKey"
        :aria-label="$t('launchpadTitle')"
      >
        <header class="drawer-header">
          <div class="drawer-title-group">
            <button
              v-if="folderStack.length && !normalizedSearchQuery"
              type="button"
              class="drawer-icon-btn glass-control"
              :title="$t('backToParent')"
              @click="goBack"
            >
              <svg width="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M12 4l-6 6 6 6" /></svg>
            </button>
            <div class="drawer-heading">
              <div class="drawer-title-line">
                <div class="drawer-title" :title="drawerTitle">{{ drawerTitle }}</div>
                <span class="drawer-subtitle" role="status">{{ drawerSubtitle }}</span>
              </div>
              <nav
                v-if="activeFolder && !normalizedSearchQuery"
                class="drawer-breadcrumbs"
                :aria-label="$t('backToParent')"
              >
                <button type="button" @click="openFolder(null)">{{ $t('viewAll') }}</button>
                <template v-for="(folder, index) in folderStack.slice(0, -1)" :key="folder.id">
                  <span>/</span>
                  <button type="button" @click="folderStack = folderStack.slice(0, index + 1)">
                    {{ folder.title }}
                  </button>
                </template>
              </nav>
            </div>
          </div>
          <button
            v-if="!normalizedSearchQuery && (activeFolder ? eligibleFolderCount : hasAnyImportableFolder)"
            type="button"
            class="folder-import-btn glass-row"
            :title="activeFolder ? folderImportMetaText : $t('importFolderLibraryHint')"
            :data-testid="activeFolder ? 'import-folder-btn' : 'library-import-folder-picker-btn'"
            @click="activeFolder ? emit('import-folder', activeFolder) : emit('open-folder-import')"
          >
            <svg viewBox="0 0 20 20" width="16" aria-hidden="true">
              <rect x="2.5" y="2.5" width="6" height="6" rx="1.5" />
              <rect x="11.5" y="2.5" width="6" height="6" rx="1.5" />
              <rect x="2.5" y="11.5" width="6" height="6" rx="1.5" />
              <path d="M14.5 11.5v6m-3-3h6" />
            </svg>
            <span>{{ $t('importFolderAsWorkspace') }}</span>
          </button>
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
              <svg width="16" viewBox="0 0 20 20" aria-hidden="true">
                <circle cx="8.5" cy="8.5" r="5.75" />
                <path d="m13 13 4 4" />
              </svg>
              <input
                ref="searchInput"
                v-model="searchQuery"
                type="search"
                :placeholder="$t('drawerSearchPlaceholder')"
                :aria-label="$t('drawerSearchPlaceholder')"
              />
            </label>
            <button
              type="button"
              class="drawer-icon-btn glass-control close"
              :title="$t('cancel')"
              @click="handleClose"
            >
              <svg width="17" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" /></svg>
            </button>
          </div>
        </header>

        <div class="drawer-body">
          <nav class="drawer-sidebar" :aria-label="$t('launchpadTitle')">
            <button
              type="button"
              class="glass-row"
              :aria-current="normalizedSearchQuery || !activeFolder ? 'page' : undefined"
              @click="openFolder(null)"
            >
              <svg width="17" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3h10v14l-5-3-5 3Z" /></svg>
              <span class="folder-shortcut-title">{{ $t('viewAll') }}</span
              ><span>{{ allLeaves.length }}</span>
            </button>
            <button
              v-for="folder in folderShortcuts"
              :key="folder.id"
              type="button"
              class="glass-row"
              :class="{ landing: landing === folder.id }"
              :aria-current="!normalizedSearchQuery && activeFolder?.id === folder.id ? 'page' : undefined"
              :title="folder.title"
              :data-folder="folder.id"
              @dragover="overFolder(folder, $event)"
              @dragleave="leaveFolder($event)"
              @drop.stop.prevent="fileInto(folder)"
              @click="openFolder(folder)"
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 20 20"
                stroke="currentColor"
                fill="none"
                stroke-width="1.45"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M2 6V4Q2 3 3 3h5l2 2h7q1 0 1 1v10H2Z M2 8h16" />
              </svg>
              <span class="folder-shortcut-title">{{ folder.title }}</span
              ><span>{{ getFolderCount(folder) }}</span>
            </button>
          </nav>
          <div class="drawer-main">
            <div v-if="moveReceipt" role="status" class="folder-import-bar receipt">
              <span>{{ $t('bookmarkMoved').replace('{folder}', moveReceipt.title) }}</span>
              <button class="glass-row" type="button" @click="undoMove">{{ $t('organizeUndo') }}</button>
            </div>
            <div ref="contentRef" class="drawer-content" @scroll.passive="onContentScroll">
              <div v-if="visibleItems.length" :key="drawerPageKey" class="drawer-grid" :style="gridPaddingStyle">
                <div
                  v-for="(item, index) in renderedItems"
                  :data-index="virtualWindow.startIndex + index"
                  :data-folder="item.children ? item.id : undefined"
                  :key="item.id || item.url || item.title"
                  class="drawer-entry glass-row"
                  :class="{ landing: landing === item.id }"
                  @dragover="overFolder(item, $event)"
                  @dragleave="leaveFolder($event)"
                  @drop.stop.prevent="fileInto(item)"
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
                        v-for="preview in ready ? getFolderPreviewItems(item) : []"
                        :key="preview.id || preview.url"
                        class="folder-preview-cell"
                      >
                        <BookmarkIcon
                          class="folder-preview-icon"
                          :url="preview.url"
                          :label="getItemTitle(preview)"
                          :glow="false"
                          loading="lazy"
                        />
                      </span>
                    </span>
                    <span v-else class="touch-grip">
                      <span v-if="!ready" class="drawer-icon" aria-hidden="true"></span>
                      <BookmarkIcon
                        v-else
                        class="drawer-icon"
                        :url="item.url"
                        :label="getItemTitle(item)"
                        :glow="false"
                        loading="lazy"
                      />
                    </span>
                    <span class="drawer-item-text"
                      ><span class="drawer-name">{{ getItemTitle(item) }}</span>
                      <span class="drawer-domain">{{ itemDetail(item) }}</span></span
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
                    v-else-if="item.children && isImportable(item)"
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
                <svg width="28" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3h10v14l-5-3-5 3Z" /></svg>
                {{ $t(normalizedSearchQuery ? 'drawerNoResults' : 'drawerEmpty') }}
              </div>
            </div>
          </div>
        </div>
      </section>
      <div
        v-if="dragPreviewStyle"
        aria-hidden="true"
        class="drawer-drag-preview glass-raised"
        :style="dragPreviewStyle"
      >
        <BookmarkIcon
          class="drawer-icon"
          :url="pointerDrag.item.url"
          :label="getItemTitle(pointerDrag.item)"
          :glow="false"
          loading="eager"
        />
        <span class="drawer-item-text">
          <span class="drawer-name">{{ getItemTitle(pointerDrag.item) }}</span>
          <span class="drawer-domain">{{ itemDetail(pointerDrag.item) }}</span>
        </span>
      </div>
    </div>
  </Transition>
</template>

<script setup>
import { usePanelContent } from '../shared/usePanelContent.js';
import { captureDialogFocus } from '../shared/dialogFocus.js';
import { setRoundedDragImage } from '../shared/dragImage.js';
import { toast } from '../shared/glassToast.js';
import { findLocation } from './filing.js';
import { computed, inject, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import BookmarkIcon from '../shared/BookmarkIcon.vue';
import GlassSelect from '../shared/GlassSelect.vue';
import { isWebBookmarkUrl, normalizeBookmarkUrl } from './bookmarks.js';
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
const folderStack = shallowRef([]);
const searchQuery = ref('');
const dragActive = ref(false);
const pointerDrag = ref(null);
const suppressNextClick = ref(false);
const nativeDragActive = ref(false);
const drawer = ref(null);
let restoreFocus = null;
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

// Keep the initial pass linear, including deeply nested folders. Only the active
// folder needs an exact, deduplicated count. Parse row details as they come into view.
const preparedTree = computed(() => {
  const meta = new WeakMap();
  const leaves = [];
  const visit = (nodes, parent = '') => {
    let importable = false;
    for (const node of nodes) {
      if (node?.children) {
        const start = leaves.length;
        const childImportable = visit(node.children, node.title);
        meta.set(node, { leafCount: leaves.length - start, importable: childImportable });
        importable ||= childImportable;
      } else if (node?.url) {
        meta.set(node, { parent });
        leaves.push(node);
        importable ||= isWebBookmarkUrl(node.url);
      }
    }
    return importable;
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
const isImportable = (folder) => preparedTree.value.meta.get(folder)?.importable;
const hasAnyImportableFolder = computed(() => folderShortcuts.value.some(isImportable));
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
  const url = cached
    ? (cached.normalizedUrl ??= normalizeBookmarkUrl(bookmark.url))
    : normalizeBookmarkUrl(bookmark.url);
  return canvasUrlSet.value.has(url);
};
const openFolder = (folder) => {
  folderStack.value = folder ? [folder] : [];
  searchQuery.value = '';
};
const normalizedSearchQuery = computed(() => searchQuery.value.trim().toLowerCase());
const visibleItems = computed(() => {
  const query = normalizedSearchQuery.value;
  const items = query ? allLeaves.value.filter((item) => getSearchText(item).includes(query)) : scopedItems.value;
  return sortOrder.value === 'desc' ? [...items].reverse() : items;
});
const drawerTitle = computed(() => (!normalizedSearchQuery.value && activeFolder.value?.title) || t('launchpadTitle'));
const itemDetail = (item) => {
  if (item.children) return getFolderCount(item) + ' ' + t('items');
  const meta = preparedTree.value.meta.get(item);
  const domain = getDomain(item);
  return normalizedSearchQuery.value && meta?.parent ? meta.parent + ' · ' + domain : domain;
};
const drawerSubtitle = computed(() => `${visibleItems.value.length} ${t('items')}`);
const drawerPageKey = computed(() => (normalizedSearchQuery.value ? 'search' : activeFolder.value?.id || 'root'));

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

const ready = usePanelContent(() => props.open);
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

// Retain a separate reading position per folder, including while searching the library.
const positions = new Map();
watch([drawerPageKey, normalizedSearchQuery, sortOrder], ([key, , order], [previous, , previousOrder]) => {
  if (!props.open || !contentRef.value) return;
  if (order !== previousOrder) positions.clear();
  else if (previous !== 'search') positions.set(previous, contentRef.value.scrollTop);
  const top = positions.get(key) || 0;
  scrollRow.value = Math.floor(top / gridMetrics.value.rowStride);
  nextTick(() => {
    if (contentRef.value) contentRef.value.scrollTop = top;
  });
});

function focusItem(index) {
  if (index < 0 || !visibleItems.value.length) {
    searchInput.value?.focus();
    return;
  }
  const target = Math.min(visibleItems.value.length - 1, index);
  const { columns, rowStride, pad } = gridMetrics.value;
  const content = contentRef.value;
  const top = Math.floor(target / columns) * rowStride;
  const bottom = top + rowStride + 2 * pad;
  if (top < content.scrollTop) content.scrollTop = top;
  else if (bottom > content.scrollTop + content.clientHeight) content.scrollTop = bottom - content.clientHeight;
  scrollRow.value = Math.floor(content.scrollTop / rowStride);
  nextTick(() => content.querySelector(`[data-index="${target}"] .drawer-item`)?.focus({ preventScroll: true }));
}

function onDrawerKey(event) {
  if (event.isComposing || event.keyCode === 229 || event.defaultPrevented) return;
  const { key, target } = event;
  const inSearch = target === searchInput.value;
  const entry = target.closest('.drawer-entry');
  if (key === 'Escape') {
    event.preventDefault();
    handleClose();
  } else if ((!inSearch && key === '/') || ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'k')) {
    event.preventDefault();
    searchInput.value?.focus();
    searchInput.value?.select();
  } else if (key === 'Tab') {
    const buttons = drawer.value.querySelectorAll('button:not(:disabled),input');
    const first = buttons[0],
      last = buttons[buttons.length - 1];
    if (event.shiftKey ? target === first : target === last) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  } else if (inSearch && key === 'Enter' && normalizedSearchQuery.value && visibleItems.value.length) {
    event.preventDefault();
    handleItemClick(visibleItems.value[0], event);
  } else if (inSearch && (key === 'ArrowDown' || key === 'ArrowUp')) {
    event.preventDefault();
    focusItem(key === 'ArrowDown' ? 0 : visibleItems.value.length - 1);
  } else if (entry && key.startsWith('Arrow')) {
    event.preventDefault();
    const { columns } = gridMetrics.value;
    const step = { ArrowUp: -columns, ArrowDown: columns, ArrowLeft: -1, ArrowRight: 1 }[key];
    focusItem(Number(entry.dataset.index) + step);
  }
}

watch(contentRef, (el) => {
  contentObserver?.disconnect();
  contentObserver = null;
  if (!el) return;
  if (typeof ResizeObserver === 'function') {
    contentObserver = new ResizeObserver(syncContentMetrics);
    contentObserver.observe(el);
  } else syncContentMetrics();
});
const dragPreviewStyle = computed(() => {
  const drag = pointerDrag.value;
  if (!drag?.moved) return null;
  return {
    width: drag.width + 'px',
    height: drag.height + 'px',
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
  await storage.set('settings', { ...settings, bookmarkDrawerSortOrder: nextOrder }, { base: settings });
};

const goBack = () => {
  folderStack.value = folderStack.value.slice(0, -1);
};

const handleItemClick = (item, event) => {
  if (suppressNextClick.value) {
    suppressNextClick.value = false;
    return;
  }
  if (item?.children) {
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

const fileBookmark = inject('fileBookmark');
const landing = ref(null),
  moveReceipt = ref(null);
let dragged = null,
  receiptTimer;
function overFolder(folder, event) {
  if (!dragged || !folder.children || folder.unmodifiable || dragged.parentId === folder.id) return;
  event.preventDefault();
  event.stopPropagation();
  landing.value = folder.id;
  event.dataTransfer.dropEffect = 'move';
}
function leaveFolder(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) landing.value = null;
}
async function fileInto(folder) {
  if (!dragged || !folder.children || landing.value !== folder.id) return;
  const { parentId, index, item } = dragged;
  handleNativeDragEnd();
  try {
    await fileBookmark(item.id, { destination: { parentId: folder.id }, from: parentId });
    moveReceipt.value = { id: item.id, from: folder.id, destination: { parentId, index }, title: folder.title };
    clearTimeout(receiptTimer);
    receiptTimer = setTimeout(() => {
      moveReceipt.value = null;
    }, 9000);
  } catch {
    toast.error(t('bookmarkFailed'));
  }
}
async function undoMove() {
  if (!moveReceipt.value) return;
  const { id, from, destination } = moveReceipt.value;
  moveReceipt.value = null;
  try {
    await fileBookmark(id, { from, destination });
  } catch {
    toast.error(t('bookmarkFailed'));
  }
}
watch(
  () => props.items,
  (tree) => {
    if (!folderStack.value.length) return;
    const current = [];
    for (const folder of folderStack.value) {
      const live = tree.find((node) => node.id === folder.id) || findLocation(tree, folder.id)?.item;
      if (!live?.children) break;
      current.push(live);
    }
    folderStack.value = current;
  }
);
const handleNativeDragStart = (item, event) => {
  if (pointerDrag.value || !isDraggableBookmark(item)) {
    event.preventDefault();
    return;
  }
  nativeDragActive.value = true;
  dragActive.value = true;
  suppressNextClick.value = true;
  dragged = findLocation(props.items, item.id);
  setRoundedDragImage(event);
  event.dataTransfer.effectAllowed = 'copyMove';
  event.dataTransfer.setData(CANVAS_BOOKMARK_DRAG_MIME, createBookmarkDragPayload(item));
  event.dataTransfer.setData('text/plain', item.url || item.id || '');
};

const handleNativeDragEnd = () => {
  landing.value = null;
  dragged = null;
  if (!nativeDragActive.value) return;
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
  window.removeEventListener('blur', handlePointerCancel);
};

const handlePointerDown = (item, event) => {
  if (!props.draggable || !item?.url || item.children || event.button !== 0) return;
  if (event.pointerType !== 'touch' || !event.isPrimary || !event.target.closest('.touch-grip')) return;
  const rect = event.currentTarget.getBoundingClientRect();
  suppressNextClick.value = false;
  pointerDrag.value = {
    item,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    currentX: event.clientX,
    currentY: event.clientY,
    width: rect.width,
    height: rect.height,
    offsetX: event.clientX - rect.left,
    offsetY: event.clientY - rect.top,
    moved: false,
  };
  event.currentTarget?.setPointerCapture?.(event.pointerId);
  window.addEventListener('pointermove', handlePointerMove);
  window.addEventListener('pointerup', handlePointerUp);
  window.addEventListener('pointercancel', handlePointerCancel);
  window.addEventListener('blur', handlePointerCancel);
};

function touchTarget(event) {
  const node = document.elementFromPoint(event.clientX, event.clientY);
  const id = node?.closest('[data-folder]')?.dataset.folder;
  const folder = id && [...folderShortcuts.value, ...renderedItems.value].find((item) => String(item.id) === id);
  landing.value =
    dragged && folder?.children && !folder.unmodifiable && dragged.parentId !== folder.id ? folder.id : null;
  return { folder, inside: drawer.value?.contains(node) };
}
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
    if (!drag.moved) dragged = findLocation(props.items, drag.item.id);
    touchTarget(event);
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
    const { folder, inside } = touchTarget(event);
    if (landing.value !== null) fileInto(folder);
    else if (!inside) emit('drop-bookmark', drag.item, { clientX: event.clientX, clientY: event.clientY });
    dragged = null;
    landing.value = null;
    window.setTimeout(() => {
      suppressNextClick.value = false;
    }, 0);
  }
  dragActive.value = false;
  emit('drag-end');
};

const handlePointerCancel = () => {
  dragged = null;
  landing.value = null;
  pointerDrag.value = null;
  clearPointerDrag();
  dragActive.value = false;
  emit('drag-end');
};

const handleContextMenu = (item, event) => {
  emit('contextmenu', item, event);
};

const getItemTitle = (item) => item?.title || getDomain(item);
const getDomain = (item) => {
  const meta = preparedTree.value.meta.get(item);
  if (!meta) return parseDomain(item?.url);
  return (meta.domain ??= parseDomain(item.url));
};
const getFolderCount = (folder) => preparedTree.value.meta.get(folder)?.leafCount || 0;
const getFolderPreviewItems = (folder) => folder.children.slice(0, 4);
const getSearchText = (item) => {
  const meta = preparedTree.value.meta.get(item);
  return (meta.searchText ??= [getItemTitle(item), item.url, getDomain(item)].join(' ').toLowerCase());
};

watch(
  () => props.open,
  (nextOpen) => {
    if (nextOpen) {
      restoreFocus = captureDialogFocus();
      scrollRow.value = 0;
      nextTick(() => {
        searchInput.value?.focus({ preventScroll: true });
      });
    }
    if (!nextOpen) {
      const restore = restoreFocus;
      const panel = drawer.value;
      restoreFocus = null;
      positions.clear();
      clearPointerDrag();
      dragged = null;
      landing.value = null;
      nextTick(() => {
        if (panel?.contains(document.activeElement) || document.activeElement === document.body) restore?.();
      });
      folderStack.value = [];
      searchQuery.value = '';
      scrollRow.value = 0;
      dragActive.value = false;
      pointerDrag.value = null;
      nativeDragActive.value = false;
    }
  }
);

onMounted(async () => {
  unsubscribeStorage = storage.subscribe(({ keys }) => {
    if (keys.includes('settings')) loadSortOrder();
  });
  await loadSortOrder();
});

onUnmounted(() => {
  clearTimeout(receiptTimer);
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
  z-index: 90;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 22px;
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: var(--glass-scrim);
    transition: opacity 0.12s ease;
  }
}

.bookmark-drawer-layer.dragging {
  pointer-events: none;
  &::before {
    opacity: 0;
  }
}

.bookmark-drawer {
  position: relative;
  width: min(1140px, 100%);
  height: min(78dvh, 760px);
  max-height: calc(100dvh - 88px);
  border-radius: var(--glass-radius-xl);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  pointer-events: auto;
  svg {
    flex: none;
    fill: none;
    stroke: currentColor;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-width: 1.6;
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

.folder-import-btn {
  border: 0;
  height: 34px;
  padding: 0 9px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 550;
  color: var(--action-ink);
  white-space: nowrap;
}

.drawer-header {
  flex: none;
  min-height: 66px;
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

.drawer-title-line {
  display: flex;
  gap: 9px;
  align-items: baseline;
  min-width: 0;
}
.drawer-title {
  color: var(--text-main);
  font-size: 16px;
  font-weight: 650;
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.drawer-subtitle {
  white-space: nowrap;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.35;
}

.drawer-icon-btn {
  width: 34px;
  height: 34px;
  border-radius: var(--glass-radius-sm);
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
    border-radius: var(--glass-radius-sm);
    color: var(--text-sub);
    padding: 0 10px 0 12px;
    font-size: 12px;
  }
}

.drawer-search {
  width: min(270px, 25vw);
  height: 34px;
  border-radius: var(--glass-radius-sm);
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
    font-size: 13px;
  }
  &:focus-within {
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--action-ink) 32%, transparent);
  }
}

.drawer-content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  min-width: 0;
  contain: strict;
  overscroll-behavior: contain;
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
  width: 204px;
  flex-shrink: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 12px 8px;
  border-right: 1px solid var(--glass-separator);
  background: var(--glass-inset-bg);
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
.drawer-sidebar button[aria-current] {
  color: var(--action-ink);
  background-color: color-mix(in srgb, var(--action-ink) 10%, transparent);
  box-shadow: none;
  font-weight: 600;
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
  overflow: hidden;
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
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.drawer-entry {
  // A dense grid repeats this outline on every icon and hidden action. Keep
  // these small arcs on the fast path and the continuous rim on the drawer.
  --glass-curve: round;
  --glass-radius-field: 11px;
  --glass-radius-sm: 9px;
  --glass-mark-radius: 27%;
  display: flex;
  align-items: center;
  min-width: 0;
  height: 60px;
  border-radius: var(--glass-radius-field);
  contain: layout style;
  &:focus-within {
    background-color: color-mix(in srgb, var(--action-ink) 9%, transparent);
  }
  transition: background-color 0.12s ease;
}

.drawer-icon :deep(.bookmark-icon-image) {
  filter: none;
}
.drawer-item-action {
  flex-shrink: 0;
  border-radius: var(--glass-radius-sm);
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
  touch-action: pan-y;
  transition: opacity 0.16s ease;

  &.dragging {
    opacity: 0.34;
  }
}

.touch-grip {
  flex: none;
  display: flex;
  touch-action: none;
  -webkit-touch-callout: none;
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
  font-size: 13px;
  font-weight: 600;
}

.drawer-domain {
  color: var(--text-muted);
  font-size: 11.5px;
}

.drawer-empty {
  height: 100%;
  flex-direction: column;
  gap: 12px;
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
  border-radius: 12px;
  overflow: hidden;
  background: rgb(var(--glass-panel-rgb));
  color: var(--text-main);
  padding: 0 7px;
  display: flex;
  align-items: center;
  gap: 10px;
  pointer-events: none;
  will-change: transform;
}

.drawer-shell-enter-active,
.drawer-shell-leave-active {
  transition: opacity 110ms var(--glass-ease);
}

.drawer-shell-leave-active {
  pointer-events: none;
}
.drawer-shell-enter-from,
.drawer-shell-leave-to {
  opacity: 0;
}
@media (max-width: 720px) {
  .bookmark-drawer-layer {
    padding: 0 10px;
  }

  .bookmark-drawer {
    height: 78vh;
    max-height: calc(100vh - 72px);
    border-radius: var(--glass-radius-lg);
  }

  .drawer-header {
    flex-wrap: wrap;
    gap: 6px;
    padding: 10px 12px;
  }

  .drawer-tools {
    width: 100%;
  }

  .drawer-search {
    min-width: 0;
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
  .drawer-title {
    font-size: 14px;
  }
  .drawer-subtitle {
    display: none;
  }
  .folder-import-btn {
    padding: 0 4px;
    font-size: 11px;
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
  .bookmark-drawer-layer::before {
    animation: none !important;
    transition: none !important;
  }
}
.drawer-sidebar button {
  font-size: 13px;
  min-height: 40px;
  border-radius: var(--glass-radius-sm);
  svg {
    flex: none;
    color: var(--action-ink);
  }
  span:last-child {
    font-size: 11px;
    font-variant-numeric: tabular-nums;
  }
}
.drawer-sidebar .landing,
.drawer-entry.landing {
  background: color-mix(in srgb, var(--action-ink) 14%, transparent);
  outline: 2px solid var(--action-ink);
  outline-offset: -2px;
}
.folder-import-bar.receipt {
  position: absolute;
  bottom: 14px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 4;
  gap: 16px;
  max-width: 90%;
  padding: 8px 12px;
  background: rgb(var(--glass-panel-rgb));
  box-shadow: var(--glass-elevation-2);
  span {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  button {
    border: 0;
    padding: 6px;
    white-space: nowrap;
    color: var(--action-ink);
  }
}
@media (max-width: 720px) {
  .drawer-sidebar button {
    font-size: 12px;
    svg {
      display: none;
    }
  }
}
</style>
