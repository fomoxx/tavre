<template>
  <div>
    <div v-if="visible" class="context-menu glass-panel" :style="{ left: position.x + 'px', top: position.y + 'px' }">
      <div v-if="canMutateBookmarks" class="menu-item glass-row" @click="handleEdit">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
        </svg>
        <span class="menu-text">{{ $t('edit') }}</span>
      </div>
      <div v-if="isBookmark" class="menu-item glass-row" :class="{ disabled: pinDisabled }" @click="handleTogglePin">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M12 17v5" />
          <path d="M5 3h14l-3 8H8L5 3z" />
          <path d="M7 11l5 6 5-6" />
        </svg>
        <span class="menu-text">{{ isPinned ? $t('unpinBookmark') : $t('pinBookmark') }}</span>
      </div>
      <div
        v-if="isBookmark && canMutateBookmarks"
        class="menu-item glass-row glass-row-danger delete"
        @click="handleDelete"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <polyline points="3 6 5 6 21 6" />
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        </svg>
        <span class="menu-text">{{ $t('delete') }}</span>
      </div>
    </div>

    <!-- 删除确认对话框 -->
    <CommandDialog
      v-model:visible="showDeleteConfirm"
      :title="$t('dangerous')"
      :confirm-text="$t('confirm')"
      :cancel-text="$t('cancel')"
      @confirm="onDeleteConfirm"
      @cancel="onDeleteCancel"
    >
      <div class="delete-confirm-content">
        <div class="warning-icon">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
        </div>
        <div class="message">{{ $t('confirmDelete') }}</div>
      </div>
    </CommandDialog>
  </div>
</template>

<script setup>
import { ref, computed, onUnmounted } from 'vue';
import { createBookmarkSnapshot, MAX_PINNED_BOOKMARKS, resolveBookmarkReference, storage } from '../shared/index.js';
import CommandDialog from '../shared/CommandDialog.vue';

const visible = ref(false);
const position = ref({ x: 0, y: 0 });
const selectedBookmark = ref(null);
const pinnedBookmarks = ref([]);
let refreshTimer = null;

const props = defineProps({
  updateBookmarkTree: {
    type: Function,
    required: true,
  },
  onEdit: {
    type: Function,
    default: null,
  },
});

const emit = defineEmits(['pinStatusChanged']);

const canMutateBookmarks = computed(() =>
  Boolean(globalThis.chrome?.bookmarks?.update && globalThis.chrome?.bookmarks?.remove)
);

const isPinned = computed(() => {
  if (!selectedBookmark.value) return false;
  if (!Array.isArray(pinnedBookmarks.value)) {
    return false;
  }
  return pinnedBookmarks.value.some(
    (bookmark) => resolveBookmarkReference(bookmark, [selectedBookmark.value])?.id === selectedBookmark.value.id
  );
});
const pinDisabled = computed(() => !isPinned.value && pinnedBookmarks.value.length >= MAX_PINNED_BOOKMARKS);

const isBookmark = computed(() => Boolean(selectedBookmark.value?.url));

const loadPinnedBookmarks = async () => {
  try {
    const result = await storage.get('pinnedBookmarks');
    pinnedBookmarks.value = Array.isArray(result) ? result : [];
  } catch {
    pinnedBookmarks.value = [];
  }
};

const show = async (event, bookmark) => {
  event.preventDefault();
  if (!bookmark?.url && !canMutateBookmarks.value) return;
  await loadPinnedBookmarks();
  const maxX = typeof window !== 'undefined' ? window.innerWidth - 200 : event.clientX;
  const maxY = typeof window !== 'undefined' ? window.innerHeight - 160 : event.clientY;
  position.value = {
    x: Math.max(8, Math.min(event.clientX, maxX)),
    y: Math.max(8, Math.min(event.clientY, maxY)),
  };
  selectedBookmark.value = bookmark;
  visible.value = true;
};

const hide = () => {
  visible.value = false;
};

const handleEdit = () => {
  if (props.onEdit) {
    props.onEdit(selectedBookmark.value);
  }
  hide();
};

const handleTogglePin = async () => {
  if (pinDisabled.value) {
    return;
  }

  hide();
  await loadPinnedBookmarks();

  if (!Array.isArray(pinnedBookmarks.value)) {
    pinnedBookmarks.value = [];
  }

  if (isPinned.value) {
    pinnedBookmarks.value = pinnedBookmarks.value.filter(
      (bookmark) => resolveBookmarkReference(bookmark, [selectedBookmark.value])?.id !== selectedBookmark.value.id
    );
  } else {
    pinnedBookmarks.value = [...pinnedBookmarks.value, createBookmarkSnapshot(selectedBookmark.value)];
  }

  try {
    await storage.set('pinnedBookmarks', [...pinnedBookmarks.value]);
    emit('pinStatusChanged', [...pinnedBookmarks.value]);

    if (refreshTimer) {
      clearTimeout(refreshTimer);
    }

    refreshTimer = setTimeout(() => {
      if (props.updateBookmarkTree) {
        props.updateBookmarkTree({
          reload: true,
        });
      }
      refreshTimer = null;
    }, 300);
  } catch {
    // Storage failures leave existing local pin state intact.
  }
};

const showDeleteConfirm = ref(false);

const handleDelete = () => {
  hide();
  showDeleteConfirm.value = true;
};

const onDeleteConfirm = () => {
  confirmDelete();
  showDeleteConfirm.value = false;
};

const onDeleteCancel = () => {
  showDeleteConfirm.value = false;
};

const confirmDelete = () => {
  if (!globalThis.chrome?.bookmarks?.remove) return;
  chrome.bookmarks.remove(selectedBookmark.value.id, () => {
    if (isPinned.value) {
      pinnedBookmarks.value = pinnedBookmarks.value.filter(
        (bookmark) => resolveBookmarkReference(bookmark, [selectedBookmark.value])?.id !== selectedBookmark.value.id
      );
      storage.set('pinnedBookmarks', pinnedBookmarks.value);
      emit('pinStatusChanged', [...pinnedBookmarks.value]);
    }

    props.updateBookmarkTree({
      reload: false,
    });
  });
};

onUnmounted(() => {
  if (refreshTimer) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
  }
});

defineExpose({
  show,
  hide,
});
</script>

<style lang="less" scoped>
.context-menu {
  position: fixed;
  border-radius: var(--glass-radius);
  padding: 6px;
  z-index: 1000;
  min-width: 180px;
  animation: context-reveal 0.12s ease-out;

  .menu-item {
    padding: 10px 12px;
    cursor: pointer;
    color: var(--text-main);
    font-size: 13px;
    display: flex;
    align-items: center;
    gap: 10px;
    font-family:
      Inter,
      -apple-system,
      BlinkMacSystemFont,
      'Segoe UI',
      Roboto,
      'Helvetica Neue',
      Arial,
      sans-serif;

    &.disabled {
      color: var(--text-muted);
      cursor: not-allowed;
      pointer-events: none;
    }

    .menu-text {
      flex: 1;
    }
  }
}

@keyframes context-reveal {
  from {
    opacity: 0;
    transform: translateY(4px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.delete-confirm-content {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 8px 0;

  .warning-icon {
    color: var(--status-error);
    flex-shrink: 0;
    margin-top: 2px;
  }

  .message {
    color: var(--text-main);
    font-size: 14px;
    line-height: 1.5;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Helvetica Neue', Arial, sans-serif;
  }
}
</style>
