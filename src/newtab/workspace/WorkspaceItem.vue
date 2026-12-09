<template>
  <div
    v-if="isWidget"
    tabindex="0"
    role="region"
    :aria-label="widgetAriaLabel"
    class="canvas-item widget-item glass-tile glass-hover"
    :class="[
      {
        wide: item.size !== 'large',
        large: item.size === 'large',
        'widget-interactive': isInteractiveWidget,
        dragging: item.dragging,
        'glass-raised': item.dragging,
      },
      highlightClass,
    ]"
    :style="itemStyle"
    @click.capture="guardClick"
    @contextmenu.prevent="$emit('menu', item, $event)"
    @pointerdown="$emit('pointer-start', item, $event)"
  >
    <WorldClockWidget
      v-if="item.widgetType === WIDGET_TYPES.WORLD_CLOCK"
      :widget-props="item.props"
      :size="item.size"
      :grid-density="gridDensity"
    />
    <TimestampWidget
      v-else-if="item.widgetType === WIDGET_TYPES.TIMESTAMP"
      :widget-props="item.props"
      :size="item.size"
      :grid-density="gridDensity"
    />
    <CountdownWidget
      v-else-if="item.widgetType === WIDGET_TYPES.COUNTDOWN"
      :widget-props="item.props"
      :size="item.size"
      :grid-density="gridDensity"
    />
  </div>
  <button
    v-else
    type="button"
    class="canvas-item glass-tile glass-hover"
    :class="[
      {
        missing: item.missing,
        wide: item.size === 'wide',
        live: isLive,
        dragging: item.dragging,
        'glass-raised': item.dragging,
        nudged,
        'slot-parked': parked,
      },
      highlightClass,
    ]"
    :data-live-tab="isLive ? 'true' : undefined"
    :tabindex="parked ? -1 : undefined"
    :aria-hidden="parked ? 'true' : undefined"
    :style="itemStyle"
    @click.capture="guardClick"
    @click="$emit('open', item, $event)"
    @contextmenu.prevent="$emit('menu', item, $event)"
    @pointerdown="$emit('pointer-start', item, $event)"
  >
    <span v-if="isLive" class="live-dot" aria-hidden="true"></span>
    <BookmarkIcon class="item-icon" :url="item.displayUrl" :label="item.displayTitle || domain" loading="eager" />
    <span class="item-copy">
      <span class="item-title" :class="{ 'glass-label': item.size !== 'wide' }">{{ item.displayTitle }}</span>
      <span class="item-domain glass-ink">{{ item.size === 'wide' ? domain : item.displayTitle || domain }}</span>
    </span>
  </button>
</template>

<script setup>
import { computed, inject } from 'vue';
import BookmarkIcon from '../shared/BookmarkIcon.vue';
import WorldClockWidget from '../widgets/WorldClockWidget.vue';
import TimestampWidget from '../widgets/TimestampWidget.vue';
import CountdownWidget from '../widgets/CountdownWidget.vue';
import { getTranslateLang, translate as t } from '../locales/index.js';
import { WIDGET_TYPES, getWidgetDefinition, getWidgetSummaryLabel, isWidgetItem } from '../widgets/registry.js';
import { getGridOrigin, getGridSize, getItemSpan, getUrlDomain } from './workspace.js';

const props = defineProps({
  item: {
    type: Object,
    required: true,
  },
  gridDensity: {
    type: String,
    default: 'comfortable',
  },
  highlighted: {
    type: Boolean,
    default: false,
  },
  nudged: { type: Boolean, default: false },
  parked: { type: Boolean, default: false },
  isClickSuppressed: { type: Function, default: null },
});

defineEmits(['open', 'menu', 'pointer-start']);

const guardClick = (event) => {
  if (props.isClickSuppressed?.()) {
    event.stopPropagation();
    event.preventDefault();
  }
};

const liveTabs = inject('liveTabs', null);
const isWidget = computed(() => isWidgetItem(props.item));
const isLive = computed(
  () => !isWidget.value && !props.item.missing && Boolean(liveTabs?.hasLiveTab?.(props.item.displayUrl))
);
const isInteractiveWidget = computed(
  () => isWidget.value && getWidgetDefinition(props.item.widgetType)?.interactive === true
);
const gridSize = computed(() => getGridSize(props.gridDensity));
const gridOrigin = computed(() => getGridOrigin());
const span = computed(() => getItemSpan(props.item.size));
const itemPosition = computed(() => ({
  x: gridOrigin.value.x + Math.max(0, props.item.x) * gridSize.value,
  y: gridOrigin.value.y + Math.max(0, props.item.y) * gridSize.value,
}));
const itemStyle = computed(() => ({
  '--grid-size': `${gridSize.value}px`,
  '--item-cols': span.value.cols,
  '--item-rows': span.value.rows,
  '--item-current-x': `${itemPosition.value.x}px`,
  '--item-current-y': `${itemPosition.value.y}px`,
  transform: props.item.dragTransform || `translate3d(${itemPosition.value.x}px, ${itemPosition.value.y}px, 0)`,
}));
const domain = computed(() => getUrlDomain(props.item.displayUrl));
const highlightClass = computed(() => (props.highlighted ? 'highlighted' : ''));
const widgetAriaLabel = computed(() => {
  if (!isWidget.value) return '';
  const def = getWidgetDefinition(props.item.widgetType);
  const typeName = def ? t(def.nameKey) : props.item.widgetType;
  const summary = getWidgetSummaryLabel(props.item, getTranslateLang() || 'en');
  return summary ? `${typeName}: ${summary}` : typeName;
});
</script>

<style scoped lang="less">
/* The tile sits inset in its cell, so neighbouring glass never touches. Only the rendering is inset;
   cells, coordinates and hit-testing of the grid are unchanged. */
.canvas-item {
  --item-inset: 6px;
  position: absolute;
  left: 0;
  top: 0;
  margin: var(--item-inset);
  width: calc(var(--grid-size) * var(--item-cols) - 2 * var(--item-inset));
  height: calc(var(--grid-size) * var(--item-rows) - 2 * var(--item-inset));
  z-index: 2;
  border-radius: var(--glass-radius-tile);
  color: var(--text-main);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 7px 6px;
  cursor: grab;
  text-align: center;
  /* The position is a translate in `transform`, which applies before `scale`. Without this
     origin a scaled tile (press, nudge, enter, leave) would also slide by a share of its distance
     from the board's corner. */
  transform-origin: calc(var(--item-current-x) + 50%) calc(var(--item-current-y) + 50%);
  transition:
    transform 0.16s cubic-bezier(0.2, 0.8, 0.2, 1),
    scale 0.42s var(--glass-spring),
    --glass-hot 0.26s var(--glass-ease),
    --glass-lift 0.18s ease,
    background-color 0.16s ease,
    border-color 0.16s ease,
    box-shadow 0.16s ease,
    opacity 0.16s ease;
  user-select: none;
  touch-action: none;

  /* The pointer light is the hover (glass.less); the tile itself stays put. */
  &:hover,
  &:focus-visible {
    z-index: 4;
  }

  /* A press sinks the glass a little and springs back on release. */
  &:active:not(.dragging):not(.widget-interactive.large) {
    scale: 0.96;
  }

  &.highlighted,
  &.editing {
    z-index: 4;
  }

  &:active {
    cursor: grabbing;
  }

  &.dragging {
    z-index: 6;
    opacity: 0.94;
    cursor: grabbing;
    transition: none;
  }

  &.missing {
    opacity: 0.58;

    .item-icon {
      filter: grayscale(1);
    }
  }

  &.wide {
    flex-direction: row;
    justify-content: flex-start;
    text-align: left;
    padding: 10px 12px;

    .item-copy {
      align-items: flex-start;
    }
  }

  &.widget-item.wide {
    padding: 10px 12px;
  }

  &.widget-item.large {
    flex-direction: column;
    align-items: stretch;
    justify-content: space-between;
    text-align: left;
    padding: 14px;
  }
}

.item-icon {
  width: 50px;
  height: 50px;
  border-radius: 50%;
  font-size: 20px;
}

.live-dot {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--glass-live-dot);
  box-shadow:
    0 0 8px var(--glass-live-dot-glow),
    0 0 0 1px var(--glass-live-dot-ring);
  pointer-events: none;
  transition:
    transform 0.16s ease,
    opacity 0.16s ease;
}

.canvas-item.wide .live-dot {
  top: 9px;
  right: 10px;
}

.item-copy {
  min-width: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  pointer-events: none;
}

.item-title {
  max-width: 100%;
  min-width: 0;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 12px;
  font-weight: 650;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

/* An icon tile names itself in a label under the tile. It waits a moment, so sweeping the pointer
   across the Canvas does not flash a label on every tile. */
.canvas-item:not(.wide) .item-title {
  position: absolute;
  top: calc(100% + 6px);
  left: 50%;
  width: max-content;
  max-width: 168px;
  padding: 5px 9px;
  border-radius: var(--glass-radius-sm);
  font-size: 11.5px;
  text-align: center;
  opacity: 0;
  translate: -50% -4px;
  scale: 0.94;
  transform-origin: 50% 0;
  transition:
    opacity 0.1s ease,
    translate 0.1s ease,
    scale 0.1s ease;
}

/* It rises out of the tile only after the pointer rests, so sweeping across the Canvas is quiet.
   The tile has no native tooltip, so this is the only one. */
.canvas-item:not(.wide):is(:hover, :focus-visible) .item-title {
  opacity: 1;
  translate: -50% 0;
  scale: 1;
  transition:
    opacity 0.18s ease 0.45s,
    translate 0.42s var(--glass-spring) 0.45s,
    scale 0.42s var(--glass-spring) 0.45s;
}

.canvas-item:not(.wide):is(.highlighted, .editing, .dragging) .item-title {
  opacity: 1;
  translate: -50% 0;
}

.item-domain {
  max-width: 100%;
  min-width: 0;
  color: var(--text-muted);
  font-size: 10.5px;
  line-height: 1.1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.canvas-item:not(.wide) .item-domain {
  color: var(--text-sub);
  font-weight: 550;
}

.canvas-item.wide {
  .item-icon {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    font-size: 16px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .canvas-item,
  .item-domain {
    transition: none !important;
    animation: none !important;
  }
  .canvas-item {
    scale: none !important;
  }
  /* The label still waits before it appears, but it does not move. */
  .canvas-item:not(.wide) .item-title {
    translate: -50% 0;
    scale: 1;
    transition-property: opacity;
    transition-duration: 0s;
  }
  .canvas-item:not(.wide):is(:hover, :focus-visible) .item-title {
    transition: opacity 0s linear 0.45s;
  }
  .nudged,
  .highlighted {
    outline: 2px solid var(--line-strong);
  }
}

.slot-parked {
  opacity: 0;
  pointer-events: none;
  transition: none;
}
.nudged {
  animation: recommendation-nudge 700ms ease both;
}
.highlighted {
  animation: locate-halo 700ms ease;
}
/* Halos sit on top of the glass shadow so the rim and elevation never drop out mid-animation. */
@keyframes recommendation-nudge {
  0%,
  100% {
    scale: 1;
    translate: 0 0;
    box-shadow:
      0 0 0 0 transparent,
      var(--glass-shadow);
  }
  15% {
    scale: 1.04;
  }
  30% {
    scale: 1.04;
    translate: 0 -3px;
  }
  45% {
    box-shadow:
      0 0 0 5px var(--focus-ring),
      var(--glass-shadow);
  }
  85% {
    box-shadow:
      0 0 0 9px transparent,
      var(--glass-shadow);
  }
}
@keyframes locate-halo {
  0% {
    box-shadow:
      0 0 0 0 transparent,
      var(--glass-shadow);
  }
  40% {
    box-shadow:
      0 0 0 5px var(--focus-ring),
      var(--glass-shadow);
  }
  100% {
    box-shadow:
      0 0 0 9px transparent,
      var(--glass-shadow);
  }
}
</style>
