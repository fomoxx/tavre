<template>
  <div ref="dockRef" class="dock-wrap" :style="dockStyleVars" @keydown.esc.stop="overflowOpen = false">
    <div v-if="overflowOpen && overflowBookmarks.length" class="dock-overflow glass-panel" :aria-label="$t('viewAll')">
      <button
        v-for="bookmark in overflowBookmarks"
        :key="getPinnedDockKey(bookmark)"
        type="button"
        class="glass-row"
        :data-live-tab="isLive(bookmark.url) ? 'true' : undefined"
        draggable="true"
        :title="bookmark.title"
        @click="
          openDockBookmark(bookmark, $event);
          overflowOpen = false;
        "
        @contextmenu.prevent="showBookmarkContextMenu(bookmark, $event)"
        @dragstart="handleLaunchpadDragStart(bookmark, $event)"
      >
        <BookmarkIcon
          class="dock-overflow-icon"
          :url="bookmark.url"
          :label="bookmark.title || formatUrlDisplay(bookmark.url)"
          :glow="false"
          loading="lazy"
        /><span>{{ bookmark.title || formatUrlDisplay(bookmark.url) }}</span
        ><span v-if="isLive(bookmark.url)" class="dock-overflow-live-dot" aria-hidden="true"></span>
      </button>
    </div>
    <div
      ref="shellRef"
      v-glass-lens
      class="dock-shell glass-chrome glass-hover"
      @pointermove="magnify"
      @pointerleave="releaseMagnify"
    >
      <button
        type="button"
        class="dock-item glass-control dock-translation-btn"
        :title="$t('translation')"
        @click="openTranslation()"
      >
        <TranslationIcon />
      </button>
      <button
        v-if="overflowBookmarks.length"
        type="button"
        class="dock-item glass-control dock-more"
        :title="$t('viewAll')"
        :aria-expanded="overflowOpen"
        @click="overflowOpen = !overflowOpen"
      >
        +{{ overflowBookmarks.length }}
      </button>
      <button
        type="button"
        class="dock-item glass-control dock-launchpad-btn"
        :title="$t('viewAll')"
        @click="openLaunchpad"
      >
        <span class="dock-launchpad-grid" aria-hidden="true">
          <span v-for="cell in 9" :key="cell" class="dock-launchpad-cell"></span>
        </span>
      </button>
      <button
        v-for="bookmark in visiblePinnedBookmarks"
        :key="getPinnedDockKey(bookmark)"
        type="button"
        class="dock-item glass-control"
        :data-live-tab="isLive(bookmark.url) ? 'true' : undefined"
        :title="bookmark.title || formatUrlDisplay(bookmark.url)"
        draggable="true"
        @click="openDockBookmark(bookmark, $event)"
        @contextmenu.prevent="showBookmarkContextMenu(bookmark, $event)"
        @dragstart="handleLaunchpadDragStart(bookmark, $event)"
      >
        <BookmarkIcon
          class="dock-icon"
          :url="bookmark.url"
          :label="bookmark.title || formatUrlDisplay(bookmark.url)"
          :glow="false"
          loading="eager"
        />
        <span v-if="isLive(bookmark.url)" class="dock-live-dot" aria-hidden="true"></span>
      </button>
    </div>
  </div>
</template>
<script setup>
import { computed, inject, onMounted, onUnmounted, ref } from 'vue';
import { dockMagnification, getDockLayoutMetrics } from './layout.js';
import { getUrlDomain, createBookmarkDragPayload, CANVAS_BOOKMARK_DRAG_MIME } from '../workspace/workspace.js';
import BookmarkIcon from '../shared/BookmarkIcon.vue';
import TranslationIcon from '../shared/TranslationIcon.vue';
import { toast } from '../shared/glassToast.js';
import { translate as t } from '../locales/index.js';
const emit = defineEmits(['library', 'menu']);
const openBookmark = inject('openBookmark');
const openTranslation = inject('openTranslationDialog', () => {});
const pinnedBookmarks = inject('pinnedBookmarks', ref([]));
const liveTabs = inject('liveTabs', null);
const dockRef = ref(null),
  overflowOpen = ref(false);
const closeOutside = (event) => {
  if (!dockRef.value?.contains(event.target)) overflowOpen.value = false;
};
const viewportWidth = ref(window.innerWidth);
const resize = () => {
  viewportWidth.value = window.innerWidth;
};
onMounted(() => {
  window.addEventListener('resize', resize);
  window.addEventListener('pointerdown', closeOutside);
});
onUnmounted(() => {
  window.removeEventListener('resize', resize);
  window.removeEventListener('pointerdown', closeOutside);
  cancelAnimationFrame(magnifyFrame);
});

// Items swell toward the pointer and settle back when it leaves. Only transforms change, so the
// Dock's width and layout stay fixed.
const shellRef = ref(null);
let magnifyFrame = 0;
let pointerX = null;
const paintMagnify = () => {
  magnifyFrame = 0;
  for (const item of shellRef.value?.querySelectorAll('.dock-item') || []) {
    if (pointerX === null) {
      item.style.removeProperty('--mag');
      continue;
    }
    const rect = item.getBoundingClientRect();
    const scale = dockMagnification(pointerX - (rect.left + rect.width / 2), item.offsetWidth, dockMetrics.value.gap);
    item.style.setProperty('--mag', scale.toFixed(3));
  }
};
const magnify = (event) => {
  if (event.pointerType !== 'mouse' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  pointerX = event.clientX;
  magnifyFrame ||= requestAnimationFrame(paintMagnify);
};
const releaseMagnify = () => {
  pointerX = null;
  magnifyFrame ||= requestAnimationFrame(paintMagnify);
};
const getPinnedDockKey = (bookmark) => bookmark.bookmarkKey || bookmark.url || bookmark.id;
const dockMetrics = computed(() => getDockLayoutMetrics(viewportWidth.value, pinnedBookmarks.value.length, 2));
const visiblePinnedBookmarks = computed(() => pinnedBookmarks.value.slice(0, dockMetrics.value.visiblePinnedCount));
const overflowBookmarks = computed(() => pinnedBookmarks.value.slice(dockMetrics.value.visiblePinnedCount));
const dockStyleVars = computed(() => ({
  '--dock-max-width': `${dockMetrics.value.maxWidth}px`,
  '--dock-shell-width': `${dockMetrics.value.shellWidth}px`,
  '--dock-item-size': `${dockMetrics.value.itemSize}px`,
  '--dock-gap': `${dockMetrics.value.gap}px`,
  '--dock-pad-x': `${dockMetrics.value.padX}px`,
  '--dock-pad-y': `${dockMetrics.value.padY}px`,
  '--dock-icon-size': `${dockMetrics.value.iconSize}px`,
  '--dock-fallback-size': `${dockMetrics.value.fallbackFontSize}px`,
  '--dock-item-radius': `${dockMetrics.value.itemRadius}px`,
  '--dock-shell-radius': `${dockMetrics.value.shellRadius}px`,
}));

const openLaunchpad = () => emit('library');
const showBookmarkContextMenu = (bookmark, event) => emit('menu', bookmark, event);
const getOpenOptionsFromEvent = (event) => ({ background: !!(event?.metaKey || event?.ctrlKey) });
const formatUrlDisplay = getUrlDomain;
const isLive = (url) => Boolean(liveTabs?.hasLiveTab?.(url));
const openDockBookmark = async (bookmark, event) => {
  if (!bookmark?.url) return;
  if (!(event?.metaKey || event?.ctrlKey || event?.shiftKey)) {
    const match = liveTabs?.findLiveTab?.(bookmark.url);
    if (match) {
      const result = await liveTabs.focusTab(match);
      if (result?.demo) {
        toast.info(t('liveTabsDemoSwitched').replace('{title}', match.title || formatUrlDisplay(match.url)));
      }
      return;
    }
  }
  openBookmark(bookmark.url, getOpenOptionsFromEvent(event));
};
const handleLaunchpadDragStart = (bookmark, event) => {
  event.dataTransfer.effectAllowed = 'copy';
  event.dataTransfer.setData(CANVAS_BOOKMARK_DRAG_MIME, createBookmarkDragPayload(bookmark));
};
</script>
<style scoped lang="less">
.dock-wrap {
  position: fixed;
  left: 50%;
  bottom: 16px;
  z-index: 12;
  width: min(var(--dock-max-width), calc(100vw - 32px));
  transform: translateX(-50%);
  display: flex;
  justify-content: center;
  pointer-events: none;
}

.dock-shell {
  width: var(--dock-shell-width);
  max-width: 100%;
  padding: var(--dock-pad-y) var(--dock-pad-x);
  border-radius: var(--dock-shell-radius);
  display: flex;
  flex-shrink: 0;
  gap: var(--dock-gap);
  pointer-events: auto;
  transition:
    --glass-hot 0.26s var(--glass-ease),
    --glass-lift 0.18s ease,
    box-shadow 0.22s ease,
    background-color 0.18s ease;
}

.dock-item {
  position: relative;
  width: var(--dock-item-size);
  height: var(--dock-item-size);
  border-radius: var(--dock-item-radius);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  /* --mag is set from the pointer by the magnification above; a press sinks the item a little. */
  scale: ~'calc(var(--mag, 1) * var(--press, 1))';
  translate: ~'0 calc((1 - var(--mag, 1)) * 14px)';
  transform-origin: 50% 100%;
  transition:
    scale 0.2s var(--glass-ease),
    translate 0.2s var(--glass-ease),
    background-color 0.16s ease,
    box-shadow 0.18s ease;

  &:hover {
    box-shadow:
      var(--glass-control-edge),
      0 10px 22px rgba(0, 0, 0, 0.12);
  }

  &:active {
    --press: 0.92;
  }
}

.dock-icon {
  width: var(--dock-icon-size);
  height: var(--dock-icon-size);
  font-size: var(--dock-fallback-size);
  transition: transform 0.18s ease;
}

.dock-live-dot {
  position: absolute;
  bottom: 2px;
  left: 50%;
  transform: translateX(-50%);
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--glass-live-dot);
  box-shadow:
    0 0 6px var(--glass-live-dot-glow),
    0 0 0 1px var(--glass-live-dot-ring);
  pointer-events: none;
}

.dock-overflow-live-dot {
  flex: 0 0 6px;
  width: 6px;
  height: 6px;
  margin-left: auto;
  border-radius: 50%;
  background: var(--glass-live-dot);
  box-shadow: 0 0 6px var(--glass-live-dot-glow);
}

.dock-launchpad-grid {
  display: grid;
  grid-template-columns: repeat(3, 5px);
  gap: 4px;
  transition: transform 0.18s ease;
}

.dock-launchpad-cell {
  width: 5px;
  height: 5px;
  border-radius: 2px;
  background: currentColor;
  transition:
    transform 0.16s ease,
    background-color 0.16s ease;
}

.dock-launchpad-btn:hover .dock-launchpad-cell {
  background: var(--text-main);
}

.dock-launchpad-btn:hover .dock-launchpad-cell:nth-child(2),
.dock-launchpad-btn:hover .dock-launchpad-cell:nth-child(4),
.dock-launchpad-btn:hover .dock-launchpad-cell:nth-child(6),
.dock-launchpad-btn:hover .dock-launchpad-cell:nth-child(8) {
  transform: scale(0.72);
}

.dock-translation-btn:hover :deep(.translation-icon) {
  color: var(--text-main);
}

.dock-item {
  flex-shrink: 0;
}
.dock-more {
  font-size: 14px;
  font-weight: 650;
}
.dock-overflow {
  position: absolute;
  bottom: calc(100% + 12px);
  width: min(380px, calc(100vw - 32px));
  max-height: min(360px, 50vh);
  overflow-y: auto;
  overflow-x: hidden;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  padding: 8px;
  gap: 4px;
  border-radius: var(--glass-radius);
  pointer-events: auto;
}
.dock-overflow button {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px;
  border: 0;
  color: var(--text-main);
  cursor: pointer;
}
.dock-overflow-icon {
  width: 26px;
  height: 26px;
  font-size: 12px;
}
.dock-overflow span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@media (prefers-reduced-motion: reduce) {
  * {
    transition: none !important;
  }
}
</style>
