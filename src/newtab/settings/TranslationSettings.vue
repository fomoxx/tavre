<template>
  <section class="settings-section">
    <div class="editor-card glass-inset">
      <div class="editor-field">
        <div class="field-label">{{ $t('translationBaseUrl') }}</div>
        <GlassInput
          v-model:value="form.baseUrl"
          :aria-label="$t('translationBaseUrl')"
          data-testid="translation-base-url"
          :placeholder="$t('translationBaseUrlOpenAIPlaceholder')"
          @update:value="markDirty"
        />
        <div v-if="resolvedEndpointPreview" class="endpoint-preview">
          <span class="endpoint-preview-label">{{ $t('translationEndpointPreview') }}:</span>
          <code class="endpoint-preview-url">POST {{ resolvedEndpointPreview }}</code>
        </div>
      </div>

      <div class="editor-row-2col">
        <div class="editor-field">
          <div class="field-label">{{ $t('translationModel') }}</div>
          <GlassInput
            v-model:value="form.model"
            :aria-label="$t('translationModel')"
            data-testid="translation-model"
            :placeholder="$t('translationModelPlaceholder')"
            @update:value="markDirty"
          />
        </div>

        <div class="editor-field">
          <div class="field-label">{{ $t('translationApiKey') }}</div>
          <GlassInput
            v-model:value="form.apiKey"
            :aria-label="$t('translationApiKey')"
            password
            data-testid="translation-api-key"
            :placeholder="$t('translationApiKeyOptionalHint')"
            @update:value="markDirty"
          />
        </div>
      </div>

      <div class="prompt-block">
        <div class="prompt-head">
          <div>
            <div class="field-label">{{ $t('translationSystemPrompt') }}</div>
            <div class="field-sub">{{ $t('translationSystemPromptHint') }}</div>
          </div>
          <button type="button" class="reset-prompt-btn" data-testid="translation-reset-prompt" @click="resetPrompt">
            {{ $t('translationResetPrompt') }}
          </button>
        </div>
        <textarea
          ref="promptInputRef"
          v-model="form.systemPrompt"
          :aria-label="$t('translationSystemPrompt')"
          class="glass-field prompt-input"
          rows="3"
          @input="markDirty"
        ></textarea>
        <div class="prompt-vars">
          <button
            v-for="variable in promptVariables"
            :key="variable"
            type="button"
            class="prompt-var-chip glass-control"
            @click="insertPromptVariable(variable)"
          >
            {{ variable }}
          </button>
        </div>
      </div>
    </div>

    <div class="editor-card editor-card-compact glass-inset">
      <div class="editor-row-2col">
        <div class="editor-field">
          <div class="field-label-muted">{{ $t('translationDefaultSource') }}</div>
          <GlassSelect
            v-model:value="form.defaultSourceLang"
            :aria-label="$t('translationDefaultSource')"
            :options="sourceLanguageOptions"
            @change="markDirty"
          />
        </div>

        <div class="editor-field">
          <div class="field-label-muted">{{ $t('translationDefaultTarget') }}</div>
          <GlassSelect
            v-model:value="form.defaultTargetLang"
            :aria-label="$t('translationDefaultTarget')"
            :options="targetLanguageOptions"
            @change="markDirty"
          />
        </div>
      </div>

      <div v-if="testPreview" class="test-preview" :class="{ error: !testPreview.ok }">
        <span class="test-preview-label">
          {{ testPreview.ok ? $t('translationTestPreview') : $t('translationConfigTestFailed') }}:
        </span>
        <span class="test-preview-text">{{ testPreview.text }}</span>
      </div>

      <div class="translation-config-actions">
        <GlassButton type="primary" class="settings-button" :loading="saving" @click="handleSave">
          {{ $t('saveTranslationConfig') }}
        </GlassButton>
        <GlassButton class="settings-button" :loading="testing" @click="handleTest">
          {{ $t('testTranslationConfig') }}
        </GlassButton>
      </div>
      <div class="translation-webdav-note">{{ $t('translationWebdavNote') }}</div>
    </div>
  </section>
</template>

<script setup>
import { computed, getCurrentInstance, nextTick, onMounted, onUnmounted, ref } from 'vue';
import {
  DEFAULT_TRANSLATION_PROMPT,
  TRANSLATION_LANGUAGES,
  getTranslationConfig,
  normalizeTranslationConfig,
  resolveTranslationEndpointUrl,
  saveTranslationConfig,
  testTranslationConfig,
  validateTranslationConfig,
} from '../translation.js';
import { storage } from '../shared/index.js';
import { requestOriginPermission } from '../shared/permissions.js';
import GlassButton from '../shared/GlassButton.vue';
import GlassInput from '../shared/GlassInput.vue';
import GlassSelect from '../shared/GlassSelect.vue';

const { proxy } = getCurrentInstance();
const form = ref(normalizeTranslationConfig());
const formDirty = ref(false);
const saving = ref(false);
const testing = ref(false);
const testPreview = ref(null);
const promptInputRef = ref(null);
let unsubscribeStorage = null;

const promptVariables = ['{{sourceLang}}', '{{targetLang}}'];

const resolvedEndpointPreview = computed(() => resolveTranslationEndpointUrl(form.value));

const markDirty = () => {
  formDirty.value = true;
  testPreview.value = null;
};

const resetPrompt = () => {
  form.value.systemPrompt = DEFAULT_TRANSLATION_PROMPT;
  markDirty();
  proxy?.$message?.success(proxy.$t('translationPromptResetDone'));
};

const insertPromptVariable = async (token) => {
  const el = promptInputRef.value;
  const current = String(form.value.systemPrompt || '');
  if (!el || typeof el.selectionStart !== 'number') {
    form.value.systemPrompt = current ? `${current} ${token}` : token;
    markDirty();
    return;
  }
  const start = el.selectionStart;
  const end = el.selectionEnd ?? start;
  form.value.systemPrompt = current.slice(0, start) + token + current.slice(end);
  markDirty();
  await nextTick();
  el.focus();
  el.setSelectionRange(start + token.length, start + token.length);
};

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

const refreshConfig = async () => {
  if (formDirty.value) return;
  form.value = normalizeTranslationConfig(await getTranslationConfig());
};

const persistForm = async () => {
  form.value = await saveTranslationConfig(form.value);
  formDirty.value = false;
};

const handleSave = async () => {
  saving.value = true;
  try {
    const validation = validateTranslationConfig(form.value);
    if (!validation.valid) {
      throw new Error(proxy.$t(validation.reasonKey));
    }
    const granted = await requestOriginPermission(validation.endpointUrl);
    if (!granted) {
      proxy?.$message?.error(proxy.$t('translationPermissionDenied'));
      return;
    }
    await persistForm();
    proxy?.$message?.success(proxy.$t('translationConfigSaved'));
  } catch (error) {
    proxy?.$message?.error(
      ['translationPermissionRequired', 'translationPermissionDenied'].includes(error?.message)
        ? proxy.$t(error.message)
        : error?.message || proxy.$t('translationConfigSaveFailed')
    );
  } finally {
    saving.value = false;
  }
};

const handleTest = async () => {
  testing.value = true;
  testPreview.value = null;
  try {
    const validation = validateTranslationConfig(form.value);
    if (!validation.valid) {
      throw new Error(proxy.$t(validation.reasonKey));
    }
    const granted = await requestOriginPermission(validation.endpointUrl);
    if (!granted) {
      proxy?.$message?.error(proxy.$t('translationPermissionDenied'));
      return;
    }
    await persistForm();
    const translated = await testTranslationConfig(form.value);
    testPreview.value = { ok: true, text: `Hello → ${translated}` };
    proxy?.$message?.success(proxy.$t('translationConfigTestSuccess'));
  } catch (error) {
    const msg = ['translationPermissionRequired', 'translationPermissionDenied'].includes(error?.message)
      ? proxy.$t(error.message)
      : error?.message || proxy.$t('translationConfigTestFailed');
    testPreview.value = { ok: false, text: msg };
    proxy?.$message?.error(msg);
  } finally {
    testing.value = false;
  }
};

onMounted(async () => {
  formDirty.value = false;
  unsubscribeStorage = storage.subscribe(async ({ keys }) => {
    if (keys.includes('translationConfig')) {
      await refreshConfig();
    }
  });
  await refreshConfig();
});

onUnmounted(() => {
  unsubscribeStorage?.();
  unsubscribeStorage = null;
});
</script>

<style scoped lang="less">
.settings-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-width: 100%;
}

.editor-card {
  border-radius: 14px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;

  &.editor-card-compact {
    gap: 10px;
  }
}

.editor-row-2col {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.editor-field {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.field-label {
  color: var(--text-main);
  font-size: 13px;
  font-weight: 600;
}

.field-label-muted {
  color: var(--text-sub);
  font-size: 12px;
  font-weight: 550;
}

.field-sub {
  margin-top: 2px;
  color: var(--text-sub);
  font-size: 11.5px;
}

.endpoint-preview {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  color: var(--text-muted);
  font-size: 11px;
}

.endpoint-preview-label {
  flex: 0 0 auto;
}

.endpoint-preview-url {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: 'SF Mono', 'Consolas', 'Menlo', monospace;
}

.prompt-block {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-top: 10px;
  border-top: 1px solid var(--glass-separator);
}

.prompt-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.reset-prompt-btn {
  flex: 0 0 auto;
  border: none;
  padding: 2px 6px;
  border-radius: 6px;
  background: transparent;
  color: var(--text-sub);
  font: inherit;
  font-size: 12px;
  font-weight: 560;
  cursor: pointer;

  &:hover {
    color: var(--text-main);
    background: var(--glass-row-hover);
  }
}

.prompt-input {
  width: 100%;
  min-width: 0;
  min-height: 70px;
  padding: 8px 11px;
  border-radius: 10px;
  resize: vertical;
  color: var(--text-main);
  font: inherit;
  font-size: 13px;
  line-height: 1.48;

  &:focus {
    outline: none;
    background-color: var(--glass-field-focus-bg);
    border-color: var(--glass-focus-border);
    box-shadow: var(--glass-field-focus-shadow);
  }
}

.prompt-vars {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.prompt-var-chip {
  height: 22px;
  padding: 0 8px;
  border-radius: 6px;
  font-family: 'SF Mono', 'Consolas', 'Menlo', monospace;
  font-size: 11px;
  color: var(--text-sub);
}

.test-preview {
  padding: 8px 11px;
  border-radius: 9px;
  background: var(--glass-field-bg);
  border: 1px solid var(--glass-control-border);
  font-size: 12px;
  line-height: 1.45;
  color: var(--text-main);
  overflow-wrap: anywhere;

  &.error {
    color: var(--status-error);
  }
}

.test-preview-label {
  font-weight: 600;
  margin-right: 6px;
}

.translation-config-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.translation-webdav-note {
  color: var(--text-sub);
  font-size: 11.5px;
  line-height: 1.45;
}

.settings-button {
  height: 32px;
  border-radius: 999px;
  padding: 0 16px;
  font-size: 12.5px;
  font-weight: 600;
}

@media (max-width: 760px) {
  .editor-row-2col {
    grid-template-columns: 1fr;
  }

  .editor-card {
    padding: 12px 13px;
  }
}
</style>
