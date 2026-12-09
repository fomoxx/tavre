import {
  formatUtcOffset,
  getClockParts,
  getLocalTimeZone,
  getTimeZoneOffsetMinutes,
  isValidTimeZone,
} from './worldClock.js';
import { WORLD_CLOCK_CITIES } from './worldClockCities.js';

export const COUNTDOWN_REPEAT_MODES = Object.freeze({
  NONE: 'none',
  DAILY: 'daily',
  WEEKLY: 'weekly',
  MONTHLY: 'monthly',
  YEARLY: 'yearly',
});

const VALID_REPEAT_MODES = new Set(Object.values(COUNTDOWN_REPEAT_MODES));

export const COUNTDOWN_PRESET_TIMEZONES = Object.freeze([
  {
    timezone: 'UTC',
    en: 'UTC',
    zh: 'UTC 世界标准时',
    ja: 'UTC 世界標準時',
    chipEn: 'UTC',
    chipZh: 'UTC',
    chipJa: 'UTC',
    keywords: 'utc gmt zulu 0',
  },
  {
    timezone: 'America/Los_Angeles',
    en: 'US Pacific (PT)',
    zh: '美西太平洋 (PT)',
    ja: '米国太平洋 (PT)',
    chipEn: 'PT (LA)',
    chipZh: '美西 PT',
    chipJa: '米国 PT',
    keywords: 'pt pst pdt pacific los angeles sf san francisco seattle',
  },
  {
    timezone: 'America/New_York',
    en: 'US Eastern (ET)',
    zh: '美东东部 (ET)',
    ja: '米国東部 (ET)',
    chipEn: 'ET (NY)',
    chipZh: '美东 ET',
    chipJa: '米国 ET',
    keywords: 'et est edt eastern new york nyc boston dc',
  },
  {
    timezone: 'Asia/Shanghai',
    en: 'Beijing / Shanghai',
    zh: '北京 / 上海',
    ja: '北京・上海',
    chipEn: 'Shanghai',
    chipZh: '北京/上海',
    chipJa: '北京・上海',
    keywords: 'cst beijing shanghai china utc+8',
  },
  {
    timezone: 'Asia/Tokyo',
    en: 'Tokyo (JST)',
    zh: '东京 (JST)',
    ja: '東京 (JST)',
    chipEn: 'Tokyo',
    chipZh: '东京',
    chipJa: '東京',
    keywords: 'jst tokyo japan',
  },
  {
    timezone: 'Europe/London',
    en: 'London (GMT/BST)',
    zh: '伦敦 (GMT/BST)',
    ja: 'ロンドン (GMT/BST)',
    chipEn: 'London',
    chipZh: '伦敦',
    chipJa: 'ロンドン',
    keywords: 'gmt bst london uk europe',
  },
]);

const pad2 = (value) => String(value).padStart(2, '0');

const localeTagFor = (locale = 'en') => {
  if (locale === 'zh') return 'zh-CN';
  if (locale === 'ja') return 'ja-JP';
  return 'en-US';
};

export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function getCalendarWeekday(year, month, day) {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function addCalendarDays({ year, month, day }, deltaDays = 0) {
  const date = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

export function formatDateParts({ year, month, day }) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function parseDateString(dateStr = '') {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1970 || year > 2100 || month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

export function parseTimeString(timeStr = '') {
  const match = /^(\d{2}):(\d{2})$/.exec(String(timeStr || '').trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return { hour, minute };
}

export function zonedWallTimeToUtcMs({ year, month, day, hour = 0, minute = 0, second = 0 }, timeZone = 'UTC') {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, second);

  const offsetAt = (ms) => {
    const parts = getClockParts(safeTz, new Date(ms));
    const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour24, parts.minute, parts.second);
    return asUtc - ms;
  };

  const matchesTarget = (ms) => {
    const parts = getClockParts(safeTz, new Date(ms));
    return (
      parts.year === year &&
      parts.month === month &&
      parts.day === day &&
      parts.hour24 === hour &&
      parts.minute === minute &&
      parts.second === second
    );
  };

  const guess1 = targetAsUtc - offsetAt(targetAsUtc);
  if (matchesTarget(guess1)) return guess1;

  const guess2 = targetAsUtc - offsetAt(guess1);
  if (matchesTarget(guess2)) return guess2;

  // Non-existent wall time during a spring-forward DST transition: advance past the skipped hour.
  return Math.max(guess1, guess2);
}

export function getDefaultCountdownProps(now = new Date(), localTimeZone = getLocalTimeZone()) {
  const safeTz = isValidTimeZone(localTimeZone) ? localTimeZone : 'Asia/Shanghai';
  const safeNow = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const current = getClockParts(safeTz, safeNow);
  const tomorrow = addCalendarDays(current, 1);

  return {
    title: '',
    timezone: safeTz,
    repeat: COUNTDOWN_REPEAT_MODES.NONE,
    targetDate: formatDateParts(tomorrow),
    targetTime: '09:00',
    weekday: getCalendarWeekday(tomorrow.year, tomorrow.month, tomorrow.day),
    monthDay: tomorrow.day,
    month: tomorrow.month,
    showSeconds: false,
  };
}

export function normalizeCountdownProps(props = {}, now = new Date(), localTimeZone = getLocalTimeZone()) {
  const input = props && typeof props === 'object' ? props : {};
  const timezone = isValidTimeZone(input.timezone)
    ? String(input.timezone).trim()
    : isValidTimeZone(localTimeZone)
      ? localTimeZone
      : 'Asia/Shanghai';
  const defaults = getDefaultCountdownProps(now, timezone);

  const parsedDate = parseDateString(input.targetDate);
  const fallbackDateParts = parseDateString(defaults.targetDate);
  const dateParts = parsedDate || fallbackDateParts;
  const targetDate = formatDateParts(dateParts);

  const parsedTime = parseTimeString(input.targetTime);
  const targetTime = parsedTime ? `${pad2(parsedTime.hour)}:${pad2(parsedTime.minute)}` : defaults.targetTime;

  const repeat = VALID_REPEAT_MODES.has(input.repeat) ? input.repeat : defaults.repeat;

  const rawWeekday = input.weekday;
  const parsedWeekday = rawWeekday !== '' && rawWeekday !== null && rawWeekday !== undefined ? Number(rawWeekday) : NaN;
  const weekday =
    Number.isInteger(parsedWeekday) && parsedWeekday >= 0 && parsedWeekday <= 6
      ? parsedWeekday
      : getCalendarWeekday(dateParts.year, dateParts.month, dateParts.day);

  const rawMonthDay = Number(input.monthDay);
  const monthDay = Number.isInteger(rawMonthDay) && rawMonthDay >= 1 && rawMonthDay <= 31 ? rawMonthDay : dateParts.day;

  const rawMonth = Number(input.month);
  const month = Number.isInteger(rawMonth) && rawMonth >= 1 && rawMonth <= 12 ? rawMonth : dateParts.month;

  return {
    title: String(input.title ?? input.customLabel ?? '')
      .trim()
      .slice(0, 48),
    timezone,
    repeat,
    targetDate,
    targetTime,
    weekday,
    monthDay,
    month,
    showSeconds: Boolean(input.showSeconds),
  };
}

export function resolveNextCountdownTarget(props = {}, now = new Date()) {
  const normalized = normalizeCountdownProps(props, now);
  const safeNow = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const nowMs = Math.floor(safeNow.getTime() / 1000) * 1000;
  const { hour, minute } = parseTimeString(normalized.targetTime);
  const tz = normalized.timezone;
  const nowParts = getClockParts(tz, new Date(nowMs));

  if (normalized.repeat === COUNTDOWN_REPEAT_MODES.NONE) {
    const dateParts = parseDateString(normalized.targetDate);
    const targetMs = zonedWallTimeToUtcMs({ ...dateParts, hour, minute, second: 0 }, tz);
    return {
      normalized,
      targetMs,
      targetParts: dateParts,
      expired: nowMs >= targetMs,
      remainingMs: Math.max(0, targetMs - nowMs),
      elapsedMs: nowMs > targetMs ? nowMs - targetMs : 0,
    };
  }

  let candidateDate;
  let targetMs;

  if (normalized.repeat === COUNTDOWN_REPEAT_MODES.DAILY) {
    candidateDate = { year: nowParts.year, month: nowParts.month, day: nowParts.day };
    targetMs = zonedWallTimeToUtcMs({ ...candidateDate, hour, minute, second: 0 }, tz);
    if (targetMs <= nowMs) {
      candidateDate = addCalendarDays(candidateDate, 1);
      targetMs = zonedWallTimeToUtcMs({ ...candidateDate, hour, minute, second: 0 }, tz);
    }
  } else if (normalized.repeat === COUNTDOWN_REPEAT_MODES.WEEKLY) {
    const todayWeekday = getCalendarWeekday(nowParts.year, nowParts.month, nowParts.day);
    const delta = (normalized.weekday - todayWeekday + 7) % 7;
    candidateDate = addCalendarDays(nowParts, delta);
    targetMs = zonedWallTimeToUtcMs({ ...candidateDate, hour, minute, second: 0 }, tz);
    if (targetMs <= nowMs) {
      candidateDate = addCalendarDays(candidateDate, 7);
      targetMs = zonedWallTimeToUtcMs({ ...candidateDate, hour, minute, second: 0 }, tz);
    }
  } else if (normalized.repeat === COUNTDOWN_REPEAT_MODES.MONTHLY) {
    const dayThisMonth = Math.min(normalized.monthDay, daysInMonth(nowParts.year, nowParts.month));
    candidateDate = { year: nowParts.year, month: nowParts.month, day: dayThisMonth };
    targetMs = zonedWallTimeToUtcMs({ ...candidateDate, hour, minute, second: 0 }, tz);
    if (targetMs <= nowMs) {
      const nextYear = nowParts.month === 12 ? nowParts.year + 1 : nowParts.year;
      const nextMonth = nowParts.month === 12 ? 1 : nowParts.month + 1;
      candidateDate = {
        year: nextYear,
        month: nextMonth,
        day: Math.min(normalized.monthDay, daysInMonth(nextYear, nextMonth)),
      };
      targetMs = zonedWallTimeToUtcMs({ ...candidateDate, hour, minute, second: 0 }, tz);
    }
  } else {
    // YEARLY
    const dayThisYear = Math.min(normalized.monthDay, daysInMonth(nowParts.year, normalized.month));
    candidateDate = { year: nowParts.year, month: normalized.month, day: dayThisYear };
    targetMs = zonedWallTimeToUtcMs({ ...candidateDate, hour, minute, second: 0 }, tz);
    if (targetMs <= nowMs) {
      const nextYear = nowParts.year + 1;
      candidateDate = {
        year: nextYear,
        month: normalized.month,
        day: Math.min(normalized.monthDay, daysInMonth(nextYear, normalized.month)),
      };
      targetMs = zonedWallTimeToUtcMs({ ...candidateDate, hour, minute, second: 0 }, tz);
    }
  }

  return {
    normalized,
    targetMs,
    targetParts: candidateDate,
    expired: false,
    remainingMs: Math.max(0, targetMs - nowMs),
    elapsedMs: 0,
  };
}

export function breakdownDurationMs(ms = 0) {
  const safeMs = Math.max(0, Number(ms) || 0);
  const totalSeconds = Math.floor(safeMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return {
    totalSeconds,
    days,
    hours,
    minutes,
    seconds,
  };
}

const formatTargetInstant = (ms, timeZone, locale, includeWeekday = true) => {
  const date = new Date(ms);
  const dateFormatter = new Intl.DateTimeFormat(localeTagFor(locale), {
    timeZone,
    month: 'short',
    day: 'numeric',
    ...(includeWeekday ? { weekday: 'short' } : {}),
  });
  const timeParts = getClockParts(timeZone, date);
  return {
    dateText: dateFormatter.format(date),
    timeText: `${pad2(timeParts.hour24)}:${pad2(timeParts.minute)}`,
  };
};

export function getCountdownSnapshot(props = {}, now = new Date(), locale = 'en', localTimeZone = getLocalTimeZone()) {
  const resolved = resolveNextCountdownTarget(props, now);
  const { normalized, targetMs, expired, remainingMs, elapsedMs } = resolved;
  const parts = breakdownDurationMs(remainingMs);
  const isSubMinute = !expired && remainingMs > 0 && remainingMs < 60000;
  const offsetMinutes = getTimeZoneOffsetMinutes(normalized.timezone, new Date(targetMs));
  const offsetLabel = formatUtcOffset(offsetMinutes);

  const targetFormatted = formatTargetInstant(targetMs, normalized.timezone, locale, true);
  const safeLocalTz = isValidTimeZone(localTimeZone) ? localTimeZone : normalized.timezone;
  const localFormatted = formatTargetInstant(targetMs, safeLocalTz, locale, false);

  return {
    ...normalized,
    targetMs,
    expired,
    remainingMs,
    elapsedMs,
    isSubMinute,
    days: parts.days,
    hours: parts.hours,
    minutes: parts.minutes,
    seconds: parts.seconds,
    offsetMinutes,
    offsetLabel,
    targetDateLabel: targetFormatted.dateText,
    targetTimeLabel: targetFormatted.timeText,
    localDateLabel: localFormatted.dateText,
    localTimeLabel: localFormatted.timeText,
    sameTimezoneAsLocal: normalized.timezone === safeLocalTz,
  };
}

const buildTimeZoneCatalog = () => {
  const byTz = new Map();

  COUNTDOWN_PRESET_TIMEZONES.forEach((preset, index) => {
    if (!isValidTimeZone(preset.timezone)) return;
    byTz.set(preset.timezone, {
      timezone: preset.timezone,
      en: preset.en,
      zh: preset.zh,
      ja: preset.ja,
      keywords: preset.keywords,
      isPreset: true,
      presetOrder: index,
    });
  });

  for (const city of WORLD_CLOCK_CITIES) {
    if (!isValidTimeZone(city.timezone)) continue;
    const existing = byTz.get(city.timezone);
    if (existing) {
      existing.keywords = `${existing.keywords} ${city.en} ${city.zh} ${city.ja} ${city.countryEn} ${city.countryZh} ${city.countryJa} ${city.keywords || ''}`;
      continue;
    }
    byTz.set(city.timezone, {
      timezone: city.timezone,
      en: `${city.en} (${city.countryEn})`,
      zh: `${city.zh}（${city.countryZh}）`,
      ja: `${city.ja}（${city.countryJa}）`,
      keywords: `${city.en} ${city.zh} ${city.ja} ${city.countryEn} ${city.countryZh} ${city.countryJa} ${city.keywords || ''}`,
      isPreset: false,
      presetOrder: Number.MAX_SAFE_INTEGER,
    });
  }

  if (typeof Intl.supportedValuesOf === 'function') {
    for (const tz of Intl.supportedValuesOf('timeZone')) {
      if (byTz.has(tz)) continue;
      const cityLabel = (tz.split('/').pop() || tz).replace(/_/g, ' ');
      byTz.set(tz, {
        timezone: tz,
        en: cityLabel,
        zh: cityLabel,
        ja: cityLabel,
        keywords: tz.replace(/[/_]/g, ' '),
        isPreset: false,
        presetOrder: Number.MAX_SAFE_INTEGER,
      });
    }
  }

  return [...byTz.values()];
};

let cachedTimeZoneCatalog = null;
const getTimeZoneCatalog = () => {
  if (!cachedTimeZoneCatalog) {
    cachedTimeZoneCatalog = buildTimeZoneCatalog();
  }
  return cachedTimeZoneCatalog;
};

export function resolveTimeZoneDisplayName(timeZone = '', locale = 'en') {
  const entry = getTimeZoneCatalog().find((item) => item.timezone === timeZone);
  if (!entry) return timeZone;
  if (locale === 'zh') return entry.zh || entry.en || entry.timezone;
  if (locale === 'ja') return entry.ja || entry.en || entry.timezone;
  return entry.en || entry.timezone;
}

const scoreField = (text, needle) => {
  if (!text) return 0;
  const lower = String(text).toLowerCase();
  if (lower === needle) return 100;
  if (lower.startsWith(needle)) return 75;
  if (lower.includes(needle)) return 45;
  return 0;
};

export function searchCountdownTimeZones(query = '', locale = 'en', limit = 30, now = new Date()) {
  const catalog = getTimeZoneCatalog();
  const needle = String(query || '')
    .trim()
    .toLowerCase();

  const hydrate = (entry) => {
    const offsetMinutes = getTimeZoneOffsetMinutes(entry.timezone, now);
    const parts = getClockParts(entry.timezone, now);
    return {
      timezone: entry.timezone,
      label: locale === 'zh' ? entry.zh : locale === 'ja' ? entry.ja : entry.en,
      offsetLabel: formatUtcOffset(offsetMinutes),
      liveTime: `${pad2(parts.hour24)}:${pad2(parts.minute)}`,
    };
  };

  if (!needle) {
    const localTz = getLocalTimeZone();
    const sorted = [...catalog].sort((a, b) => {
      if (a.timezone === localTz) return -1;
      if (b.timezone === localTz) return 1;
      if (a.presetOrder !== b.presetOrder) return a.presetOrder - b.presetOrder;
      return a.timezone.localeCompare(b.timezone);
    });
    return sorted.slice(0, limit).map(hydrate);
  }

  const scored = [];
  for (const entry of catalog) {
    const primary = locale === 'zh' ? entry.zh : locale === 'ja' ? entry.ja : entry.en;
    const offsetLabel = formatUtcOffset(getTimeZoneOffsetMinutes(entry.timezone, now));
    const score = Math.max(
      scoreField(entry.timezone, needle) * 1.15,
      scoreField(primary, needle) * 1.1,
      scoreField(entry.en, needle),
      scoreField(entry.zh, needle),
      scoreField(entry.ja, needle),
      scoreField(entry.keywords, needle) * 0.85,
      scoreField(offsetLabel, needle) * 0.9
    );
    if (score > 0) scored.push({ entry, score });
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      Number(b.entry.isPreset) - Number(a.entry.isPreset) ||
      a.entry.timezone.localeCompare(b.entry.timezone)
  );
  return scored.slice(0, limit).map((item) => hydrate(item.entry));
}
