<template>
  <CommandDialog
    v-model:visible="visible"
    :title="$t('edit')"
    :confirm-text="$t('submit')"
    :cancel-text="$t('cancel')"
    :z-index="1400"
    :auto-close="false"
    @confirm="saveBookmark"
    @cancel="closeEditModal"
  >
    <div class="modal-content">
      <div class="input-area">
        <label for="title" class="input-label">{{ $t('title') }}</label>
        <input
          ref="titleInput"
          id="title"
          v-model="editedBookmark.title"
          type="text"
          class="command-input glass-field"
          :placeholder="$t('bookmarkTitlePlaceholder')"
        />
      </div>
      <div class="input-area">
        <label for="url" class="input-label">{{ $t('url') }}</label>
        <input
          id="url"
          v-model="editedBookmark.url"
          type="text"
          class="command-input glass-field"
          :placeholder="$t('bookmarkUrlPlaceholder')"
        />
      </div>
      <div v-if="editedBookmark.parentId" class="input-area">
        <label class="input-label">{{ $t('bookmarkFolder') }}</label>
        <GlassSelect
          v-model:value="editedBookmark.parentId"
          :options="folderOptions"
          :aria-label="$t('bookmarkFolder')"
        />
      </div>
      <p v-if="failed" role="alert">{{ $t('bookmarkFailed') }}</p>
    </div>
  </CommandDialog>
</template>

<script setup>
import GlassSelect from '../shared/GlassSelect.vue';
import { folders, findLocation } from './filing.js';
import { ref, reactive, nextTick, computed, inject } from 'vue';
import CommandDialog from '../shared/CommandDialog.vue';

const tree = inject('allBookmarks');
const fileBookmark = inject('fileBookmark');
const folderOptions = computed(() => folders(tree.value));
const failed = ref(false);
let originalParent,
  saving = false;

const titleInput = ref(null);
const editedBookmark = reactive({
  title: '',
  url: '',
});

const visible = ref(false);

async function saveBookmark() {
  if (saving) return;
  const { id, title, url, parentId } = editedBookmark;
  if (!URL.canParse(url)) {
    failed.value = true;
    return;
  }
  saving = true;
  try {
    await fileBookmark(id, {
      changes: { title, url },
      from: originalParent,
      destination: parentId && originalParent !== parentId ? { parentId } : undefined,
    });
    closeEditModal();
  } catch {
    failed.value = true;
  } finally {
    saving = false;
  }
}

const closeEditModal = () => {
  visible.value = false;
};

const openEditModal = (bookmark) => {
  editedBookmark.title = bookmark.title || '';
  editedBookmark.url = bookmark.url || '';
  editedBookmark.id = bookmark.id;
  failed.value = false;
  originalParent = findLocation(tree.value, bookmark.id)?.parentId;
  editedBookmark.parentId = originalParent;
  visible.value = true;

  // 自动聚焦到标题输入框
  nextTick(() => {
    if (titleInput.value) {
      titleInput.value.focus();
    }
  });
};

defineExpose({
  openEditModal,
});
</script>

<style lang="less" scoped>
.modal-content {
  padding: 4px 0;
}

.input-area {
  margin-bottom: 12px;

  &:last-child {
    margin-bottom: 0;
  }

  .input-label {
    display: block;
    color: var(--text-sub);
    margin-bottom: 6px;
    font-size: 12px;
    font-weight: 500;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Helvetica Neue', Arial, sans-serif;
  }
}

.command-input {
  width: 100%;
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 13px;
}
</style>
