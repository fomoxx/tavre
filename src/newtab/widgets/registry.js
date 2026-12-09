import { getDefaultWorldClockProps, normalizeWorldClockProps, resolveLocalizedCityName } from './worldClock.js';
import { TIMESTAMP_UNITS, getDefaultTimestampProps, normalizeTimestampProps } from './timestamp.js';
import { getDefaultCountdownProps, normalizeCountdownProps } from './countdown.js';

export const WIDGET_TYPES = Object.freeze({
  WORLD_CLOCK: 'world-clock',
  TIMESTAMP: 'timestamp',
  COUNTDOWN: 'countdown',
});

export const WIDGET_SIZES = Object.freeze({
  WIDE: 'wide',
  LARGE: 'large',
});

export const BUILTIN_WIDGETS = [
  {
    type: WIDGET_TYPES.WORLD_CLOCK,
    nameKey: 'widgetWorldClock',
    descriptionKey: 'widgetWorldClockDesc',
    defaultSize: WIDGET_SIZES.WIDE,
    supportedSizes: [WIDGET_SIZES.WIDE, WIDGET_SIZES.LARGE],
    defaultProps: getDefaultWorldClockProps,
    normalizeProps: normalizeWorldClockProps,
  },
  {
    type: WIDGET_TYPES.TIMESTAMP,
    nameKey: 'widgetTimestamp',
    descriptionKey: 'widgetTimestampDesc',
    defaultSize: WIDGET_SIZES.WIDE,
    supportedSizes: [WIDGET_SIZES.WIDE, WIDGET_SIZES.LARGE],
    defaultProps: getDefaultTimestampProps,
    normalizeProps: normalizeTimestampProps,
    interactive: true,
  },
  {
    type: WIDGET_TYPES.COUNTDOWN,
    nameKey: 'widgetCountdown',
    descriptionKey: 'widgetCountdownDesc',
    defaultSize: WIDGET_SIZES.WIDE,
    supportedSizes: [WIDGET_SIZES.WIDE, WIDGET_SIZES.LARGE],
    defaultProps: getDefaultCountdownProps,
    normalizeProps: normalizeCountdownProps,
  },
];

const DEFINITIONS_BY_TYPE = new Map(BUILTIN_WIDGETS.map((definition) => [definition.type, definition]));

const createWidgetId = () => `widget-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const isWidgetItem = (item) => item?.kind === 'widget';

export const getWidgetDefinition = (widgetType) => DEFINITIONS_BY_TYPE.get(widgetType) || null;

export const isRegisteredWidgetType = (widgetType) => DEFINITIONS_BY_TYPE.has(widgetType);

export const normalizeWidgetSize = (size, widgetType = '') => {
  const definition = getWidgetDefinition(widgetType);
  const supported = definition?.supportedSizes || [WIDGET_SIZES.WIDE, WIDGET_SIZES.LARGE];
  if (supported.includes(size)) return size;
  return definition?.defaultSize || WIDGET_SIZES.WIDE;
};

export const getNextWidgetSize = (size, widgetType = '') => {
  const current = normalizeWidgetSize(size, widgetType);
  return current === WIDGET_SIZES.LARGE ? WIDGET_SIZES.WIDE : WIDGET_SIZES.LARGE;
};

export const normalizeWidgetProps = (widgetType, props = {}) => {
  const definition = getWidgetDefinition(widgetType);
  if (definition?.normalizeProps) {
    return definition.normalizeProps(props);
  }
  return props && typeof props === 'object' && !Array.isArray(props) ? { ...props } : {};
};

export const createWidgetItem = (widgetType, options = {}) => {
  const definition = getWidgetDefinition(widgetType);
  if (!definition) return null;

  const x = Number.isFinite(Number(options.x)) ? Math.max(0, Number(options.x)) : 0;
  const y = Number.isFinite(Number(options.y)) ? Math.max(0, Number(options.y)) : 0;
  const size = normalizeWidgetSize(options.size || definition.defaultSize, widgetType);
  const props = normalizeWidgetProps(widgetType, options.props || {});

  return {
    instanceId: options.instanceId || createWidgetId(),
    kind: 'widget',
    widgetType: definition.type,
    x,
    y,
    size,
    locked: Boolean(options.locked),
    props,
  };
};

export const getWidgetSummaryLabel = (item, locale = 'en') => {
  if (!isWidgetItem(item)) return '';
  if (item.widgetType === WIDGET_TYPES.WORLD_CLOCK) {
    return resolveLocalizedCityName(item.props || {}, locale);
  }
  if (item.widgetType === WIDGET_TYPES.TIMESTAMP) {
    const custom = String(item.props?.customLabel || '').trim();
    if (custom) return custom;
    return item.props?.unit === TIMESTAMP_UNITS.MILLISECONDS ? 'ms' : 's';
  }
  if (item.widgetType === WIDGET_TYPES.COUNTDOWN) {
    const normalized = normalizeCountdownProps(item.props || {});
    if (normalized.title) return normalized.title;
    return normalized.repeat === 'none' ? `${normalized.targetDate} ${normalized.targetTime}` : normalized.targetTime;
  }
  return item.widgetType || '';
};
