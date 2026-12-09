<template>
  <div class="timestamp-widget" :class="[sizeClass, densityClass]">
    <template v-if="size === 'large'">
      <div class="ts-stage-head">
        <span class="ts-stage-title">{{ headerTitle }}</span>
        <span v-if="parsed.empty" class="ts-unit-pill glass-chip">{{ unitShortLabel }}</span>
        <button
          v-else
          type="button"
          class="ts-live-chip glass-control"
          :class="{ copied: copiedTarget === 'liveChip', 'is-ms': isMilliseconds }"
          :title="$t('widgetTimestampCopyHint')"
          @click="handleCopyLiveChip"
        >
          <svg
            v-if="copiedTarget === 'liveChip'"
            class="ts-icon-sm"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.4"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
          <span>{{ copiedTarget === 'liveChip' ? $t('widgetTimestampCopied') : currentTimestamp }}</span>
        </button>
      </div>

      <button
        v-if="parsed.empty || parsed.valid"
        type="button"
        class="ts-stage-btn glass-row"
        :class="{ 'is-idle': parsed.empty, 'is-converted': parsed.valid }"
        :title="$t('widgetTimestampCopyHint')"
        @click="handleCopyStage"
      >
        <span class="ts-stage-hero-row">
          <span
            class="ts-stage-hero"
            :class="{
              'is-ms': parsed.empty && isMilliseconds,
              'is-time': parsed.valid,
              'has-fraction': parsed.valid && hasFractionMs,
            }"
          >
            {{ parsed.empty ? currentTimestamp : parsed.timePart }}
          </span>
          <span v-if="parsed.valid" class="ts-stage-detected">{{ detectedUnitLabel }}</span>
        </span>

        <span class="ts-stage-foot">
          <span class="ts-stage-sub">
            <template v-if="parsed.empty">{{ liveDateTimePreview }}</template>
            <template v-else>{{ parsed.datePart }} · {{ parsed.utcOffsetLabel }}</template>
          </span>
          <span class="ts-copy-indicator" :class="{ copied: copiedTarget === 'stage' }">
            <svg
              v-if="copiedTarget === 'stage'"
              class="ts-icon-sm"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.4"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span v-if="copiedTarget === 'stage'" class="ts-copied-text">{{ $t('widgetTimestampCopied') }}</span>
            <svg
              v-else
              class="ts-icon ts-copy-icon glass-ink"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <rect x="9" y="9" width="13" height="13" rx="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
          </span>
        </span>
      </button>

      <div v-else class="ts-stage-invalid">
        <span class="ts-stage-hero is-invalid">--:--:--</span>
        <span class="ts-stage-error">{{ $t('widgetTimestampInvalid') }}</span>
      </div>

      <div class="ts-input-pill glass-field" data-widget-no-drag>
        <input
          ref="inputRef"
          v-model="rawInput"
          type="text"
          inputmode="numeric"
          class="ts-input"
          :placeholder="$t('widgetTimestampInputPlaceholder')"
          :aria-label="$t('widgetTimestampInputPlaceholder')"
          autocomplete="off"
          spellcheck="false"
          @pointerdown.stop
          @keydown.esc.stop="handleInputEscape"
        />
        <button
          v-if="rawInput"
          type="button"
          class="ts-clear-btn"
          :aria-label="$t('translationClear')"
          data-widget-no-drag
          @pointerdown.stop
          @click.stop="rawInput = ''"
        >
          ×
        </button>
      </div>
    </template>

    <template v-else>
      <button type="button" class="ts-wide-trigger" :title="$t('widgetTimestampCopyHint')" @click="handleCopyCurrent">
        <div class="ts-wide-head">
          <span class="ts-wide-title">
            <svg
              class="ts-title-icon glass-ink"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <polyline points="12 7 12 12 15 14" />
            </svg>
            <span class="ts-title-text">{{ headerTitle }}</span>
          </span>
          <span class="ts-wide-status" :class="{ copied: copiedTarget === 'current' }">
            {{ copiedTarget === 'current' ? $t('widgetTimestampCopied') : unitShortLabel }}
          </span>
        </div>

        <div class="ts-wide-body">
          <span class="ts-wide-value" :class="{ 'is-ms': isMilliseconds }">{{ currentTimestamp }}</span>
          <span class="ts-copy-badge" :class="{ copied: copiedTarget === 'current' }">
            <svg
              v-if="copiedTarget === 'current'"
              class="ts-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.3"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <svg
              v-else
              class="ts-icon glass-ink"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <rect x="9" y="9" width="13" height="13" rx="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
          </span>
        </div>
      </button>
    </template>
  </div>
</template>

<script setup>
import { computed, onUnmounted, ref } from 'vue';
import { translate as t } from '../locales/index.js';
import {
  TIMESTAMP_UNITS,
  copyTextToClipboard,
  formatDateTimeString,
  getCurrentTimestampText,
  normalizeTimestampProps,
  parseAndFormatTimestamp,
} from './timestamp.js';
import { useTimestampNow } from './useTimestampNow.js';

const props = defineProps({
  widgetProps: {
    type: Object,
    default: () => ({}),
  },
  size: {
    type: String,
    default: 'wide',
  },
  gridDensity: {
    type: String,
    default: 'comfortable',
  },
});

const normalized = computed(() => normalizeTimestampProps(props.widgetProps));
const isMilliseconds = computed(() => normalized.value.unit === TIMESTAMP_UNITS.MILLISECONDS);
const nowMs = useTimestampNow(() => isMilliseconds.value);

const rawInput = ref('');
const inputRef = ref(null);
const copiedTarget = ref('');
let copiedTimer = null;

const sizeClass = computed(() => (props.size === 'large' ? 'size-large' : 'size-wide'));
const densityClass = computed(() => `density-${props.gridDensity || 'comfortable'}`);

const headerTitle = computed(() => normalized.value.customLabel || t('widgetTimestamp'));
const unitShortLabel = computed(() => (isMilliseconds.value ? 'ms' : 's'));
const currentTimestamp = computed(() => getCurrentTimestampText(normalized.value.unit, nowMs.value));
const liveDateTimePreview = computed(() => formatDateTimeString(new Date(nowMs.value), false));
const parsed = computed(() => parseAndFormatTimestamp(rawInput.value));
const hasFractionMs = computed(() => parsed.value.valid && parsed.value.timePart.includes('.'));

const detectedUnitLabel = computed(() => {
  switch (parsed.value.detectedUnit) {
    case 'milliseconds':
      return 'ms';
    case 'microseconds':
      return 'μs';
    case 'nanoseconds':
      return 'ns';
    default:
      return 's';
  }
});

const markCopied = (target) => {
  copiedTarget.value = target;
  clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => {
    copiedTarget.value = '';
  }, 1500);
};

const handleCopyCurrent = async () => {
  if (await copyTextToClipboard(currentTimestamp.value)) {
    markCopied('current');
  }
};

const handleCopyLiveChip = async () => {
  if (await copyTextToClipboard(currentTimestamp.value)) {
    markCopied('liveChip');
  }
};

const handleCopyStage = async () => {
  const value = parsed.value.empty ? currentTimestamp.value : parsed.value.valid ? parsed.value.formatted : '';
  if (!value) return;
  if (await copyTextToClipboard(value)) {
    markCopied('stage');
  }
};

const handleInputEscape = () => {
  if (rawInput.value) {
    rawInput.value = '';
  } else {
    inputRef.value?.blur?.();
  }
};

onUnmounted(() => {
  clearTimeout(copiedTimer);
});
</script>

<style scoped lang="less">
.timestamp-widget {
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  color: var(--text-main);
  text-align: left;
}

/* 2x1 wide layout */
.ts-wide-trigger {
  width: 100%;
  height: 100%;
  min-width: 0;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  text-align: left;
  cursor: pointer;
}

.ts-wide-head,
.ts-wide-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}

.ts-wide-title {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  flex: 1;
}

.ts-title-icon {
  width: 13px;
  height: 13px;
  flex: 0 0 13px;
  color: var(--text-sub);
}

.ts-title-text {
  min-width: 0;
  font-size: 12.5px;
  font-weight: 650;
  line-height: 1.2;
  color: var(--text-main);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ts-wide-status {
  color: var(--text-sub);
  font-size: 10.5px;
  font-weight: 560;
  line-height: 1.2;
  white-space: nowrap;
  flex: 0 0 auto;
  font-variant-numeric: tabular-nums;

  &.copied {
    color: var(--status-ok);
  }
}

.ts-wide-body {
  align-items: baseline;
}

.ts-wide-value {
  min-width: 0;
  font-size: 21px;
  font-weight: 700;
  line-height: 1.05;
  letter-spacing: -0.025em;
  font-variant-numeric: tabular-nums;
  color: var(--text-main);

  &.is-ms {
    font-size: 16px;
    letter-spacing: -0.03em;
  }
}

.ts-copy-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--text-sub);
  opacity: 0.58;
  flex: 0 0 auto;
  transition:
    color var(--glass-dur) var(--glass-ease),
    opacity var(--glass-dur) var(--glass-ease);

  &.copied {
    color: var(--status-ok);
    opacity: 1;
  }
}

.ts-wide-trigger:hover .ts-copy-badge:not(.copied) {
  color: var(--text-main);
  opacity: 0.95;
}

.ts-icon {
  width: 13px;
  height: 13px;
  flex: 0 0 13px;
}

.ts-icon-sm {
  width: 11px;
  height: 11px;
  flex: 0 0 11px;
}

/* 2x2 stage swap layout */
.size-large {
  padding: 2px;
}

.ts-stage-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
  min-height: 22px;
}

.ts-stage-title {
  min-width: 0;
  flex: 1;
  font-size: 13px;
  font-weight: 620;
  line-height: 1.2;
  color: var(--text-sub);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ts-unit-pill,
.ts-live-chip {
  flex: 0 0 auto;
  border-radius: 999px;
  font-family: inherit;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  line-height: 1;
}

.ts-unit-pill {
  padding: 4px 8px;
  font-size: 10.5px;
  font-weight: 600;
  color: var(--text-sub);
}

.ts-live-chip {
  padding: 4px 8px;
  font-size: 10.5px;
  font-weight: 600;
  color: var(--text-main);

  &.is-ms {
    padding: 4px 7px;
    font-size: 9.5px;
    letter-spacing: -0.02em;
  }

  &.copied {
    color: var(--status-ok);
  }
}

.ts-stage-btn,
.ts-stage-invalid {
  width: calc(100% + 12px);
  margin: auto -6px;
  padding: 8px 6px;
  border: none;
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 5px;
  text-align: left;
  min-width: 0;
}

.ts-stage-btn {
  background-color: transparent;
  color: inherit;
  cursor: pointer;

  &:active {
    opacity: 0.88;
  }
}

.ts-stage-hero-row {
  width: 100%;
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 5px;
}

.ts-stage-hero {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 23px;
  font-weight: 700;
  line-height: 1.04;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
  color: var(--text-main);

  &.is-ms {
    font-size: 17.5px;
    letter-spacing: -0.035em;
  }

  &.is-time {
    font-size: 27px;
    letter-spacing: -0.035em;
  }

  &.has-fraction {
    font-size: 19.5px;
    letter-spacing: -0.035em;
  }

  &.is-invalid {
    font-size: 25px;
    color: var(--text-muted);
    letter-spacing: 0.04em;
  }
}

.ts-stage-detected {
  flex: 0 0 auto;
  font-size: 10.5px;
  font-weight: 620;
  color: var(--text-sub);
  font-variant-numeric: tabular-nums;
}

.ts-stage-foot {
  width: 100%;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.ts-stage-sub {
  min-width: 0;
  flex: 1;
  font-size: 11px;
  font-weight: 520;
  line-height: 1.2;
  color: var(--text-sub);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ts-stage-error {
  font-size: 11px;
  font-weight: 560;
  line-height: 1.25;
  color: var(--status-error);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ts-copy-indicator {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: 0 0 auto;
  color: var(--text-sub);
  opacity: 0.48;
  transition:
    color var(--glass-dur) var(--glass-ease),
    opacity var(--glass-dur) var(--glass-ease);

  &.copied {
    color: var(--status-ok);
    opacity: 1;
  }
}

.ts-stage-btn:hover .ts-copy-indicator:not(.copied) {
  color: var(--text-main);
  opacity: 0.92;
}

.ts-copied-text {
  font-size: 10.5px;
  font-weight: 600;
}

.ts-input-pill {
  width: 100%;
  height: 30px;
  flex: 0 0 auto;
  border-radius: 999px;
  padding: 0 6px 0 11px;
  border-color: var(--glass-separator);
  box-shadow: inset 0 1px 2px var(--glass-separator);
  display: flex;
  align-items: center;
  gap: 4px;
  cursor: text;
}

.ts-input {
  width: 100%;
  min-width: 0;
  flex: 1;
  height: 100%;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text-main);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 560;
  font-variant-numeric: tabular-nums;
  user-select: text;
  -webkit-user-select: text;

  &::placeholder {
    color: var(--text-muted);
    font-size: 11px;
    font-weight: 460;
  }
}

.ts-clear-btn {
  width: 18px;
  height: 18px;
  flex: 0 0 18px;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--text-sub);
  font-size: 13px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;

  &:hover {
    background: var(--glass-row-hover);
    color: var(--text-main);
  }
}

.density-compact {
  .ts-wide-value {
    font-size: 18px;

    &.is-ms {
      font-size: 13.5px;
    }
  }

  .ts-stage-title {
    font-size: 11.5px;
  }

  .ts-unit-pill,
  .ts-live-chip {
    padding: 3px 6px;
    font-size: 9.5px;

    &.is-ms {
      font-size: 8.5px;
    }
  }

  .ts-stage-hero {
    font-size: 19px;

    &.is-ms {
      font-size: 14.5px;
    }

    &.is-time {
      font-size: 23px;
    }

    &.has-fraction {
      font-size: 16.5px;
    }

    &.is-invalid {
      font-size: 21px;
    }
  }

  .ts-stage-sub,
  .ts-stage-error {
    font-size: 9.5px;
  }

  .ts-input-pill {
    height: 26px;
    padding: 0 5px 0 9px;
  }

  .ts-input {
    font-size: 10.5px;

    &::placeholder {
      font-size: 10px;
    }
  }
}

.density-spacious {
  .ts-wide-value {
    font-size: 24px;

    &.is-ms {
      font-size: 18.5px;
    }
  }

  .ts-stage-title {
    font-size: 14px;
  }

  .ts-live-chip {
    font-size: 11.5px;

    &.is-ms {
      font-size: 10.5px;
    }
  }

  .ts-stage-hero {
    font-size: 27px;

    &.is-ms {
      font-size: 20.5px;
    }

    &.is-time {
      font-size: 31px;
    }

    &.has-fraction {
      font-size: 23.5px;
    }

    &.is-invalid {
      font-size: 28px;
    }
  }

  .ts-stage-sub,
  .ts-stage-error {
    font-size: 12px;
  }

  .ts-input-pill {
    height: 34px;
    padding: 0 7px 0 12px;
  }

  .ts-input {
    font-size: 12.5px;

    &::placeholder {
      font-size: 12px;
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .ts-copy-badge,
  .ts-copy-indicator {
    transition: none !important;
  }
}
</style>
