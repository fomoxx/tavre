<template>
  <div v-if="view.visible" class="sync-status" :class="{ 'is-inline': inline }">
    <button
      v-if="!inline"
      ref="trigger"
      type="button"
      class="sync-status-trigger glass-chrome glass-hover"
      :class="`is-${view.tone}`"
      :title="$t(view.label)"
      :aria-label="$t('syncStatusDetails') + ': ' + $t(view.label)"
      :aria-expanded="open"
      aria-haspopup="dialog"
      @click.stop="toggle"
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        aria-hidden="true"
      >
        <path d="M6 17a5 5 0 0 1-1-9.9A7 7 0 0 1 18.8 8 4.5 4.5 0 0 1 19 17" />
        <path v-if="view.busy" d="m9 16 3-3 3 3m-3-3v8" />
        <path v-else-if="view.tone === 'error'" d="M12 13v4m0 3v1" />
        <path v-else-if="view.label === 'syncComplete'" d="m9 18 2 2 4-5" />
        <path v-else d="M9 18h6" />
      </svg>
      <span class="sync-compact-label">{{ $t(view.label) }}</span>
    </button>
    <span v-if="!inline" class="sync-announcement" role="status" aria-live="polite">{{ $t(view.label) }}</span>
    <section
      v-if="inline || open"
      ref="panel"
      class="sync-status-panel"
      :class="{ 'glass-panel': !inline }"
      :role="inline ? 'region' : 'dialog'"
      :aria-label="$t('syncStatusDetails')"
      :aria-busy="view.busy || undefined"
      :tabindex="inline ? undefined : -1"
      @click.stop
      @keydown.esc.stop="close"
    >
      <div class="sync-status-heading">
        <strong>{{ $t(view.label) }}</strong>
        <span v-if="view.busy" class="sync-working" aria-hidden="true"></span>
        <button
          v-if="!inline"
          type="button"
          class="sync-panel-close glass-row"
          :aria-label="$t('close')"
          @click="close"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            aria-hidden="true"
          >
            <path d="m4 4 8 8m0-8-8 8" />
          </svg>
        </button>
      </div>
      <p class="sync-status-detail" role="status" aria-live="polite">{{ $t(view.detail) }}</p>
      <ol v-if="view.busy" class="sync-phases" :aria-label="$t('syncProgress')">
        <li
          v-for="(phase, index) in SYNC_PHASES"
          :key="phase"
          :class="{ done: index < view.stage, current: index === view.stage }"
          :aria-current="index === view.stage ? 'step' : undefined"
        >
          <span aria-hidden="true">{{ index < view.stage ? '✓' : index + 1 }}</span
          >{{ $t(phase) }}
        </li>
      </ol>
      <p v-if="snapshot.state?.lastSyncAt" class="sync-status-meta">
        {{ $t('syncLastSuccess') }} · {{ formatTime(snapshot.state.lastSyncAt) }}
      </p>
      <p
        v-if="
          snapshot.state?.retryAt && snapshot.config?.autoSync && snapshot.state?.lastSyncResult === 'error' && online
        "
        class="sync-status-meta"
      >
        {{ $t('syncRetryAt').replace('{time}', formatTime(snapshot.state.retryAt)) }}
      </p>
      <div class="sync-status-actions">
        <GlassButton v-if="view.retry && !view.busy && online" :loading="retrying" @click="retry">{{
          snapshot.state?.lastSyncResult === 'error' ? $t('syncRetry') : $t('syncNow')
        }}</GlassButton>
        <GlassButton v-if="!inline" @click="openSettings">{{
          snapshot.state?.conflicts?.length ? $t('syncViewHistory') : $t('syncOpenSettings')
        }}</GlassButton>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, ref, onMounted, onUnmounted, nextTick } from 'vue';
import { storage, webdavSync } from './storage.js';
import { SYNC_PHASES, syncPresentation } from './presentation.js';
import GlassButton from '../shared/GlassButton.vue';
import { originPatternForUrl, requestOriginPermission } from '../shared/permissions.js';
const props = defineProps({ status: { type: Object, default: null }, inline: Boolean });
const emit = defineEmits(['settings']);
const ownStatus = ref({}),
  online = ref(navigator.onLine),
  open = ref(false),
  retrying = ref(false),
  trigger = ref(null),
  panel = ref(null);
const snapshot = computed(() => props.status || ownStatus.value);
const view = computed(() => syncPresentation(snapshot.value, online.value));
let unsubscribe;
const refresh = async () => {
  if (!props.status) ownStatus.value = await webdavSync.getStatus();
};
const connectionChanged = () => {
  online.value = navigator.onLine;
};
const close = () => {
  open.value = false;
  trigger.value?.focus();
};
const toggle = async () => {
  open.value = !open.value;
  if (open.value) {
    await nextTick();
    panel.value?.focus();
  }
};
const escape = (event) => {
  if (open.value && event.key === 'Escape') {
    event.stopPropagation();
    close();
  }
};
const outside = (event) => {
  if (open.value && !panel.value?.contains(event.target) && !trigger.value?.contains(event.target)) open.value = false;
};
const openSettings = () => {
  open.value = false;
  emit('settings');
};
const formatTime = (value) =>
  new Date(value).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const retry = async () => {
  const host = snapshot.value?.config?.host || '';
  if (originPatternForUrl(host)) {
    const granted = await requestOriginPermission(host);
    if (!granted) return;
  }
  retrying.value = true;
  try {
    await webdavSync.synchronize();
  } catch {
    /* The durable status supplies the actionable error. */
  } finally {
    retrying.value = false;
    await refresh();
  }
};
onMounted(async () => {
  unsubscribe = storage.subscribe(({ keys }) => {
    if (keys.includes('webdavSyncState') || keys.includes('webdavConfig')) void refresh();
  });
  window.addEventListener('online', connectionChanged);
  window.addEventListener('offline', connectionChanged);
  window.addEventListener('click', outside);
  window.addEventListener('keydown', escape);
  await refresh();
});
onUnmounted(() => {
  unsubscribe?.();
  window.removeEventListener('online', connectionChanged);
  window.removeEventListener('offline', connectionChanged);
  window.removeEventListener('click', outside);
  window.removeEventListener('keydown', escape);
});
</script>

<style scoped lang="less">
.sync-status {
  position: relative;
  min-width: 0;
}
.sync-status-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 40px;
  min-width: 40px;
  padding: 0 12px;
  border-radius: calc(var(--glass-radius-bar) - 1px);
  corner-shape: round;
  color: var(--text-sub);
  cursor: pointer;
  font: inherit;
  font-size: 12px;
}
.sync-status-trigger.is-error {
  color: var(--status-error);
}
.sync-compact-label {
  max-width: 92px;
}
.sync-status-panel {
  position: absolute;
  top: 48px;
  right: 0;
  width: min(320px, calc(100vw - 28px));
  padding: 16px;
  border-radius: var(--glass-radius);
  color: var(--text-main);
  text-align: left;
}
.sync-status-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  strong {
    font-weight: 600;
  }
}
.sync-panel-close {
  display: flex;
  align-items: center;
  justify-content: center;
  margin-left: auto;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  flex: 0 0 40px;
  color: var(--text-sub);
  cursor: pointer;
}
.sync-status-detail {
  margin: 8px 0;
  color: var(--text-sub);
  font-size: 13px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.sync-status-meta {
  margin: 8px 0 0;
  color: var(--text-sub);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  line-height: 1.5;
}
.sync-status-actions :deep(.glass-button) {
  min-height: 40px;
}
.sync-status-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
  &:empty {
    display: none;
  }
}
.sync-working {
  height: 12px;
  width: 12px;
  border: 1.5px solid var(--text-muted);
  border-top-color: var(--text-main);
  border-radius: 50%;
  animation: sync-turn 0.8s linear infinite;
}
.sync-phases {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px 8px;
  padding: 0;
  margin: 16px 0;
  list-style: none;
  li {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    color: var(--text-muted);
    span {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
      border: 1px solid currentColor;
      border-radius: 50%;
      flex: 0 0 20px;
      font-variant-numeric: tabular-nums;
    }
    &.current,
    &.done {
      color: var(--text-main);
    }
    &.current {
      font-weight: 600;
    }
  }
}
.is-inline .sync-status-panel {
  position: static;
  width: auto;
  padding: 0 0 12px;
}
.sync-announcement {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
@keyframes sync-turn {
  to {
    transform: rotate(360deg);
  }
}
@media (max-width: 1100px) {
  .sync-compact-label {
    display: none;
  }
  .sync-status-trigger {
    padding: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .sync-working {
    animation: none;
  }
}
</style>
