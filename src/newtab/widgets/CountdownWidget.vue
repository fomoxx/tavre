<template>
  <div class="countdown-widget" :class="[sizeClass, densityClass, { 'is-expired': snapshot.expired }]">
    <template v-if="size === 'large'">
      <div class="cd-large-head">
        <div class="cd-head-copy">
          <div class="cd-title">{{ displayTitle }}</div>
          <div class="cd-schedule">{{ largeScheduleText }}</div>
        </div>
        <span class="cd-badge-chip glass-chip" :title="snapshot.timezone" aria-hidden="true">
          <svg
            v-if="snapshot.expired"
            class="cd-chip-icon glass-ink"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
          <svg
            v-else-if="snapshot.repeat !== COUNTDOWN_REPEAT_MODES.NONE"
            class="cd-chip-icon glass-ink"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <polyline points="17 1 21 5 17 9" />
            <path d="M3 11V9a4 4 0 0 1 4-4h14" />
            <polyline points="7 23 3 19 7 15" />
            <path d="M21 13v2a4 4 0 0 1-4 4H3" />
          </svg>
          <svg
            v-else
            class="cd-chip-icon glass-ink"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M5 22h14" />
            <path d="M5 2h14" />
            <path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22" />
            <path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2" />
          </svg>
        </span>
      </div>

      <div class="cd-large-hero-wrap">
        <div v-if="snapshot.expired" class="cd-large-ended">
          <span class="cd-ended-label">{{ $t('widgetCountdownEnded') }}</span>
        </div>
        <div v-else-if="snapshot.isSubMinute && !snapshot.showSeconds" class="cd-large-single">
          <span class="cd-hero-num cd-sub-minute">{{ $t('widgetCountdownLessThanMinute') }}</span>
        </div>
        <div v-else-if="snapshot.days > 0" class="cd-large-stacked">
          <div class="cd-large-days-row">
            <span class="cd-hero-num cd-days-num">{{ snapshot.days }}</span>
            <span class="cd-hero-unit">{{ $t('widgetCountdownUnitDay') }}</span>
          </div>
          <div class="cd-large-sub-row">
            <span class="cd-sub-group">
              <span class="cd-sub-num">{{ pad2(snapshot.hours) }}</span>
              <span class="cd-sub-unit">{{ $t('widgetCountdownUnitHour') }}</span>
            </span>
            <span class="cd-sub-group">
              <span class="cd-sub-num">{{ pad2(snapshot.minutes) }}</span>
              <span class="cd-sub-unit">{{ $t('widgetCountdownUnitMinute') }}</span>
            </span>
            <span v-if="snapshot.showSeconds" class="cd-sub-group is-sec">
              <span class="cd-sub-num">{{ pad2(snapshot.seconds) }}</span>
              <span class="cd-sub-unit">{{ $t('widgetCountdownUnitSecond') }}</span>
            </span>
          </div>
        </div>
        <div v-else class="cd-large-inline">
          <span v-if="snapshot.hours > 0" class="cd-hero-group">
            <span class="cd-hero-num">{{ snapshot.hours }}</span>
            <span class="cd-hero-unit">{{ $t('widgetCountdownUnitHour') }}</span>
          </span>
          <span v-if="snapshot.hours > 0 || snapshot.minutes > 0" class="cd-hero-group">
            <span class="cd-hero-num">{{ snapshot.hours > 0 ? pad2(snapshot.minutes) : snapshot.minutes }}</span>
            <span class="cd-hero-unit">{{ $t('widgetCountdownUnitMinute') }}</span>
          </span>
          <span v-if="snapshot.showSeconds" class="cd-hero-group is-sec">
            <span class="cd-hero-num">{{
              snapshot.hours > 0 || snapshot.minutes > 0 ? pad2(snapshot.seconds) : snapshot.seconds
            }}</span>
            <span class="cd-hero-unit">{{ $t('widgetCountdownUnitSecond') }}</span>
          </span>
        </div>
      </div>

      <div class="cd-large-foot">
        <div class="cd-target-primary">{{ snapshot.targetDateLabel }} · {{ snapshot.targetTimeLabel }}</div>
        <div class="cd-target-meta">
          <span v-if="!snapshot.sameTimezoneAsLocal" class="cd-target-local">
            {{ $t('widgetCountdownLocalPrefix') }} {{ snapshot.localDateLabel }} {{ snapshot.localTimeLabel }}
          </span>
          <span v-else class="cd-target-local">{{ snapshot.timezone }}</span>
          <span class="cd-offset">{{ snapshot.offsetLabel }}</span>
        </div>
      </div>
    </template>

    <template v-else>
      <div class="cd-wide-head">
        <div class="cd-wide-title">
          <svg
            class="cd-title-icon glass-ink"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M5 22h14" />
            <path d="M5 2h14" />
            <path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22" />
            <path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2" />
          </svg>
          <span class="cd-title">{{ displayTitle }}</span>
        </div>
        <span class="cd-wide-badge" :class="{ 'is-expired': snapshot.expired }">{{ wideBadgeText }}</span>
      </div>

      <div class="cd-wide-body">
        <span v-if="snapshot.expired" class="cd-wide-ended">{{ $t('widgetCountdownEnded') }}</span>
        <span v-else-if="snapshot.isSubMinute && !snapshot.showSeconds" class="cd-wide-value is-sub-minute">
          {{ $t('widgetCountdownLessThanMinute') }}
        </span>
        <span
          v-else
          class="cd-wide-value"
          :class="{ 'has-days': snapshot.days > 0, 'has-seconds': snapshot.showSeconds }"
        >
          <template v-if="snapshot.days > 0">
            <span class="cd-part">
              <span class="cd-num">{{ snapshot.days }}</span>
              <span class="cd-unit">{{ $t('widgetCountdownUnitDay') }}</span>
            </span>
            <template v-if="snapshot.showSeconds">
              <span class="cd-part cd-clock-hms">
                <span>{{ pad2(snapshot.hours) }}:{{ pad2(snapshot.minutes) }}</span>
                <span class="cd-sec-inline">:{{ pad2(snapshot.seconds) }}</span>
              </span>
            </template>
            <template v-else>
              <span class="cd-part">
                <span class="cd-num">{{ pad2(snapshot.hours) }}</span>
                <span class="cd-unit">{{ $t('widgetCountdownUnitHour') }}</span>
              </span>
              <span class="cd-part">
                <span class="cd-num">{{ pad2(snapshot.minutes) }}</span>
                <span class="cd-unit">{{ $t('widgetCountdownUnitMinute') }}</span>
              </span>
            </template>
          </template>
          <template v-else-if="snapshot.showSeconds">
            <span v-if="snapshot.hours > 0" class="cd-part cd-clock-hms">
              <span>{{ pad2(snapshot.hours) }}:{{ pad2(snapshot.minutes) }}</span>
              <span class="cd-sec-inline">:{{ pad2(snapshot.seconds) }}</span>
            </span>
            <template v-else>
              <span v-if="snapshot.minutes > 0" class="cd-part">
                <span class="cd-num">{{ snapshot.minutes }}</span>
                <span class="cd-unit">{{ $t('widgetCountdownUnitMinute') }}</span>
              </span>
              <span class="cd-part is-sec">
                <span class="cd-num">{{ snapshot.minutes > 0 ? pad2(snapshot.seconds) : snapshot.seconds }}</span>
                <span class="cd-unit">{{ $t('widgetCountdownUnitSecond') }}</span>
              </span>
            </template>
          </template>
          <template v-else>
            <span v-if="snapshot.hours > 0" class="cd-part">
              <span class="cd-num">{{ snapshot.hours }}</span>
              <span class="cd-unit">{{ $t('widgetCountdownUnitHour') }}</span>
            </span>
            <span class="cd-part">
              <span class="cd-num">{{ snapshot.hours > 0 ? pad2(snapshot.minutes) : snapshot.minutes }}</span>
              <span class="cd-unit">{{ $t('widgetCountdownUnitMinute') }}</span>
            </span>
          </template>
        </span>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { getTranslateLang, translate as t } from '../locales/index.js';
import { COUNTDOWN_REPEAT_MODES, getCountdownSnapshot } from './countdown.js';
import { useWorldClockNow } from './useWorldClockNow.js';

const WEEKDAY_KEYS = [
  'widgetCountdownWeekday0',
  'widgetCountdownWeekday1',
  'widgetCountdownWeekday2',
  'widgetCountdownWeekday3',
  'widgetCountdownWeekday4',
  'widgetCountdownWeekday5',
  'widgetCountdownWeekday6',
];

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
const snapshot = computed(() => getCountdownSnapshot(props.widgetProps, now.value, locale.value));

const sizeClass = computed(() => (props.size === 'large' ? 'size-large' : 'size-wide'));
const densityClass = computed(() => `density-${props.gridDensity || 'comfortable'}`);

const pad2 = (value) => String(value).padStart(2, '0');

const displayTitle = computed(() => snapshot.value.title || t('widgetCountdown'));

const repeatSummaryText = computed(() => {
  const snap = snapshot.value;
  switch (snap.repeat) {
    case COUNTDOWN_REPEAT_MODES.DAILY:
      return t('widgetCountdownRepeatDaily');
    case COUNTDOWN_REPEAT_MODES.WEEKLY:
      return `${t('widgetCountdownEveryWeekPrefix')}${t(WEEKDAY_KEYS[snap.weekday])}`;
    case COUNTDOWN_REPEAT_MODES.MONTHLY:
      return t('widgetCountdownEveryMonthTemplate').replace('{day}', String(snap.monthDay));
    case COUNTDOWN_REPEAT_MODES.YEARLY:
      return t('widgetCountdownEveryYearTemplate')
        .replace('{month}', String(snap.month))
        .replace('{day}', String(snap.monthDay));
    default:
      return t('widgetCountdownRepeatNone');
  }
});

const wideBadgeText = computed(() => {
  const snap = snapshot.value;
  if (snap.expired) return t('widgetCountdownEnded');
  if (snap.repeat === COUNTDOWN_REPEAT_MODES.NONE) {
    return snap.targetDate.slice(5).replace('-', '/');
  }
  return repeatSummaryText.value;
});

const largeScheduleText = computed(() => {
  const snap = snapshot.value;
  if (snap.repeat === COUNTDOWN_REPEAT_MODES.NONE) {
    return `${snap.targetDate} ${snap.targetTime}`;
  }
  return `${repeatSummaryText.value} · ${snap.targetTime}`;
});
</script>

<style scoped lang="less">
.countdown-widget {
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

  &.is-expired {
    .cd-wide-ended,
    .cd-ended-label {
      color: var(--text-sub);
    }
  }
}

.cd-wide-head,
.cd-large-head,
.cd-target-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
}

.cd-wide-title {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  flex: 1;
}

.cd-title-icon {
  width: 13px;
  height: 13px;
  flex: 0 0 13px;
  color: var(--text-sub);
}

.cd-title {
  min-width: 0;
  font-size: 12.5px;
  font-weight: 650;
  line-height: 1.2;
  color: var(--text-main);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cd-wide-badge,
.cd-schedule,
.cd-target-primary,
.cd-target-local,
.cd-offset {
  color: var(--text-sub);
  font-size: 10.5px;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cd-wide-badge,
.cd-offset {
  flex: 0 0 auto;
  font-variant-numeric: tabular-nums;
}

.cd-wide-body {
  display: flex;
  align-items: baseline;
  min-width: 0;
}

.cd-wide-value {
  display: inline-flex;
  align-items: baseline;
  flex-wrap: nowrap;
  gap: 5px;
  min-width: 0;
  white-space: nowrap;
  font-size: 22px;
  font-weight: 700;
  line-height: 1.05;
  letter-spacing: -0.025em;
  font-variant-numeric: tabular-nums;
  color: var(--text-main);

  &.has-days {
    font-size: 17px;
    gap: 4px;
  }

  &.has-days.has-seconds {
    font-size: 16.5px;
    gap: 4px;
  }

  &.is-sub-minute {
    font-size: 20px;
  }
}

.cd-wide-ended {
  font-size: 17px;
  font-weight: 680;
  line-height: 1.1;
}

.cd-part {
  display: inline-flex;
  align-items: baseline;
  gap: 1px;

  &.is-sec .cd-num {
    color: var(--text-sub);
    font-weight: 650;
  }
}

.cd-unit {
  font-size: 0.62em;
  font-weight: 560;
  color: var(--text-sub);
  letter-spacing: 0;
}

.cd-clock-hms {
  letter-spacing: -0.02em;
}

.cd-sec-inline {
  color: var(--text-sub);
  font-size: 0.8em;
  font-weight: 620;
}

/* 2x2 large layout */
.size-large {
  padding: 2px;

  .cd-large-head {
    align-items: flex-start;
  }

  .cd-head-copy {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .cd-title {
    font-size: 14px;
  }

  .cd-schedule {
    font-size: 11px;
  }

  .cd-badge-chip {
    width: 28px;
    height: 28px;
    flex: 0 0 28px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .cd-chip-icon {
    width: 14px;
    height: 14px;
    flex-basis: 14px;
  }

  .cd-large-hero-wrap {
    margin: auto 0;
    min-width: 0;
  }

  .cd-large-stacked {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .cd-large-days-row {
    display: flex;
    align-items: baseline;
    gap: 3px;
    line-height: 1;
  }

  .cd-hero-num {
    font-size: 32px;
    font-weight: 720;
    line-height: 1;
    letter-spacing: -0.035em;
    font-variant-numeric: tabular-nums;
    color: var(--text-main);

    &.cd-sub-minute {
      font-size: 26px;
    }
  }

  .cd-hero-unit {
    font-size: 13px;
    font-weight: 580;
    color: var(--text-sub);
  }

  .cd-large-sub-row {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 6px;
    font-variant-numeric: tabular-nums;
  }

  .cd-sub-group {
    display: inline-flex;
    align-items: baseline;
    gap: 1.5px;

    &.is-sec .cd-sub-num {
      color: var(--text-sub);
      font-weight: 620;
    }
  }

  .cd-sub-num {
    font-size: 19px;
    font-weight: 680;
    line-height: 1.05;
    letter-spacing: -0.025em;
    color: var(--text-main);
  }

  .cd-sub-unit {
    font-size: 11px;
    font-weight: 560;
    color: var(--text-sub);
  }

  .cd-large-inline {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 6px;
    font-variant-numeric: tabular-nums;
  }

  .cd-hero-group {
    display: inline-flex;
    align-items: baseline;
    gap: 2px;

    &.is-sec .cd-hero-num {
      font-size: 22px;
      font-weight: 640;
      color: var(--text-sub);
    }
  }

  .cd-ended-label {
    font-size: 22px;
    font-weight: 700;
    line-height: 1.1;
  }

  .cd-large-foot {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }

  .cd-target-primary {
    font-size: 11.5px;
    font-weight: 560;
    color: var(--text-main);
  }

  .cd-target-local {
    min-width: 0;
    flex: 1;
  }
}

.density-compact {
  .cd-wide-value {
    font-size: 18px;

    &.has-days {
      font-size: 14px;
      gap: 3px;
    }

    &.has-days.has-seconds {
      font-size: 13.5px;
      gap: 3px;
    }

    &.is-sub-minute {
      font-size: 16.5px;
    }
  }

  .cd-wide-ended {
    font-size: 14.5px;
  }

  &.size-large {
    .cd-hero-num {
      font-size: 26px;

      &.cd-sub-minute {
        font-size: 21px;
      }
    }

    .cd-sub-num {
      font-size: 15.5px;
    }

    .cd-hero-group.is-sec .cd-hero-num {
      font-size: 18px;
    }

    .cd-ended-label {
      font-size: 18px;
    }
  }
}

.density-spacious {
  .cd-wide-value {
    font-size: 25px;

    &.has-days {
      font-size: 20px;
      gap: 5px;
    }

    &.has-days.has-seconds {
      font-size: 19px;
      gap: 5px;
    }

    &.is-sub-minute {
      font-size: 23px;
    }
  }

  .cd-wide-ended {
    font-size: 20px;
  }

  &.size-large {
    .cd-hero-num {
      font-size: 38px;

      &.cd-sub-minute {
        font-size: 30px;
      }
    }

    .cd-sub-num {
      font-size: 22px;
    }

    .cd-hero-group.is-sec .cd-hero-num {
      font-size: 25px;
    }

    .cd-ended-label {
      font-size: 25px;
    }
  }
}
</style>
