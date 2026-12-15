<template>
  <section class="settings-section">
    <div class="webdav-content">
      <div class="webdav-card webdav-form-card glass-inset">
        <div class="webdav-card-title">{{ $t('webdavConfigTitle') }}</div>

        <div class="webdav-field">
          <div class="webdav-field-label">{{ $t('webdavHost') }}</div>
          <GlassInput
            v-model:value="webdavForm.host"
            :aria-label="$t('webdavHost')"
            class="command-input"
            :placeholder="$t('webdavHostPlaceholder')"
            @update:value="markWebdavFormDirty"
          />
        </div>

        <div class="webdav-field-row">
          <div class="webdav-field">
            <div class="webdav-field-label">{{ $t('webdavUsername') }}</div>
            <GlassInput
              v-model:value="webdavForm.username"
              :aria-label="$t('webdavUsername')"
              class="command-input"
              :placeholder="$t('webdavUsernamePlaceholder')"
              @update:value="markWebdavFormDirty"
            />
          </div>

          <div class="webdav-field">
            <div class="webdav-field-label">{{ $t('webdavPassword') }}</div>
            <GlassInput
              v-model:value="webdavForm.password"
              :aria-label="$t('webdavPassword')"
              password
              class="command-input"
              :placeholder="$t('webdavPasswordPlaceholder')"
              @update:value="markWebdavFormDirty"
            />
          </div>
        </div>

        <div class="webdav-switch-row">
          <div>
            <div class="webdav-field-label webdav-switch-title">{{ $t('webdavAutoSync') }}</div>
            <div class="webdav-hint">{{ $t('webdavAutoSyncHint') }}</div>
          </div>
          <GlassSwitch
            v-model:checked="webdavForm.autoSync"
            :aria-label="$t('webdavAutoSync')"
            @change="markWebdavFormDirty"
          />
        </div>

        <div class="webdav-actions">
          <GlassButton type="primary" class="webdav-button" :loading="savingConfig" @click="handleSaveWebdavConfig">
            {{ $t('saveWebdavConfig') }}
          </GlassButton>
          <GlassButton class="webdav-button" :loading="testingWebdav" @click="handleTestWebdav">
            {{ $t('testWebdavConnection') }}
          </GlassButton>
          <GlassButton
            class="webdav-button"
            :loading="uploadingWebdav"
            :disabled="testingWebdav || savingConfig"
            @click="handleUploadWebdav"
          >
            {{ $t('syncNow') }}
          </GlassButton>
        </div>

        <div class="webdav-hint">{{ $t('webdavFixedFileHint') }}</div>
        <div class="webdav-hint" data-testid="webdav-plaintext-note">{{ $t('webdavPlaintextHint') }}</div>
        <div class="webdav-hint">{{ $t('syncUpgradeHint') }}</div>
      </div>

      <div class="webdav-card glass-inset">
        <div class="webdav-card-title">{{ $t('webdavStatusTitle') }}</div>
        <SyncStatus :status="webdavStatus" inline />
        <div class="status-line">
          <span class="status-key">{{ $t('webdavConfigured') }}</span>
          <span class="status-value" :class="{ ok: webdavStatus.configured, muted: !webdavStatus.configured }">
            {{ webdavStatus.configured ? $t('configuredYes') : $t('configuredNo') }}
          </span>
        </div>
        <div class="status-line">
          <span class="status-key">{{ $t('webdavAutoSync') }}</span>
          <span class="status-value" :class="{ ok: webdavForm.autoSync, muted: !webdavForm.autoSync }">
            {{ webdavForm.autoSync ? $t('enabled') : $t('disabled') }}
          </span>
        </div>
        <div class="status-line">
          <span class="status-key">{{ $t('webdavSyncItems') }}</span>
          <span class="status-value">{{ syncedItemsText }}</span>
        </div>
        <div class="status-line">
          <span class="status-key">{{ $t('lastSyncTime') }}</span>
          <span class="status-value" :class="{ muted: !lastSyncTimeText }">
            {{ lastSyncTimeText || $t('noSyncRecord') }}
          </span>
        </div>
        <div v-if="lastRemoteUpdatedText" class="status-line">
          <span class="status-key">{{ $t('lastRemoteUpdatedAt') }}</span>
          <span class="status-value">{{ lastRemoteUpdatedText }}</span>
        </div>
        <div v-if="webdavStatus.state.conflicts?.length" class="sync-history">
          <div class="webdav-card-title">{{ $t('syncHistory') }}</div>
          <p class="webdav-hint">{{ $t('syncHistoryHint') }}</p>
          <div v-for="entry in webdavStatus.state.conflicts" :key="entry.id" class="status-line">
            <span class="status-key">{{ conflictLabel(entry) }}</span>
            <GlassButton :disabled="restoringConflict" @click="restoreConflict(entry.id)">{{
              $t('syncRestore')
            }}</GlassButton>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, getCurrentInstance, onMounted, onUnmounted, ref } from 'vue';
import { getTranslateLang } from '../locales/index.js';
import { originPatternForUrl, requestOriginPermission } from '../shared/permissions.js';
import { storage, webdavSync } from '../shared/index.js';
import GlassButton from '../shared/GlassButton.vue';
import GlassInput from '../shared/GlassInput.vue';
import GlassSwitch from '../shared/GlassSwitch.vue';
import SyncStatus from '../sync/SyncStatus.vue';

const { proxy } = getCurrentInstance();
let unsubscribeStorage = null;

const webdavForm = ref({
  host: '',
  username: '',
  password: '',
  autoSync: false,
});

const webdavStatus = ref({
  configured: false,
  config: {
    host: '',
    username: '',
    password: '',
    autoSync: false,
  },
  state: {
    lastSyncAt: null,
    lastSyncType: 'idle',
    lastSyncResult: 'idle',
    lastSyncMessage: '',
    lastRemoteUpdatedAt: null,
  },
  items: [],
});

const savingConfig = ref(false);
const testingWebdav = ref(false);
const uploadingWebdav = ref(false);
const restoringConflict = ref(false);
const webdavFormDirty = ref(false);

const HIDDEN_SYNC_ITEMS = new Set(['schemaVersion']);

const formatTime = (timestamp) => {
  if (!timestamp) return '';
  return new Date(timestamp).toLocaleString();
};

const refreshWebdavStatus = async () => {
  const nextStatus = await webdavSync.getStatus();
  webdavStatus.value = nextStatus;
  if (webdavFormDirty.value) return;
  webdavForm.value = {
    host: nextStatus.config.host || '',
    username: nextStatus.config.username || '',
    password: nextStatus.config.password || '',
    autoSync: !!nextStatus.config.autoSync,
  };
};

const markWebdavFormDirty = () => {
  webdavFormDirty.value = true;
};

const showSyncMessage = (state) => {
  if (!state) return;
  if (state.lastSyncResult === 'success') {
    proxy?.$message?.success(proxy.$t(state.lastSyncMessageKey || 'webdavActionSuccess'));
    return;
  }
  if (state.lastSyncResult === 'error') {
    proxy?.$message?.error(proxy.$t(state.lastSyncMessageKey || 'webdavActionFailed'));
  }
};

const persistCurrentWebdavForm = async () => {
  const savedConfig = await webdavSync.saveConfig({ ...webdavForm.value });
  webdavFormDirty.value = false;
  webdavForm.value = {
    host: savedConfig.host || '',
    username: savedConfig.username || '',
    password: savedConfig.password || '',
    autoSync: !!savedConfig.autoSync,
  };
};

const ensureWebdavPermission = () => {
  const host = webdavForm.value.host.trim();
  return originPatternForUrl(host) ? requestOriginPermission(host) : true;
};

const handleSaveWebdavConfig = async () => {
  savingConfig.value = true;
  try {
    const granted = await ensureWebdavPermission();
    if (!granted) {
      proxy?.$message?.error(proxy.$t('syncPermissionDenied'));
      return;
    }
    await persistCurrentWebdavForm();
    await refreshWebdavStatus();
    proxy?.$message?.success(proxy.$t('webdavConfigSaved'));
  } catch (error) {
    proxy?.$message?.error(error?.message || proxy.$t('webdavConfigSaveFailed'));
  } finally {
    savingConfig.value = false;
  }
};

const handleTestWebdav = async () => {
  testingWebdav.value = true;
  try {
    const granted = await ensureWebdavPermission();
    if (!granted) {
      proxy?.$message?.error(proxy.$t('syncPermissionDenied'));
      return;
    }
    await persistCurrentWebdavForm();
    const state = await webdavSync.testConnection();
    await refreshWebdavStatus();
    showSyncMessage(state);
  } catch (error) {
    proxy?.$message?.error(proxy.$t(error?.message || 'webdavConnectionFailed'));
  } finally {
    testingWebdav.value = false;
  }
};

const handleUploadWebdav = async () => {
  uploadingWebdav.value = true;
  try {
    const granted = await ensureWebdavPermission();
    if (!granted) {
      proxy?.$message?.error(proxy.$t('syncPermissionDenied'));
      return;
    }
    await persistCurrentWebdavForm();
    const state = await webdavSync.upload();
    await refreshWebdavStatus();
    showSyncMessage(state);
  } catch (error) {
    proxy?.$message?.error(proxy.$t(error?.message || 'webdavUploadFailed'));
  } finally {
    uploadingWebdav.value = false;
  }
};

const conflictLabel = (entry) => {
  if (entry.key.startsWith('workspace:')) return entry.value?.name || proxy.$t('syncItemWorkspaces');
  const labels = {
    settings: 'syncItemSettings',
    translationConfig: 'syncItemTranslationConfig',
    pinnedBookmarks: 'syncItemPinnedBookmarks',
    theme: 'syncItemTheme',
    workspaceSettings: 'syncItemWorkspaceSettings',
  };
  return proxy.$t(labels[entry.key.split(':')[0]] || 'syncHistory');
};

const restoreConflict = async (id) => {
  restoringConflict.value = true;
  try {
    await webdavSync.restore(id);
    await refreshWebdavStatus();
    proxy?.$message?.success(proxy.$t('syncRestored'));
  } catch (error) {
    proxy?.$message?.error(proxy.$t(error?.message || 'webdavActionFailed'));
  } finally {
    restoringConflict.value = false;
  }
};

const syncedItemsText = computed(() => {
  const labelMap = {
    settings: proxy.$t('syncItemSettings'),
    pinnedBookmarks: proxy.$t('syncItemPinnedBookmarks'),
    workspaceSettings: proxy.$t('syncItemWorkspaceSettings'),
    workspaces: proxy.$t('syncItemWorkspaces'),
    translationConfig: proxy.$t('syncItemTranslationConfig'),
    theme: proxy.$t('syncItemTheme'),
  };
  const visibleItems = (webdavStatus.value.items || []).filter((item) => !HIDDEN_SYNC_ITEMS.has(item));
  const sep = getTranslateLang() === 'en' ? ', ' : '、';

  return visibleItems.length
    ? visibleItems.map((item) => labelMap[item] || item).join(sep)
    : proxy.$t('webdavNoSyncItems');
});

const lastSyncTimeText = computed(() => formatTime(webdavStatus.value.state?.lastSyncAt));
const lastRemoteUpdatedText = computed(() => formatTime(webdavStatus.value.state?.lastRemoteUpdatedAt));

onMounted(async () => {
  unsubscribeStorage = storage.subscribe(async ({ keys }) => {
    if (keys.some((key) => ['webdavConfig', 'webdavSyncState'].includes(key))) {
      await refreshWebdavStatus();
    }
  });
  await refreshWebdavStatus();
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
  gap: 12px;
  max-width: 100%;
}

.webdav-content {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(240px, 0.85fr);
  gap: 14px;
  align-items: start;
}

.webdav-card {
  width: 100%;
  max-width: none;
  border-radius: 14px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.webdav-card-title {
  color: var(--text-main);
  font-size: 14px;
  font-weight: 650;
}

.webdav-field-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.webdav-field {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.webdav-field-label {
  color: var(--text-sub);
  font-size: 12px;
  font-weight: 550;
}

.webdav-switch-title {
  color: var(--text-main);
  font-size: 13px;
  font-weight: 600;
}

.webdav-hint {
  color: var(--text-sub);
  font-size: 12px;
  line-height: 1.45;
}

.webdav-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-top: 1px solid var(--glass-separator);
  border-bottom: 1px solid var(--glass-separator);
}

.webdav-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.webdav-button {
  height: 32px;
  border-radius: 999px;
  padding: 0 14px;
  font-size: 12.5px;
  font-weight: 600;
}

.sync-history {
  :deep(.glass-button) {
    min-height: 40px;
  }
  min-width: 0;
  margin-top: 16px;
  .status-key {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.status-line {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 16px;
  min-height: 30px;
  padding: 6px 0;
  border-top: 1px solid var(--glass-separator);

  &:first-of-type {
    border-top: none;
  }
}

.status-key {
  color: var(--text-sub);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.4;
}

.status-value {
  color: var(--text-main);
  font-size: 12px;
  font-weight: 550;
  line-height: 1.4;
  text-align: right;
  display: flex;
  align-items: center;
  justify-content: flex-end;

  &.ok {
    color: var(--status-ok);
  }

  &.muted {
    color: var(--text-muted);
  }

  &.error {
    color: var(--status-error);
  }
}

.command-input {
  width: 100%;
  max-width: none;
}

@media (max-width: 760px) {
  .webdav-content {
    grid-template-columns: 1fr;
  }

  .webdav-field-row {
    grid-template-columns: 1fr;
  }
}
</style>
