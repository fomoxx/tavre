<template>
  <CommandDialog
    :visible="visible"
    :title="$t('importFolderDialogTitle')"
    :show-footer="false"
    :z-index="1300"
    class="folder-import-dialog"
    @update:visible="$emit('update:visible', $event)"
  >
    <div class="folder-dialog-body">
      <p class="folder-dialog-hint">{{ dialogHint }}</p>

      <label v-if="folders.length" class="folder-search glass-field">
        <svg
          viewBox="0 0 16 16"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          aria-hidden="true"
        >
          <circle cx="7" cy="7" r="4.5" />
          <path d="m10.5 10.5 3 3" stroke-linecap="round" />
        </svg>
        <input
          ref="searchInputRef"
          v-model="query"
          type="search"
          :placeholder="$t('importFolderSearchPlaceholder')"
          @keydown.esc.stop.prevent="$emit('update:visible', false)"
        />
      </label>

      <div
        v-if="filteredFolders.length"
        class="folder-list glass-inset"
        role="listbox"
        :aria-label="$t('importFolderDialogTitle')"
      >
        <button
          v-for="entry in filteredFolders"
          :key="entry.id"
          type="button"
          class="folder-pick-row glass-row"
          :data-folder-title="entry.title"
          @click="selectFolder(entry.folder)"
        >
          <span class="folder-pick-icon glass-chip" aria-hidden="true">
            <svg
              viewBox="0 0 18 18"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.55"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path
                d="M2.5 5.25a1.5 1.5 0 0 1 1.5-1.5h3.1l1.25 1.5H14a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5H4a1.5 1.5 0 0 1-1.5-1.5v-7.5Z"
              />
            </svg>
          </span>
          <span class="folder-pick-copy">
            <span class="folder-pick-title">{{ entry.title }}</span>
            <span v-if="entry.pathLabel" class="folder-pick-path">{{ entry.pathLabel }}</span>
          </span>
          <span class="folder-pick-right">
            <span class="folder-pick-count">{{ formatCount(entry.eligibleCount) }}</span>
            <span class="folder-pick-action glass-control">{{ $t('importFolderActionShort') }}</span>
          </span>
        </button>
      </div>

      <div v-else class="folder-pick-empty glass-inset">
        {{ $t(folders.length ? 'drawerNoResults' : 'importFolderNoFolders') }}
      </div>
    </div>
  </CommandDialog>
</template>

<script setup>
import { computed, getCurrentInstance, nextTick, ref, watch } from 'vue';
import CommandDialog from '../shared/CommandDialog.vue';
import { MAX_FOLDER_IMPORT_ITEMS, collectImportableFolders } from './importExport.js';

const props = defineProps({
  visible: {
    type: Boolean,
    default: false,
  },
  bookmarks: {
    type: Array,
    default: () => [],
  },
});

const emit = defineEmits(['update:visible', 'import-folder']);
const { proxy } = getCurrentInstance();
const query = ref('');
const searchInputRef = ref(null);

const folders = computed(() => collectImportableFolders(props.bookmarks));
const dialogHint = computed(() => proxy.$t('importFolderDialogHint').replace('{limit}', MAX_FOLDER_IMPORT_ITEMS));

const filteredFolders = computed(() => {
  const needle = query.value.trim().toLowerCase();
  if (!needle) return folders.value;
  return folders.value.filter((entry) => `${entry.title} ${entry.pathLabel}`.toLowerCase().includes(needle));
});

const formatCount = (count) => {
  if (count > MAX_FOLDER_IMPORT_ITEMS) {
    return `${MAX_FOLDER_IMPORT_ITEMS} / ${count}`;
  }
  return proxy.$t('importFolderCount').replace('{count}', count);
};

const selectFolder = (folder) => {
  emit('import-folder', folder);
  emit('update:visible', false);
};

watch(
  () => props.visible,
  (isOpen) => {
    if (isOpen) {
      query.value = '';
      nextTick(() => searchInputRef.value?.focus?.({ preventScroll: true }));
    }
  }
);
</script>

<style scoped lang="less">
.folder-import-dialog {
  :deep(.command-dialog) {
    width: min(94vw, 520px);
    max-width: 520px;
    max-height: min(80vh, 560px);
    border-radius: var(--glass-radius-xl);
  }

  :deep(.dialog-content) {
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
}

.folder-dialog-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
  font-family:
    Inter,
    -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    'Helvetica Neue',
    Arial,
    sans-serif;
}

.folder-dialog-hint {
  margin: 0;
  color: var(--text-sub);
  font-size: 12.5px;
  line-height: 1.45;
}

.folder-search {
  height: 36px;
  padding: 0 12px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-muted);

  svg {
    flex: 0 0 auto;
  }

  input {
    min-width: 0;
    flex: 1;
    border: none;
    outline: none;
    background: transparent;
    color: var(--text-main);
    font-size: 12.5px;
  }
}

.folder-list {
  flex: 1 1 auto;
  min-height: 0;
  max-height: 340px;
  overflow-y: auto;
  overflow-x: hidden;
  border-radius: 14px;
  padding: 4px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.folder-pick-row {
  width: 100%;
  min-width: 0;
  padding: 9px 10px;
  border-radius: 10px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-main);
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  cursor: pointer;

  &:hover .folder-pick-action,
  &:focus-visible .folder-pick-action {
    background: var(--glass-row-selected);
    border-color: var(--glass-row-stroke);
    color: var(--text-main);
  }
}

.folder-pick-icon {
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  border-radius: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-sub);
}

.folder-pick-copy {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.folder-pick-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-main);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.folder-pick-path {
  font-size: 11px;
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.folder-pick-right {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.folder-pick-count {
  font-size: 11.5px;
  color: var(--text-sub);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.folder-pick-action {
  height: 26px;
  padding: 0 10px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-sub);
  white-space: nowrap;
}

.folder-pick-empty {
  padding: 28px 16px;
  border-radius: 14px;
  text-align: center;
  color: var(--text-muted);
  font-size: 12.5px;
}

@media (max-width: 420px) {
  .folder-pick-count {
    display: none;
  }
}
</style>
