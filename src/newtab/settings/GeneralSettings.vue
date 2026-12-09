<template>
  <section class="settings-section">
    <div class="settings-list glass-inset">
      <div class="setting-row">
        <div class="setting-copy">
          <div class="setting-label">{{ $t('language') }}</div>
        </div>
        <GlassSelect
          v-model:value="localSettings.language"
          class="command-select command-select-compact"
          :options="languageOptions"
          @change="onLanguageChange"
        />
      </div>

      <div class="setting-row setting-row-stack">
        <div class="setting-copy setting-copy-split">
          <div>
            <div class="setting-label">{{ $t('faviconProvider') }}</div>
            <div class="setting-hint">{{ $t('faviconProviderHint') }}</div>
          </div>
          <button
            v-if="localSettings.faviconProvider !== FAVICON_PROVIDERS.DEFAULT"
            type="button"
            class="glass-control favicon-cache-btn"
            :disabled="clearingFaviconCache"
            @click="handleClearFaviconCache"
          >
            {{ $t('clearFaviconCache') }}
          </button>
        </div>
        <div class="favicon-provider-list" role="radiogroup" :aria-label="$t('faviconProvider')">
          <button
            v-for="option in faviconProviderOptions"
            :key="option.value"
            type="button"
            role="radio"
            class="favicon-provider-card"
            :class="{ active: localSettings.faviconProvider === option.value }"
            :aria-checked="localSettings.faviconProvider === option.value"
            @click="onFaviconProviderChange(option.value)"
          >
            <span class="favicon-radio-dot" aria-hidden="true"></span>
            <span class="favicon-provider-badge" :class="option.value" aria-hidden="true">
              <span v-if="option.value === FAVICON_PROVIDERS.DEFAULT" class="favicon-default-emblem">A</span>
              <svg v-else-if="option.value === FAVICON_PROVIDERS.GOOGLE" viewBox="0 0 24 24" width="18" height="18">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span v-else class="favicon-im-emblem">f</span>
            </span>
            <span class="favicon-provider-name">{{ option.label }}</span>
            <span v-if="option.value === FAVICON_PROVIDERS.DEFAULT" class="favicon-preview-strip" aria-hidden="true">
              <span v-for="glyph in ['V', 'G', 'M', 'P']" :key="glyph" class="favicon-preview-pill preview-monogram">
                {{ glyph }}
              </span>
            </span>
            <span v-else class="favicon-preview-strip" aria-hidden="true">
              <span class="favicon-preview-pill preview-red">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="#ffffff">
                  <path d="M9.5 7.5v9l7-4.5-7-4.5z" />
                </svg>
              </span>
              <span class="favicon-preview-pill preview-dark">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="#ffffff">
                  <path
                    d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.15-1.11-1.46-1.11-1.46-.9-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.52 2.34 1.08 2.91.83.09-.65.35-1.08.63-1.33-2.22-.25-4.56-1.11-4.56-4.95 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02A9.58 9.58 0 0 1 12 6.84c.85 0 1.71.11 2.51.34 1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.85-2.34 4.7-4.57 4.95.36.31.68.92.68 1.85v2.75c0 .26.18.58.69.48A10 10 0 0 0 12 2z"
                  />
                </svg>
              </span>
              <span class="favicon-preview-pill preview-grad">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="#ffffff" stroke-width="2">
                  <rect x="4" y="4" width="16" height="16" rx="5" />
                  <circle cx="12" cy="12" r="3.5" />
                </svg>
              </span>
              <span class="favicon-preview-pill preview-slate">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#ffffff" stroke-width="1.9">
                  <circle cx="12" cy="12" r="7" />
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </span>
            </span>
          </button>
        </div>
      </div>

      <div class="setting-row">
        <div class="setting-copy">
          <div class="setting-label">{{ $t('searchEngine') }}</div>
        </div>
        <GlassInput
          v-model:value="localSettings.searchUrl"
          class="command-input"
          placeholder="https://www.google.com/search?q="
          @change="onSearchUrlChange"
        />
      </div>

      <div class="setting-row setting-row-switch">
        <div class="setting-copy">
          <div class="setting-label">{{ $t('openLinksInNewTab') }}</div>
        </div>
        <GlassSwitch v-model:checked="localSettings.openLinksInNewTab" @change="onOpenLinksInNewTabChange" />
      </div>

      <div class="setting-row setting-row-switch">
        <div class="setting-copy">
          <div class="setting-label">{{ $t('hideDock') }}</div>
          <div class="setting-hint">{{ $t('hideDockHint') }}</div>
        </div>
        <GlassSwitch v-model:checked="localSettings.hideDock" @change="onHideDockChange" />
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, getCurrentInstance, ref, watch } from 'vue';
import { getTranslateLang, LANG_STORAGE_KEY, setTranslateLang } from '../locales/index.js';
import {
  DEFAULT_FAVICON_PROVIDER,
  FAVICON_PROVIDERS,
  clearFaviconCache,
  normalizeFaviconProvider,
  setFaviconProvider,
} from '../shared/index.js';
import GlassInput from '../shared/GlassInput.vue';
import GlassSelect from '../shared/GlassSelect.vue';
import GlassSwitch from '../shared/GlassSwitch.vue';

const props = defineProps({
  settings: {
    type: Object,
    default: () => ({}),
  },
});

const emit = defineEmits(['settingChanged']);
const { proxy } = getCurrentInstance();

const languageOptions = ref([
  { label: 'English', value: 'en' },
  { label: '中文', value: 'zh' },
  { label: '日本語', value: 'ja' },
]);

const localSettings = ref({
  language: 'en',
  searchUrl: 'https://www.google.com/search?q=',
  openLinksInNewTab: false,
  hideDock: false,
  faviconProvider: DEFAULT_FAVICON_PROVIDER,
});

const clearingFaviconCache = ref(false);
const faviconProviderOptions = computed(() => [
  { label: proxy.$t('faviconProviderDefault'), value: FAVICON_PROVIDERS.DEFAULT },
  { label: proxy.$t('faviconProviderGoogle'), value: FAVICON_PROVIDERS.GOOGLE },
  { label: proxy.$t('faviconProviderFaviconIm'), value: FAVICON_PROVIDERS.FAVICON_IM },
]);

watch(
  () => props.settings,
  (newSettings) => {
    localSettings.value = {
      language: getTranslateLang() || 'en',
      searchUrl: 'https://www.google.com/search?q=',
      openLinksInNewTab: false,
      hideDock: false,
      ...newSettings,
      faviconProvider: normalizeFaviconProvider(newSettings?.faviconProvider),
    };
  },
  { immediate: true, deep: true }
);

const updateSettings = () => {
  const { theme: _theme, ...nextSettings } = localSettings.value || {};
  emit('settingChanged', nextSettings);
};

const onLanguageChange = (event) => {
  localSettings.value.language = event;
  setTranslateLang(event);
  updateSettings();
  localStorage.setItem(LANG_STORAGE_KEY, event);
  location.reload();
};

const onSearchUrlChange = () => updateSettings();
const onOpenLinksInNewTabChange = () => updateSettings();
const onHideDockChange = () => updateSettings();

const onFaviconProviderChange = (provider) => {
  const next = normalizeFaviconProvider(provider);
  localSettings.value.faviconProvider = next;
  setFaviconProvider(next);
  updateSettings();
};

const handleClearFaviconCache = async () => {
  clearingFaviconCache.value = true;
  try {
    await clearFaviconCache();
    proxy?.$message?.success(proxy.$t('faviconCacheCleared'));
  } finally {
    clearingFaviconCache.value = false;
  }
};
</script>

<style scoped lang="less">
.settings-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 100%;
  font-family:
    Inter,
    -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    'Helvetica Neue',
    Arial,
    sans-serif;
}

.settings-list {
  border-radius: 14px;
  overflow: hidden;
}

.setting-row {
  min-width: 0;
  min-height: 50px;
  border-bottom: 1px solid var(--glass-separator);
  padding: 10px 16px;
  display: grid;
  grid-template-columns: minmax(140px, 0.34fr) minmax(0, 1fr);
  align-items: center;
  gap: 14px;

  &:last-child {
    border-bottom: none;
  }
}

.setting-row-stack {
  grid-template-columns: 1fr;
  align-items: stretch;
  gap: 10px;
}

.setting-row-switch {
  grid-template-columns: minmax(0, 1fr) auto;
}

.setting-copy {
  min-width: 0;
  flex: 1;
}

.setting-copy-split {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.favicon-cache-btn {
  flex: 0 0 auto;
  height: 30px;
  border-radius: 999px;
  padding: 0 12px;
  font-size: 12px;
  font-weight: 560;
  white-space: nowrap;
}

.favicon-provider-list {
  display: grid;
  gap: 8px;
}

.favicon-provider-card {
  width: 100%;
  min-width: 0;
  min-height: 46px;
  padding: 8px 12px;
  border-radius: 10px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-main);
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  cursor: pointer;
  transition:
    background-color var(--glass-dur) var(--glass-ease),
    border-color var(--glass-dur) var(--glass-ease),
    box-shadow var(--glass-dur) var(--glass-ease);

  &:hover {
    background: var(--glass-row-hover);
  }

  &:focus-visible {
    outline: 2px solid var(--glass-focus-outline);
    outline-offset: 2px;
  }

  &.active {
    background: var(--glass-row-selected);
    border-color: var(--glass-row-stroke);
    box-shadow: var(--glass-row-shadow);
  }
}

.favicon-radio-dot {
  width: 16px;
  height: 16px;
  flex: 0 0 16px;
  border-radius: 50%;
  border: 1.5px solid var(--text-muted);
  position: relative;
  transition: border-color var(--glass-dur) var(--glass-ease);
}

.favicon-provider-card.active .favicon-radio-dot {
  border-color: var(--text-main);

  &::after {
    content: '';
    position: absolute;
    inset: 3px;
    border-radius: 50%;
    background: var(--text-main);
  }
}

.favicon-provider-badge {
  width: 30px;
  height: 30px;
  flex: 0 0 30px;
  border-radius: 8px;
  background: var(--glass-field-focus-bg);
  border: 1px solid var(--glass-control-border);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.favicon-default-emblem {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: linear-gradient(180deg, #989ca6 0%, #6f737d 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.3);
  color: #ffffff;
  font-weight: 650;
  font-size: 11px;
  line-height: 20px;
  text-align: center;
}

.favicon-im-emblem {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: linear-gradient(135deg, #f97316, #ea580c);
  color: #ffffff;
  font-family: Georgia, serif;
  font-style: italic;
  font-weight: 700;
  font-size: 13px;
  line-height: 20px;
  text-align: center;
}

.favicon-provider-name {
  min-width: 0;
  flex: 1;
  font-size: 13.5px;
  font-weight: 560;
  color: var(--text-main);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.favicon-preview-strip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: 0 0 auto;
}

.favicon-preview-pill {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow:
    0 1px 3px rgba(0, 0, 0, 0.14),
    inset 0 1px 0 rgba(255, 255, 255, 0.28);

  &.preview-monogram {
    background: linear-gradient(180deg, #a7abb5 0%, #7d818b 100%);
    color: #ffffff;
    font-size: 10.5px;
    font-weight: 650;
  }

  &.preview-red {
    background: #e11d48;
  }

  &.preview-dark {
    background: #1f2328;
  }

  &.preview-grad {
    background: linear-gradient(135deg, #f59e0b, #ec4899 55%, #8b5cf6);
  }

  &.preview-slate {
    background: #475569;
  }
}

.setting-label {
  color: var(--text-main);
  font-size: 14px;
  font-weight: 600;
}

.setting-hint {
  margin-top: 2px;
  color: var(--text-sub);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.45;
}

.command-input {
  width: 100%;
  max-width: none;
}

.setting-row > .glass-switch {
  justify-self: end;
}

.command-select {
  width: 100%;
  max-width: none;

  &.command-select-compact {
    width: min(100%, 240px);
    justify-self: end;
  }
}

@media (max-width: 760px) {
  .setting-row:not(.setting-row-switch) {
    align-items: stretch;
    grid-template-columns: 1fr;
    min-height: 0;
    padding: 11px 13px;
    gap: 8px;
  }

  .setting-row-switch {
    padding: 11px 13px;
  }

  .command-select.command-select-compact {
    width: 100%;
    justify-self: stretch;
  }
}

@media (max-width: 520px) {
  .setting-copy-split {
    flex-direction: column;
    align-items: flex-start;
  }

  .favicon-preview-strip {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .favicon-provider-card,
  .favicon-radio-dot {
    transition: none;
  }
}
</style>
