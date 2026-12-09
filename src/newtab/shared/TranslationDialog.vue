<template>
  <CommandDialog
    v-model:visible="visible"
    :title="$t('translation')"
    :show-footer="false"
    :close-on-overlay="false"
    class="translation-dialog"
    @cancel="closeDialog"
  >
    <div class="translation-shell">
      <div class="translation-toolbar">
        <div class="toolbar-languages">
          <GlassSelect
            v-model:value="sourceLang"
            class="translation-select"
            :options="sourceLanguageOptions"
            :disabled="translating"
          />
          <button
            type="button"
            class="icon-button glass-control"
            :title="$t('translationSwapLanguages')"
            :disabled="translating || sourceLang === 'auto'"
            @click="swapLanguages"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M7 7h13" />
              <path d="M17 3l4 4-4 4" />
              <path d="M17 17H4" />
              <path d="M7 21l-4-4 4-4" />
            </svg>
          </button>
          <GlassSelect
            v-model:value="targetLang"
            class="translation-select"
            :options="targetLanguageOptions"
            :disabled="translating"
          />
        </div>
      </div>

      <div class="translation-panels">
        <section class="translation-panel">
          <div class="panel-head">
            <span>{{ $t('translationSourceText') }}</span>
            <span class="panel-meta">{{ inputText.length }}</span>
          </div>
          <textarea
            ref="inputRef"
            v-model="inputText"
            class="translation-textarea"
            :placeholder="$t('translationInputPlaceholder')"
            :disabled="translating"
            @paste="handleInputPaste"
            @keydown="handleTextareaKeydown"
          ></textarea>
        </section>

        <section class="translation-panel">
          <div class="panel-head">
            <span>{{ $t('translationResult') }}</span>
            <span v-if="progress.total" class="panel-meta">{{ progress.completed }} / {{ progress.total }}</span>
            <span v-else-if="activeModelLabel" class="panel-meta">{{ activeModelLabel }}</span>
          </div>
          <textarea
            v-model="outputText"
            class="translation-textarea result"
            :placeholder="$t('translationResultPlaceholder')"
            readonly
          ></textarea>
        </section>
      </div>

      <div class="translation-actions">
        <div class="translation-status" :class="{ error: !!errorMessage }">
          {{ errorMessage || statusText }}
        </div>
        <div class="translation-buttons">
          <button
            type="button"
            class="utility-button glass-control"
            :disabled="translating"
            @click="pasteFromClipboard"
          >
            {{ $t('translationPaste') }}
          </button>
          <button
            type="button"
            class="utility-button glass-control"
            :disabled="translating || !outputText"
            @click="copyResult"
          >
            {{ $t('translationCopyResult') }}
          </button>
          <button
            type="button"
            class="utility-button glass-control"
            :disabled="translating || (!inputText && !outputText)"
            @click="clearText"
          >
            {{ $t('translationClear') }}
          </button>
          <button
            type="button"
            class="primary-button glass-control glass-control-primary"
            :title="$t('translationShortcutHint')"
            :disabled="translating || !inputText.trim()"
            @click="handleTranslate(true)"
          >
            {{ translating ? $t('translationTranslating') : $t('translationTranslate') }}
          </button>
        </div>
      </div>
    </div>
  </CommandDialog>
</template>

<script setup>
import { computed, getCurrentInstance, nextTick, onUnmounted, ref } from 'vue';
import CommandDialog from './CommandDialog.vue';
import { storage } from './index.js';
import { originPatternForUrl, requestOriginPermission } from './permissions.js';
import GlassSelect from './GlassSelect.vue';
import {
  TRANSLATION_LANGUAGES,
  getTranslationConfig,
  translateText,
  validateTranslationConfig,
} from '../translation.js';

const activeConfig = ref(null);
const unsubscribeStorage = storage.subscribe(async ({ keys }) => {
  if (keys.includes('translationConfig')) activeConfig.value = await getTranslationConfig();
});
const visible = ref(false);
const inputText = ref('');
const outputText = ref('');
const sourceLang = ref('auto');
const targetLang = ref('zh');
const translating = ref(false);
const errorMessage = ref('');
const progress = ref({ completed: 0, total: 0 });
const inputRef = ref(null);
const { proxy } = getCurrentInstance();
let pasteTranslateTimer = null;

const activeModelLabel = computed(() => activeConfig.value?.model?.trim() || '');

const sourceLanguageOptions = computed(() =>
  TRANSLATION_LANGUAGES.filter((language) => language.source).map((language) => ({
    label: proxy.$t(language.labelKey),
    value: language.value,
  }))
);

const targetLanguageOptions = computed(() =>
  TRANSLATION_LANGUAGES.filter((language) => language.target).map((language) => ({
    label: proxy.$t(language.labelKey),
    value: language.value,
  }))
);

const statusText = computed(() => {
  if (translating.value) return proxy.$t('translationWorking');
  if (outputText.value) return proxy.$t('translationDone');
  return proxy.$t('translationReady');
});

const openDialog = async (initialText = '') => {
  const config = await getTranslationConfig();
  activeConfig.value = config;
  sourceLang.value = config.defaultSourceLang || 'auto';
  targetLang.value = config.defaultTargetLang || 'zh';
  if (initialText) inputText.value = initialText;
  errorMessage.value = '';
  progress.value = { completed: 0, total: 0 };
  visible.value = true;
  await nextTick();
  inputRef.value?.focus?.();
};

const closeDialog = () => {
  visible.value = false;
};

const swapLanguages = () => {
  if (sourceLang.value === 'auto') return;
  const nextSource = targetLang.value;
  targetLang.value = sourceLang.value;
  sourceLang.value = nextSource;
  if (outputText.value) {
    const nextInput = outputText.value;
    outputText.value = inputText.value;
    inputText.value = nextInput;
  }
};

const pasteFromClipboard = async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (text) {
      inputText.value = text;
      scheduleAutoTranslate();
    }
  } catch (error) {
    errorMessage.value = error?.message || proxy.$t('translationClipboardFailed');
  }
};

const scheduleAutoTranslate = () => {
  window.clearTimeout(pasteTranslateTimer);
  pasteTranslateTimer = window.setTimeout(() => {
    if (inputText.value.trim() && !translating.value) {
      handleTranslate(false);
    }
  }, 120);
};

const handleInputPaste = () => {
  scheduleAutoTranslate();
};

const handleTextareaKeydown = (event) => {
  if (event.isComposing || event.keyCode === 229) return;
  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && inputText.value.trim() && !translating.value) {
    event.preventDefault();
    void handleTranslate(true);
  }
};

const copyResult = async () => {
  try {
    await navigator.clipboard.writeText(outputText.value);
    proxy?.$message?.success(proxy.$t('translationCopied'));
  } catch (error) {
    errorMessage.value = error?.message || proxy.$t('translationClipboardFailed');
  }
};

const clearText = () => {
  inputText.value = '';
  outputText.value = '';
  errorMessage.value = '';
  progress.value = { completed: 0, total: 0 };
};

const handleTranslate = async (interactive = true) => {
  if (interactive) {
    const validation = validateTranslationConfig(activeConfig.value);
    if (!validation.valid) {
      errorMessage.value = proxy.$t(validation.reasonKey);
      return;
    }
    if (originPatternForUrl(validation.endpointUrl)) {
      const granted = await requestOriginPermission(validation.endpointUrl);
      if (!granted) {
        errorMessage.value = proxy.$t('translationPermissionDenied');
        return;
      }
    }
  }
  translating.value = true;
  errorMessage.value = '';
  outputText.value = '';
  progress.value = { completed: 0, total: 0 };

  try {
    const config = activeConfig.value || (await getTranslationConfig());
    outputText.value = await translateText({
      text: inputText.value,
      sourceLang: sourceLang.value,
      targetLang: targetLang.value,
      config,
      onProgress: (nextProgress) => {
        progress.value = nextProgress;
      },
    });
  } catch (error) {
    errorMessage.value = ['translationPermissionRequired', 'translationPermissionDenied'].includes(error?.message)
      ? proxy.$t(error.message)
      : error?.message || proxy.$t('translationFailed');
  } finally {
    translating.value = false;
  }
};

defineExpose({
  openDialog,
});

onUnmounted(() => {
  unsubscribeStorage?.();
  window.clearTimeout(pasteTranslateTimer);
});
</script>

<style scoped lang="less">
.translation-dialog {
  :deep(.command-dialog) {
    width: min(92vw, 1080px);
    max-width: 1080px;
    max-height: min(84vh, 760px);
    border-radius: var(--glass-radius-xl);
  }

  :deep(.dialog-content) {
    padding: 0;
    max-height: calc(min(84vh, 760px) - 58px);
    overflow: hidden;
  }
}

.translation-shell {
  height: min(72vh, 650px);
  min-height: 430px;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
}

.translation-toolbar {
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  flex-wrap: wrap;
  gap: 10px 14px;
  padding: 11px 14px;
  border-bottom: 1px solid var(--glass-separator);
}

.toolbar-languages {
  min-width: 0;
  flex: 1 1 320px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.translation-select {
  min-width: 0;
  flex: 0 1 180px;
}

.icon-button {
  width: 34px;
  height: 34px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;

  svg {
    width: 17px;
    height: 17px;
  }
}

.translation-panels {
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  border-bottom: 1px solid var(--glass-separator);
}

.translation-panel {
  min-width: 0;
  min-height: 0;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);

  &:first-child {
    border-right: 1px solid var(--glass-separator);
  }
}

.panel-head {
  height: 42px;
  padding: 0 14px;
  border-bottom: 1px solid var(--glass-separator);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  color: var(--text-sub);
  font-size: 12px;
  font-weight: 650;
}

.panel-meta {
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.translation-textarea {
  width: 100%;
  height: 100%;
  min-height: 0;
  border: none;
  border-radius: 0;
  resize: none;
  outline: none;
  background: transparent;
  color: var(--text-main);
  padding: 14px;
  font:
    500 13px/1.6 Inter,
    -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    sans-serif;

  &.result {
    background: var(--glass-inset-bg);
  }

  &::placeholder {
    color: var(--text-muted);
  }
}

.translation-actions {
  min-height: 58px;
  padding: 10px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.translation-status {
  min-width: 0;
  flex: 1;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;

  &.error {
    color: var(--status-error);
  }
}

.translation-buttons {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.utility-button,
.primary-button {
  height: 34px;
  border-radius: 999px;
  padding: 0 14px;
  font-size: 12px;
  font-weight: 650;
}

@media (max-width: 780px) {
  .translation-dialog {
    :deep(.command-dialog) {
      width: min(94vw, 720px);
      max-height: min(86vh, 760px);
    }
  }

  .translation-shell {
    height: min(76vh, 660px);
  }

  .translation-toolbar,
  .translation-actions {
    align-items: stretch;
    flex-direction: column;
  }

  .toolbar-languages {
    flex-basis: auto;
    width: 100%;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 6px;
  }

  .translation-select {
    flex-basis: auto;
    width: 100%;
  }

  .icon-button {
    align-self: center;
  }

  .translation-panels {
    grid-template-columns: 1fr;
    grid-template-rows: minmax(0, 1fr) minmax(0, 1fr);
  }

  .translation-panel:first-child {
    border-right: none;
    border-bottom: 1px solid var(--glass-separator);
  }

  .translation-status {
    white-space: normal;
  }

  .translation-buttons {
    width: 100%;
    justify-content: flex-end;
  }
}
</style>
