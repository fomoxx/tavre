import { FEATURED_CITY_IDS, WORLD_CLOCK_CITIES } from './worldClockCities.js';

export const OPEN_METEO_GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const ONLINE_CACHE_MAX = 60;
const ONLINE_TIMEOUT_MS = 3500;

const timeZoneValidityCache = new Map();
const onlineSearchCache = new Map();

export function isValidTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || !timeZone.trim()) return false;
  const key = timeZone.trim();
  if (timeZoneValidityCache.has(key)) return timeZoneValidityCache.get(key);
  let valid = false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: key });
    valid = true;
  } catch {
    valid = false;
  }
  timeZoneValidityCache.set(key, valid);
  return valid;
}

export function getLocalTimeZone() {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (isValidTimeZone(resolved)) return resolved;
  } catch {
    // Fall back to a deterministic IANA timezone when Intl options are unavailable.
  }
  return 'Asia/Shanghai';
}

const CITY_BY_ID = new Map(WORLD_CLOCK_CITIES.map((city) => [city.id, city]));

const localeTagFor = (locale = 'en') => {
  if (locale === 'zh') return 'zh-CN';
  if (locale === 'ja') return 'ja-JP';
  return 'en-US';
};

export function cityOptionFromCatalog(city) {
  return {
    id: city.id,
    cityId: city.id,
    cityName: city.en,
    cityNameEn: city.en,
    cityNameZh: city.zh,
    cityNameJa: city.ja,
    country: city.countryEn,
    countryEn: city.countryEn,
    countryZh: city.countryZh,
    countryJa: city.countryJa,
    admin1: '',
    timezone: city.timezone,
    source: 'local',
  };
}

const fallbackCityNameFromTimeZone = (timeZone = '') => {
  const segment =
    String(timeZone || '')
      .split('/')
      .pop() || String(timeZone || '');
  return segment.replace(/_/g, ' ').trim() || 'UTC';
};

export function getDefaultWorldClockProps(localTimeZone = getLocalTimeZone()) {
  const matched =
    WORLD_CLOCK_CITIES.find((city) => city.timezone === localTimeZone) ||
    CITY_BY_ID.get('beijing') ||
    WORLD_CLOCK_CITIES[0];

  if (matched) {
    return {
      ...cityOptionFromCatalog(matched),
      customLabel: '',
      hour12: false,
      showSeconds: false,
    };
  }

  const safeTz = isValidTimeZone(localTimeZone) ? localTimeZone : 'Asia/Shanghai';
  const fallbackName = fallbackCityNameFromTimeZone(safeTz);
  return {
    cityId: `tz-${safeTz.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    cityName: fallbackName,
    cityNameEn: fallbackName,
    cityNameZh: '',
    cityNameJa: '',
    country: '',
    countryEn: '',
    countryZh: '',
    countryJa: '',
    admin1: '',
    timezone: safeTz,
    customLabel: '',
    hour12: false,
    showSeconds: false,
  };
}

export function normalizeWorldClockProps(props = {}) {
  const input = props && typeof props === 'object' ? props : {};
  const fallback = getDefaultWorldClockProps();
  const hasExplicitPlace = Boolean(
    String(input.cityId || '').trim() || String(input.cityName || '').trim() || isValidTimeZone(input.timezone)
  );
  if (!hasExplicitPlace) {
    return {
      ...fallback,
      customLabel: String(input.customLabel || '')
        .trim()
        .slice(0, 48),
      hour12: Boolean(input.hour12),
      showSeconds: Boolean(input.showSeconds),
    };
  }

  const catalogMatch = input.cityId ? CITY_BY_ID.get(String(input.cityId)) : null;

  const timezone = isValidTimeZone(input.timezone)
    ? String(input.timezone).trim()
    : catalogMatch?.timezone || fallback.timezone;

  const base = catalogMatch
    ? cityOptionFromCatalog(catalogMatch)
    : {
        cityId: String(input.cityId || ''),
        cityName: String(input.cityName || '').trim() || fallbackCityNameFromTimeZone(timezone),
        cityNameEn: String(input.cityNameEn || '').trim(),
        cityNameZh: String(input.cityNameZh || '').trim(),
        cityNameJa: String(input.cityNameJa || '').trim(),
        country: String(input.country || '').trim(),
        countryEn: String(input.countryEn || '').trim(),
        countryZh: String(input.countryZh || '').trim(),
        countryJa: String(input.countryJa || '').trim(),
        admin1: String(input.admin1 || '').trim(),
      };

  return {
    cityId: String(input.cityId || base.cityId || ''),
    cityName: String(input.cityName || base.cityName || fallbackCityNameFromTimeZone(timezone)).slice(0, 64),
    cityNameEn: String(input.cityNameEn || base.cityNameEn || '').slice(0, 64),
    cityNameZh: String(input.cityNameZh || base.cityNameZh || '').slice(0, 64),
    cityNameJa: String(input.cityNameJa || base.cityNameJa || '').slice(0, 64),
    country: String(input.country || base.country || '').slice(0, 64),
    countryEn: String(input.countryEn || base.countryEn || '').slice(0, 64),
    countryZh: String(input.countryZh || base.countryZh || '').slice(0, 64),
    countryJa: String(input.countryJa || base.countryJa || '').slice(0, 64),
    admin1: String(input.admin1 || base.admin1 || '').slice(0, 64),
    timezone,
    customLabel: String(input.customLabel || '')
      .trim()
      .slice(0, 48),
    hour12: Boolean(input.hour12),
    showSeconds: Boolean(input.showSeconds),
  };
}

export function resolveLocalizedCityName(city = {}, locale = 'en') {
  const custom = String(city.customLabel || '').trim();
  if (custom) return custom;
  const catalog = city.cityId ? CITY_BY_ID.get(city.cityId) : null;
  if (locale === 'zh') {
    return (
      city.cityNameZh || catalog?.zh || city.cityName || city.cityNameEn || fallbackCityNameFromTimeZone(city.timezone)
    );
  }
  if (locale === 'ja') {
    return (
      city.cityNameJa || catalog?.ja || city.cityName || city.cityNameEn || fallbackCityNameFromTimeZone(city.timezone)
    );
  }
  return city.cityNameEn || catalog?.en || city.cityName || fallbackCityNameFromTimeZone(city.timezone);
}

export function resolveLocalizedCountry(city = {}, locale = 'en') {
  const catalog = city.cityId ? CITY_BY_ID.get(city.cityId) : null;
  let country = '';
  if (locale === 'zh') {
    country = city.countryZh || catalog?.countryZh || city.country || city.countryEn || '';
  } else if (locale === 'ja') {
    country = city.countryJa || catalog?.countryJa || city.country || city.countryEn || '';
  } else {
    country = city.countryEn || catalog?.countryEn || city.country || '';
  }
  const admin1 = String(city.admin1 || '').trim();
  if (admin1 && country && admin1 !== country && admin1 !== resolveLocalizedCityName(city, locale)) {
    return `${admin1}, ${country}`;
  }
  return country || admin1 || '';
}

const partsFormatterCache = new Map();
function getPartsFormatter(timeZone) {
  if (!partsFormatterCache.has(timeZone)) {
    partsFormatterCache.set(
      timeZone,
      new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      })
    );
  }
  return partsFormatterCache.get(timeZone);
}

export function getClockParts(timeZone, date = new Date()) {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  const parts = getPartsFormatter(safeTz).formatToParts(date);
  const map = {};
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = Number(part.value);
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour24: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

export function getTimeZoneOffsetMinutes(timeZone, date = new Date()) {
  const parts = getClockParts(timeZone, date);
  const zonedAsUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour24, parts.minute, parts.second);
  const epochSeconds = Math.floor(date.getTime() / 1000) * 1000;
  return Math.round((zonedAsUtc - epochSeconds) / 60000);
}

export function formatUtcOffset(offsetMinutes = 0) {
  if (!offsetMinutes) return 'UTC+0';
  const sign = offsetMinutes > 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  return mins ? `UTC${sign}${hours}:${String(mins).padStart(2, '0')}` : `UTC${sign}${hours}`;
}

export function formatHourDiff(diffMinutes = 0) {
  if (diffMinutes === 0) return '+0h';
  const sign = diffMinutes > 0 ? '+' : '-';
  const absHours = Math.abs(diffMinutes) / 60;
  const text = Number.isInteger(absHours) ? String(absHours) : absHours.toFixed(1).replace(/\.0$/, '');
  return `${sign}${text}h`;
}

export function getWorldClockSnapshot(
  props = {},
  date = new Date(),
  locale = 'en',
  localTimeZone = getLocalTimeZone()
) {
  const normalized = normalizeWorldClockProps(props);
  const targetParts = getClockParts(normalized.timezone, date);
  const localParts = getClockParts(localTimeZone, date);

  const targetOffsetMinutes = getTimeZoneOffsetMinutes(normalized.timezone, date);
  const localOffsetMinutes = getTimeZoneOffsetMinutes(localTimeZone, date);
  const diffMinutes = targetOffsetMinutes - localOffsetMinutes;

  const targetDayEpoch = Date.UTC(targetParts.year, targetParts.month - 1, targetParts.day);
  const localDayEpoch = Date.UTC(localParts.year, localParts.month - 1, localParts.day);
  const dayDiff = Math.max(-1, Math.min(1, Math.round((targetDayEpoch - localDayEpoch) / 86400000)));

  const hour12 = normalized.hour12;
  const period = hour12 ? (targetParts.hour24 >= 12 ? 'PM' : 'AM') : '';
  const displayHour = hour12 ? targetParts.hour24 % 12 || 12 : targetParts.hour24;
  const hours = hour12 ? String(displayHour) : String(displayHour).padStart(2, '0');
  const minutes = String(targetParts.minute).padStart(2, '0');
  const seconds = String(targetParts.second).padStart(2, '0');
  const timeMain = `${hours}:${minutes}`;
  const fullTime = normalized.showSeconds ? `${timeMain}:${seconds}` : timeMain;

  const dateText = new Intl.DateTimeFormat(localeTagFor(locale), {
    timeZone: normalized.timezone,
    month: 'short',
    day: 'numeric',
    weekday: 'short',
  }).format(date);

  return {
    city: resolveLocalizedCityName(normalized, locale),
    country: resolveLocalizedCountry(normalized, locale),
    timezone: normalized.timezone,
    hours,
    minutes,
    seconds,
    period,
    timeMain,
    timeSeconds: seconds,
    fullTime,
    dateText,
    dayDiff,
    offsetMinutes: targetOffsetMinutes,
    offsetLabel: formatUtcOffset(targetOffsetMinutes),
    diffMinutes,
    diffLabel: formatHourDiff(diffMinutes),
    isDaytime: targetParts.hour24 >= 6 && targetParts.hour24 < 18,
    hour12,
    showSeconds: normalized.showSeconds,
  };
}

const scoreMatch = (text, query) => {
  if (!text) return 0;
  const lower = String(text).toLowerCase();
  if (lower === query) return 100;
  if (lower.startsWith(query)) return 70;
  if (lower.includes(query)) return 40;
  return 0;
};

export function searchLocalCities(query = '', locale = 'en', limit = 30) {
  const needle = String(query || '')
    .trim()
    .toLowerCase();
  if (!needle) {
    const featured = FEATURED_CITY_IDS.map((id) => CITY_BY_ID.get(id)).filter(Boolean);
    const rest = WORLD_CLOCK_CITIES.filter((city) => !FEATURED_CITY_IDS.includes(city.id));
    return [...featured, ...rest].slice(0, limit).map(cityOptionFromCatalog);
  }

  const scored = [];
  for (const city of WORLD_CLOCK_CITIES) {
    const primaryName = locale === 'zh' ? city.zh : locale === 'ja' ? city.ja : city.en;
    const score = Math.max(
      scoreMatch(primaryName, needle) * 1.2,
      scoreMatch(city.en, needle),
      scoreMatch(city.zh, needle),
      scoreMatch(city.ja, needle),
      scoreMatch(city.timezone, needle) * 0.85,
      scoreMatch(city.countryEn, needle) * 0.75,
      scoreMatch(city.countryZh, needle) * 0.75,
      scoreMatch(city.countryJa, needle) * 0.75,
      scoreMatch(city.keywords, needle) * 0.8
    );
    if (score > 0) scored.push({ city, score });
  }

  scored.sort((a, b) => b.score - a.score || a.city.en.localeCompare(b.city.en));
  const results = scored.slice(0, limit).map((entry) => cityOptionFromCatalog(entry.city));

  if (results.length < limit && typeof Intl.supportedValuesOf === 'function') {
    const existingKeys = new Set(results.map((item) => `${item.timezone}:${item.cityNameEn.toLowerCase()}`));
    for (const tz of Intl.supportedValuesOf('timeZone')) {
      if (results.length >= limit) break;
      if (!tz.toLowerCase().includes(needle)) continue;
      const cityName = fallbackCityNameFromTimeZone(tz);
      const dedupeKey = `${tz}:${cityName.toLowerCase()}`;
      if (existingKeys.has(dedupeKey)) continue;
      existingKeys.add(dedupeKey);
      results.push({
        id: `tz-${tz.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        cityId: '',
        cityName,
        cityNameEn: cityName,
        cityNameZh: '',
        cityNameJa: '',
        country: tz.includes('/') ? tz.split('/')[0] : '',
        countryEn: tz.includes('/') ? tz.split('/')[0] : '',
        countryZh: '',
        countryJa: '',
        admin1: '',
        timezone: tz,
        source: 'intl',
      });
    }
  }

  return results;
}

const openMeteoLangFor = (locale = 'en') => {
  if (locale === 'zh') return 'zh';
  if (locale === 'ja') return 'ja';
  return 'en';
};

export async function searchOnlineCities(
  query = '',
  {
    locale = 'en',
    fetchImpl = typeof fetch === 'function' ? fetch.bind(globalThis) : null,
    timeoutMs = ONLINE_TIMEOUT_MS,
    signal = null,
  } = {}
) {
  const trimmed = String(query || '').trim();
  if (trimmed.length < 2 || !fetchImpl) {
    return { results: [], onlineFailed: false, aborted: false };
  }

  const lang = openMeteoLangFor(locale);
  const cacheKey = `${lang}:${trimmed.toLowerCase()}`;
  if (onlineSearchCache.has(cacheKey)) {
    return { results: onlineSearchCache.get(cacheKey), onlineFailed: false, aborted: false };
  }

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  let abortedExternally = false;
  const onAbort = () => {
    abortedExternally = true;
    controller?.abort();
  };
  if (signal) {
    if (signal.aborted) return { results: [], onlineFailed: false, aborted: true };
    signal.addEventListener('abort', onAbort, { once: true });
  }
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const url = `${OPEN_METEO_GEOCODING_URL}?name=${encodeURIComponent(trimmed)}&count=12&language=${lang}&format=json`;
    const response = await fetchImpl(url, controller ? { signal: controller.signal } : undefined);
    if (!response?.ok) {
      return { results: [], onlineFailed: true, aborted: false };
    }
    const payload = await response.json();
    const rawList = Array.isArray(payload?.results) ? payload.results : [];
    const seen = new Set();
    const normalized = [];

    for (const entry of rawList) {
      if (!entry?.name || !isValidTimeZone(entry.timezone)) continue;
      const name = String(entry.name).trim();
      const country = String(entry.country || entry.country_code || '').trim();
      const admin1 = String(entry.admin1 || '').trim();
      const key = `${entry.timezone}:${name.toLowerCase()}:${admin1.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      normalized.push({
        id: `om-${entry.id || key}`,
        cityId: '',
        cityName: name,
        cityNameEn: lang === 'en' ? name : '',
        cityNameZh: lang === 'zh' ? name : '',
        cityNameJa: lang === 'ja' ? name : '',
        country,
        countryEn: lang === 'en' ? country : '',
        countryZh: lang === 'zh' ? country : '',
        countryJa: lang === 'ja' ? country : '',
        admin1,
        timezone: entry.timezone,
        source: 'online',
      });
    }

    if (onlineSearchCache.size >= ONLINE_CACHE_MAX) {
      const oldestKey = onlineSearchCache.keys().next().value;
      if (oldestKey !== undefined) onlineSearchCache.delete(oldestKey);
    }
    onlineSearchCache.set(cacheKey, normalized);
    return { results: normalized, onlineFailed: false, aborted: false };
  } catch (error) {
    if (abortedExternally || signal?.aborted) {
      return { results: [], onlineFailed: false, aborted: true };
    }
    return { results: [], onlineFailed: true, aborted: false, error: error?.message || '' };
  } finally {
    if (timer) clearTimeout(timer);
    signal?.removeEventListener?.('abort', onAbort);
  }
}

export function clearOnlineCitySearchCache() {
  onlineSearchCache.clear();
}
