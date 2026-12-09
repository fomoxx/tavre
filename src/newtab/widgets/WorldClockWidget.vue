<template>
  <div class="world-clock-widget" :class="[sizeClass, densityClass]">
    <template v-if="size === 'large'">
      <div class="wc-large-head">
        <div class="wc-place">
          <div class="wc-city">{{ snapshot.city }}</div>
          <div v-if="snapshot.country" class="wc-country">{{ snapshot.country }}</div>
        </div>
        <span class="wc-day-chip glass-chip" :title="snapshot.offsetLabel" aria-hidden="true">
          <svg
            v-if="snapshot.isDaytime"
            class="wc-celestial-icon glass-ink"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <circle cx="12" cy="12" r="4" />
            <path
              d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"
            />
          </svg>
          <svg
            v-else
            class="wc-celestial-icon glass-ink"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
        </span>
      </div>

      <div class="wc-large-time-wrap">
        <span class="wc-time" :class="{ 'has-seconds': snapshot.showSeconds }">
          <span>{{ snapshot.timeMain }}</span>
          <span v-if="snapshot.showSeconds" class="wc-seconds">:{{ snapshot.timeSeconds }}</span>
        </span>
        <span v-if="snapshot.period" class="wc-period">{{ snapshot.period }}</span>
      </div>

      <div class="wc-large-foot">
        <div class="wc-date">{{ snapshot.dateText }}</div>
        <div class="wc-meta-row">
          <span class="wc-diff">{{ relativeDayDiffLabel }}</span>
          <span class="wc-offset">{{ snapshot.offsetLabel }}</span>
        </div>
      </div>
    </template>

    <template v-else>
      <div class="wc-wide-head">
        <div class="wc-wide-title">
          <svg
            v-if="snapshot.isDaytime"
            class="wc-celestial-icon glass-ink"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="4" />
            <path
              d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"
            />
          </svg>
          <svg
            v-else
            class="wc-celestial-icon glass-ink"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
          <span class="wc-city">{{ snapshot.city }}</span>
        </div>
        <span class="wc-day-diff">{{ shortRelativeLabel }}</span>
      </div>

      <div class="wc-wide-body">
        <div class="wc-wide-time-wrap">
          <span class="wc-time" :class="{ 'has-seconds': snapshot.showSeconds }">
            <span>{{ snapshot.timeMain }}</span>
            <span v-if="snapshot.showSeconds" class="wc-seconds">:{{ snapshot.timeSeconds }}</span>
          </span>
          <span v-if="snapshot.period" class="wc-period">{{ snapshot.period }}</span>
        </div>
        <span class="wc-offset">{{ snapshot.offsetLabel }}</span>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { getTranslateLang, translate as t } from '../locales/index.js';
import { getWorldClockSnapshot } from './worldClock.js';
import { useWorldClockNow } from './useWorldClockNow.js';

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

const now = useWorldClockNow(() => Boolean(props.widgetProps?.showSeconds));
const locale = computed(() => getTranslateLang() || 'en');
const snapshot = computed(() => getWorldClockSnapshot(props.widgetProps, now.value, locale.value));

const sizeClass = computed(() => (props.size === 'large' ? 'size-large' : 'size-wide'));
const densityClass = computed(() => `density-${props.gridDensity || 'comfortable'}`);

const dayWord = computed(() => {
  if (snapshot.value.dayDiff < 0) return t('widgetWorldClockYesterday');
  if (snapshot.value.dayDiff > 0) return t('widgetWorldClockTomorrow');
  return t('widgetWorldClockToday');
});

const shortRelativeLabel = computed(() => {
  if (snapshot.value.diffMinutes === 0) return dayWord.value;
  return `${dayWord.value} ${snapshot.value.diffLabel}`;
});

const relativeDayDiffLabel = computed(() => {
  if (snapshot.value.diffMinutes === 0) {
    return `${dayWord.value} · ${t('widgetWorldClockSameAsLocal')}`;
  }
  return `${dayWord.value} · ${snapshot.value.diffLabel}`;
});
</script>

<style scoped lang="less">
.world-clock-widget {
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  text-align: left;
  pointer-events: none;
  color: var(--text-main);
}

.wc-wide-head,
.wc-wide-body,
.wc-large-head,
.wc-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}

.wc-wide-title {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  flex: 1;
}

.wc-celestial-icon {
  width: 13px;
  height: 13px;
  flex: 0 0 13px;
  color: var(--text-sub);
}

.wc-city {
  min-width: 0;
  font-size: 12.5px;
  font-weight: 650;
  line-height: 1.2;
  color: var(--text-main);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wc-day-diff,
.wc-offset,
.wc-date,
.wc-diff,
.wc-country {
  color: var(--text-sub);
  font-size: 10.5px;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wc-day-diff,
.wc-offset {
  flex: 0 0 auto;
  font-variant-numeric: tabular-nums;
}

.wc-wide-body {
  align-items: baseline;
}

.wc-wide-time-wrap,
.wc-large-time-wrap {
  display: flex;
  align-items: baseline;
  gap: 4px;
  min-width: 0;
}

.wc-time {
  font-size: 24px;
  font-weight: 700;
  line-height: 1;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
  color: var(--text-main);

  &.has-seconds {
    font-size: 21px;
  }
}

.wc-seconds {
  font-size: 0.68em;
  font-weight: 620;
  color: var(--text-sub);
}

.wc-period {
  font-size: 10.5px;
  font-weight: 650;
  letter-spacing: 0.02em;
  color: var(--text-sub);
}

/* 2x2 large layout */
.size-large {
  padding: 2px;

  .wc-large-head {
    align-items: flex-start;
  }

  .wc-place {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .wc-city {
    font-size: 14px;
  }

  .wc-country {
    font-size: 11px;
  }

  .wc-day-chip {
    width: 28px;
    height: 28px;
    flex: 0 0 28px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .wc-celestial-icon {
    width: 14px;
    height: 14px;
    flex-basis: 14px;
  }

  .wc-large-time-wrap {
    margin: auto 0;
    gap: 5px;
  }

  .wc-time {
    font-size: 36px;
    letter-spacing: -0.04em;

    &.has-seconds {
      font-size: 30px;
    }
  }

  .wc-period {
    font-size: 12px;
  }

  .wc-large-foot {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }

  .wc-date {
    font-size: 11.5px;
    font-weight: 560;
    color: var(--text-main);
  }

  .wc-diff {
    min-width: 0;
    flex: 1;
  }
}

/* Compact density adjustment (80px grid -> 148x68 / 148x148 tile) */
.density-compact {
  .wc-time {
    font-size: 21px;

    &.has-seconds {
      font-size: 18px;
    }
  }

  &.size-large .wc-time {
    font-size: 30px;

    &.has-seconds {
      font-size: 25px;
    }
  }
}

/* Spacious density adjustment (112px grid -> 212x100 / 212x212 tile) */
.density-spacious {
  .wc-time {
    font-size: 28px;

    &.has-seconds {
      font-size: 24px;
    }
  }

  &.size-large .wc-time {
    font-size: 42px;

    &.has-seconds {
      font-size: 34px;
    }
  }
}
</style>
