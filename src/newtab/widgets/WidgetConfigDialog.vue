<template>
  <Teleport to="body">
    <CommandDialog
      :visible="visible"
      :title="dialogTitle"
      :confirm-text="$t('confirm')"
      :cancel-text="$t('cancel')"
      :z-index="1100"
      class="widget-config-dialog"
      @update:visible="(value) => emit('update:visible', value)"
      @confirm="handleSave"
      @cancel="handleCancel"
    >
      <div v-if="item?.widgetType === WIDGET_TYPES.WORLD_CLOCK" class="wc-config-body">
        <div class="wc-preview-box glass-inset">
          <div class="wc-preview-label">{{ $t('widgetWorldClockPreview') }}</div>
          <div class="wc-preview-card glass-chip">
            <div class="wc-preview-head">
              <span class="wc-preview-city">{{ previewSnapshot.city }}</span>
              <span class="wc-preview-tz">{{ previewSnapshot.offsetLabel }} · {{ previewSnapshot.timezone }}</span>
            </div>
            <div class="wc-preview-time-row">
              <span class="wc-preview-time">{{ previewSnapshot.fullTime }}</span>
              <span v-if="previewSnapshot.period" class="wc-preview-period">{{ previewSnapshot.period }}</span>
              <span class="wc-preview-date">{{ previewSnapshot.dateText }}</span>
            </div>
          </div>
        </div>

        <div class="wc-field-group">
          <label class="wc-field-label" for="wc-city-search">{{ $t('widgetWorldClockCity') }}</label>
          <input
            id="wc-city-search"
            ref="citySearchInput"
            v-model="cityQuery"
            type="search"
            class="wc-input glass-field"
            :placeholder="$t('widgetWorldClockCityPlaceholder')"
            autocomplete="off"
            @keydown.enter.stop.prevent="selectHighlightedCity"
            @keydown.down.prevent="moveSelection(1)"
            @keydown.up.prevent="moveSelection(-1)"
          />
          <div class="wc-city-hint">
            <span v-if="searchingOnline">{{ $t('widgetWorldClockSearchingOnline') }}</span>
            <span v-else-if="onlineFailed && !mergedCities.length">{{
              $t('widgetWorldClockOfflineFallbackHint')
            }}</span>
            <span v-else>{{ $t('widgetWorldClockOnlineHint') }}</span>
          </div>

          <div class="wc-city-list glass-inset" role="listbox" :aria-label="$t('widgetWorldClockCity')">
            <button
              v-for="(city, index) in mergedCities"
              :key="cityOptionKey(city)"
              type="button"
              role="option"
              class="wc-city-row glass-row"
              :class="{
                selected: isSelectedCity(city),
                highlighted: index === highlightedIndex,
              }"
              :aria-selected="isSelectedCity(city)"
              @click="selectCity(city)"
            >
              <span class="wc-city-row-main">
                <span class="wc-city-row-name">{{ displayCityOptionName(city) }}</span>
                <span class="wc-city-row-sub">
                  {{ displayCityOptionCountry(city) }}
                  <template v-if="displayCityOptionCountry(city)"> · </template>
                  {{ city.timezone }}
                </span>
              </span>
              <span class="wc-city-row-meta">
                <span v-if="city.source === 'online'" class="wc-online-tag glass-chip">{{
                  $t('widgetWorldClockOnlineTag')
                }}</span>
                <span class="wc-city-row-time">{{ cityLiveTime(city) }}</span>
              </span>
            </button>
            <div v-if="!mergedCities.length" class="wc-city-empty">{{ $t('widgetWorldClockNoCityMatch') }}</div>
          </div>
        </div>

        <div class="wc-field-group">
          <label class="wc-field-label" for="wc-custom-label">{{ $t('widgetWorldClockCustomLabel') }}</label>
          <input
            id="wc-custom-label"
            v-model="draft.customLabel"
            type="text"
            maxlength="48"
            class="wc-input glass-field"
            :placeholder="$t('widgetWorldClockCustomLabelPlaceholder')"
            @keydown.enter.stop.prevent="handleSave"
          />
        </div>

        <div class="wc-options glass-inset">
          <div class="wc-option-row">
            <span class="wc-option-label">{{ $t('widgetWorldClock24Hour') }}</span>
            <GlassSwitch :checked="!draft.hour12" @change="(checked) => (draft.hour12 = !checked)" />
          </div>
          <div class="wc-option-row">
            <span class="wc-option-label">{{ $t('widgetWorldClockShowSeconds') }}</span>
            <GlassSwitch v-model:checked="draft.showSeconds" />
          </div>
        </div>
      </div>

      <div v-else-if="item?.widgetType === WIDGET_TYPES.TIMESTAMP" class="wc-config-body">
        <div class="wc-preview-box glass-inset">
          <div class="wc-preview-label">{{ $t('widgetWorldClockPreview') }}</div>
          <div class="wc-preview-card glass-chip">
            <div class="wc-preview-head">
              <span class="wc-preview-city">{{ timestampDraft.customLabel || $t('widgetTimestamp') }}</span>
              <span class="wc-preview-tz">{{
                timestampDraft.unit === TIMESTAMP_UNITS.MILLISECONDS
                  ? $t('widgetTimestampUnitMs')
                  : $t('widgetTimestampUnitSec')
              }}</span>
            </div>
            <div class="wc-preview-time-row">
              <span class="wc-preview-time">{{ timestampPreviewValue }}</span>
            </div>
          </div>
        </div>

        <div class="wc-field-group">
          <label class="wc-field-label" for="ts-custom-label">{{ $t('widgetWorldClockCustomLabel') }}</label>
          <input
            id="ts-custom-label"
            v-model="timestampDraft.customLabel"
            type="text"
            maxlength="48"
            class="wc-input glass-field"
            :placeholder="$t('widgetTimestampCustomLabelPlaceholder')"
            @keydown.enter.stop.prevent="handleSave"
          />
        </div>

        <div class="wc-options glass-inset">
          <div class="wc-option-row">
            <span class="wc-option-label">{{ $t('widgetTimestampUnitLabel') }}</span>
            <div class="ts-unit-segment glass-inset" role="radiogroup" :aria-label="$t('widgetTimestampUnitLabel')">
              <button
                type="button"
                role="radio"
                class="ts-unit-btn glass-row"
                :class="{ active: timestampDraft.unit === TIMESTAMP_UNITS.SECONDS }"
                :aria-checked="timestampDraft.unit === TIMESTAMP_UNITS.SECONDS"
                @click="timestampDraft.unit = TIMESTAMP_UNITS.SECONDS"
              >
                {{ $t('widgetTimestampUnitSec') }}
              </button>
              <button
                type="button"
                role="radio"
                class="ts-unit-btn glass-row"
                :class="{ active: timestampDraft.unit === TIMESTAMP_UNITS.MILLISECONDS }"
                :aria-checked="timestampDraft.unit === TIMESTAMP_UNITS.MILLISECONDS"
                @click="timestampDraft.unit = TIMESTAMP_UNITS.MILLISECONDS"
              >
                {{ $t('widgetTimestampUnitMs') }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div v-else-if="item?.widgetType === WIDGET_TYPES.COUNTDOWN" class="wc-config-body">
        <div class="wc-preview-box glass-inset">
          <div class="wc-preview-label">{{ $t('widgetWorldClockPreview') }}</div>
          <div class="wc-preview-card glass-chip">
            <div class="wc-preview-head">
              <span class="wc-preview-city">{{ countdownPreviewSnapshot.title || $t('widgetCountdown') }}</span>
              <span class="wc-preview-tz">
                {{ countdownPreviewSnapshot.offsetLabel }} · {{ countdownPreviewSnapshot.timezone }}
              </span>
            </div>
            <div class="wc-preview-time-row">
              <span class="wc-preview-time">{{ countdownPreviewValue }}</span>
              <span class="wc-preview-date">
                {{ countdownPreviewSnapshot.targetDateLabel }} · {{ countdownPreviewSnapshot.targetTimeLabel }}
              </span>
            </div>
            <div v-if="!countdownPreviewSnapshot.sameTimezoneAsLocal" class="cd-preview-local">
              {{ $t('widgetCountdownLocalPrefix') }}: {{ countdownPreviewSnapshot.localDateLabel }}
              {{ countdownPreviewSnapshot.localTimeLabel }}
            </div>
          </div>
        </div>

        <div class="wc-field-group">
          <label class="wc-field-label" for="cd-title-input">{{ $t('widgetCountdownTitle') }}</label>
          <input
            id="cd-title-input"
            ref="countdownTitleInput"
            v-model="countdownDraft.title"
            type="text"
            maxlength="48"
            class="wc-input glass-field"
            :placeholder="$t('widgetCountdownTitlePlaceholder')"
            @keydown.enter.stop.prevent="handleSave"
          />
        </div>

        <div class="wc-field-group">
          <span class="wc-field-label">{{ $t('widgetCountdownRepeat') }}</span>
          <div class="cd-repeat-segment glass-inset" role="radiogroup" :aria-label="$t('widgetCountdownRepeat')">
            <button
              v-for="mode in countdownRepeatOptions"
              :key="mode.value"
              type="button"
              role="radio"
              class="cd-repeat-btn glass-row"
              :class="{ active: countdownDraft.repeat === mode.value }"
              :aria-checked="countdownDraft.repeat === mode.value"
              @click="countdownDraft.repeat = mode.value"
            >
              {{ mode.label }}
            </button>
          </div>
        </div>

        <div v-if="countdownDraft.repeat === COUNTDOWN_REPEAT_MODES.NONE" class="cd-schedule-grid">
          <div class="wc-field-group">
            <label class="wc-field-label" for="cd-target-date">{{ $t('widgetCountdownDate') }}</label>
            <input
              id="cd-target-date"
              v-model="countdownDraft.targetDate"
              type="date"
              class="wc-input glass-field"
              @change="syncFieldsFromTargetDate"
            />
          </div>
          <div class="wc-field-group">
            <label class="wc-field-label" for="cd-target-time">{{ $t('widgetCountdownTime') }}</label>
            <input id="cd-target-time" v-model="countdownDraft.targetTime" type="time" class="wc-input glass-field" />
          </div>
        </div>

        <div v-else-if="countdownDraft.repeat === COUNTDOWN_REPEAT_MODES.DAILY" class="wc-field-group">
          <label class="wc-field-label" for="cd-target-time">{{ $t('widgetCountdownTime') }}</label>
          <input id="cd-target-time" v-model="countdownDraft.targetTime" type="time" class="wc-input glass-field" />
        </div>

        <div v-else-if="countdownDraft.repeat === COUNTDOWN_REPEAT_MODES.WEEKLY" class="cd-weekly-block">
          <div class="wc-field-group">
            <span class="wc-field-label">{{ $t('widgetCountdownWeekday') }}</span>
            <div class="cd-weekday-grid" role="radiogroup" :aria-label="$t('widgetCountdownWeekday')">
              <button
                v-for="day in countdownWeekdayOptions"
                :key="day.value"
                type="button"
                role="radio"
                class="cd-weekday-btn glass-row"
                :class="{ selected: countdownDraft.weekday === day.value }"
                :aria-checked="countdownDraft.weekday === day.value"
                @click="countdownDraft.weekday = day.value"
              >
                {{ day.label }}
              </button>
            </div>
          </div>
          <div class="wc-field-group">
            <label class="wc-field-label" for="cd-target-time">{{ $t('widgetCountdownTime') }}</label>
            <input id="cd-target-time" v-model="countdownDraft.targetTime" type="time" class="wc-input glass-field" />
          </div>
        </div>

        <div v-else-if="countdownDraft.repeat === COUNTDOWN_REPEAT_MODES.MONTHLY" class="cd-schedule-block">
          <div class="cd-schedule-grid">
            <div class="wc-field-group">
              <label class="wc-field-label" for="cd-month-day">{{ $t('widgetCountdownMonthDay') }}</label>
              <GlassSelect id="cd-month-day" v-model:value="countdownDraft.monthDay" :options="monthDayOptions" />
            </div>
            <div class="wc-field-group">
              <label class="wc-field-label" for="cd-target-time">{{ $t('widgetCountdownTime') }}</label>
              <input id="cd-target-time" v-model="countdownDraft.targetTime" type="time" class="wc-input glass-field" />
            </div>
          </div>
          <div v-if="countdownDraft.monthDay >= 29" class="cd-field-hint">{{ $t('widgetCountdownMonthDayHint') }}</div>
        </div>

        <div v-else-if="countdownDraft.repeat === COUNTDOWN_REPEAT_MODES.YEARLY" class="cd-yearly-grid">
          <div class="wc-field-group">
            <label class="wc-field-label" for="cd-yearly-month">{{ $t('widgetCountdownMonth') }}</label>
            <GlassSelect
              id="cd-yearly-month"
              v-model:value="countdownDraft.month"
              :options="yearlyMonthOptions"
              @change="clampYearlyDay"
            />
          </div>
          <div class="wc-field-group">
            <label class="wc-field-label" for="cd-yearly-day">{{ $t('widgetCountdownDay') }}</label>
            <GlassSelect id="cd-yearly-day" v-model:value="countdownDraft.monthDay" :options="yearlyDayOptions" />
          </div>
          <div class="wc-field-group">
            <label class="wc-field-label" for="cd-target-time">{{ $t('widgetCountdownTime') }}</label>
            <input id="cd-target-time" v-model="countdownDraft.targetTime" type="time" class="wc-input glass-field" />
          </div>
        </div>

        <div class="wc-field-group">
          <div class="cd-label-row">
            <label class="wc-field-label" for="cd-tz-search">{{ $t('widgetCountdownTimezone') }}</label>
            <span class="cd-current-tz glass-chip">{{ countdownDraft.timezone }}</span>
          </div>
          <div class="cd-tz-presets">
            <button
              v-for="preset in countdownTimezonePresets"
              :key="preset.timezone"
              type="button"
              class="cd-tz-chip glass-row"
              :class="{ selected: countdownDraft.timezone === preset.timezone }"
              @click="selectCountdownTimeZone(preset.timezone)"
            >
              {{ preset.label }}
            </button>
          </div>
          <input
            id="cd-tz-search"
            v-model="tzQuery"
            type="search"
            class="wc-input glass-field"
            :placeholder="$t('widgetCountdownTimezoneSearchPlaceholder')"
            autocomplete="off"
            @keydown.enter.stop.prevent="selectHighlightedTimeZone"
            @keydown.down.prevent="moveTimeZoneSelection(1)"
            @keydown.up.prevent="moveTimeZoneSelection(-1)"
          />
          <div class="wc-city-list cd-tz-list glass-inset" role="listbox" :aria-label="$t('widgetCountdownTimezone')">
            <button
              v-for="(tz, index) in filteredTimeZones"
              :key="tz.timezone"
              type="button"
              role="option"
              class="wc-city-row glass-row"
              :class="{
                selected: countdownDraft.timezone === tz.timezone,
                highlighted: index === tzHighlightedIndex,
              }"
              :aria-selected="countdownDraft.timezone === tz.timezone"
              @click="selectCountdownTimeZone(tz.timezone)"
            >
              <span class="wc-city-row-main">
                <span class="wc-city-row-name">{{ tz.label }}</span>
                <span class="wc-city-row-sub">{{ tz.timezone }}</span>
              </span>
              <span class="wc-city-row-meta">
                <span class="wc-city-row-time">{{ tz.offsetLabel }} · {{ tz.liveTime }}</span>
              </span>
            </button>
            <div v-if="!filteredTimeZones.length" class="wc-city-empty">
              {{ $t('widgetCountdownNoTimezoneMatch') }}
            </div>
          </div>
        </div>

        <div class="wc-options glass-inset">
          <div class="wc-option-row">
            <span class="wc-option-label">{{ $t('widgetCountdownShowSeconds') }}</span>
            <GlassSwitch v-model:checked="countdownDraft.showSeconds" />
          </div>
        </div>
      </div>
    </CommandDialog>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import CommandDialog from '../shared/CommandDialog.vue';
import GlassSelect from '../shared/GlassSelect.vue';
import GlassSwitch from '../shared/GlassSwitch.vue';
import { getTranslateLang, translate as t } from '../locales/index.js';
import { WIDGET_TYPES } from './registry.js';
import {
  getDefaultWorldClockProps,
  getLocalTimeZone,
  getWorldClockSnapshot,
  normalizeWorldClockProps,
  resolveLocalizedCityName,
  resolveLocalizedCountry,
  searchLocalCities,
  searchOnlineCities,
} from './worldClock.js';
import {
  TIMESTAMP_UNITS,
  getCurrentTimestampText,
  getDefaultTimestampProps,
  normalizeTimestampProps,
} from './timestamp.js';
import {
  COUNTDOWN_PRESET_TIMEZONES,
  COUNTDOWN_REPEAT_MODES,
  daysInMonth,
  getCalendarWeekday,
  getCountdownSnapshot,
  getDefaultCountdownProps,
  normalizeCountdownProps,
  parseDateString,
  searchCountdownTimeZones,
} from './countdown.js';
import { useWorldClockNow } from './useWorldClockNow.js';
import { useTimestampNow } from './useTimestampNow.js';

const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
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
  visible: {
    type: Boolean,
    default: false,
  },
  item: {
    type: Object,
    default: null,
  },
});

const emit = defineEmits(['update:visible', 'save']);

const citySearchInput = ref(null);
const cityQuery = ref('');
const onlineCities = ref([]);
const searchingOnline = ref(false);
const onlineFailed = ref(false);
const highlightedIndex = ref(0);
const draft = ref(getDefaultWorldClockProps());
const timestampDraft = ref(getDefaultTimestampProps());
const countdownDraft = ref(getDefaultCountdownProps());
const countdownTitleInput = ref(null);
const tzQuery = ref('');
const tzHighlightedIndex = ref(0);

let debounceTimer = null;
let activeAbort = null;

const now = useWorldClockNow(() =>
  Boolean(
    props.visible &&
      ((props.item?.widgetType === WIDGET_TYPES.WORLD_CLOCK && draft.value.showSeconds) ||
        (props.item?.widgetType === WIDGET_TYPES.COUNTDOWN && countdownDraft.value.showSeconds))
  )
);
const tsNowMs = useTimestampNow(() =>
  Boolean(
    props.visible &&
      props.item?.widgetType === WIDGET_TYPES.TIMESTAMP &&
      timestampDraft.value.unit === TIMESTAMP_UNITS.MILLISECONDS
  )
);
const locale = computed(() => getTranslateLang() || 'en');

const dialogTitle = computed(() => {
  if (props.item?.widgetType === WIDGET_TYPES.WORLD_CLOCK) {
    return t('widgetWorldClockConfigTitle');
  }
  if (props.item?.widgetType === WIDGET_TYPES.TIMESTAMP) {
    return t('widgetTimestampConfigTitle');
  }
  if (props.item?.widgetType === WIDGET_TYPES.COUNTDOWN) {
    return t('widgetCountdownConfigTitle');
  }
  return t('widgetConfigure');
});

const previewSnapshot = computed(() => getWorldClockSnapshot(draft.value, now.value, locale.value));
const timestampPreviewValue = computed(() => getCurrentTimestampText(timestampDraft.value.unit, tsNowMs.value));
const countdownPreviewSnapshot = computed(() => getCountdownSnapshot(countdownDraft.value, now.value, locale.value));

const pad2 = (value) => String(value).padStart(2, '0');

const countdownPreviewValue = computed(() => {
  const snap = countdownPreviewSnapshot.value;
  if (snap.expired) return t('widgetCountdownEnded');
  if (snap.isSubMinute && !snap.showSeconds) return t('widgetCountdownLessThanMinute');
  const dUnit = t('widgetCountdownUnitDay');
  const hUnit = t('widgetCountdownUnitHour');
  const mUnit = t('widgetCountdownUnitMinute');
  const sUnit = t('widgetCountdownUnitSecond');
  if (snap.days > 0) {
    return snap.showSeconds
      ? `${snap.days}${dUnit} ${pad2(snap.hours)}:${pad2(snap.minutes)}:${pad2(snap.seconds)}`
      : `${snap.days}${dUnit} ${pad2(snap.hours)}${hUnit} ${pad2(snap.minutes)}${mUnit}`;
  }
  if (snap.showSeconds) {
    if (snap.hours > 0) return `${pad2(snap.hours)}:${pad2(snap.minutes)}:${pad2(snap.seconds)}`;
    if (snap.minutes > 0) return `${snap.minutes}${mUnit} ${pad2(snap.seconds)}${sUnit}`;
    return `${snap.seconds}${sUnit}`;
  }
  if (snap.hours > 0) return `${snap.hours}${hUnit} ${pad2(snap.minutes)}${mUnit}`;
  return `${snap.minutes}${mUnit}`;
});

const countdownRepeatOptions = computed(() => [
  { value: COUNTDOWN_REPEAT_MODES.NONE, label: t('widgetCountdownRepeatNone') },
  { value: COUNTDOWN_REPEAT_MODES.DAILY, label: t('widgetCountdownRepeatDaily') },
  { value: COUNTDOWN_REPEAT_MODES.WEEKLY, label: t('widgetCountdownRepeatWeekly') },
  { value: COUNTDOWN_REPEAT_MODES.MONTHLY, label: t('widgetCountdownRepeatMonthly') },
  { value: COUNTDOWN_REPEAT_MODES.YEARLY, label: t('widgetCountdownRepeatYearly') },
]);

const countdownWeekdayOptions = computed(() =>
  WEEKDAY_ORDER.map((day) => ({
    value: day,
    label: t(WEEKDAY_KEYS[day]),
  }))
);

const yearlyMaxDays = computed(() => daysInMonth(2024, Number(countdownDraft.value.month) || 1));

const monthDayOptions = Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: String(i + 1) }));
const yearlyMonthOptions = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: String(i + 1) }));
const yearlyDayOptions = computed(() =>
  Array.from({ length: yearlyMaxDays.value }, (_, i) => ({ value: i + 1, label: String(i + 1) }))
);

const clampYearlyDay = () => {
  const max = yearlyMaxDays.value;
  if (Number(countdownDraft.value.monthDay) > max) {
    countdownDraft.value.monthDay = max;
  }
};

const syncFieldsFromTargetDate = () => {
  const parsed = parseDateString(countdownDraft.value.targetDate);
  if (!parsed) return;
  countdownDraft.value.weekday = getCalendarWeekday(parsed.year, parsed.month, parsed.day);
  countdownDraft.value.month = parsed.month;
  countdownDraft.value.monthDay = parsed.day;
};

const countdownTimezonePresets = computed(() => {
  const localTz = getLocalTimeZone();
  const seen = new Set([localTz]);
  const presets = [{ timezone: localTz, label: t('widgetCountdownLocalTimezone') }];
  for (const preset of COUNTDOWN_PRESET_TIMEZONES) {
    if (seen.has(preset.timezone)) continue;
    seen.add(preset.timezone);
    presets.push({
      timezone: preset.timezone,
      label: locale.value === 'zh' ? preset.chipZh : locale.value === 'ja' ? preset.chipJa : preset.chipEn,
    });
  }
  return presets;
});

const filteredTimeZones = computed(() => searchCountdownTimeZones(tzQuery.value, locale.value, 30, now.value));

const selectCountdownTimeZone = (timezone) => {
  countdownDraft.value.timezone = timezone;
};

const moveTimeZoneSelection = (delta) => {
  if (!filteredTimeZones.value.length) return;
  tzHighlightedIndex.value = Math.max(
    0,
    Math.min(filteredTimeZones.value.length - 1, tzHighlightedIndex.value + delta)
  );
};

const selectHighlightedTimeZone = () => {
  const target = filteredTimeZones.value[tzHighlightedIndex.value];
  if (target) selectCountdownTimeZone(target.timezone);
};

const localCities = computed(() => searchLocalCities(cityQuery.value, locale.value, 24));

const mergedCities = computed(() => {
  const local = localCities.value;
  if (!onlineCities.value.length) return local;

  const indexByKey = new Map();
  const combined = [];
  for (const entry of local) {
    const key = `${entry.timezone}:${resolveLocalizedCityName(entry, locale.value).trim().toLowerCase()}`;
    indexByKey.set(key, combined.length);
    combined.push(entry);
  }
  for (const remote of onlineCities.value) {
    const key = `${remote.timezone}:${resolveLocalizedCityName(remote, locale.value).trim().toLowerCase()}`;
    if (indexByKey.has(key)) {
      const idx = indexByKey.get(key);
      // Upgrade bare Intl fallback entries with richer geocoding metadata (country/admin1).
      if (combined[idx]?.source === 'intl') {
        combined[idx] = remote;
      }
      continue;
    }
    indexByKey.set(key, combined.length);
    combined.push(remote);
  }
  return combined.slice(0, 30);
});

const cityOptionKey = (city) => `${city.source || 'local'}:${city.id || city.cityId}:${city.timezone}:${city.cityName}`;
const displayCityOptionName = (city) => resolveLocalizedCityName({ ...city, customLabel: '' }, locale.value);
const displayCityOptionCountry = (city) => resolveLocalizedCountry(city, locale.value);
const cityLiveTime = (city) => {
  const snap = getWorldClockSnapshot(
    { ...city, hour12: draft.value.hour12, showSeconds: false },
    now.value,
    locale.value
  );
  return snap.period ? `${snap.timeMain} ${snap.period}` : snap.timeMain;
};

const isSelectedCity = (city) => {
  if (draft.value.cityId && city.cityId && draft.value.cityId === city.cityId) return true;
  return (
    draft.value.timezone === city.timezone &&
    resolveLocalizedCityName({ ...draft.value, customLabel: '' }, locale.value) === displayCityOptionName(city)
  );
};

const selectCity = (city) => {
  draft.value = normalizeWorldClockProps({
    ...draft.value,
    cityId: city.cityId || '',
    cityName: city.cityName || '',
    cityNameEn: city.cityNameEn || '',
    cityNameZh: city.cityNameZh || '',
    cityNameJa: city.cityNameJa || '',
    country: city.country || '',
    countryEn: city.countryEn || '',
    countryZh: city.countryZh || '',
    countryJa: city.countryJa || '',
    admin1: city.admin1 || '',
    timezone: city.timezone,
  });
};

const moveSelection = (delta) => {
  if (!mergedCities.value.length) return;
  highlightedIndex.value = Math.max(0, Math.min(mergedCities.value.length - 1, highlightedIndex.value + delta));
};

const selectHighlightedCity = () => {
  const target = mergedCities.value[highlightedIndex.value];
  if (target) selectCity(target);
};

const cleanupOnlineSearch = () => {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  activeAbort?.abort();
  activeAbort = null;
  searchingOnline.value = false;
};

watch(
  () => [props.visible, props.item],
  ([isOpen, nextItem]) => {
    cleanupOnlineSearch();
    if (!isOpen || !nextItem) return;
    if (nextItem.widgetType === WIDGET_TYPES.TIMESTAMP) {
      timestampDraft.value = normalizeTimestampProps(nextItem.props);
      return;
    }
    if (nextItem.widgetType === WIDGET_TYPES.COUNTDOWN) {
      countdownDraft.value = normalizeCountdownProps(nextItem.props);
      tzQuery.value = '';
      tzHighlightedIndex.value = 0;
      nextTick(() => countdownTitleInput.value?.focus?.());
      return;
    }
    draft.value = normalizeWorldClockProps(nextItem.props);
    cityQuery.value = '';
    onlineCities.value = [];
    onlineFailed.value = false;
    highlightedIndex.value = 0;
    nextTick(() => citySearchInput.value?.focus?.());
  },
  { immediate: true }
);

watch(tzQuery, () => {
  tzHighlightedIndex.value = 0;
});

watch(cityQuery, (nextQuery) => {
  highlightedIndex.value = 0;
  cleanupOnlineSearch();
  onlineCities.value = [];
  onlineFailed.value = false;

  const trimmed = String(nextQuery || '').trim();
  if (trimmed.length < 2 || !props.visible) return;

  searchingOnline.value = true;
  debounceTimer = setTimeout(async () => {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    activeAbort = controller;
    const response = await searchOnlineCities(trimmed, {
      locale: locale.value,
      signal: controller?.signal || null,
    });
    if (controller && activeAbort !== controller) return;
    searchingOnline.value = false;
    if (response.aborted) return;
    onlineCities.value = response.results || [];
    onlineFailed.value = Boolean(response.onlineFailed);
  }, 320);
});

const handleSave = () => {
  if (!props.item?.instanceId) return;
  let nextProps;
  if (props.item.widgetType === WIDGET_TYPES.TIMESTAMP) {
    nextProps = normalizeTimestampProps(timestampDraft.value);
  } else if (props.item.widgetType === WIDGET_TYPES.COUNTDOWN) {
    nextProps = normalizeCountdownProps(countdownDraft.value);
  } else {
    nextProps = normalizeWorldClockProps(draft.value);
  }
  emit('save', props.item.instanceId, nextProps);
  emit('update:visible', false);
};

const handleCancel = () => {
  cleanupOnlineSearch();
  emit('update:visible', false);
};

onUnmounted(cleanupOnlineSearch);
</script>

<style scoped lang="less">
.wc-config-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.wc-preview-box {
  border-radius: 12px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.wc-preview-label,
.wc-field-label {
  color: var(--text-sub);
  font-size: 12px;
  font-weight: 600;
}

.wc-preview-card {
  border-radius: 10px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.wc-preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.wc-preview-city {
  font-size: 14px;
  font-weight: 650;
  color: var(--text-main);
}

.wc-preview-tz {
  font-size: 11px;
  color: var(--text-sub);
  font-variant-numeric: tabular-nums;
}

.wc-preview-time-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.wc-preview-time {
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
  color: var(--text-main);
}

.wc-preview-period {
  font-size: 11px;
  font-weight: 650;
  color: var(--text-sub);
}

.wc-preview-date {
  margin-left: auto;
  font-size: 12px;
  color: var(--text-sub);
}

.wc-field-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.wc-input {
  width: 100%;
  height: 36px;
  border-radius: var(--glass-radius-sm);
  padding: 0 11px;
  font-size: 13px;
}

.wc-city-hint {
  font-size: 11.5px;
  color: var(--text-sub);
  min-height: 16px;
}

.wc-city-list {
  max-height: 200px;
  overflow-y: auto;
  border-radius: 12px;
  padding: 5px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.wc-city-row {
  width: 100%;
  min-height: 40px;
  border: none;
  padding: 6px 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  text-align: left;
  cursor: pointer;
  color: var(--text-main);

  &.highlighted:not(.selected) {
    background-color: var(--glass-row-hover);
  }
}

.wc-city-row-main {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.wc-city-row-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-main);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wc-city-row-sub {
  font-size: 11px;
  color: var(--text-sub);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wc-city-row-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
}

.wc-online-tag {
  border-radius: 999px;
  padding: 2px 7px;
  font-size: 10.5px;
  color: var(--text-sub);
}

.wc-city-row-time {
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--text-sub);
}

.wc-city-empty {
  padding: 18px 12px;
  text-align: center;
  font-size: 12px;
  color: var(--text-sub);
}

.wc-options {
  border-radius: 12px;
  overflow: hidden;
}

.wc-option-row {
  min-height: 44px;
  padding: 8px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border-bottom: 1px solid var(--glass-separator);

  &:last-child {
    border-bottom: none;
  }
}

.wc-option-label {
  font-size: 13px;
  font-weight: 560;
  color: var(--text-main);
}

.ts-unit-segment {
  border-radius: 10px;
  padding: 3px;
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.ts-unit-btn {
  border: none;
  padding: 5px 10px;
  font-size: 12px;
  font-weight: 560;
  color: var(--text-sub);
  cursor: pointer;

  &.active {
    color: var(--text-main);
    font-weight: 650;
  }
}

.cd-preview-local {
  font-size: 11px;
  color: var(--text-sub);
  font-variant-numeric: tabular-nums;
}

.cd-repeat-segment {
  border-radius: 10px;
  padding: 3px;
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 3px;
}

.cd-repeat-btn {
  border: none;
  border-radius: 7px;
  padding: 6px 8px;
  font-size: 12px;
  font-weight: 560;
  color: var(--text-sub);
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;

  &.active {
    color: var(--text-main);
    font-weight: 650;
  }
}

.cd-schedule-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.cd-yearly-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.2fr);
  gap: 10px;
}

.cd-weekly-block,
.cd-schedule-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cd-weekday-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 4px;
}

.cd-weekday-btn {
  height: 34px;
  border: none;
  padding: 0 4px;
  font-size: 12px;
  font-weight: 560;
  color: var(--text-sub);
  cursor: pointer;
  text-align: center;

  &.selected {
    color: var(--text-main);
    font-weight: 650;
  }
}

.cd-field-hint {
  font-size: 11px;
  color: var(--text-sub);
}

.cd-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.cd-current-tz {
  border-radius: 999px;
  padding: 2px 8px;
  font-size: 11px;
  color: var(--text-sub);
  font-variant-numeric: tabular-nums;
}

.cd-tz-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.cd-tz-chip {
  border: none;
  border-radius: 999px;
  padding: 4px 10px;
  font-size: 11.5px;
  font-weight: 560;
  color: var(--text-sub);
  cursor: pointer;

  &.selected {
    color: var(--text-main);
    font-weight: 650;
  }
}

.cd-tz-list {
  max-height: 150px;
}
</style>
