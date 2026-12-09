export const TIMESTAMP_UNITS = Object.freeze({
  SECONDS: 'seconds',
  MILLISECONDS: 'milliseconds',
});

export const getDefaultTimestampProps = () => ({
  unit: TIMESTAMP_UNITS.SECONDS,
  customLabel: '',
});

export const normalizeTimestampProps = (props = {}) => {
  const input = props && typeof props === 'object' ? props : {};
  const unit = input.unit === TIMESTAMP_UNITS.MILLISECONDS ? TIMESTAMP_UNITS.MILLISECONDS : TIMESTAMP_UNITS.SECONDS;
  return {
    unit,
    customLabel: String(input.customLabel || '')
      .trim()
      .slice(0, 48),
  };
};

export const getCurrentTimestampText = (unit = TIMESTAMP_UNITS.SECONDS, nowMs = Date.now()) => {
  const safeMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  return unit === TIMESTAMP_UNITS.MILLISECONDS ? String(Math.floor(safeMs)) : String(Math.floor(safeMs / 1000));
};

const pad2 = (value) => String(value).padStart(2, '0');
const pad3 = (value) => String(value).padStart(3, '0');

export const formatDateOnly = (date) => {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
};

export const formatTimeOnly = (date, includeMs = false) => {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  const base = `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
  return includeMs ? `${base}.${pad3(date.getMilliseconds())}` : base;
};

export const formatDateTimeString = (date, includeMs = false) => {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  return `${formatDateOnly(date)} ${formatTimeOnly(date, includeMs)}`;
};

export const formatLocalUtcOffset = (date = new Date()) => {
  const offsetMinutes = -date.getTimezoneOffset();
  if (offsetMinutes === 0) return 'UTC+0';
  const sign = offsetMinutes > 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  return mins ? `UTC${sign}${hours}:${pad2(mins)}` : `UTC${sign}${hours}`;
};

const invalidParsedResult = (empty = false) => ({
  empty,
  valid: false,
  formatted: '',
  datePart: '',
  timePart: '',
  detectedUnit: '',
  utcOffsetLabel: '',
});

export const parseAndFormatTimestamp = (rawInput = '') => {
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) {
    return invalidParsedResult(true);
  }

  if (!/^[+-]?\d+(?:\.\d+)?$/.test(trimmed)) {
    return invalidParsedResult(false);
  }

  const numeric = Number(trimmed);
  if (!Number.isFinite(numeric)) {
    return invalidParsedResult(false);
  }

  const abs = Math.abs(numeric);
  let ms;
  let detectedUnit;

  if (abs < 1e11) {
    ms = Math.round(numeric * 1000);
    detectedUnit = 'seconds';
  } else if (abs < 1e14) {
    ms = Math.round(numeric);
    detectedUnit = 'milliseconds';
  } else if (abs < 1e17) {
    ms = Math.round(numeric / 1000);
    detectedUnit = 'microseconds';
  } else if (abs < 1e20) {
    ms = Math.round(numeric / 1e6);
    detectedUnit = 'nanoseconds';
  } else {
    return invalidParsedResult(false);
  }

  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) {
    return invalidParsedResult(false);
  }

  const includeMs = date.getMilliseconds() !== 0;
  const datePart = formatDateOnly(date);
  const timePart = formatTimeOnly(date, includeMs);
  return {
    empty: false,
    valid: true,
    formatted: `${datePart} ${timePart}`,
    datePart,
    timePart,
    detectedUnit,
    utcOffsetLabel: formatLocalUtcOffset(date),
  };
};

export const copyTextToClipboard = async (text = '') => {
  const value = String(text ?? '');
  if (!value) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback when Clipboard API is restricted.
  }

  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = value;
    textarea.setAttribute('readonly', '');
    textarea.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand?.('copy') ?? false;
    document.body.removeChild(textarea);
    return Boolean(ok);
  } catch {
    return false;
  }
};
