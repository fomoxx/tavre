<template>
  <CommandDialog
    v-model:visible="visible"
    :title="$t('edit')"
    :confirm-text="$t('submit')"
    :cancel-text="$t('cancel')"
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
          @keydown.enter="saveBookmark"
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
          @keydown.enter="saveBookmark"
        />
      </div>
    </div>
  </CommandDialog>
</template>

<script setup>
import { ref, reactive, nextTick } from 'vue';
import CommandDialog from '../shared/CommandDialog.vue';

const emit = defineEmits(['updateBookmarkTree']);

const titleInput = ref(null);
const editedBookmark = reactive({
  title: '',
  url: '',
});

const visible = ref(false);

const saveBookmark = () => {
  if (!globalThis.chrome?.bookmarks?.update) {
    closeEditModal();
    return;
  }
  const { id, title, url } = editedBookmark;
  chrome.bookmarks.update(id, { title, url }, () => {
    emit('updateBookmarkTree');
    closeEditModal();
  });
};

const closeEditModal = () => {
  visible.value = false;
};

const openEditModal = (bookmark) => {
  editedBookmark.title = bookmark.title || '';
  editedBookmark.url = bookmark.url || '';
  editedBookmark.id = bookmark.id;
  editedBookmark.parentId = bookmark.parentId;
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
  font-family:
    Inter,
    -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    'Helvetica Neue',
    Arial,
    sans-serif;
  font-size: 13px;
}
</style>
