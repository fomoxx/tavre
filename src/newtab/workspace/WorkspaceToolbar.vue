<template>
  <div class="workspace-toolbar">
    <div class="toolbar-left">
      <SyncStatus @settings="$emit('sync-settings')" />
      <button
        v-glass-lens
        type="button"
        class="icon-btn glass-chrome glass-hover"
        aria-haspopup="dialog"
        :title="$t('settings')"
        @click="$emit('settings')"
      >
        <svg
          class="glass-ink"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <circle cx="12" cy="12" r="3"></circle>
          <path
            d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33A1.65 1.65 0 0 0 14 21a2 2 0 0 1-4 0 1.65 1.65 0 0 0-1.08-1.54 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82A1.65 1.65 0 0 0 3 14a2 2 0 0 1 0-4 1.65 1.65 0 0 0 1.54-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33A1.65 1.65 0 0 0 10 3a2 2 0 0 1 4 0 1.65 1.65 0 0 0 1.08 1.54 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82A1.65 1.65 0 0 0 21 10a2 2 0 0 1 0 4 1.65 1.65 0 0 0-1.6 1z"
          ></path>
        </svg>
      </button>
    </div>
  </div>
</template>

<script setup>
import SyncStatus from '../sync/SyncStatus.vue';

defineEmits(['settings', 'sync-settings']);
</script>

<style scoped lang="less">
.workspace-toolbar {
  width: auto;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  min-height: 44px;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.icon-btn {
  width: 38px;
  height: 38px;
  flex: 0 0 38px;
  border-radius: calc(var(--glass-radius-bar) - 2px);
  corner-shape: round;
  color: var(--text-sub);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;

  &:hover {
    color: var(--text-main);
  }
}

@media (max-width: 720px) {
  .workspace-toolbar {
    min-height: 38px;
  }
}
</style>
