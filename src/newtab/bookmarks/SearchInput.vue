<template>
  <div class="header-component" :class="{ active }">
    <div class="search-shell">
      <div v-glass-lens class="search-container glass-surface glass-focus">
        <svg
          class="search-loupe"
          width="21"
          height="21"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.9"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <circle cx="10.5" cy="10.5" r="7.5" />
          <path d="m16 16 5 5" />
        </svg>
        <button
          type="button"
          class="search-library-button glass-row"
          :title="$t('launchpadTitle')"
          :aria-label="$t('launchpadTitle')"
          aria-haspopup="dialog"
          @click="emit('library')"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <rect
              v-for="cell in 9"
              :key="cell"
              :x="3 + ((cell - 1) % 3) * 7"
              :y="3 + Math.floor((cell - 1) / 3) * 7"
              width="4"
              height="4"
              rx="1"
            />
          </svg>
        </button>
        <input
          ref="inputElement"
          type="text"
          :value="searchKey"
          :aria-label="$t('searchBookmark')"
          :placeholder="$t('searchBookmark')"
          class="search-input glass-ink"
          @keydown.enter="handleEnterKey"
          @input="(e) => $emit('update:searchKey', e.target.value)"
        />
        <button
          v-if="!searchKey"
          type="button"
          class="hint-key glass-row"
          :aria-label="$t('searchSectionCommands')"
          :title="$t('searchSectionCommands') + '  >'"
          @click="openCommands"
        >
          <svg
            width="17"
            height="17"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m4 5 5 5-5 5m7 0h5" />
          </svg>
        </button>
        <button
          v-if="searchKey"
          class="clear-icon glass-control"
          :aria-label="$t('clearSearch')"
          type="button"
          @click="clearInput"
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
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';

defineProps({
  searchKey: {
    type: String,
    default: '',
  },
  active: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['update:searchKey', 'enter-key', 'library']);

function openCommands() {
  emit('update:searchKey', '>');
  inputElement.value?.focus();
}
const inputElement = ref(null);

const clearInput = () => {
  emit('update:searchKey', '');
  inputElement.value?.focus();
};

const handleEnterKey = (e) => {
  if (e.isComposing || e.keyCode === 229) return;
  e.preventDefault();
  emit('enter-key', e);
};

onMounted(() => {
  inputElement.value?.focus();
});

defineExpose({
  inputElement,
});
</script>

<style lang="less" scoped>
.header-component {
  width: 100%;
  display: flex;
  justify-content: center;
}

.search-shell {
  width: min(100%, 780px);
}

.search-container {
  width: 100%;
  min-height: 56px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 10px 0 6px;
  border-radius: 999px;
  transition:
    border-color 0.16s ease,
    background-color 0.16s ease,
    box-shadow 0.16s ease;
}

.search-library-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 40px;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  color: var(--text-sub);
  cursor: pointer;

  &:hover {
    color: var(--text-main);
  }
}

.search-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text-main);
  font-size: 16px;
  font-weight: 400;
  caret-color: var(--accent);

  &::placeholder {
    color: var(--text-muted);
    font-weight: 400;
  }
}

.hint-key,
.clear-icon {
  height: 28px;
  min-width: 34px;
  padding: 0 8px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-sub);
  font-size: 12px;
  line-height: 1;
  flex-shrink: 0;
}

@media (max-width: 820px) {
  .search-container {
    min-height: 52px;
    padding: 0 8px 0 6px;
  }

  .search-input {
    font-size: 15px;
  }
}

.search-loupe {
  margin: 0 6px 0 16px;
  color: var(--text-sub);
  flex-shrink: 0;
}
.search-library-button {
  order: 1;
  position: relative;
  margin-left: 8px;
}
.search-library-button::before {
  position: absolute;
  content: '';
  width: 1px;
  height: 20px;
  left: -8px;
  background: var(--glass-separator);
}
.hint-key {
  font:
    500 12px/1 Inter,
    sans-serif;
  cursor: pointer;
  border: 1px solid var(--glass-separator);
  color: var(--text-sub);
  user-select: none;
}
.clear-icon {
  cursor: pointer;
}
@media (max-width: 620px) {
  .search-loupe,
  .hint-key,
  .search-library-button::before {
    display: none;
  }
  .search-library-button {
    order: -1;
    margin-left: 0;
  }
  .search-container {
    gap: 3px;
    padding-right: 16px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .search-container {
    transition: none !important;
  }
}
</style>
