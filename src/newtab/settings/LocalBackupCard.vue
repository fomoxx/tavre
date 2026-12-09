<template>
  <section class="settings-section">
    <div class="settings-list glass-inset">
      <div class="setting-row backup-row">
        <div class="setting-copy">
          <div class="setting-label">{{ $t('localBackup') }}</div>
          <div class="setting-hint">{{ $t('localBackupHint') }}</div>
        </div>
        <div class="backup-actions">
          <GlassButton data-testid="backup-export-btn" @click="exportBackup">
            <svg
              class="btn-inline-icon"
              viewBox="0 0 24 24"
              width="13"
              height="13"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M12 3v12" />
              <path d="m7 10 5 5 5-5" />
              <path d="M5 21h14" />
            </svg>
            <span>{{ $t('backupExport') }}</span>
          </GlassButton>
          <GlassButton data-testid="backup-import-btn" @click="backupInput?.click()">
            <svg
              class="btn-inline-icon"
              viewBox="0 0 24 24"
              width="13"
              height="13"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M12 15V3" />
              <path d="m7 8 5-5 5 5" />
              <path d="M5 21h14" />
            </svg>
            <span>{{ $t('backupImport') }}</span>
          </GlassButton>
          <input ref="backupInput" type="file" accept="application/json,.json" hidden @change="importBackup" />
        </div>
      </div>

      <div class="setting-row setting-row-switch backup-secret-row">
        <div class="setting-copy">
          <div class="setting-label backup-secret-label">{{ $t('backupIncludeSecrets') }}</div>
          <div class="setting-hint" :class="{ 'is-warning': includeSecrets }">
            {{ includeSecrets ? $t('backupSecretsIncludedWarning') : $t('backupSecretsExcludedHint') }}
          </div>
        </div>
        <GlassSwitch v-model:checked="includeSecrets" data-testid="backup-include-secrets-switch" />
      </div>
    </div>
  </section>
</template>

<script setup>
import { getCurrentInstance, ref } from 'vue';
import GlassButton from '../shared/GlassButton.vue';
import GlassSwitch from '../shared/GlassSwitch.vue';
import { applyGlassTint } from '../shared/glassTint.js';
import { applyWallpaper, normalizeFaviconProvider, setFaviconProvider, storage } from '../shared/index.js';
import { LANG_STORAGE_KEY, setTranslateLang } from '../locales/index.js';
import { themeManager } from '../theme.js';
import { buildLocalBackup, mergeImportedTranslationConfig, parseLocalBackup } from '../workspace/importExport.js';
import { LOCAL_ONLY_KEYS, WEBDAV_SYNC_KEYS } from '../sync/policy.js';
import packageInfo from '../../../package.json';

const emit = defineEmits(['restored']);
const { proxy } = getCurrentInstance();
const backupInput = ref(null);
const includeSecrets = ref(false);

const exportBackup = async () => {
  try {
    const raw = await storage.getMany([...WEBDAV_SYNC_KEYS]);
    const backup = buildLocalBackup(raw, {
      appVersion: packageInfo.version,
      includeSecrets: includeSecrets.value,
    });
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `tavre-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    proxy?.$message?.success(proxy.$t(includeSecrets.value ? 'backupExportSuccessWithSecrets' : 'backupExportSuccess'));
  } catch {
    proxy?.$message?.error(proxy.$t('backupImportError'));
  }
};

const importBackup = async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const parsed = parseLocalBackup(await file.text());
    if (parsed.data.translationConfig) {
      parsed.data.translationConfig = mergeImportedTranslationConfig(
        parsed.data.translationConfig,
        await storage.get('translationConfig')
      );
    }
    for (const [key, value] of Object.entries(parsed.data)) {
      if (WEBDAV_SYNC_KEYS.has(key) && !LOCAL_ONLY_KEYS.has(key)) {
        await storage.set(key, value);
      }
    }
    let nextTheme = null;
    if (Object.hasOwn(parsed.data, 'theme')) {
      await themeManager.setMode(parsed.data.theme);
      nextTheme = themeManager.getMode();
    }
    let nextSettings = null;
    if (Object.hasOwn(parsed.data, 'settings')) {
      nextSettings = {
        ...parsed.data.settings,
        faviconProvider: normalizeFaviconProvider(parsed.data.settings?.faviconProvider),
      };
      if (nextSettings.language) {
        setTranslateLang(nextSettings.language);
        localStorage.setItem(LANG_STORAGE_KEY, nextSettings.language);
      }
      setFaviconProvider(nextSettings.faviconProvider);
      nextSettings.glassTint = applyGlassTint(nextSettings.glassTint);
      await applyWallpaper(nextSettings.wallpaper);
    }
    emit('restored', { settings: nextSettings, theme: nextTheme });
    proxy?.$message?.success(proxy.$t('backupImportSuccess'));
  } catch (error) {
    proxy?.$message?.error(
      proxy.$t(error?.message === 'backupInvalidFile' ? 'backupInvalidFile' : 'backupImportError')
    );
  } finally {
    event.target.value = '';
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
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 14px;

  &:last-child {
    border-bottom: none;
  }
}

.setting-copy {
  min-width: 0;
}

.setting-label {
  color: var(--text-main);
  font-size: 14px;
  font-weight: 600;
}

.backup-secret-label {
  font-size: 13px;
  font-weight: 560;
}

.setting-hint {
  margin-top: 2px;
  color: var(--text-sub);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.45;

  &.is-warning {
    color: var(--status-error);
  }
}

.backup-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  min-width: 0;
}

.btn-inline-icon {
  flex: 0 0 auto;
  margin-right: 5px;
}

@media (max-width: 760px) {
  .backup-row {
    align-items: stretch;
    grid-template-columns: 1fr;
    min-height: 0;
    padding: 11px 13px;
    gap: 8px;
  }

  .backup-actions {
    justify-content: flex-start;
  }

  .backup-secret-row {
    padding: 11px 13px;
  }
}
</style>
