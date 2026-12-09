<template>
  <section class="widgets-settings">
    <div v-if="activeWorkspaceName" class="workspace-target">
      <span class="workspace-target-label">{{ $t('widgetsTargetWorkspace') }}</span>
      <span class="workspace-target-name">{{ activeWorkspaceName }}</span>
    </div>

    <div class="widget-catalog glass-inset">
      <article v-for="widget in BUILTIN_WIDGETS" :key="widget.type" class="widget-card">
        <div class="widget-card-preview glass-chip">
          <WorldClockWidget
            v-if="widget.type === WIDGET_TYPES.WORLD_CLOCK"
            :widget-props="previewProps"
            size="wide"
            grid-density="comfortable"
          />
          <TimestampWidget
            v-else-if="widget.type === WIDGET_TYPES.TIMESTAMP"
            :widget-props="timestampPreviewProps"
            size="wide"
            grid-density="comfortable"
          />
          <CountdownWidget
            v-else-if="widget.type === WIDGET_TYPES.COUNTDOWN"
            :widget-props="countdownPreviewProps"
            size="wide"
            grid-density="comfortable"
          />
        </div>
        <div class="widget-card-body">
          <div class="widget-card-title-row">
            <h3 class="widget-card-title">{{ $t(widget.nameKey) }}</h3>
            <span class="widget-size-pill glass-chip">{{ $t('widgetDefaultSizeLabel') }}</span>
          </div>
          <p class="widget-card-desc">{{ $t(widget.descriptionKey) }}</p>
        </div>
        <button
          type="button"
          class="glass-control glass-control-primary widget-add-btn"
          :disabled="!widgetManager || addingType === widget.type"
          @click="handleAddWidget(widget.type)"
        >
          {{ $t('widgetAddToWorkspace') }}
        </button>
      </article>
    </div>

    <div v-if="placedWidgets.length" class="placed-section">
      <h3 class="placed-heading">{{ $t('widgetsPlacedHeading') }}</h3>
      <div class="placed-list glass-inset">
        <div v-for="item in placedWidgets" :key="item.instanceId" class="placed-row">
          <div class="placed-info">
            <span class="placed-name">{{ widgetRowTitle(item) }}</span>
            <span class="placed-meta">
              {{ item.size === 'large' ? $t('widgetSizeLarge') : $t('widgetSizeWide') }}
              <template v-if="item.widgetType === WIDGET_TYPES.COUNTDOWN && item.props?.targetTime">
                · {{ item.props.targetTime }}
              </template>
              <template v-if="item.props?.timezone"> · {{ item.props.timezone }}</template>
            </span>
          </div>
          <div class="placed-actions">
            <button type="button" class="glass-control placed-btn" @click="handleConfigure(item)">
              {{ $t('widgetConfigure') }}
            </button>
            <button
              type="button"
              class="glass-control placed-btn placed-btn-danger"
              @click="handleRemove(item.instanceId)"
            >
              {{ $t('delete') }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, getCurrentInstance, inject, ref, unref } from 'vue';
import { getTranslateLang, translate as t } from '../locales/index.js';
import { BUILTIN_WIDGETS, WIDGET_TYPES, getWidgetDefinition, getWidgetSummaryLabel } from '../widgets/registry.js';
import { getDefaultWorldClockProps } from '../widgets/worldClock.js';
import { getDefaultTimestampProps } from '../widgets/timestamp.js';
import { COUNTDOWN_REPEAT_MODES, getDefaultCountdownProps } from '../widgets/countdown.js';
import WorldClockWidget from '../widgets/WorldClockWidget.vue';
import TimestampWidget from '../widgets/TimestampWidget.vue';
import CountdownWidget from '../widgets/CountdownWidget.vue';

const { proxy } = getCurrentInstance();
const widgetManager = inject('widgetManager', ref(null));
const addingType = ref('');
const previewProps = ref(getDefaultWorldClockProps());
const timestampPreviewProps = ref(getDefaultTimestampProps());
const countdownPreviewProps = ref({
  ...getDefaultCountdownProps(),
  repeat: COUNTDOWN_REPEAT_MODES.WEEKLY,
  weekday: 4,
  targetTime: '15:00',
});

const locale = computed(() => getTranslateLang() || 'en');
const activeWorkspaceName = computed(() => unref(widgetManager.value?.activeWorkspaceName) || '');
const placedWidgets = computed(() => unref(widgetManager.value?.activeWidgets) || []);

const widgetRowTitle = (item) => {
  const def = getWidgetDefinition(item.widgetType);
  const typeLabel = def ? t(def.nameKey) : item.widgetType;
  const summary = getWidgetSummaryLabel(item, locale.value);
  return summary ? `${typeLabel} · ${summary}` : typeLabel;
};

const handleAddWidget = async (widgetType) => {
  const manager = widgetManager.value;
  if (!manager?.addWidget) return;
  addingType.value = widgetType;
  try {
    const added = await manager.addWidget(widgetType);
    if (added) {
      const def = getWidgetDefinition(widgetType);
      const name = def ? t(def.nameKey) : widgetType;
      const notice = t('widgetAddedToast')
        .replace('{name}', name)
        .replace('{workspace}', activeWorkspaceName.value || '');
      proxy?.$message?.success(notice);
    }
  } finally {
    addingType.value = '';
  }
};

const handleConfigure = (item) => {
  widgetManager.value?.configureWidget?.(item);
};

const handleRemove = (instanceId) => {
  widgetManager.value?.removeWidget?.(instanceId);
};
</script>

<style scoped lang="less">
.widgets-settings {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 100%;
}

.workspace-target {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 2px;
}

.workspace-target-label {
  color: var(--text-sub);
  font-size: 12.5px;
  font-weight: 500;
}

.workspace-target-name {
  color: var(--text-main);
  font-size: 13px;
  font-weight: 600;
}

.widget-catalog {
  border-radius: 14px;
  overflow: hidden;
}

.widget-card {
  padding: 12px 14px;
  display: grid;
  grid-template-columns: 180px minmax(0, 1fr) auto;
  align-items: center;
  gap: 16px;
  border-bottom: 1px solid var(--glass-separator);

  &:last-child {
    border-bottom: none;
  }
}

.widget-card-preview {
  width: 180px;
  height: 82px;
  border-radius: var(--glass-radius-tile);
  padding: 10px 12px;
  display: flex;
  align-items: center;
  pointer-events: none;
}

.widget-card-body {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.widget-card-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.widget-card-title {
  margin: 0;
  color: var(--text-main);
  font-size: 14.5px;
  font-weight: 650;
}

.widget-size-pill {
  border-radius: 999px;
  padding: 2px 8px;
  font-size: 11px;
  font-weight: 560;
  color: var(--text-sub);
}

.widget-card-desc {
  margin: 0;
  color: var(--text-sub);
  font-size: 12.5px;
  line-height: 1.45;
}

.widget-add-btn {
  height: 32px;
  border-radius: 999px;
  padding: 0 14px;
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
}

.placed-section {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.placed-heading {
  margin: 0;
  color: var(--text-main);
  font-size: 13.5px;
  font-weight: 650;
}

.placed-list {
  border-radius: 14px;
  overflow: hidden;
}

.placed-row {
  min-height: 46px;
  padding: 8px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border-bottom: 1px solid var(--glass-separator);

  &:last-child {
    border-bottom: none;
  }
}

.placed-info {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.placed-name {
  color: var(--text-main);
  font-size: 13px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.placed-meta {
  color: var(--text-sub);
  font-size: 11.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.placed-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
}

.placed-btn {
  height: 28px;
  border-radius: 999px;
  padding: 0 11px;
  font-size: 12px;
  font-weight: 560;
}

.placed-btn-danger:hover {
  color: var(--status-error);
}

@media (max-width: 640px) {
  .widget-card {
    grid-template-columns: 1fr;
    gap: 10px;
  }

  .widget-card-preview {
    width: 100%;
    max-width: 210px;
  }

  .widget-add-btn {
    justify-self: start;
  }

  .placed-row {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
