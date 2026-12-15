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
        <label class="find-setting glass-field">
          <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="8" cy="8" r="5.5" />
            <path d="m12 12 5 5" />
          </svg>
          <input
            v-model="filter"
            type="search"
            :placeholder="$t('settingsFind')"
            :aria-label="$t('settingsFind')"
            @keydown.enter.prevent="chooseFirst"
            @keydown.esc="clearFilter"
          />
        </label>
        <p v-if="!matching.length" role="status">{{ $t('noSearchResults') }}</p>
        <button
          v-for="tab in matching"
          :key="tab.key"
          type="button"
          class="tab-item glass-row"
          :class="{ active: activeTabKey === tab.key }"
          :aria-current="activeTabKey === tab.key ? 'page' : undefined"
          @click="setActiveTab(tab.key, tab.match)"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path :d="icons[tab.key]" /></svg>
          <span
            >{{ tab.title }}<small v-if="tab.match">{{ tab.match }}</small></span
          >
        </button>
      </nav>
      <div ref="content" class="tabs-content">
        <h2>{{ tabs.find((tab) => tab.key === activeTabKey)?.title }}</h2>
        <GeneralSettings
          v-if="ready && visited.has('general')"
          v-show="activeTabKey === 'general'"
          :settings="settings"
          @settingChanged="saveSettings"
        />
        <AppearanceSettings
          v-if="ready && visited.has('appearance')"
          v-show="activeTabKey === 'appearance'"
          :settings="settings"
          @settingChanged="saveSettings"
        />
        <WidgetsSettings @vue:mounted="revealMatch" v-if="visible && activeTabKey === 'widgets'" />
        <TranslationSettings
          @vue:mounted="revealMatch"
          v-if="visited.has('translation')"
          v-show="activeTabKey === 'translation'"
        />
        <WebDavSyncSettings @vue:mounted="revealMatch" v-if="visited.has('sync')" v-show="activeTabKey === 'sync'" />
        <LocalBackupCard @vue:mounted="revealMatch" v-if="activeTabKey === 'backup'" />
        <AboutTab v-if="activeTabKey === 'about'" />
      </div>
    </div>
  </CommandDialog>
</template>

<script setup>
import { usePanelContent } from '../shared/usePanelContent.js';
import { ref, computed, getCurrentInstance, inject, nextTick, defineAsyncComponent } from 'vue';
import GeneralSettings from './GeneralSettings.vue';
import AppearanceSettings from './AppearanceSettings.vue';

import { DEFAULT_FAVICON_PROVIDER, storage } from '../shared/index.js';
import { getTranslateLang } from '../locales/index.js';
import CommandDialog from '../shared/CommandDialog.vue';

const AboutTab = defineAsyncComponent(() => import('./AboutTab.vue'));
const LocalBackupCard = defineAsyncComponent(() => import('./LocalBackupCard.vue'));
const WidgetsSettings = defineAsyncComponent(() => import('./WidgetsSettings.vue'));
const TranslationSettings = defineAsyncComponent(() => import('./TranslationSettings.vue'));
const WebDavSyncSettings = defineAsyncComponent(() => import('./WebDavSyncSettings.vue'));
const visible = ref(false);
const ready = usePanelContent(visible);
const activeTabKey = ref('general');
// Defer unopened pages and their storage subscriptions. Keep drafts alive until the dialog closes.
const visited = ref(new Set());
const preferences = inject('settings');
const settings = computed(() => ({
  language: getTranslateLang() || 'en',
  searchUrl: 'https://www.google.com/search?q=',
  openLinksInNewTab: false,
  hideDock: false,
  faviconProvider: DEFAULT_FAVICON_PROVIDER,
  ...preferences.value,
}));

const { proxy } = getCurrentInstance();

const tabs = computed(() => [
  { key: 'general', title: proxy.$t('generalSettings') },
  { key: 'appearance', title: proxy.$t('settingsTabAppearance') },
  { key: 'widgets', title: proxy.$t('widgets') },
  { key: 'translation', title: proxy.$t('translation') },
  { key: 'sync', title: proxy.$t('webdavSync') },
  { key: 'backup', title: proxy.$t('settingsTabBackup') },
  { key: 'about', title: proxy.$t('about') },
]);

const icons = {
  general:
    'M3 6h5m4 0h9M3 18h9m4 0h5 M10 4a2 2 0 1 1 0 4 2 2 0 1 1 0-4M14 16a2 2 0 1 1 0 4 2 2 0 1 1 0-4M3 12h11m4 0h3m-5-2a2 2 0 1 1 0 4 2 2 0 1 1 0-4',
  appearance: 'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6Q2 4 4 4ZM2 17l6-6 5 5 4-4 5 5M15 8a1 1 0 1 1 0 2 1 1 0 1 1 0-2',
  widgets: 'M3 3h7v7H3zM3 14h7v7H3zM14 14h7v7h-7zM14 6.5h7M17.5 3v7',
  translation: 'M2 6h13M8 3v3M5 9q2 5 7 7M12 6Q11 14 3 17m9 4 5-12 5 12m-8-4h6',
  sync: 'M3 4v6h6M21 20v-6h-6M3 10a9 9 0 0 1 16-4M21 14a9 9 0 0 1-16 4',
  backup: 'M3 4h18v5H3zM5 9v11h14V9M10 13h4',
  about: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 11v5m0-9v.3',
};
const fields = {
  general: ['language', 'faviconProvider', 'searchEngine', 'openLinksInNewTab', 'hideDock'],
  appearance: ['theme', 'wallpaper', 'glassTint', 'showLogo', 'showActionBar', 'showWallpaperButton'],
  sync: ['webdavHost', 'webdavUsername', 'webdavPassword', 'webdavAutoSync', 'syncHistory', 'syncNow'],
  translation: [
    'translationBaseUrl',
    'translationModel',
    'translationApiKey',
    'translationSystemPrompt',
    'translationDefaultTarget',
  ],
  widgets: ['widgetWorldClock', 'widgetTimestamp', 'widgetCountdown'],
  backup: ['localBackup', 'backupExport', 'backupImport', 'backupIncludeSecrets'],
};
const filter = ref(''),
  content = ref(null);
const matching = computed(() => {
  const q = filter.value.trim().toLowerCase();
  if (!q) return tabs.value;
  return tabs.value.flatMap((tab) => {
    if (tab.title.toLowerCase().includes(q)) return [tab];
    const match = fields[tab.key]?.map((key) => proxy.$t(key)).find((label) => label.toLowerCase().includes(q));
    return match ? [{ ...tab, match }] : [];
  });
});
function chooseFirst(event) {
  if (!event.isComposing && matching.value.length) setActiveTab(matching.value[0].key, matching.value[0].match);
}
function clearFilter(event) {
  if (!filter.value) return;
  event.stopPropagation();
  event.preventDefault();
  filter.value = '';
}
let pendingMatch;
function revealMatch() {
  if (!pendingMatch || !content.value) return;
  const label = [...content.value.querySelectorAll('label,span,button,h3,div')].find(
    (el) => !el.childElementCount && el.textContent.trim() === pendingMatch && el.getClientRects().length
  );
  if (!label) return;
  pendingMatch = null;
  label.scrollIntoView({ block: 'nearest' });
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    label.animate(
      [{ color: 'var(--action-ink)' }, { color: 'var(--action-ink)', offset: 0.65 }, { color: 'var(--text-main)' }],
      { duration: 1200 }
    );
}
function setActiveTab(key, match) {
  if (content.value) content.value.scrollTop = 0;
  visited.value.add(key);
  activeTabKey.value = key;
  filter.value = '';
  pendingMatch = match;
  nextTick(revealMatch);
}

const openSettingDialog = (tab = 'general') => {
  if (!visible.value) visited.value.clear();
  visible.value = true;
  setActiveTab(typeof tab === 'string' ? tab : 'general');
};

const closeDialog = () => {
  visible.value = false;
};

const saveSettings = (patch) => {
  const base = settings.value;
  return storage.set('settings', { ...base, ...patch }, { base });
};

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
    grid-template-columns: clamp(187px, 21vw, 218px) minmax(0, 1fr);
    color: var(--text-main);
  }

  .tabs-header {
    display: flex;
    flex-direction: column;
    gap: 4px;
    border-right: 1px solid var(--glass-separator);
    font-size: 14px;
    padding: 16px 12px;
    background: var(--glass-sidebar-bg);

    .tab-item {
      display: flex;
      align-items: center;
      gap: 10px;
      border-radius: var(--glass-radius-sm);
      width: 100%;
      min-height: 40px;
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
        font-weight: 580;
        color: var(--action-ink);
        background: var(--paper);
        box-shadow: var(--glass-row-shadow);
      }
    }
  }

  .tabs-header svg {
    fill: none;
    stroke: currentColor;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-width: 1.65;
    flex: none;
  }
  .tabs-header small {
    display: block;
    font-size: 11px;
    font-weight: 440;
    color: var(--text-sub);
    margin-top: 3px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tab-item span {
    min-width: 0;
  }
  .find-setting {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 0 10px;
    border-radius: var(--glass-radius-sm);
    margin-bottom: 10px;
    color: var(--text-sub);
    input {
      border: none;
      background: none;
      outline: none;
      line-height: 34px;
      min-width: 0;
      width: 100%;
      font-size: 13px;
    }
    &:focus-within {
      outline: 2px solid var(--action-ink);
    }
  }
  .tabs-header p {
    font-size: 13px;
    text-align: center;
    color: var(--text-sub);
  }
  .tabs-content h2 {
    margin: 0 0 18px;
    font-size: 21px;
    line-height: 1.2;
    font-weight: 620;
  }
  .tabs-content :deep(.glass-inset) {
    background: var(--paper);
    border-color: var(--glass-separator);
    box-shadow: 0 1px 2px #12203907;
  }
  .tabs-content :deep(.setting-hint) {
    line-height: 1.55;
  }
  .tabs-content {
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    padding: 24px 28px;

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
      .tab-item svg,
      .find-setting,
      .tabs-content h2 {
        display: none;
      }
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
      h2 {
        display: none;
      }
      padding: 14px 16px 18px;
    }
  }
}
</style>
