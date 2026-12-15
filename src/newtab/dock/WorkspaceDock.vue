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
    <div v-glass-lens class="dock-shell glass-chrome glass-hover">
      <button
        type="button"
        class="dock-item dock-tool glass-control dock-translation-btn"
        aria-haspopup="dialog"
        :title="$t('translation')"
        @click="openDialogFrom($event, openTranslation)"
      >
        <TranslationIcon />
      </button>
      <button
        v-if="overflowBookmarks.length"
        type="button"
        class="dock-item dock-tool glass-control dock-more"
        :title="$t('viewAll')"
        :aria-expanded="overflowOpen"
        @click="overflowOpen = !overflowOpen"
      >
        <span>+{{ overflowBookmarks.length }}</span>
      </button>
      <button
        type="button"
        class="dock-item dock-tool glass-control dock-launchpad-btn"
        aria-haspopup="dialog"
        :title="$t('viewAll')"
        @click="openDialogFrom($event, openLaunchpad)"
      >
        <span class="dock-launchpad-grid" aria-hidden="true">
          <span v-for="cell in 9" :key="cell" class="dock-launchpad-cell"></span>
        </span>
      </button>
      <div
        v-if="visiblePinnedBookmarks.length"
        ref="pinsRef"
        class="dock-pins"
        @pointermove="magnify"
        @pointerleave="releaseMagnify"
        @pointercancel="releaseMagnify"
      >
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
            launcher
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
  </div>
</template>
<script setup>
import { computed, inject, onMounted, onUnmounted, ref } from 'vue';
import { dockMagnification, getDockLayoutMetrics } from './layout.js';
import { getUrlDomain, createBookmarkDragPayload, CANVAS_BOOKMARK_DRAG_MIME } from '../workspace/workspace.js';
import BookmarkIcon from '../shared/BookmarkIcon.vue';
import { openDialogFrom } from '../shared/dialogFocus.js';
import { setRoundedDragImage } from '../shared/dragImage.js';
import TranslationIcon from '../shared/TranslationIcon.vue';
import { toast } from '../shared/glassToast.js';
import { translate as t } from '../locales/index.js';
const emit = defineEmits(['library', 'menu']);
const openBookmark = inject('openBookmark');
const openTranslation = inject('openTranslationDialog', () => {});
const pinnedBookmarks = inject('pinnedBookmarks', ref([]));
const liveTabs = inject('liveTabs', null);
const settings = inject('settings');
const dockRef = ref(null),
  overflowOpen = ref(false);
const closeOutside = (event) => {
  if (!dockRef.value?.contains(event.target)) overflowOpen.value = false;
};
const viewportWidth = ref(window.innerWidth);
const viewportHeight = ref(window.innerHeight);
const resize = () => {
  viewportHeight.value = window.innerHeight;
  viewportWidth.value = window.innerWidth;
};
onMounted(() => {
  window.addEventListener('resize', resize);
  window.addEventListener('pointerdown', closeOutside);
  reducedMotion.addEventListener('change', releaseMagnify);
});
onUnmounted(() => {
  window.removeEventListener('resize', resize);
  window.removeEventListener('pointerdown', closeOutside);
  reducedMotion.removeEventListener('change', releaseMagnify);
  cancelAnimationFrame(magnifyFrame);
});

// Only pinned sites track proximity. Measure the strip once before writing any transforms.
const pinsRef = ref(null);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let magnifyFrame = 0;
let pointerX = 0;
const paintMagnify = () => {
  magnifyFrame = 0;
  const pins = pinsRef.value;
  if (!pins) return;
  const { itemSize, gap } = dockMetrics.value;
  let distance = pointerX - pins.getBoundingClientRect().left - itemSize / 2;
  for (const item of pins.children) {
    const scale = dockMagnification(distance, itemSize, gap);
    item.style.setProperty('--mag', scale.toFixed(3));
    distance -= itemSize + gap;
  }
};
const magnify = (event) => {
  if (event.pointerType !== 'mouse' || reducedMotion.matches) return;
  pointerX = event.clientX;
  magnifyFrame ||= requestAnimationFrame(paintMagnify);
};
const releaseMagnify = () => {
  cancelAnimationFrame(magnifyFrame);
  magnifyFrame = 0;
  for (const item of pinsRef.value?.children || []) item.style.removeProperty('--mag');
};
const getPinnedDockKey = (bookmark) => bookmark.bookmarkKey || bookmark.url || bookmark.id;
const dockMetrics = computed(() =>
  getDockLayoutMetrics(viewportWidth.value, pinnedBookmarks.value.length, 2, {
    showActionBar: settings.value.showActionBar !== false,
    showWallpaperButton: settings.value.showWallpaperButton !== false,
    short: viewportHeight.value <= 540,
  })
);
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
  releaseMagnify();
  setRoundedDragImage(event);
  event.dataTransfer.effectAllowed = 'copy';
  event.dataTransfer.setData(CANVAS_BOOKMARK_DRAG_MIME, createBookmarkDragPayload(bookmark));
};
</script>
<style scoped lang="less">
.dock-wrap {
  position: fixed;
  left: 50%;
  bottom: var(--dock-bottom, 24px);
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
  // Both the tool wells and the pinned marks use the same curvature.
  @supports (corner-shape: superellipse(1.5)) {
    --glass-radius-dock-item: calc(var(--dock-item-size) / 2 - 4px);
    --glass-mark-radius: calc(var(--dock-icon-size) / 2 - 4px);
  }
  --rim-radius: calc(var(--glass-radius-dock-item) + var(--dock-pad-y));
  border-radius: calc(var(--rim-radius) + 1px);
  corner-shape: var(--glass-curve, round);
  display: flex;
  flex-shrink: 0;
  gap: var(--dock-gap);
  pointer-events: auto;
  transition:
    box-shadow 0.22s ease,
    background-color 0.18s ease;
}

.dock-item {
  position: relative;
  padding: 0;
  width: var(--dock-item-size);
  height: var(--dock-item-size);
  border-radius: var(--glass-radius-dock-item);
  corner-shape: var(--glass-curve, round);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;

  > * {
    pointer-events: none;
  }
}

// Keep the glass and the hit area still. The glyph moves as one piece, around its centre.
.dock-tool > * {
  transition: transform var(--glass-dur) var(--glass-ease);
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .dock-tool:hover > * {
    transform: scale(1.08);
    transition-duration: 140ms;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .dock-tool:active > * {
    transform: scale(0.96);
    transition-duration: 80ms;
  }
}

.dock-translation-btn {
  --dock-icon-size: 32px;
}

.dock-pins {
  // The strip owns the zoom. Do not also move every favicon with the glass reflection.
  --glass-hot: 0;
  --glass-control-hover: transparent;
  display: flex;
  gap: var(--dock-gap);
}

.dock-item[draggable] {
  background: none;
  border: 0;
  box-shadow: none;

  @media (prefers-reduced-motion: no-preference) {
    &:active .dock-icon {
      --press: 0.92;
      transition-duration: 80ms;
    }
  }
}

.dock-icon {
  width: var(--dock-icon-size);
  height: var(--dock-icon-size);
  font-size: var(--dock-fallback-size);
  scale: ~'calc(var(--mag, 1) * var(--press, 1))';
  translate: ~'0 calc((1 - var(--mag, 1)) * 12px)';
  transition:
    scale 0.2s var(--glass-ease),
    translate 0.2s var(--glass-ease);
}

.dock-live-dot {
  position: absolute;
  bottom: -6px;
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
  grid-template-columns: repeat(3, 4px);
  gap: 4px;
}

.dock-launchpad-cell {
  width: 4px;
  height: 4px;
  border-radius: 1.5px;
  background: currentColor;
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
