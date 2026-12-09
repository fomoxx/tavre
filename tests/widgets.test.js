import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD_CLOCK_CITIES } from '../src/newtab/widgets/worldClockCities.js';
import {
  clearOnlineCitySearchCache,
  getDefaultWorldClockProps,
  getWorldClockSnapshot,
  isValidTimeZone,
  normalizeWorldClockProps,
  searchLocalCities,
  searchOnlineCities,
} from '../src/newtab/widgets/worldClock.js';
import {
  BUILTIN_WIDGETS,
  WIDGET_SIZES,
  WIDGET_TYPES,
  createWidgetItem,
  getNextWidgetSize,
  getWidgetSummaryLabel,
  normalizeWidgetSize,
} from '../src/newtab/widgets/registry.js';
import {
  TIMESTAMP_UNITS,
  formatDateOnly,
  formatDateTimeString,
  formatTimeOnly,
  getCurrentTimestampText,
  getDefaultTimestampProps,
  normalizeTimestampProps,
  parseAndFormatTimestamp,
} from '../src/newtab/widgets/timestamp.js';
import {
  COUNTDOWN_REPEAT_MODES,
  getCountdownSnapshot,
  getDefaultCountdownProps,
  normalizeCountdownProps,
  searchCountdownTimeZones,
  zonedWallTimeToUtcMs,
} from '../src/newtab/widgets/countdown.js';
import { getItemSpan } from '../src/newtab/workspace/layout.js';
import { normalizeWorkspaces, resolveWorkspaceItem } from '../src/newtab/workspace/workspace.js';

test('all built-in curated cities have valid IANA timezones and trilingual names', () => {
  assert.ok(WORLD_CLOCK_CITIES.length >= 100);
  const ids = new Set();
  for (const city of WORLD_CLOCK_CITIES) {
    assert.ok(city.id && !ids.has(city.id), `duplicate or empty id: ${city.id}`);
    ids.add(city.id);
    assert.ok(city.en && city.zh && city.ja, `missing localized name for ${city.id}`);
    assert.ok(city.countryEn && city.countryZh && city.countryJa, `missing country name for ${city.id}`);
    assert.equal(isValidTimeZone(city.timezone), true, `invalid timezone for ${city.id}: ${city.timezone}`);
  }
});

test('widget registry creates 2x1 default widgets and toggles 2x1 <-> 2x2 sizes', () => {
  assert.equal(BUILTIN_WIDGETS.length, 3);
  assert.deepEqual(
    BUILTIN_WIDGETS.map((entry) => entry.type),
    [WIDGET_TYPES.WORLD_CLOCK, WIDGET_TYPES.TIMESTAMP, WIDGET_TYPES.COUNTDOWN]
  );
  assert.deepEqual(getItemSpan('wide'), { cols: 2, rows: 1 });
  assert.deepEqual(getItemSpan('large'), { cols: 2, rows: 2 });

  const widget = createWidgetItem(WIDGET_TYPES.WORLD_CLOCK, { x: 2, y: 3 });
  assert.equal(widget.kind, 'widget');
  assert.equal(widget.widgetType, 'world-clock');
  assert.equal(widget.size, WIDGET_SIZES.WIDE);
  assert.equal(widget.x, 2);
  assert.equal(widget.y, 3);
  assert.equal(isValidTimeZone(widget.props.timezone), true);

  assert.equal(normalizeWidgetSize('icon', 'world-clock'), 'wide');
  assert.equal(normalizeWidgetSize('large', 'world-clock'), 'large');
  assert.equal(getNextWidgetSize('wide', 'world-clock'), 'large');
  assert.equal(getNextWidgetSize('large', 'world-clock'), 'wide');
});

test('world clock properties normalize curated, online, and invalid inputs safely', () => {
  const fromCatalog = normalizeWorldClockProps({ cityId: 'tokyo', hour12: true, showSeconds: true });
  assert.equal(fromCatalog.timezone, 'Asia/Tokyo');
  assert.equal(fromCatalog.cityNameZh, '东京');
  assert.equal(fromCatalog.cityNameJa, '東京');
  assert.equal(fromCatalog.hour12, true);
  assert.equal(fromCatalog.showSeconds, true);

  const fromOnline = normalizeWorldClockProps({
    cityId: '',
    cityName: 'Reykjavik',
    country: 'Iceland',
    timezone: 'Atlantic/Reykjavik',
    customLabel: '  Iceland Base  ',
  });
  assert.equal(fromOnline.cityId, '');
  assert.equal(fromOnline.cityName, 'Reykjavik');
  assert.equal(fromOnline.timezone, 'Atlantic/Reykjavik');
  assert.equal(fromOnline.customLabel, 'Iceland Base');

  const invalidTz = normalizeWorldClockProps({ timezone: 'Mars/Olympus', customLabel: 'x'.repeat(80) });
  assert.equal(invalidTz.timezone, getDefaultWorldClockProps().timezone);
  assert.equal(invalidTz.customLabel.length, 48);
});

test('world clock snapshot computes exact times, offsets, DST, 12h/24h, and day difference', () => {
  // 2026-07-15T16:30:45Z -> Shanghai is 2026-07-16 00:30:45 (UTC+8, tomorrow relative to New York)
  // New York in July (EDT, UTC-4) is 2026-07-15 12:30:45
  const instant = new Date('2026-07-15T16:30:45Z');
  const shanghaiSnap = getWorldClockSnapshot(
    { cityId: 'shanghai', hour12: false, showSeconds: true },
    instant,
    'zh',
    'America/New_York'
  );
  assert.equal(shanghaiSnap.city, '上海');
  assert.equal(shanghaiSnap.timeMain, '00:30');
  assert.equal(shanghaiSnap.timeSeconds, '45');
  assert.equal(shanghaiSnap.fullTime, '00:30:45');
  assert.equal(shanghaiSnap.offsetLabel, 'UTC+8');
  assert.equal(shanghaiSnap.diffLabel, '+12h');
  assert.equal(shanghaiSnap.dayDiff, 1);
  assert.equal(shanghaiSnap.isDaytime, false);

  // Kolkata half-hour offset (UTC+5:30) and 12-hour format (July 15 22:00 vs Shanghai July 16 00:30 -> yesterday)
  const kolkataSnap = getWorldClockSnapshot(
    { cityName: 'Kolkata', timezone: 'Asia/Kolkata', hour12: true, showSeconds: false, customLabel: 'Mumbai Desk' },
    instant,
    'en',
    'Asia/Shanghai'
  );
  assert.equal(kolkataSnap.city, 'Mumbai Desk');
  assert.equal(kolkataSnap.timeMain, '10:00');
  assert.equal(kolkataSnap.period, 'PM');
  assert.equal(kolkataSnap.offsetLabel, 'UTC+5:30');
  assert.equal(kolkataSnap.diffLabel, '-2.5h');
  assert.equal(kolkataSnap.dayDiff, -1);
});

test('local city search matches English, Chinese, Japanese, aliases, and Intl timezones', () => {
  assert.equal(searchLocalCities('北京', 'zh')[0].cityId, 'beijing');
  assert.equal(searchLocalCities('東京', 'ja')[0].cityId, 'tokyo');
  assert.equal(searchLocalCities('nyc', 'en')[0].cityId, 'new-york');
  assert.equal(searchLocalCities('苏黎世', 'zh')[0].cityId, 'zurich');
  assert.ok(searchLocalCities('Reykjavik', 'en').some((city) => city.timezone === 'Atlantic/Reykjavik'));
});

test('online city search parses Open-Meteo responses, caches results, and falls back quietly on errors', async () => {
  clearOnlineCitySearchCache();
  let calls = 0;
  const mockFetch = async (url) => {
    calls += 1;
    assert.ok(url.startsWith('https://geocoding-api.open-meteo.com/v1/search?'));
    return {
      ok: true,
      json: async () => ({
        results: [
          { id: 1, name: 'Reykjavik', country: 'Iceland', admin1: 'Capital Region', timezone: 'Atlantic/Reykjavik' },
          { id: 2, name: 'BadCity', country: 'Nowhere', timezone: 'Invalid/Zone' },
        ],
      }),
    };
  };

  const first = await searchOnlineCities('Reykjavik', { locale: 'en', fetchImpl: mockFetch });
  assert.equal(first.onlineFailed, false);
  assert.equal(first.aborted, false);
  assert.equal(first.results.length, 1);
  assert.equal(first.results[0].timezone, 'Atlantic/Reykjavik');
  assert.equal(first.results[0].source, 'online');

  const cached = await searchOnlineCities('reykjavik', { locale: 'en', fetchImpl: mockFetch });
  assert.equal(cached.results.length, 1);
  assert.equal(calls, 1);

  const failed = await searchOnlineCities('UnknownPlace', {
    locale: 'zh',
    fetchImpl: async () => {
      throw new TypeError('Network unreachable');
    },
  });
  assert.equal(failed.onlineFailed, true);
  assert.deepEqual(failed.results, []);

  const controller = new AbortController();
  controller.abort();
  const aborted = await searchOnlineCities('Zurich', {
    locale: 'en',
    signal: controller.signal,
    fetchImpl: mockFetch,
  });
  assert.equal(aborted.aborted, true);
  assert.deepEqual(aborted.results, []);
});

test('widgets normalize cleanly in workspaces and are excluded from bookmark resolution', () => {
  const widget = createWidgetItem('world-clock', {
    x: 3,
    y: 2,
    size: 'large',
    props: { cityId: 'zurich', customLabel: 'Zurich Office', hour12: true, showSeconds: true },
  });
  const bookmark = {
    instanceId: 'bm-1',
    bookmarkId: '1',
    cachedTitle: 'Vue',
    cachedUrl: 'https://vuejs.org/',
    x: 0,
    y: 0,
    size: 'icon',
  };

  const normalized = normalizeWorkspaces([{ id: 'w1', name: 'Desk', items: [widget, bookmark] }]);
  assert.equal(normalized[0].items.length, 2);
  const storedWidget = normalized[0].items[0];
  assert.equal(storedWidget.kind, 'widget');
  assert.equal(storedWidget.size, 'large');
  assert.equal(storedWidget.props.cityId, 'zurich');
  assert.equal(storedWidget.props.customLabel, 'Zurich Office');
  assert.equal(storedWidget.props.hour12, true);
  assert.equal(storedWidget.props.showSeconds, true);

  const resolvedWidget = resolveWorkspaceItem(storedWidget, [{ id: '1', title: 'Vue', url: 'https://vuejs.org/' }]);
  assert.equal(resolvedWidget.missing, false);
  assert.equal(resolvedWidget.displayUrl, '');
});

test('timestamp helpers normalize props, format current clock, and parse seconds/ms/us/ns inputs', () => {
  assert.deepEqual(getDefaultTimestampProps(), {
    unit: TIMESTAMP_UNITS.SECONDS,
    customLabel: '',
  });

  const normalized = normalizeTimestampProps({
    unit: 'milliseconds',
    customLabel: `  ${'A'.repeat(60)}  `,
  });
  assert.equal(normalized.unit, TIMESTAMP_UNITS.MILLISECONDS);
  assert.equal(normalized.customLabel.length, 48);

  assert.deepEqual(normalizeTimestampProps({ unit: 'weird', customLabel: '' }), {
    unit: TIMESTAMP_UNITS.SECONDS,
    customLabel: '',
  });

  const sampleMs = 1700000000456;
  assert.equal(getCurrentTimestampText(TIMESTAMP_UNITS.SECONDS, sampleMs), '1700000000');
  assert.equal(getCurrentTimestampText(TIMESTAMP_UNITS.MILLISECONDS, sampleMs), '1700000000456');

  assert.deepEqual(parseAndFormatTimestamp('   '), {
    empty: true,
    valid: false,
    formatted: '',
    datePart: '',
    timePart: '',
    detectedUnit: '',
    utcOffsetLabel: '',
  });

  assert.equal(parseAndFormatTimestamp('abc').valid, false);
  assert.equal(parseAndFormatTimestamp('1e25').valid, false);
  assert.equal(parseAndFormatTimestamp('99999999999999999999').valid, false);

  const secDate = new Date(1700000000 * 1000);
  const sec = parseAndFormatTimestamp('1700000000');
  assert.equal(sec.empty, false);
  assert.equal(sec.valid, true);
  assert.equal(sec.detectedUnit, 'seconds');
  assert.equal(sec.formatted, formatDateTimeString(secDate, false));
  assert.equal(sec.datePart, formatDateOnly(secDate));
  assert.equal(sec.timePart, formatTimeOnly(secDate, false));
  assert.match(sec.utcOffsetLabel, /^UTC[+-]\d+(?::\d{2})?$/);

  const msDate = new Date(1700000000123);
  const ms = parseAndFormatTimestamp('1700000000123');
  assert.equal(ms.valid, true);
  assert.equal(ms.detectedUnit, 'milliseconds');
  assert.equal(ms.formatted, formatDateTimeString(msDate, true));
  assert.equal(ms.datePart, formatDateOnly(msDate));
  assert.equal(ms.timePart, formatTimeOnly(msDate, true));

  const us = parseAndFormatTimestamp('1700000000456000');
  assert.equal(us.valid, true);
  assert.equal(us.detectedUnit, 'microseconds');
  assert.equal(us.formatted, formatDateTimeString(new Date(1700000000456), true));

  const ns = parseAndFormatTimestamp('1700000000789000000');
  assert.equal(ns.valid, true);
  assert.equal(ns.detectedUnit, 'nanoseconds');
  assert.equal(ns.formatted, formatDateTimeString(new Date(1700000000789), true));

  const negative = parseAndFormatTimestamp('-86400');
  assert.equal(negative.valid, true);
  assert.equal(negative.detectedUnit, 'seconds');
  assert.equal(negative.formatted, formatDateTimeString(new Date(-86400 * 1000), false));

  const fractional = parseAndFormatTimestamp('1700000000.25');
  assert.equal(fractional.valid, true);
  assert.equal(fractional.detectedUnit, 'seconds');
  assert.equal(fractional.formatted, formatDateTimeString(new Date(1700000000250), true));
});

test('timestamp widget preserves props in workspace normalization and provides summary labels', () => {
  const widget = createWidgetItem(WIDGET_TYPES.TIMESTAMP, { x: 4, y: 1, size: WIDGET_SIZES.LARGE });
  assert.equal(widget.size, 'large');
  assert.equal(widget.props.unit, TIMESTAMP_UNITS.SECONDS);
  assert.equal(getWidgetSummaryLabel(widget, 'en'), 's');

  widget.props.unit = TIMESTAMP_UNITS.MILLISECONDS;
  assert.equal(getWidgetSummaryLabel(widget, 'en'), 'ms');

  widget.props.customLabel = 'Prod Server';
  assert.equal(getWidgetSummaryLabel(widget, 'en'), 'Prod Server');

  const normalized = normalizeWorkspaces([{ id: 'w1', name: 'Dev', items: [widget] }]);
  const stored = normalized[0].items[0];
  assert.equal(stored.kind, 'widget');
  assert.equal(stored.widgetType, WIDGET_TYPES.TIMESTAMP);
  assert.equal(stored.size, 'large');
  assert.deepEqual(stored.props, { unit: TIMESTAMP_UNITS.MILLISECONDS, customLabel: 'Prod Server' });
});

test('countdown props normalize titles, timezones, dates, times, and repeat fields safely', () => {
  const fixedNow = new Date('2026-11-16T10:00:00Z');
  const defaults = getDefaultCountdownProps(fixedNow, 'Asia/Shanghai');
  assert.equal(defaults.timezone, 'Asia/Shanghai');
  assert.equal(defaults.targetDate, '2026-11-17');
  assert.equal(defaults.targetTime, '09:00');
  assert.equal(defaults.repeat, COUNTDOWN_REPEAT_MODES.NONE);
  assert.equal(defaults.showSeconds, false);

  const invalid = normalizeCountdownProps(
    {
      title: `  ${'A'.repeat(60)}  `,
      timezone: 'Mars/Olympus',
      repeat: 'hourly',
      targetDate: '2026-02-30',
      targetTime: '25:99',
      weekday: 9,
      monthDay: 45,
      month: 13,
      showSeconds: 1,
    },
    fixedNow,
    'Asia/Shanghai'
  );
  assert.equal(invalid.title.length, 48);
  assert.equal(invalid.timezone, 'Asia/Shanghai');
  assert.equal(invalid.repeat, COUNTDOWN_REPEAT_MODES.NONE);
  assert.equal(invalid.targetDate, '2026-11-17');
  assert.equal(invalid.targetTime, '09:00');
  assert.equal(invalid.weekday, 2);
  assert.equal(invalid.monthDay, 17);
  assert.equal(invalid.month, 11);
  assert.equal(invalid.showSeconds, true);
});

test('countdown computes weekly schedule in another timezone, rolls over at reset, and handles DST', () => {
  // 2026-11-16T13:31:00Z = Monday 05:31 PST (UTC-8) in America/Los_Angeles (and 21:31 in Asia/Shanghai)
  // Target: Every Thursday (weekday 4) at 15:00 America/Los_Angeles (Thursday Nov 19 23:00:00Z)
  const props = {
    title: '每周例会',
    timezone: 'America/Los_Angeles',
    repeat: COUNTDOWN_REPEAT_MODES.WEEKLY,
    weekday: 4,
    targetTime: '15:00',
    showSeconds: false,
  };
  const nowMon = new Date('2026-11-16T13:31:00Z');
  const snap = getCountdownSnapshot(props, nowMon, 'zh', 'Asia/Shanghai');
  assert.equal(snap.expired, false);
  assert.equal(snap.days, 3);
  assert.equal(snap.hours, 9);
  assert.equal(snap.minutes, 29);
  assert.equal(snap.seconds, 0);
  assert.equal(snap.offsetLabel, 'UTC-8');
  assert.equal(snap.sameTimezoneAsLocal, false);
  // Thursday 15:00 PST (UTC-8) == Friday 07:00 CST (UTC+8)
  assert.equal(snap.targetTimeLabel, '15:00');
  assert.equal(snap.localTimeLabel, '07:00');

  // Exact reset moment (Thursday 15:00:00 PST = 23:00:00Z) immediately rolls to next Thursday
  const atReset = new Date('2026-11-19T23:00:00Z');
  const rolledSnap = getCountdownSnapshot(props, atReset, 'en', 'Asia/Shanghai');
  assert.equal(rolledSnap.expired, false);
  assert.equal(rolledSnap.days, 7);
  assert.equal(rolledSnap.hours, 0);
  assert.equal(rolledSnap.minutes, 0);

  // Across US spring-forward DST (2026-03-08 02:00 PST -> 03:00 PDT):
  // Saturday 2026-03-07 15:00 PST (23:00Z) to Sunday 2026-03-08 15:00 PDT (22:00Z) is 23 hours, not 24!
  const beforeDstJump = new Date('2026-03-07T23:00:00Z');
  const sundayReset = getCountdownSnapshot(
    {
      timezone: 'America/Los_Angeles',
      repeat: COUNTDOWN_REPEAT_MODES.WEEKLY,
      weekday: 0,
      targetTime: '15:00',
    },
    beforeDstJump,
    'en',
    'UTC'
  );
  assert.equal(sundayReset.days, 0);
  assert.equal(sundayReset.hours, 23);
  assert.equal(sundayReset.minutes, 0);
  assert.equal(sundayReset.offsetLabel, 'UTC-7');

  // Non-existent 02:30 during spring-forward advances cleanly past the skipped hour (to 03:30 PDT = 10:30Z)
  assert.equal(
    zonedWallTimeToUtcMs({ year: 2026, month: 3, day: 8, hour: 2, minute: 30 }, 'America/Los_Angeles'),
    Date.parse('2026-03-08T10:30:00Z')
  );
});

test('countdown handles once/sub-minute/expired, daily, monthly month-end clamp, and yearly leap day', () => {
  const onceProps = {
    title: 'Launch',
    timezone: 'UTC',
    repeat: COUNTDOWN_REPEAT_MODES.NONE,
    targetDate: '2026-11-16',
    targetTime: '12:00',
  };

  // 45 seconds before target -> isSubMinute = true
  const subMin = getCountdownSnapshot(onceProps, new Date('2026-11-16T11:59:15Z'), 'en', 'UTC');
  assert.equal(subMin.expired, false);
  assert.equal(subMin.isSubMinute, true);
  assert.equal(subMin.seconds, 45);

  // At or after target -> expired = true
  const ended = getCountdownSnapshot(onceProps, new Date('2026-11-16T12:00:00Z'), 'en', 'UTC');
  assert.equal(ended.expired, true);
  assert.equal(ended.remainingMs, 0);

  // Daily: 10:00 UTC checked at 11:00 UTC rolls to next day (23h remaining)
  const daily = getCountdownSnapshot(
    { timezone: 'UTC', repeat: COUNTDOWN_REPEAT_MODES.DAILY, targetTime: '10:00' },
    new Date('2026-11-16T11:00:00Z'),
    'en',
    'UTC'
  );
  assert.equal(daily.days, 0);
  assert.equal(daily.hours, 23);

  // Monthly on day 31 checked on Feb 1 2026 (28 days) targets Feb 28 2026
  const monthly = getCountdownSnapshot(
    { timezone: 'UTC', repeat: COUNTDOWN_REPEAT_MODES.MONTHLY, monthDay: 31, targetTime: '00:00' },
    new Date('2026-02-01T00:00:00Z'),
    'en',
    'UTC'
  );
  assert.equal(monthly.days, 27);

  // Yearly on Feb 29 checked on Mar 1 2026 targets Feb 28 2027
  const yearly = getCountdownSnapshot(
    { timezone: 'UTC', repeat: COUNTDOWN_REPEAT_MODES.YEARLY, month: 2, monthDay: 29, targetTime: '00:00' },
    new Date('2026-03-01T00:00:00Z'),
    'en',
    'UTC'
  );
  assert.equal(yearly.days, 364);
});

test('countdown timezone search and workspace normalization work offline and preserve all props', () => {
  assert.equal(searchCountdownTimeZones('UTC', 'en')[0].timezone, 'UTC');
  assert.equal(searchCountdownTimeZones('洛杉矶', 'zh')[0].timezone, 'America/Los_Angeles');
  assert.equal(searchCountdownTimeZones('PT', 'en')[0].timezone, 'America/Los_Angeles');
  assert.ok(searchCountdownTimeZones('Tokyo', 'ja').some((item) => item.timezone === 'Asia/Tokyo'));

  const widget = createWidgetItem(WIDGET_TYPES.COUNTDOWN, {
    x: 2,
    y: 1,
    size: WIDGET_SIZES.LARGE,
    props: {
      title: 'Weekly Sync',
      timezone: 'America/Los_Angeles',
      repeat: COUNTDOWN_REPEAT_MODES.WEEKLY,
      targetDate: '2026-11-19',
      targetTime: '15:00',
      weekday: 4,
      monthDay: 19,
      month: 11,
      showSeconds: true,
    },
  });
  assert.equal(getWidgetSummaryLabel(widget, 'en'), 'Weekly Sync');

  const normalized = normalizeWorkspaces([{ id: 'w1', name: 'Work', items: [widget] }]);
  const stored = normalized[0].items[0];
  assert.equal(stored.kind, 'widget');
  assert.equal(stored.widgetType, WIDGET_TYPES.COUNTDOWN);
  assert.equal(stored.size, 'large');
  assert.deepEqual(stored.props, {
    title: 'Weekly Sync',
    timezone: 'America/Los_Angeles',
    repeat: 'weekly',
    targetDate: '2026-11-19',
    targetTime: '15:00',
    weekday: 4,
    monthDay: 19,
    month: 11,
    showSeconds: true,
  });
});
