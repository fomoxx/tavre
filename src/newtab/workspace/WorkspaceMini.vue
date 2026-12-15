<template>
  <div class="workspace-mini" :class="{ receiving, strip }">
    <div v-if="!strip" class="mini-scene" aria-hidden="true"></div>
    <div ref="field" class="mini-field">
      <span v-if="!strip" class="mini-search" aria-hidden="true">
        <svg viewBox="0 0 16 16">
          <circle cx="7" cy="7" r="4.8" />
          <path d="m10.5 10.5 3.5 3.5" />
        </svg>
        <i></i>
        <span>{{ $t('searchBookmark') }}</span>
        <svg class="mini-menu" viewBox="0 0 12 12" fill="currentColor">
          <circle v-for="n in 9" :key="n" :cx="2 + ((n - 1) % 3) * 4" :cy="2 + Math.floor((n - 1) / 3) * 4" r="1.2" />
        </svg>
      </span>
      <button
        v-for="{ item, label, style, live, url, letter } in entries"
        :key="item.instanceId"
        type="button"
        class="mini-item"
        :title="strip ? label : undefined"
        :class="{
          wide: item.size === 'wide',
          large: item.size === 'large',
          missing: item.missing,
          located: url && url === highlightUrl,
        }"
        :data-mini-id="item.instanceId"
        :data-live-tab="live || undefined"
        :aria-label="label"
        :aria-pressed="selectedIds.includes(item.instanceId)"
        :disabled="receiving || item.locked"
        :draggable="!receiving && !item.locked"
        :style="style"
        @click.stop="$emit('item-select', item)"
        @keydown.enter.stop
        @keydown.space.stop
        @dragstart.stop="$emit('item-drag', item, $event)"
      >
        <span class="mini-tile">
          <template v-if="item.kind === 'widget'">
            <svg v-if="item.widgetType === 'world-clock'" viewBox="0 0 20 20">
              <circle cx="10" cy="10" r="8" />
              <path d="M10 5v5l3 2" />
            </svg>
            <svg v-else-if="item.widgetType === 'countdown'" viewBox="0 0 20 20">
              <rect x="2" y="4" width="16" height="14" rx="3" />
              <path d="M6 2v4m8-4v4M2 9h16m-11 4h3" />
            </svg>
            <svg v-else viewBox="0 0 20 20"><path d="M2 7h16M2 13h16M9 2 5 18M15 2l-4 16" /></svg>
          </template>
          <span v-else-if="letter" class="mini-icon mini-letter">{{ letter }}</span>
          <BookmarkIcon
            v-else
            class="mini-icon"
            :url="item.displayUrl || item.cachedUrl"
            :label="label"
            :glow="false"
          />
          <span class="mini-caption">{{ label }}</span>
          <i v-if="live" class="mini-live"></i>
        </span>
        <span v-if="selectedIds.includes(item.instanceId)" class="mini-check" aria-hidden="true">
          <svg viewBox="0 0 12 12"><path d="m2 6 3 3 5-6" /></svg>
        </span>
      </button>
    </div>
  </div>
</template>
<script setup>
import { computed, inject, ref, watch } from 'vue';
import BookmarkIcon from '../shared/BookmarkIcon.vue';
import { localMark } from '../shared/localMarks.js';
import { activeFaviconProvider, DEFAULT_FAVICON_PROVIDER } from '../shared/favicon.js';
import { normalizeStrictTabUrl } from '../tabs/liveTabs.js';
import { getTranslateLang, translate } from '../locales/index.js';
import { getWidgetDefinition, getWidgetSummaryLabel, isWidgetItem } from '../widgets/registry.js';

import { miniLayout } from './miniLayout.js';

const props = defineProps({
  items: { type: Array, required: true },
  selectedIds: { type: Array, default: () => [] },
  strip: Boolean,
  receiving: Boolean,
  highlightUrl: { type: String, default: '' },
  gridDensity: { type: String, default: 'comfortable' },
});
defineEmits(['item-select', 'item-drag']);
const liveTabs = inject('liveTabs');

function itemLabel(item) {
  if (!isWidgetItem(item)) return item.displayTitle || item.cachedTitle || item.displayUrl || item.cachedUrl;
  const label = getWidgetDefinition(item.widgetType)?.nameKey;
  return getWidgetSummaryLabel(item, getTranslateLang()) || (label ? translate(label) : item.widgetType);
}
const entries = computed(() =>
  (props.strip ? props.items.map((item) => ({ item })) : miniLayout(props.items, props.gridDensity)).map(
    ({ item, left, top, width, height }) => {
      const label = itemLabel(item);
      const link = item.displayUrl || item.cachedUrl;
      const url = item.missing || isWidgetItem(item) ? '' : normalizeStrictTabUrl(link);
      // A local monogram needs no image component, observers or cache subscriptions.
      const letter =
        props.strip && activeFaviconProvider.value === DEFAULT_FAVICON_PROVIDER && !localMark(link)
          ? (String(label || '').trim()[0] || '?').toUpperCase()
          : '';
      return {
        item,
        label,
        url,
        letter,
        live: !!url && liveTabs.liveIndex.value.urlSet.has(url),
        style: props.strip
          ? undefined
          : {
              left: left * 100 + '%',
              top: top * 100 + '%',
              width: width * 100 + '%',
              height: height * 100 + '%',
              '--icon-limit': height * 78 + 'cqh',
              '--edge': left < 0.25 ? '0' : left + width > 0.75 ? '100%' : '50%',
              '--align': left < 0.25 ? '0%' : left + width > 0.75 ? '-100%' : '-50%',
              '--tip': top < 0.23 ? '100%' : 'auto',
              '--tip-bottom': top < 0.23 ? 'auto' : '100%',
            },
      };
    }
  )
);
const field = ref(null);
watch(
  [() => props.highlightUrl, () => props.receiving && props.selectedIds[0]],
  () => {
    if (!props.strip || !field.value) return;
    const row = field.value.querySelector('.located, [aria-pressed=true]');
    if (row) field.value.scrollTop = row.offsetTop;
    else if (props.receiving) field.value.scrollTop = 0;
  },
  { flush: 'post' }
);
</script>
<style scoped lang="less">
.workspace-mini {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-radius: inherit;
  corner-shape: inherit;
  isolation: isolate;
  background: var(--app-bg);
  color: var(--text-main);
  user-select: none;
  container-type: size;
  svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
}
.mini-scene,
.mini-scene::after {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  pointer-events: none;
}
.mini-scene {
  background-image: var(--app-wallpaper), var(--app-ambient);

  background-size: cover;
  background-position: center;
  filter: blur(calc(var(--app-wallpaper-blur) * 0.2));
  transform: scale(var(--app-wallpaper-scale));
  &::after {
    content: '';
    background: rgba(0, 0, 0, var(--app-wallpaper-dim));
  }
}
:root[data-landscape='orbit'] .workspace-mini {
  color: white;
  .mini-scene::after {
    background-image: linear-gradient(#03112952, #08133210 48%, #05123442);
  }
}
.mini-field {
  position: absolute;
  inset: 5% 1%;
}
.mini-search {
  position: absolute;
  left: 50%;
  translate: -50% -50%;
  pointer-events: none;
}
.mini-search {
  display: flex;
  align-items: center;
  gap: 1.7%;
  padding-inline: 1.5%;
  top: 46.5%;
  width: 54%;
  height: 10.4%;
  background: color-mix(in srgb, var(--app-bg) 58%, transparent);
  border-radius: 100px;
  border: 0.5px solid #ffffff91;
  box-shadow: 0 1px 5px #0813301a;
  color: var(--text-main);
  svg {
    width: 6%;
    height: 76%;
  }
  span,
  .mini-menu {
    display: none;
  }
  i {
    width: 25%;
    height: 18%;
    background: currentColor;
    opacity: 0.26;
    border-radius: 5px;
  }
}
:root[data-landscape='orbit'] .mini-search {
  background: #1d3157d9;
  color: white;
}
// Keep tiny previews diagrammatic. The larger desktop can afford the search label.
@container (min-width: 380px) and (min-height: 190px) {
  .mini-search span,
  .mini-search .mini-menu {
    display: block;
  }
  .mini-search {
    width: 44%;
    height: 9%;
    font-size: min(1.7cqw, 3.8cqh);
    gap: 4%;
    color: var(--text-sub);
    i {
      display: none;
    }
    .mini-menu {
      margin-left: auto;
      fill: currentColor;
      stroke: none;
      width: 5%;
    }
  }
}
.mini-item {
  position: absolute;
  display: grid;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  place-items: center;
  background: none;
  border: 0;
  border-radius: 1.8cqw;
  padding: 0;
  color: inherit;
  font: inherit;
  cursor: grab;
  outline-offset: -1px;
  &:active {
    cursor: grabbing;
  }
  &:disabled {
    cursor: default;
  }
  &.missing .mini-tile {
    opacity: 0.55;
  }
  > * {
    pointer-events: none;
  }
  &.wide .mini-tile,
  &.large .mini-tile {
    aspect-ratio: auto;
    overflow: hidden;
    background: color-mix(in srgb, var(--app-bg) 88%, transparent);
    color: var(--text-main);
    width: 95%;
    height: 90%;
    border-radius: 1.55cqw;
    padding: 0 6%;
    gap: 6%;
    box-shadow:
      inset 0 1px 1px #ffffff6e,
      0 1px 3px #06172c30;
    svg,
    .mini-icon {
      width: 28%;
      height: auto;
      aspect-ratio: 1;
      flex: none;
    }
    .mini-live {
      right: 5%;
      top: 9%;
    }
  }
  &.large .mini-tile {
    flex-direction: column;
    .mini-caption {
      flex: none;
    }
    svg {
      width: 45%;
    }
  }
}
.mini-tile {
  display: flex;
  justify-content: center;
  align-items: center;
  width: min(83%, var(--icon-limit));
  min-width: 0;
  min-height: 0;
  aspect-ratio: 1;
  position: relative;
  transition: scale 160ms var(--glass-ease);
}
.mini-letter {
  display: grid;
  place-items: center;
  color: white;
  font-weight: 650;
  line-height: 1;
  background: linear-gradient(#b8bbc4, #8f939d);
  border-radius: 50%;
  box-shadow: 0 1px 3px #10152226;
}
:root.dark .mini-letter {
  background: linear-gradient(#74777f, #565961);
}
.mini-icon {
  width: 100%;
  height: 100%;
  font-size: min(3cqw, 7cqh);
}
.mini-caption {
  flex: 1;
  min-width: 0;
  min-height: 0;
  font-size: min(2.35cqw, 5cqh);
  font-weight: 570;
  letter-spacing: -0.02em;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
  max-width: 100%;
}
.mini-live,
.mini-check {
  border-radius: 50%;
  position: absolute;
  display: grid;
  place-items: center;
  right: 0;
  top: -4%;
  width: min(1.35cqw, 6px);
  height: min(1.35cqw, 6px);
  background: var(--glass-live-dot);
  box-shadow:
    0 0 0 0.7px white,
    0 1px 3px #07143241;
}
.mini-check {
  top: -3%;
  right: -3%;
  width: 3.3cqw;
  height: 3.3cqw;
  background: #196efa;
  color: white;
  svg {
    width: 83%;
    stroke-width: 2;
  }
}
.mini-item[aria-pressed='true'] {
  z-index: 1;
  outline: 2px solid #65b9ff;
  background: #006aff66;
  .mini-live {
    display: none;
  }
}
.mini-item.located {
  z-index: 1;
  background: var(--pick-tint);
  outline: 2px solid var(--pick-color);
  box-shadow: 0 0 0 4px var(--pick-tint);
}
.mini-item:focus-visible,
.mini-item:enabled:hover {
  z-index: 2;
  .mini-tile {
    scale: 1.16;
  }
  &::after {
    content: attr(aria-label);
    position: absolute;
    left: var(--edge);
    top: var(--tip);
    bottom: var(--tip-bottom);
    translate: var(--align) 0;
    white-space: nowrap;
    width: max-content;
    max-width: 45cqw;
    overflow: hidden;
    text-overflow: ellipsis;
    pointer-events: none;
    border-radius: 6px;
    margin-block: 4px;
    padding: 4px 7px;
    font-size: 11px;
    background: #091222ee;
    color: white;
  }
}
.receiving .mini-item {
  pointer-events: none;
}
@media (prefers-reduced-motion: reduce) {
  .mini-tile {
    transition: none;
  }
  .mini-item:enabled:hover .mini-tile,
  .mini-item:focus-visible .mini-tile {
    scale: 1;
  }
}
@media (prefers-contrast: more), (prefers-reduced-transparency: reduce), (forced-colors: active) {
  .mini-scene {
    display: none;
  }
  .workspace-mini .mini-field {
    color: var(--text-main);
  }
  .workspace-mini .mini-item .mini-tile,
  .workspace-mini .mini-search {
    background: var(--app-bg);
    outline: 1px solid currentColor;
  }
  .mini-item[aria-pressed='true'] {
    outline: 2px solid Highlight;
  }
}
.workspace-mini.strip {
  background: none;
  color: var(--text-main);
  container-type: size;
  .mini-field {
    inset: 0;
    display: flex;
    flex-wrap: wrap;
    align-content: flex-start;
    gap: 4px;
    padding: 2px;
    overflow-y: auto;
    height: 32px;
    overscroll-behavior: contain;
    scrollbar-width: thin;
  }
  .mini-item {
    position: relative;
    width: 28px;
    height: 28px;
    border-radius: 8px;
    flex: none;
    &::after {
      display: none;
    }
    .mini-tile {
      width: 24px;
      height: 24px;
      padding: 0;
      border-radius: 7px;
      .mini-caption {
        display: none;
      }
      .mini-icon,
      svg {
        width: 100%;
        height: 100%;
        font-size: 10px;
      }
      svg {
        width: 17px;
      }
    }
    .mini-live {
      height: 5px;
      width: 5px;
    }
    .mini-check {
      width: 11px;
      height: 11px;
    }
    &[aria-pressed='true'] {
      background: var(--pick-tint);
      outline: 1px solid var(--pick-color);
    }
  }
}
@container (min-height:64px) {
  .workspace-mini.strip .mini-field {
    height: 64px;
  }
}
</style>
