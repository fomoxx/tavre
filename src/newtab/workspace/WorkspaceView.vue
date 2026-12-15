<template>
  <main
    ref="canvasViewRef"
    class="canvas-workspace-view"
    :class="{
      'dock-hidden': hideDock,
      'tools-hidden': !showWallpaperButton && !showActionBar,
      quiet,
      'open-sky': resolvedItems.every((item) => item.y < 6),
    }"
    @dblclick="exploreBackground"
    @contextmenu="handleCanvasContextMenu"
    @dragover="handleWorkspaceDragOver"
    @drop="handleWorkspaceDrop"
  >
    <OrbitExplorer v-if="exploring" @close="exploring = false" />
    <Teleport to="body"><div v-if="orbital" class="orbit-dayside" aria-hidden="true"></div></Teleport>
    <h1 v-if="appSettings.showLogo !== false" class="wordmark"><img alt="" src="/img/logo.svg" />Tavre</h1>
    <AmbientControls
      ref="ambient"
      :show-wallpaper="showWallpaperButton"
      :show-actions="showActionBar"
      @explore="explore"
      :quiet="quiet"
      @quiet="toggleQuiet"
      @appearance="settingDialogRef?.openSettingDialog('appearance')"
    />
    <div class="canvas-actions" :inert="quiet">
      <WorkspaceToolbar @settings="openSettings" @sync-settings="openSyncSettings" />
    </div>

    <div class="workspace-switcher-shell" :inert="quiet">
      <div class="top-island-group" data-testid="top-island-group">
        <div class="island-slot island-slot-workspaces">
          <WorkspaceSwitcher
            :workspaces="visibleWorkspaces"
            :active-workspace-id="activeWorkspaceId"
            @select="selectWorkspace"
            @reorder="reorderSpaces"
            @peek="peekId = $event"
            @transfer-hover="pendingTransfer = $event"
            @transfer="organizer.transfer"
            @create="createNewWorkspace"
            @import-folder="openFolderImportDialog"
            @menu="showWorkspaceMenu"
          />
        </div>
        <div class="island-slot island-slot-tabs">
          <LiveTabsPopover
            ref="livePanel"
            :organizer="organizer"
            :canvas-items="resolvedItems"
            @open-change="liveTabsOpen = $event"
            @sweep="handleSweepTabs"
            @pin-tab="handlePinLiveTab"
          />
        </div>
      </div>
    </div>

    <div
      v-if="organizer.visible && !liveTabsOpen && !quiet"
      role="status"
      data-workspace-reserved
      class="transfer-notice glass-panel"
      @click.stop
    >
      <span>{{ organizer.notice }}</span>
      <button
        v-if="organizer.destination"
        type="button"
        class="open-transfer glass-row"
        @click="organizer.open(organizer.destination.id)"
      >
        {{ $t('organizeOpen').replace('{name}', organizer.destination.name) }}
      </button>
      <button
        v-if="organizer.canUndo"
        type="button"
        class="undo-transfer glass-row"
        :disabled="organizer.busy"
        @click="organizer.undo"
      >
        {{ $t('organizeUndo') }}
      </button>
      <button type="button" class="glass-row" :aria-label="$t('close')" @click="organizer.dismiss">×</button>
    </div>

    <WorkspacePeek v-if="!liveTabsOpen && !quiet" :organizer="organizer" :pending="pendingTransfer" :hover="peekId" />
    <div class="canvas-scroll">
      <WorkspaceBoard
        ref="canvasBoardRef"
        :quiet="quiet"
        :workspace-id="activeWorkspaceId"
        :items="resolvedItems"
        :grid-density="workspaceSettings.gridDensity"
        :highlighted-item-id="highlightedItemId"
        @open="handleWorkspaceItemOpen"
        @menu="showWorkspaceItemMenu"
        @transfer="organizer.transfer"
        @transfer-hover="pendingTransfer = $event"
        @item-move="organizer.reposition"
        @drop="handleBoardDrop"
      >
        <template #search>
          <div class="canvas-search-zone" data-workspace-reserved @dragover.stop.prevent @drop.stop.prevent>
            <div class="canvas-search-shell" :inert="quiet">
              <button
                v-if="activeWorkspace && !resolvedItems.length && !activeWorkspace.isStaging"
                class="empty-action glass-panel glass-pill"
                type="button"
                @click="openLaunchpad"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  aria-hidden="true"
                >
                  <path d="M5 12h14M12 5v14" />
                </svg>
                {{ $t('addShortcuts') }}
              </button>
              <BookmarkSearch
                ref="headerRef"
                :items="resolvedItems"
                :workspaces="visibleWorkspaces"
                :active-workspace-id="activeWorkspaceId"
                :commands="commandPaletteItems"
                @library="openLaunchpad"
                @add="addBookmarkToWorkspace"
                @locate="locateBookmark"
                @locate-workspace-item="locateWorkspaceItem"
                @menu="showBookmarkContextMenu"
                @focus-tab="handleFocusLiveTab"
                @close-tab="handleCloseLiveTab"
                @select-workspace="selectWorkspace"
                @transfer="organizer.transfer"
                @run-command="handleRunCommand"
              />
              <div
                v-if="activeWorkspace?.isStaging"
                class="staging-bar glass-chrome glass-pill"
                data-testid="staging-bar"
                data-workspace-reserved
              >
                <div class="staging-bar-status">
                  <span class="staging-bar-dot" aria-hidden="true"></span>
                  <span class="staging-bar-text">
                    {{
                      activeWorkspaceUnopenCount > 0
                        ? $t('stagingBarUnopened').replace('{count}', activeWorkspaceUnopenCount)
                        : $t('stagingBarAllOpen')
                    }}
                  </span>
                </div>
                <span class="staging-bar-divider" aria-hidden="true"></span>
                <div class="staging-bar-actions">
                  <GlassButton
                    :type="activeWorkspaceUnopenCount > 0 ? 'primary' : 'default'"
                    class="staging-resume-btn"
                    :disabled="activeWorkspaceUnopenCount === 0"
                    data-testid="staging-resume-btn"
                    @click="resumeWorkspace(activeWorkspace)"
                  >
                    {{ $t('stagingBarResumeBtn') }}
                  </GlassButton>
                  <button
                    type="button"
                    class="staging-promote-btn glass-row"
                    data-testid="staging-promote-btn"
                    @click="promoteWorkspace(activeWorkspace)"
                  >
                    {{ $t('stagingBarPromoteBtn') }}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </template>
      </WorkspaceBoard>
    </div>

    <div v-if="itemMenu.visible" class="canvas-menu glass-panel" :style="itemMenuStyle" @click.stop>
      <button
        v-if="itemMenu.item?.instanceId && !itemMenu.item.locked"
        type="button"
        class="glass-row"
        @click="organize(itemMenu.item)"
      >
        {{ $t('organizeMove') }}
      </button>
      <template v-if="isWidgetItem(itemMenu.item)">
        <button type="button" class="glass-row" @click="openMenuWidgetConfig">
          {{ $t('widgetConfigure') }}
        </button>
        <button type="button" class="glass-row" @click="toggleWidgetSize">
          {{ itemMenu.item.size === 'large' ? $t('widgetResizeTo2x1') : $t('widgetResizeTo2x2') }}
        </button>
        <button type="button" class="glass-row" @click="removeMenuItemFromWorkspace">
          {{ $t('canvasRemoveFromWorkspace') }}
        </button>
      </template>
      <template v-else>
        <button v-if="itemMenuLiveTab" type="button" class="glass-row" @click="focusMenuItemLiveTab">
          {{ $t('canvasFocusOpenTab') }}
        </button>
        <button type="button" class="glass-row" @click="openMenuItem">
          {{ $t(itemMenuLiveTab ? 'canvasOpenInNewTab' : 'canvasOpen') }}
        </button>
        <button type="button" class="glass-row" @click="openMenuItemInBackground">
          {{ $t('canvasOpenInBackground') }}
        </button>
        <button
          v-if="itemMenu.item?.bookmark && canMutateBookmarks"
          type="button"
          class="glass-row"
          data-testid="canvas-edit-btn"
          @click="editMenuItemBookmark"
        >
          {{ $t('edit') }}
        </button>
        <button
          v-else-if="isTemporaryMenuItem"
          type="button"
          class="menu-item-disabled"
          :class="{ 'tooltip-left': itemMenu.flipTooltip }"
          aria-disabled="true"
          data-testid="canvas-edit-disabled-btn"
          :aria-description="$t('canvasEditUnsupportedTemporary')"
          :data-tooltip="$t('canvasEditUnsupportedTemporary')"
          @click.prevent
        >
          {{ $t('edit') }}
        </button>
        <button v-if="isTemporaryMenuItem" type="button" class="glass-row" @click="saveMenuItemToBookmarks">
          {{ $t('canvasSaveToBookmarks') }}
        </button>
        <button v-if="itemMenu.item?.instanceId" type="button" class="glass-row" @click="removeMenuItemFromWorkspace">
          {{ $t('canvasRemoveFromWorkspace') }}
        </button>
        <button v-if="itemMenu.item?.missing" type="button" class="glass-row" @click="copyMissingUrl">
          {{ $t('canvasCopyUrl') }}
        </button>
      </template>
    </div>

    <div
      v-if="workspaceMenu.visible"
      class="canvas-menu workspace-menu glass-panel"
      :style="workspaceMenuStyle"
      @click.stop
    >
      <div class="stamp-picker" role="group" :aria-label="$t('spaceStamp')">
        <button
          v-for="(stamp, i) in stamps"
          :key="stamp"
          type="button"
          :aria-pressed="stamp === stampFor(workspaceMenu.workspace)"
          :aria-label="$t('stampNames').split('|')[i]"
          :title="$t('stampNames').split('|')[i]"
          @click="changeStamp(stamp)"
        >
          <WorkspaceStamp :space="{ stamp }" />
        </button>
      </div>
      <button
        v-if="workspaceHasLinks(workspaceMenu.workspace)"
        type="button"
        class="glass-row"
        data-testid="workspace-smart-resume-btn"
        @click="resumeMenuWorkspace"
      >
        {{ $t('canvasResumeUnopenTabs') }}
      </button>
      <button
        v-if="workspaceMenu.workspace?.isStaging"
        type="button"
        class="glass-row"
        data-testid="workspace-promote-btn"
        @click="promoteMenuWorkspace"
      >
        {{ $t('canvasPromoteStagingWorkspace') }}
      </button>
      <button type="button" class="glass-row" @click="openRenameWorkspaceDialog">
        {{ $t('canvasRenameWorkspace') }}
      </button>
      <button type="button" class="glass-row" @click="openFolderImportFromMenu">
        {{ $t('importFolderAsWorkspace') }}
      </button>
      <button type="button" class="glass-row glass-row-danger" @click="deleteWorkspace">
        {{ $t('canvasDeleteWorkspace') }}
      </button>
    </div>

    <div
      v-if="canvasMenu.visible"
      class="canvas-menu canvas-context-menu glass-panel"
      role="menu"
      :style="canvasMenuStyle"
      @click.stop
    >
      <button type="button" role="menuitem" class="glass-row" @click="openLaunchpadAtCanvasMenu">
        {{ $t('canvasAddCard') }}
      </button>
      <button type="button" role="menuitem" class="glass-row" @click="organize()">{{ $t('organizeSpaces') }}</button>
      <button type="button" role="menuitem" class="glass-row" @click="openFolderImportFromMenu">
        {{ $t('importFolderAsWorkspace') }}
      </button>
    </div>

    <BookmarkLibrary
      v-model:open="launchpadVisible"
      :items="allBookmarks"
      :canvas-items="resolvedItems"
      @import-folder="handleImportFolder"
      @open-folder-import="openFolderImportDialog"
      @add="handleLibraryAddBookmark"
      @locate="locateFromLibrary"
      @closed="finishLibraryLocate"
      @open-bookmark="handleDrawerBookmarkOpen"
      @drag-end="handleLaunchpadDragEnd"
      @drop-bookmark="handleDrawerBookmarkDrop"
      @contextmenu="handleDrawerContextMenu"
    />

    <FolderImportDialog
      v-model:visible="folderImportVisible"
      :bookmarks="allBookmarks"
      @import-folder="handleImportFolder"
    />

    <WorkspaceDock v-if="!hideDock" :inert="quiet" @library="openLaunchpad" @menu="showBookmarkContextMenu" />

    <CommandDialog
      v-model:visible="confirmDialog.visible"
      :title="confirmDialog.title"
      :confirm-text="confirmDialog.confirmText"
      :cancel-text="confirmDialog.cancelText"
      :z-index="80"
      @confirm="handleConfirmDialogConfirm"
      @cancel="handleConfirmDialogCancel"
    >
      <div class="canvas-confirm-message">{{ confirmDialog.message }}</div>
    </CommandDialog>

    <CommandDialog
      v-model:visible="renameDialog.visible"
      :title="$t('canvasRenameWorkspace')"
      :confirm-text="$t('confirm')"
      :cancel-text="$t('cancel')"
      :z-index="80"
      @confirm="confirmRenameWorkspace"
      @cancel="closeRenameWorkspaceDialog"
    >
      <input
        ref="renameInputRef"
        v-model="renameDialog.name"
        class="canvas-dialog-input glass-field"
        :placeholder="$t('canvasWorkspaceName')"
        @keydown.enter.prevent="confirmRenameWorkspace"
      />
    </CommandDialog>

    <WidgetConfigDialog
      v-model:visible="widgetConfigDialog.visible"
      :item="widgetConfigDialog.item"
      @save="saveWidgetConfig"
    />
  </main>
</template>

<script setup>
import { normalizeWallpaper } from '../shared/wallpaper.js';
import AmbientControls from '../ambient/AmbientControls.vue';
import WorkspaceStamp from './WorkspaceStamp.vue';
import { stamps, stampFor, nextStamp } from './stamps.js';
import { computed, defineAsyncComponent, inject, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useWorkspaces } from './useWorkspaces.js';
import { useWorkspaceOrganizer } from './useWorkspaceOrganizer.js';
import { toast as message } from '../shared/index.js';
import CommandDialog from '../shared/CommandDialog.vue';
import GlassButton from '../shared/GlassButton.vue';
import BookmarkLibrary from '../bookmarks/BookmarkLibrary.vue';
import FolderImportDialog from './FolderImportDialog.vue';
import { buildWorkspaceFromFolder } from './importExport.js';
import WorkspaceDock from '../dock/WorkspaceDock.vue';
import BookmarkSearch from '../bookmarks/BookmarkSearch.vue';
import WorkspaceSwitcher from './WorkspaceSwitcher.vue';
import WorkspaceToolbar from './WorkspaceToolbar.vue';
import WorkspaceBoard from './WorkspaceBoard.vue';
import WorkspacePeek from './WorkspacePeek.vue';
import LiveTabsPopover from '../tabs/LiveTabsPopover.vue';
import WidgetConfigDialog from '../widgets/WidgetConfigDialog.vue';
import {
  createWidgetItem,
  getNextWidgetSize,
  getWidgetDefinition,
  isWidgetItem,
  normalizeWidgetProps,
} from '../widgets/registry.js';
import {
  createWorkspaceItemFromBookmark,
  createWorkspace,
  findNearestFreeCell,
  getUrlDomain,
  CANVAS_BOOKMARK_DRAG_MIME,
  hasBookmarkDragPayload,
  normalizeWorkspaces,
  parseBookmarkDragPayload,
  resolveWorkspaceItem,
} from './workspace.js';
import {
  buildWorkspaceFromTabs,
  getTabUrl,
  normalizeStrictTabUrl,
  selectSweepableTabs,
  selectUnopenWorkspaceItems,
} from '../tabs/liveTabs.js';
import { originPatternForUrl, requestOriginPermission } from '../shared/permissions.js';
import { isDevelopment, webdavSync } from '../sync/storage.js';
import { themeManager } from '../theme.js';
import { resolveBookmarkReference, warmFaviconCache } from '../shared/index.js';
import { translate as t } from '../locales/index.js';

const allBookmarks = inject('allBookmarks', ref([]));
const appSettings = inject('settings', ref({}));
const hideDock = computed(() => Boolean(appSettings.value?.hideDock));
const openBookmark = inject('openBookmark');
const settingDialogRef = inject('settingDialogRef');
const registerWidgetManager = inject('registerWidgetManager', null);
const liveTabs = inject('liveTabs', null);
const saveStandaloneBookmark = inject('saveStandaloneBookmark', null);
const openEditBookmark = inject('openEditBookmark', null);
const openTranslation = inject('openTranslationDialog', () => {});
const canMutateBookmarks = computed(() => Boolean(globalThis.chrome?.bookmarks?.update));

const showWallpaperButton = computed(() => appSettings.value.showWallpaperButton !== false);
const showActionBar = computed(() => appSettings.value.showActionBar !== false);
const ambient = ref(null);
const quiet = ref(false);
// A remote change must never strand a touch user in an empty immersive view.
watch(showActionBar, (actions) => {
  if (!actions) quiet.value = false;
});
const OrbitExplorer = defineAsyncComponent(() => import('../ambient/OrbitExplorer.vue'));
const exploring = ref(false);
function explore() {
  hideAllCanvasMenus();
  headerRef.value?.clear();
  exploring.value = true;
}
function exploreBackground(event) {
  if (
    orbital.value &&
    !event.defaultPrevented &&
    event.target.matches('.board-plane,.board-space,.board-viewport,.board-items,.canvas-scroll,.canvas-workspace-view')
  )
    explore();
}
const orbital = computed(() => normalizeWallpaper(appSettings.value.wallpaper).presetId === 'orbit');
function toggleQuiet() {
  quiet.value = !quiet.value;
  hideAllCanvasMenus();
  headerRef.value?.clear();
}
const canvasViewRef = ref(null);
const canvasBoardRef = ref(null);
const headerRef = ref(null);
const liveTabsOpen = ref(false);
const {
  workspaceSettings,
  workspaces,
  visibleWorkspaces,
  activeWorkspaceId,
  activeWorkspace,
  flattenedBookmarks,
  bookmarkIndex,
  resolvedItems,
  persistSettings,
  persistWorkspaces,
  updateWorkspace,
  updateActiveWorkspaceItems,
  selectWorkspace,
} = useWorkspaces(allBookmarks, inject('bookmarkIndex'));
const livePanel = ref(null);
const peekId = ref(null),
  pendingTransfer = ref(null);
const organizer = useWorkspaceOrganizer({
  workspaces,
  visibleWorkspaces,
  activeWorkspaceId,
  bookmarkIndex,
  persistWorkspaces,
  selectWorkspace,
  create: () => createNewWorkspace(),
});
function organize(item) {
  hideAllCanvasMenus();
  headerRef.value?.clear();
  livePanel.value?.show(item);
}
watch(
  resolvedItems,
  (items) => {
    const urls = (items || []).map((item) => item?.displayUrl).filter(Boolean);
    if (urls.length) void warmFaviconCache(urls);
  },
  { immediate: true }
);
const externalDraggedBookmark = ref(null);
const highlightedItemId = ref('');
const itemMenu = ref({ visible: false, item: null, x: 0, y: 0, flipTooltip: false });
const workspaceMenu = ref({ visible: false, workspace: null, x: 0, y: 0 });
const canvasMenu = ref({ visible: false, x: 0, y: 0, targetCell: null });
const launchpadTargetCell = ref(null);
const launchpadVisible = ref(false);
const folderImportVisible = ref(false);
const renameInputRef = ref(null);
const renameDialog = ref({ visible: false, workspaceId: '', name: '' });
const widgetConfigDialog = ref({ visible: false, item: null });
const confirmDialog = ref({
  visible: false,
  title: '',
  message: '',
  confirmText: t('confirm'),
  cancelText: t('cancel'),
  action: null,
});
let highlightTimer = null;
const hideAllCanvasMenus = () => {
  itemMenu.value.visible = false;
  workspaceMenu.value.visible = false;
  canvasMenu.value.visible = false;
};
const handleWindowClick = () => {
  hideAllCanvasMenus();
};
watch(activeWorkspaceId, () => {
  hideAllCanvasMenus();
  if (!organizer.canUndo) organizer.dismiss();
  launchpadTargetCell.value = null;
});
watch(launchpadVisible, (isOpen) => {
  if (!isOpen) {
    launchpadTargetCell.value = null;
  }
});

const itemMenuStyle = computed(() => ({
  left: `${itemMenu.value.x}px`,
  top: `${itemMenu.value.y}px`,
}));
const workspaceMenuStyle = computed(() => ({
  left: `${workspaceMenu.value.x}px`,
  top: `${workspaceMenu.value.y}px`,
}));
const canvasMenuStyle = computed(() => ({
  left: `${canvasMenu.value.x}px`,
  top: `${canvasMenu.value.y}px`,
}));

const showConfirmDialog = ({
  title = t('dangerous'),
  message = '',
  confirmText = t('confirm'),
  cancelText = t('cancel'),
  action = null,
}) => {
  confirmDialog.value = {
    visible: true,
    title,
    message,
    confirmText,
    cancelText,
    action,
  };
};

const handleConfirmDialogConfirm = async () => {
  const action = confirmDialog.value.action;
  confirmDialog.value.visible = false;
  confirmDialog.value.action = null;
  if (typeof action === 'function') {
    await action();
  }
};

const handleConfirmDialogCancel = () => {
  confirmDialog.value.visible = false;
  confirmDialog.value.action = null;
};

const addBookmarkToWorkspace = async (bookmark, cell = null, layout = {}) => {
  if (!bookmark?.url || !activeWorkspace.value) return false;
  const targetCell = cell || { x: 5, y: 4 };
  const constraints = { ...canvasBoardRef.value?.placementConstraints(), ...layout };
  const incomingStrict = normalizeStrictTabUrl(bookmark.url);
  let added = false;
  await updateActiveWorkspaceItems((items) => {
    if (
      items.some((item) => {
        if (resolveBookmarkReference(item, [bookmark])) return true;
        const resolvedUrl = resolveWorkspaceItem(item, bookmarkIndex.value).displayUrl;
        if (resolvedUrl === bookmark.url) return true;
        return Boolean(incomingStrict && normalizeStrictTabUrl(resolvedUrl) === incomingStrict);
      })
    ) {
      return items;
    }
    const freeCell = findNearestFreeCell({
      ...targetCell,
      size: 'wide',
      items,
      ...constraints,
    });
    const item = createWorkspaceItemFromBookmark(bookmark, freeCell);
    if (!item) return items;
    added = true;
    return [...items, item];
  });
  return added;
};

const highlightCanvasItem = (instanceId) => {
  if (!instanceId) return;
  canvasBoardRef.value?.locate(instanceId);
  highlightedItemId.value = instanceId;
  clearTimeout(highlightTimer);
  highlightTimer = setTimeout(() => {
    highlightedItemId.value = '';
  }, 700);
};

const locateBookmark = (bookmark) => {
  const item = resolvedItems.value.find(
    (entry) => resolveBookmarkReference(entry, [bookmark]) || entry.displayUrl === bookmark.url
  );
  if (!item) return;
  highlightCanvasItem(item.instanceId);
  headerRef.value?.clear();
};

const locateWorkspaceItem = async (link) => {
  if (!link) return;
  if (link.workspaceId && link.workspaceId !== activeWorkspaceId.value) {
    selectWorkspace(link.workspaceId);
    await nextTick();
  }
  const normUrl = normalizeStrictTabUrl(link.url);
  const target =
    resolvedItems.value.find((entry) => entry.instanceId === link.instanceId) ||
    resolvedItems.value.find(
      (entry) => entry.displayUrl === link.url || (normUrl && normalizeStrictTabUrl(entry.displayUrl) === normUrl)
    );
  if (!target) return;
  highlightCanvasItem(target.instanceId);
  headerRef.value?.clear();
};
let pendingLibraryLocate = null;
const locateFromLibrary = (bookmark) => {
  pendingLibraryLocate = bookmark;
  closeLaunchpad();
};
const finishLibraryLocate = () => {
  if (pendingLibraryLocate) locateBookmark(pendingLibraryLocate);
  pendingLibraryLocate = null;
};

const getRecentWorkspaceBookmarks = (limit = 3) =>
  flattenedBookmarks.value
    .filter((bookmark) => bookmark?.url)
    .sort((a, b) => Number(b.dateAdded || 0) - Number(a.dateAdded || 0))
    .slice(0, limit);

const createStarterItems = () =>
  getRecentWorkspaceBookmarks(3)
    .map((bookmark, index) => createWorkspaceItemFromBookmark(bookmark, { x: index * 2, y: 0 }))
    .filter(Boolean);

const handleWorkspaceItemOpen = (item, event) => {
  if (isWidgetItem(item)) return;
  if (item.missing) {
    const sameUrlCount = item.displayUrl
      ? flattenedBookmarks.value.filter((bookmark) => bookmark?.url === item.displayUrl).length
      : 0;
    const reason = !item.displayUrl
      ? t('canvasMissingBookmarkNoUrl')
      : sameUrlCount > 1
        ? t('canvasMissingBookmarkDuplicateUrl').replace('{count}', sameUrlCount)
        : t('canvasMissingBookmarkNotFound');
    const detail = item.displayUrl
      ? t('canvasMissingBookmarkDetail')
          .replace('{title}', item.displayTitle || item.displayUrl)
          .replace('{url}', item.displayUrl)
          .replace('{reason}', reason)
      : t('canvasMissingBookmarkTitleOnly').replace('{title}', item.displayTitle || t('canvasMissingBookmark'));
    message.warning({
      content: detail,
      duration: 5,
    });
    return;
  }
  if (!(event?.metaKey || event?.ctrlKey || event?.shiftKey)) {
    const liveTab = liveTabs?.findLiveTab?.(item.displayUrl);
    if (liveTab) {
      void handleFocusLiveTab(liveTab);
      return;
    }
  }
  openBookmark(item.displayUrl, getOpenOptionsFromEvent(event));
};

const showWorkspaceItemMenu = (item, event) => {
  workspaceMenu.value.visible = false;
  canvasMenu.value.visible = false;
  hideBookmarkContextMenu?.();
  const x = Math.max(8, Math.min(event.clientX, window.innerWidth - 220));
  const y = Math.max(8, Math.min(event.clientY, window.innerHeight - 260));
  itemMenu.value = {
    visible: true,
    item,
    x,
    y,
    flipTooltip: x + 450 > window.innerWidth,
  };
};

const isTemporaryMenuItem = computed(() =>
  Boolean(!itemMenu.value.item?.bookmark && itemMenu.value.item?.displayUrl && !itemMenu.value.item?.missing)
);

const sharedBookmarkMenu = inject('showContextMenu');
const hideBookmarkContextMenu = inject('hideContextMenu', null);
const showBookmarkContextMenu = (bookmark, event) => {
  if (bookmark?.url) {
    hideAllCanvasMenus();
    sharedBookmarkMenu?.(event, bookmark);
  }
};

const handleCanvasContextMenu = (event) => {
  if (quiet.value || isEditableElement(event.target)) {
    hideAllCanvasMenus();
    return;
  }
  event.preventDefault();
  if (
    event.target?.closest?.(
      '.canvas-item, .canvas-menu, .dock-wrap, .bookmark-drawer-layer, .canvas-search-zone, .canvas-actions, .workspace-switcher-shell, .command-dialog-overlay, .live-tabs-panel'
    )
  ) {
    return;
  }
  itemMenu.value.visible = false;
  workspaceMenu.value.visible = false;
  hideBookmarkContextMenu?.();
  const placement = canvasBoardRef.value?.getPlacementTargetFromPoint?.(event.clientX, event.clientY);
  canvasMenu.value = {
    visible: true,
    x: Math.max(8, Math.min(event.clientX, window.innerWidth - 220)),
    y: Math.max(8, Math.min(event.clientY, window.innerHeight - 120)),
    targetCell: placement?.cell || { x: 0, y: 0 },
  };
};

const changeStamp = async (stamp) => {
  const { id } = workspaceMenu.value.workspace;
  workspaceMenu.value.visible = false;
  try {
    await updateWorkspace(id, (space) => ({ ...space, stamp }));
  } catch {
    message.error(t('organizeError'));
  }
};
const showWorkspaceMenu = (workspace, event) => {
  itemMenu.value.visible = false;
  canvasMenu.value.visible = false;
  hideBookmarkContextMenu?.();
  workspaceMenu.value = {
    visible: true,
    workspace,
    x: Math.max(6, Math.min(event.clientX, window.innerWidth - 254)),
    y: Math.max(6, Math.min(event.clientY, window.innerHeight - 252)),
  };
};

const itemMenuLiveTab = computed(() => {
  const item = itemMenu.value.item;
  if (!item || isWidgetItem(item) || item.missing || !item.displayUrl) return null;
  return liveTabs?.findLiveTab?.(item.displayUrl) || null;
});

const focusMenuItemLiveTab = () => {
  const liveTab = itemMenuLiveTab.value;
  itemMenu.value.visible = false;
  if (liveTab) void handleFocusLiveTab(liveTab);
};

const saveMenuItemToBookmarks = async () => {
  const current = itemMenu.value.item;
  itemMenu.value.visible = false;
  if (!current?.displayUrl) return;
  await saveStandaloneBookmark?.({
    title: current.displayTitle || getUrlDomain(current.displayUrl),
    url: current.displayUrl,
  });
};

const editMenuItemBookmark = () => {
  const bookmark = itemMenu.value.item?.bookmark;
  itemMenu.value.visible = false;
  if (bookmark) openEditBookmark?.(bookmark);
};

const workspaceHasLinks = (workspace) =>
  Boolean(
    workspace?.items?.some(
      (item) =>
        item &&
        !isWidgetItem(item) &&
        Boolean(normalizeStrictTabUrl(resolveWorkspaceItem(item, bookmarkIndex.value).displayUrl || item.cachedUrl))
    )
  );

const activeWorkspaceUnopenCount = computed(() => {
  if (!activeWorkspace.value?.isStaging) return 0;
  return selectUnopenWorkspaceItems(resolvedItems.value, liveTabs?.tabs?.value || [], {
    currentTabId: liveTabs?.currentTabId?.value,
  }).unopenItems.length;
});

const resumeWorkspace = async (workspace) => {
  if (!workspace) return;
  const resolved = (workspace.items || []).map((item) => resolveWorkspaceItem(item, bookmarkIndex.value));
  const { unopenItems, alreadyOpenCount } = selectUnopenWorkspaceItems(resolved, liveTabs?.tabs?.value || [], {
    currentTabId: liveTabs?.currentTabId?.value,
  });
  if (!unopenItems.length) {
    message.info(t('canvasResumeAllOpen'));
    return;
  }
  const opened = await liveTabs?.openTabsInBackground?.(
    unopenItems.map((entry) => ({ url: entry.url, title: entry.displayTitle || entry.cachedTitle || entry.url }))
  );
  message.success(
    t(alreadyOpenCount ? 'canvasResumeOpenedWithSkipped' : 'canvasResumeOpened')
      .replace('{opened}', opened || unopenItems.length)
      .replace('{skipped}', alreadyOpenCount)
  );
};

const promoteWorkspace = async (workspace) => {
  if (!workspace) return;
  await updateWorkspace(workspace.id, (current) => {
    const { isStaging: _isStaging, sweptAt: _sweptAt, ...rest } = current;
    return rest;
  });
  message.success(t('canvasPromoteDone').replace('{name}', workspace.name));
};

const resumeMenuWorkspace = async () => {
  const workspace = workspaceMenu.value.workspace;
  workspaceMenu.value.visible = false;
  await resumeWorkspace(workspace);
};

const promoteMenuWorkspace = async () => {
  const workspace = workspaceMenu.value.workspace;
  workspaceMenu.value.visible = false;
  await promoteWorkspace(workspace);
};

const openRenameWorkspaceDialog = () => {
  const workspace = workspaceMenu.value.workspace;
  if (!workspace) return;
  renameDialog.value = {
    visible: true,
    workspaceId: workspace.id,
    name: workspace.name || '',
  };
  workspaceMenu.value.visible = false;
  nextTick(() => renameInputRef.value?.focus?.());
};

const closeRenameWorkspaceDialog = () => {
  renameDialog.value.visible = false;
};

const confirmRenameWorkspace = async () => {
  const workspaceId = renameDialog.value.workspaceId;
  const name = String(renameDialog.value.name || '').trim();
  if (!workspaceId || !name) return;
  await updateWorkspace(workspaceId, (workspace) => ({
    ...workspace,
    name,
  }));
  closeRenameWorkspaceDialog();
};

const openMenuItem = () => {
  if (itemMenu.value.item?.displayUrl) {
    openBookmark(itemMenu.value.item.displayUrl, { newTab: Boolean(itemMenuLiveTab.value) });
  }
  itemMenu.value.visible = false;
};

const openMenuItemInBackground = () => {
  if (itemMenu.value.item?.displayUrl) {
    openBookmark(itemMenu.value.item.displayUrl, { background: true });
  }
  itemMenu.value.visible = false;
};

const toggleWidgetSize = () => {
  const current = itemMenu.value.item;
  if (!current?.instanceId) return;
  updateActiveWorkspaceItems((items) =>
    items.map((item) => {
      if (item.instanceId !== current.instanceId) return item;
      if (!isWidgetItem(item)) return item;
      const nextSize = getNextWidgetSize(item.size, item.widgetType);
      const freeCell = findNearestFreeCell({
        x: item.x,
        y: item.y,
        size: nextSize,
        items,
        ignoreInstanceId: item.instanceId,
        ...canvasBoardRef.value?.placementConstraints(),
      });
      return {
        ...item,
        ...freeCell,
        size: nextSize,
      };
    })
  );
  itemMenu.value.visible = false;
};

const openWidgetConfig = (item) => {
  if (!isWidgetItem(item)) return;
  widgetConfigDialog.value = {
    visible: true,
    item,
  };
};

const openMenuWidgetConfig = () => {
  const current = itemMenu.value.item;
  itemMenu.value.visible = false;
  openWidgetConfig(current);
};

const saveWidgetConfig = async (instanceId, nextProps) => {
  if (!instanceId) return;
  await updateActiveWorkspaceItems((items) =>
    items.map((item) => {
      if (item.instanceId !== instanceId || !isWidgetItem(item)) return item;
      return {
        ...item,
        props: normalizeWidgetProps(item.widgetType, nextProps),
      };
    })
  );
};

const addWidgetToWorkspace = async (widgetType) => {
  const definition = getWidgetDefinition(widgetType);
  if (!definition || !activeWorkspace.value) return null;
  const constraints = { ...canvasBoardRef.value?.placementConstraints() };
  let created = null;
  await updateActiveWorkspaceItems((items) => {
    const freeCell = findNearestFreeCell({
      x: 5,
      y: 4,
      size: definition.defaultSize,
      items,
      ...constraints,
    });
    created = createWidgetItem(widgetType, {
      ...freeCell,
      size: definition.defaultSize,
    });
    return created ? [...items, created] : items;
  });
  return created;
};

const removeWidgetById = async (instanceId) => {
  if (!instanceId) return;
  await updateActiveWorkspaceItems((items) => items.filter((item) => item.instanceId !== instanceId));
};

const removeMenuItemFromWorkspace = () => {
  const current = itemMenu.value.item;
  if (!current?.instanceId) return;
  updateActiveWorkspaceItems((items) => items.filter((item) => item.instanceId !== current.instanceId));
  itemMenu.value.visible = false;
};

const copyMissingUrl = async () => {
  if (itemMenu.value.item?.displayUrl && navigator.clipboard) {
    await navigator.clipboard.writeText(itemMenu.value.item.displayUrl);
  }
  itemMenu.value.visible = false;
};

const handleLaunchpadDragEnd = () => {
  requestAnimationFrame(() => {
    externalDraggedBookmark.value = null;
  });
};

const resolveDraggedBookmark = (event) => {
  if (externalDraggedBookmark.value?.url) return externalDraggedBookmark.value;
  const payload = parseBookmarkDragPayload(event?.dataTransfer?.getData(CANVAS_BOOKMARK_DRAG_MIME) || '');
  if (!payload) return null;
  return (
    flattenedBookmarks.value.find((bookmark) => payload.id && String(bookmark.id) === String(payload.id)) ||
    flattenedBookmarks.value.find((bookmark) => payload.url && bookmark.url === payload.url) ||
    (payload.url ? { id: payload.id || payload.url, title: payload.title || payload.url, url: payload.url } : null)
  );
};

const handleBoardDrop = async (cell, layout = {}, event = null) => {
  const bookmark = resolveDraggedBookmark(event);
  if (bookmark?.url) {
    await addBookmarkToWorkspace(bookmark, cell, layout);
  }
  externalDraggedBookmark.value = null;
};

const handleDrawerBookmarkDrop = async (bookmark, point) => {
  const target = canvasBoardRef.value?.getDropTargetFromPoint?.(point.clientX, point.clientY);
  if (!bookmark?.url || !target) return;
  await addBookmarkToWorkspace(bookmark, target.cell, target.layout);
};

const isExternalBookmarkDrag = (event) => hasBookmarkDragPayload(event.dataTransfer);

const handleWorkspaceDragOver = (event) => {
  if (!externalDraggedBookmark.value && !isExternalBookmarkDrag(event)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'copy';
};

const handleWorkspaceDrop = async (event) => {
  if (!externalDraggedBookmark.value && !isExternalBookmarkDrag(event)) return;
  event.preventDefault();
  const target = canvasBoardRef.value?.getDropTargetFromPoint?.(event.clientX, event.clientY);
  const bookmark = resolveDraggedBookmark(event);
  if (!target || !bookmark?.url) return;
  await addBookmarkToWorkspace(bookmark, target.cell, target.layout);
  externalDraggedBookmark.value = null;
};

async function reorderSpaces(sourceId, targetId) {
  const ordered = visibleWorkspaces.value.slice();
  const from = ordered.findIndex((s) => s.id === sourceId);
  const to = ordered.findIndex((s) => s.id === targetId);
  if (from < 0 || to < 0 || from === to) return;
  const [space] = ordered.splice(from, 1);
  ordered.splice(to, 0, space);
  const positions = new Map(ordered.map((s, i) => [s.id, i]));
  const now = Date.now();
  try {
    await persistWorkspaces(
      workspaces.value.map((s) => {
        const order = positions.get(s.id);
        if (order === undefined || s.order === order) return s;
        return { ...s, order, updatedAt: Math.max(now, s.updatedAt + 1) };
      })
    );
  } catch {
    message.error(t('organizeError'));
  }
}
const createNewWorkspace = async () => {
  const nextOrder = visibleWorkspaces.value.length;
  const workspace = createWorkspace({
    name: `Workspace ${nextOrder + 1}`,
    order: nextOrder,
    stamp: nextStamp(visibleWorkspaces.value),
    isDefault: false,
    items: createStarterItems(),
  });
  const nextWorkspaces = normalizeWorkspaces([...workspaces.value, workspace]);
  await persistWorkspaces(nextWorkspaces);
  await persistSettings({ activeWorkspaceId: workspace.id });
};

const deleteWorkspace = async () => {
  const targetWorkspace = workspaceMenu.value.workspace || activeWorkspace.value;
  if (visibleWorkspaces.value.length <= 1 || !targetWorkspace) return;
  const workspaceName = targetWorkspace.name;
  showConfirmDialog({
    title: t('canvasDeleteWorkspace'),
    message: t('canvasDeleteWorkspaceConfirm').replace('{name}', workspaceName),
    confirmText: t('delete'),
    action: async () => {
      const nextWorkspaces = normalizeWorkspaces(
        workspaces.value.map((workspace) =>
          workspace.id === targetWorkspace.id
            ? { ...workspace, deletedAt: Date.now(), updatedAt: Date.now() }
            : workspace
        )
      );
      await persistWorkspaces(nextWorkspaces);
      await persistSettings({ activeWorkspaceId: nextWorkspaces.find((workspace) => !workspace.deletedAt)?.id || '' });
    },
  });
  workspaceMenu.value.visible = false;
};

const moveWorkspace = async (direction) => {
  const list = visibleWorkspaces.value;
  const index = list.findIndex((workspace) => workspace.id === activeWorkspaceId.value);
  if (index < 0) return;
  const next = list[(index + direction + list.length) % list.length];
  if (next) await selectWorkspace(next.id);
};

const isEditableElement = (target) => {
  if (!(target instanceof HTMLElement)) return false;
  const tagName = target.tagName?.toLowerCase();
  return (
    ['input', 'textarea', 'select'].includes(tagName) ||
    target.isContentEditable ||
    !!target.closest('[contenteditable="true"]')
  );
};

const handleKeyDown = async (event) => {
  if (liveTabsOpen.value || event.isComposing || event.keyCode === 229) return;
  if (quiet.value && !document.querySelector('.command-dialog-overlay')) {
    if (event.key === 'Escape') ambient.value?.dismiss();
    if (event.key === '/' && !isEditableElement(event.target)) {
      event.preventDefault();
      toggleQuiet();
      await nextTick();
      headerRef.value?.focus();
    }
    return;
  }
  if (
    widgetConfigDialog.value.visible ||
    folderImportVisible.value ||
    renameDialog.value.visible ||
    confirmDialog.value.visible
  ) {
    return;
  }
  if (document.querySelector('.command-dialog-overlay') || event.defaultPrevented) return;
  if (
    !launchpadVisible.value &&
    (!isEditableElement(event.target) || (event.target.matches?.('.search-input') && !event.target.value)) &&
    event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    /^Digit[1-9]$/.test(event.code)
  ) {
    const space = visibleWorkspaces.value[Number(event.code.slice(-1)) - 1];
    if (space) {
      event.preventDefault();
      await selectWorkspace(space.id);
    }
    return;
  }
  if ((event.metaKey || event.ctrlKey) && event.key === 'ArrowLeft') {
    if (!isEditableElement(event.target)) {
      event.preventDefault();
      await moveWorkspace(-1);
    }
    return;
  }

  if ((event.metaKey || event.ctrlKey) && event.key === 'ArrowRight') {
    if (!isEditableElement(event.target)) {
      event.preventDefault();
      await moveWorkspace(1);
    }
    return;
  }

  if (isEditableElement(event.target) && event.key !== 'Escape') return;

  if (
    !launchpadVisible.value &&
    organizer.canUndo &&
    (event.metaKey || event.ctrlKey) &&
    !event.shiftKey &&
    event.key.toLowerCase() === 'z'
  ) {
    event.preventDefault();
    await organizer.undo();
    return;
  }
  if (event.key === 'Escape') {
    if (itemMenu.value.visible) {
      itemMenu.value.visible = false;
    } else if (workspaceMenu.value.visible) {
      workspaceMenu.value.visible = false;
    } else if (canvasMenu.value.visible) {
      canvasMenu.value.visible = false;
    } else if (launchpadVisible.value) {
      closeLaunchpad();
    } else {
      headerRef.value?.clear();
    }
  } else if (event.key === '?') {
    openSettings();
  }
};

const openSyncSettings = () => {
  settingDialogRef?.value?.openSettingDialog?.('sync');
};

const openSettings = () => settingDialogRef.value?.openSettingDialog?.();
const openLaunchpad = () => {
  launchpadTargetCell.value = null;
  launchpadVisible.value = true;
};
const openLaunchpadAtCanvasMenu = () => {
  const cell = canvasMenu.value.targetCell ? { ...canvasMenu.value.targetCell } : { x: 0, y: 0 };
  canvasMenu.value.visible = false;
  launchpadTargetCell.value = cell;
  launchpadVisible.value = true;
};
const openFolderImportDialog = () => {
  hideAllCanvasMenus();
  folderImportVisible.value = true;
};
const openFolderImportFromMenu = () => {
  hideAllCanvasMenus();
  folderImportVisible.value = true;
};
const handleImportFolder = async (folder) => {
  const result = buildWorkspaceFromFolder({
    folder,
    existingWorkspaces: workspaces.value,
    existingSettings: workspaceSettings.value,
    ...canvasBoardRef.value?.placementConstraints?.(),
  });
  if (!result.importedCount || !result.workspace) {
    message.warning(t('importFolderEmpty'));
    return;
  }
  await persistWorkspaces(result.workspaces);
  await persistSettings(result.workspaceSettings);
  folderImportVisible.value = false;
  closeLaunchpad();
  message.success(
    t(result.truncatedCount ? 'importFolderTruncated' : 'importFolderSuccess')
      .replace('{count}', result.importedCount)
      .replace('{truncated}', result.truncatedCount)
  );
};
const handleLibraryAddBookmark = async (bookmark) => {
  const targetCell = launchpadTargetCell.value ? { ...launchpadTargetCell.value } : null;
  await addBookmarkToWorkspace(bookmark, targetCell);
  if (targetCell) {
    locateFromLibrary(bookmark);
  }
};
const closeLaunchpad = () => {
  launchpadVisible.value = false;
};
const handleDrawerBookmarkOpen = (item, event) => {
  if (item?.url) {
    openBookmark(item.url, getOpenOptionsFromEvent(event));
    closeLaunchpad();
  }
};
const handleDrawerContextMenu = (item, event) => {
  showBookmarkContextMenu(item, event);
};
const handleFocusLiveTab = async (tab) => {
  if (!tab) return;
  const result = await liveTabs?.focusTab?.(tab);
  if (result?.demo) {
    const url = getTabUrl(tab);
    message.info(t('liveTabsDemoSwitched').replace('{title}', tab.title || getUrlDomain(url)));
  }
};

const handleCloseLiveTab = async (tabId) => {
  await liveTabs?.closeTab?.(tabId);
};

const handlePinLiveTab = async (tab) => {
  const url = getTabUrl(tab);
  if (!url) return;
  const added = await addBookmarkToWorkspace({
    id: '',
    title: tab.title || getUrlDomain(url),
    url,
  });
  if (added) {
    message.success(t('liveTabsPinnedToast').replace('{title}', tab.title || getUrlDomain(url)));
  }
};

let sweeping = false;
const handleSweepTabs = async (options) => {
  if (sweeping) return;
  sweeping = true;
  try {
    await sweepTabs(options);
  } catch {
    message.error(t('organizeError'));
  } finally {
    sweeping = false;
  }
};

const sweepTabs = async ({ closeTabs = true } = {}) => {
  const selection = selectSweepableTabs(liveTabs?.tabs?.value || [], {
    currentTabId: liveTabs?.currentTabId?.value,
    currentWindowId: liveTabs?.currentWindowId?.value,
  });
  if (!selection.uniqueTabs.length) {
    message.warning(t('liveTabsSweepEmpty'));
    return;
  }

  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  const nameOverride = `${t('liveTabsSweptPrefix')} ${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}`;

  const result = buildWorkspaceFromTabs({
    selection,
    existingWorkspaces: workspaces.value,
    existingSettings: workspaceSettings.value,
    nameOverride,
    ...canvasBoardRef.value?.placementConstraints?.(),
    now: now.getTime(),
  });

  if (!result.sweptCount || !result.workspace) {
    message.warning(t('liveTabsSweepEmpty'));
    return;
  }

  await persistWorkspaces(result.workspaces);
  await persistSettings(result.workspaceSettings);

  let closedCount = 0;
  const saved = workspaces.value.find((w) => w.id === result.workspace.id && !w.deletedAt);
  if (!saved) {
    message.warning(t('organizeError'));
    return;
  }
  if (closeTabs) {
    closedCount = await liveTabs.closeSavedTabs(selection, saved.items);
  }

  if (result.truncatedCount > 0) {
    message.success(
      t('liveTabsSweepTruncated').replace('{count}', result.sweptCount).replace('{truncated}', result.truncatedCount)
    );
  } else if (closedCount > 0) {
    message.success(
      t('liveTabsSweepClosedSuccess').replace('{count}', result.sweptCount).replace('{closed}', closedCount)
    );
  } else {
    message.success(t('liveTabsSweepSuccess').replace('{count}', result.sweptCount));
  }
};

const commandPaletteItems = computed(() => {
  const dupCount = liveTabs?.duplicateInfo?.value?.closableTabIds?.length || 0;
  return [
    {
      id: 'sweep',
      label: t('cmdSweepLabel'),
      hint: t('cmdSweepHint'),
      aliases: ['sweep', 'staging', '清桌', '收纳', '暂存', 'qz', 'sn', 'タブ整理'],
    },
    {
      id: 'dedupe',
      label: t('cmdDedupeLabel'),
      hint: dupCount ? t('cmdDedupeHintCount').replace('{count}', dupCount) : t('cmdDedupeHintEmpty'),
      aliases: ['dedupe', 'duplicate', '去重', '重复', 'qc', 'cf', '重複'],
    },
    {
      id: 'resume',
      label: t('cmdResumeLabel'),
      hint: t('cmdResumeHint'),
      aliases: ['resume', 'restore', 'open', '恢复', '补开', 'hf', 'bk', '再開'],
    },
    {
      id: 'sync',
      label: t('cmdSyncLabel'),
      hint: t('cmdSyncHint'),
      aliases: ['sync', 'webdav', '同步', 'tb', '同期'],
    },
    {
      id: 'theme',
      label: t('cmdThemeLabel'),
      hint: t('cmdThemeHint'),
      aliases: ['theme', 'dark', 'light', '主题', '深色', '浅色', 'zt', 'テーマ'],
    },
    {
      id: 'translate',
      label: t('cmdTranslateLabel'),
      hint: t('cmdTranslateHint'),
      aliases: ['translate', '翻译', 'fy', '翻訳'],
    },
    {
      id: 'library',
      label: t('cmdLibraryLabel'),
      hint: t('cmdLibraryHint'),
      aliases: ['bookmarks', 'library', '书签', 'sq', 'ブックマーク'],
    },
    {
      id: 'import-folder',
      label: t('cmdImportFolderLabel'),
      hint: t('cmdImportFolderHint'),
      aliases: ['folder', 'import', '书签夹', '导入', 'dr', 'フォルダ'],
    },
    {
      id: 'organize',
      label: t('organizeSpaces'),
      hint: t('organizeHint'),
      aliases: ['organize', 'move', 'overview', '整理', '移动', '总览', '移動'],
    },
    {
      id: 'orbit',
      label: t('exploreEarth'),
      hint: t('orbitHint'),
      aliases: ['orbit', 'globe', 'earth', 'world clock', '地球', '世界时间', '地球儀'],
    },
    {
      id: 'settings',
      label: t('cmdSettingsLabel'),
      hint: t('cmdSettingsHint'),
      aliases: ['settings', 'preferences', '设置', 'sz', '設定'],
    },
  ];
});

const handleRunCommand = async (commandId) => {
  if (commandId === 'sweep') {
    await handleSweepTabs({ closeTabs: true });
    return;
  }
  if (commandId === 'dedupe') {
    const closed = await liveTabs?.closeDuplicateTabs?.();
    if (closed > 0) message.success(t('liveTabsDedupeDone').replace('{count}', closed));
    else message.info(t('cmdDedupeHintEmpty'));
    return;
  }
  if (commandId === 'resume') {
    await resumeWorkspace(activeWorkspace.value);
    return;
  }
  if (commandId === 'sync') {
    const status = await webdavSync.getStatus();
    const host = status?.config?.host || '';
    if (!originPatternForUrl(host)) {
      openSyncSettings();
      return;
    }
    const granted = await requestOriginPermission(host);
    if (!granted) {
      openSyncSettings();
      return;
    }
    try {
      await webdavSync.synchronize();
      message.success(t('syncComplete'));
    } catch {
      openSyncSettings();
    }
    return;
  }
  if (commandId === 'theme') {
    await themeManager.toggle();
    const modeKey = themeManager.getEffectiveTheme() === 'dark' ? 'themeDark' : 'themeLight';
    message.info(`${t('theme')}: ${t(modeKey)}`);
    return;
  }
  if (commandId === 'translate') {
    openTranslation();
    return;
  }
  if (commandId === 'library') {
    openLaunchpad();
    return;
  }
  if (commandId === 'import-folder') {
    openFolderImportDialog();
    return;
  }
  if (commandId === 'organize') organize();
  if (commandId === 'orbit') explore();
  if (commandId === 'settings') {
    openSettings();
  }
};

const getOpenOptionsFromEvent = (event) => ({ background: !!(event?.metaKey || event?.ctrlKey) });

const openOverviewLink = () => {
  if (location.hash === '#organize') organize();
};

onMounted(async () => {
  if (isDevelopment) {
    openOverviewLink();
    window.addEventListener('hashchange', openOverviewLink);
  }
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('click', handleWindowClick);
  registerWidgetManager?.({
    activeWorkspaceName: computed(() => activeWorkspace.value?.name || ''),
    activeWidgets: computed(() => resolvedItems.value.filter(isWidgetItem)),
    addWidget: addWidgetToWorkspace,
    configureWidget: openWidgetConfig,
    removeWidget: removeWidgetById,
  });
});

onUnmounted(() => {
  window.removeEventListener('hashchange', openOverviewLink);
  registerWidgetManager?.(null);
  window.removeEventListener('keydown', handleKeyDown);
  window.removeEventListener('click', handleWindowClick);
  clearTimeout(highlightTimer);
});
</script>

<style scoped lang="less" src="./workspace.less"></style>
