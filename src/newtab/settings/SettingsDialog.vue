<template>
  <CommandDialog
    v-model:visible="visible"
    :title="$t('settings')"
    :show-footer="false"
    class="setting-dialog"
    @cancel="closeDialog"
  >
    <div class="settings-container">
      <nav class="tabs-header" :aria-label="$t('settings')">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          class="tab-item glass-row"
          :class="{ active: activeTabKey === tab.key }"
          :aria-current="activeTabKey === tab.key ? 'page' : undefined"
          @click="setActiveTab(tab.key)"
        >
          {{ tab.title }}
        </button>
      </nav>
      <div class="tabs-content">
        <GeneralSettings v-show="activeTabKey === 'general'" :settings="settings" @settingChanged="saveSettings" />
        <AppearanceSettings
          v-show="activeTabKey === 'appearance'"
          :settings="settings"
          @settingChanged="saveSettings"
        />
        <WidgetsSettings v-if="visible && activeTabKey === 'widgets'" />
        <TranslationSettings v-show="activeTabKey === 'translation'" />
        <WebDavSyncSettings v-show="activeTabKey === 'sync'" />
        <LocalBackupCard v-show="activeTabKey === 'backup'" @restored="handleBackupRestored" />
        <AboutTab v-show="activeTabKey === 'about'" />
      </div>
    </div>
  </CommandDialog>
</template>

<script setup>
import { ref, computed, getCurrentInstance, onMounted, onUnmounted } from 'vue';
import GeneralSettings from './GeneralSettings.vue';
import AppearanceSettings from './AppearanceSettings.vue';
import LocalBackupCard from './LocalBackupCard.vue';
import WebDavSyncSettings from './WebDavSyncSettings.vue';
import WidgetsSettings from './WidgetsSettings.vue';
import TranslationSettings from './TranslationSettings.vue';
import AboutTab from './AboutTab.vue';
import { DEFAULT_FAVICON_PROVIDER, storage } from '../shared/index.js';
import { getTranslateLang } from '../locales/index.js';
import CommandDialog from '../shared/CommandDialog.vue';

const visible = ref(false);
const activeTabKey = ref('general');
const settings = ref({
  language: getTranslateLang() || 'en',
  searchUrl: 'https://www.google.com/search?q=',
  openLinksInNewTab: false,
  hideDock: false,
  faviconProvider: DEFAULT_FAVICON_PROVIDER,
});

const { proxy } = getCurrentInstance();
let unsubscribeStorage = null;

const tabs = computed(() => [
  { key: 'general', title: proxy.$t('generalSettings') },
  { key: 'appearance', title: proxy.$t('settingsTabAppearance') },
  { key: 'widgets', title: proxy.$t('widgets') },
  { key: 'translation', title: proxy.$t('translation') },
  { key: 'sync', title: proxy.$t('webdavSync') },
  { key: 'backup', title: proxy.$t('settingsTabBackup') },
  { key: 'about', title: proxy.$t('about') },
]);

const setActiveTab = (key) => {
  activeTabKey.value = key;
};

const openSettingDialog = (tab = 'general') => {
  visible.value = true;
  activeTabKey.value = typeof tab === 'string' ? tab : 'general';
  loadSettings();
};

const closeDialog = () => {
  visible.value = false;
};

const saveSettings = (newSettings) => {
  const base = settings.value;
  settings.value = {
    ...settings.value,
    ...newSettings,
  };
  storage.set('settings', settings.value, { base }).then(() => {});
};

const handleBackupRestored = ({ settings: restoredSettings } = {}) => {
  if (restoredSettings) {
    saveSettings(restoredSettings);
  }
};

const loadSettings = () => {
  storage.get('settings').then((savedSettings) => {
    settings.value = {
      ...settings.value,
      language: getTranslateLang() || 'en',
      ...(savedSettings || {}),
    };
  });
};

onMounted(() => {
  unsubscribeStorage = storage.subscribe(async ({ keys }) => {
    if (!keys.includes('settings')) {
      return;
    }

    loadSettings();
  });
});

onUnmounted(() => {
  unsubscribeStorage?.();
  unsubscribeStorage = null;
});

defineExpose({
  openSettingDialog,
});
</script>

<style lang="less" scoped>
.setting-dialog {
  :deep(.command-dialog) {
    width: min(92vw, 1020px);
    max-width: 1020px;
    height: min(84vh, 700px);
    max-height: min(84vh, 700px);
    border-radius: var(--glass-radius-xl);
  }

  :deep(.dialog-header) {
    min-height: 52px;
    padding: 10px 16px 10px 20px;
  }

  :deep(.dialog-title) {
    color: var(--text-main);
    font-size: 17px;
    font-weight: 650;
    letter-spacing: 0;
  }

  :deep(.close-btn) {
    width: 32px;
    height: 32px;
    border-radius: 999px;
    padding: 0;

    svg {
      width: 18px;
      height: 18px;
    }
  }

  :deep(.dialog-content) {
    padding: 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  .settings-container {
    flex: 1 1 auto;
    min-height: 0;
    height: 100%;
    display: grid;
    grid-template-columns: clamp(156px, 19vw, 184px) minmax(0, 1fr);
    font-family:
      Inter,
      -apple-system,
      BlinkMacSystemFont,
      'Segoe UI',
      'Helvetica Neue',
      Arial,
      sans-serif;
    color: var(--text-main);
  }

  .tabs-header {
    display: flex;
    flex-direction: column;
    gap: 4px;
    border-right: 1px solid var(--glass-separator);
    font-size: 14px;
    padding: 12px 10px;
    background: var(--glass-sidebar-bg);

    .tab-item {
      width: 100%;
      min-height: 36px;
      border: 1px solid transparent;
      padding: 0 12px;
      cursor: pointer;
      color: var(--text-sub);
      text-align: left;
      font: inherit;
      font-weight: 550;

      &:hover {
        color: var(--text-main);
      }

      &.active {
        color: var(--text-main);
        font-weight: 650;
      }
    }
  }

  .tabs-content {
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    padding: 18px 22px 20px;

    &::-webkit-scrollbar {
      width: 8px;
      height: 8px;
    }

    &::-webkit-scrollbar-thumb {
      background-color: var(--line-strong);
      border-radius: 999px;
    }

    &::-webkit-scrollbar-track {
      background: transparent;
    }
  }
}

@media (max-width: 760px) {
  .setting-dialog {
    :deep(.command-dialog) {
      width: min(95vw, 720px);
      height: auto;
      max-height: min(88vh, 760px);
      border-radius: var(--glass-radius-lg);
    }

    :deep(.dialog-header) {
      min-height: 50px;
      padding: 10px 14px 10px 16px;
    }

    :deep(.dialog-title) {
      font-size: 16px;
    }

    .settings-container {
      grid-template-columns: 1fr;
      grid-template-rows: auto minmax(0, 1fr);
    }

    .tabs-header {
      flex-direction: row;
      flex-wrap: wrap;
      border-right: none;
      border-bottom: 1px solid var(--glass-separator);
      overflow: hidden;
      padding: 8px 12px;
      font-size: 13.5px;
      gap: 4px;

      .tab-item {
        width: auto;
        flex: 0 0 auto;
        min-height: 34px;
        padding: 0 11px;
        white-space: nowrap;
      }
    }

    .tabs-content {
      padding: 14px 16px 18px;
    }
  }
}
</style>
