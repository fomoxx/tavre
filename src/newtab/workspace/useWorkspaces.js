import { computed, ref, shallowRef, inject, onMounted, onUnmounted } from 'vue';
import { storage } from '../sync/storage.js';
import { createBookmarkIndex, flattenBookmarkTree } from '../bookmarks/bookmarks.js';
import {
  normalizeWorkspaceSettings,
  normalizeWorkspaces,
  resolveActiveWorkspaceId,
  resolveWorkspaceItem,
  shouldApplyWorkspaceSettings,
} from './workspace.js';

export function useWorkspaces(
  allBookmarks,
  bookmarkIndex = computed(() => createBookmarkIndex(flattenBookmarkTree(allBookmarks.value)))
) {
  const initial = inject('initialDesk');
  const workspaceSettings = ref(normalizeWorkspaceSettings(initial.workspaceSettings));
  // All writes replace the snapshot. Avoid proxying every item in every desk.
  const workspaces = shallowRef(initial.workspaces);
  let unsubscribeStorage;
  let interacting = false,
    pendingRefresh = false;
  const beginInteraction = (event) => {
    interacting = !!event.target.closest?.('.canvas-item');
  };
  const refreshWorkspaces = async () => {
    workspaces.value = normalizeWorkspaces(await storage.get('workspaces'));
  };
  const endInteraction = () => {
    interacting = false;
    if (pendingRefresh) {
      pendingRefresh = false;
      void refreshWorkspaces();
    }
  };
  const visibleWorkspaces = computed(() => workspaces.value.filter((workspace) => !workspace.deletedAt));
  const activeWorkspaceId = computed(() => resolveActiveWorkspaceId(workspaceSettings.value, visibleWorkspaces.value));
  const activeWorkspace = computed(
    () => visibleWorkspaces.value.find((workspace) => workspace.id === activeWorkspaceId.value) || null
  );
  const activeItems = computed(() => activeWorkspace.value?.items || []);
  const flattenedBookmarks = computed(() => bookmarkIndex.value.bookmarks);
  const resolvedItems = computed(() =>
    activeItems.value.map((item) => resolveWorkspaceItem(item, bookmarkIndex.value))
  );
  // Bookmark IDs belong to this browser. Resolve them for display without saving
  // them as workspace edits: advancing updatedAt here would block remote layouts.

  const persistSettings = async (patch = {}) => {
    const nextSettings = normalizeWorkspaceSettings({
      ...workspaceSettings.value,
      ...patch,
      updatedAt: Date.now(),
    });
    workspaceSettings.value = nextSettings;
    await storage.set('workspaceSettings', nextSettings);
  };

  const persistWorkspaces = async (nextWorkspaces) => {
    const base = workspaces.value;
    const normalizedWorkspaces = normalizeWorkspaces(nextWorkspaces);
    workspaces.value = normalizedWorkspaces;
    const optimistic = workspaces.value;
    try {
      const saved = await storage.set('workspaces', normalizedWorkspaces, { base });
      if (saved && workspaces.value === optimistic) workspaces.value = saved;
    } catch (error) {
      if (workspaces.value === optimistic) workspaces.value = base;
      throw error;
    }
  };

  const updateWorkspace = async (workspaceId, updater) => {
    const nextWorkspaces = workspaces.value.map((workspace) => {
      if (workspace.id !== workspaceId) return workspace;
      return {
        ...updater({ ...workspace, items: [...(workspace.items || [])] }),
        isPlaceholder: false,
        updatedAt: Date.now(),
      };
    });
    await persistWorkspaces(nextWorkspaces);
  };

  const updateActiveWorkspaceItems = async (updater) => {
    if (!activeWorkspaceId.value) return;
    await updateWorkspace(activeWorkspaceId.value, (workspace) => ({
      ...workspace,
      items: updater(workspace.items || []),
    }));
  };

  const selectWorkspace = async (workspaceId) => {
    if (workspaceId === activeWorkspaceId.value) {
      return;
    }
    await persistSettings({ activeWorkspaceId: workspaceId });
  };

  onMounted(() => {
    if (activeWorkspaceId.value && workspaceSettings.value.activeWorkspaceId !== activeWorkspaceId.value)
      void persistSettings({ activeWorkspaceId: activeWorkspaceId.value });

    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', beginInteraction, true);
      window.addEventListener('pointerup', endInteraction);
      window.addEventListener('pointercancel', endInteraction);
    }
    unsubscribeStorage = storage.subscribe(async ({ keys }) => {
      if (keys.includes('workspaceSettings')) {
        const nextCanvasSettings = normalizeWorkspaceSettings(await storage.get('workspaceSettings'));
        if (
          shouldApplyWorkspaceSettings(nextCanvasSettings, workspaceSettings.value) &&
          (nextCanvasSettings.activeWorkspaceId !== workspaceSettings.value.activeWorkspaceId ||
            nextCanvasSettings.gridDensity !== workspaceSettings.value.gridDensity)
        ) {
          workspaceSettings.value = nextCanvasSettings;
        }
      }
      if (keys.includes('workspaces')) {
        if (interacting) pendingRefresh = true;
        else await refreshWorkspaces();
      }
    });
  });
  onUnmounted(() => {
    unsubscribeStorage?.();
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', beginInteraction, true);
      window.removeEventListener('pointerup', endInteraction);
      window.removeEventListener('pointercancel', endInteraction);
    }
  });
  return {
    workspaceSettings,
    workspaces,
    visibleWorkspaces,
    activeWorkspaceId,
    activeWorkspace,
    activeItems,
    flattenedBookmarks,
    bookmarkIndex,
    resolvedItems,
    persistSettings,
    persistWorkspaces,
    updateWorkspace,
    updateActiveWorkspaceItems,
    selectWorkspace,
  };
}
