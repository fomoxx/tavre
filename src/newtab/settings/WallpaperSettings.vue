<template>
  <div class="setting-row setting-row-stack">
    <div class="setting-copy">
      <div class="setting-label">{{ $t('wallpaper') }}</div>
      <div class="setting-hint">{{ $t('wallpaperHint') }}</div>
    </div>

    <div class="wallpaper-gallery">
      <button
        v-for="preset in WALLPAPER_PRESETS"
        :key="preset.id"
        type="button"
        class="wallpaper-card glass-row"
        :class="{ active: wallpaper.presetId === preset.id }"
        :aria-pressed="wallpaper.presetId === preset.id"
        :data-wallpaper-preset="preset.id"
        @click="selectWallpaper(preset)"
      >
        <span class="wallpaper-thumb" :style="{ background: wallpaperPreview(preset) }">
          <span v-if="wallpaper.presetId === preset.id" class="wallpaper-check" aria-hidden="true">
            <svg viewBox="0 0 16 16" width="11" height="11" fill="none">
              <path
                d="M3.5 8.2L6.6 11.3L12.6 4.8"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </span>
        </span>
        <span class="wallpaper-card-label">{{ $t(wallpaperLabels[preset.id]) }}</span>
      </button>
    </div>
    <div v-if="wallpaper.presetId !== 'default'" class="wallpaper-adjustments">
      <label class="wallpaper-slider-row">
        <span class="wallpaper-slider-meta">
          <span>{{ $t('wallpaperBlur') }}</span>
          <span class="wallpaper-slider-val">{{ wallpaper.blur }}px</span>
        </span>
        <input
          type="range"
          class="glass-range"
          min="0"
          max="24"
          step="2"
          :value="wallpaper.blur"
          @input="adjustWallpaper('blur', $event.target.value)"
        />
      </label>
      <label class="wallpaper-slider-row">
        <span class="wallpaper-slider-meta">
          <span>{{ $t('wallpaperDim') }}</span>
          <span class="wallpaper-slider-val">{{ wallpaper.dim }}%</span>
        </span>
        <input
          type="range"
          class="glass-range"
          min="0"
          max="50"
          step="5"
          :value="wallpaper.dim"
          @input="adjustWallpaper('dim', $event.target.value)"
        />
      </label>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { themeManager, ThemeMode } from '../theme.js';
import {
  applyWallpaper,
  normalizeWallpaper,
  WALLPAPER_PRESETS,
  getWallpaperPreviewBackground,
} from '../shared/wallpaper.js';
const props = defineProps({
  modelValue: {
    type: Object,
    default: undefined,
  },
});

const emit = defineEmits(['update:modelValue']);
const isDarkTheme = ref(themeManager.getEffectiveTheme?.() === ThemeMode.DARK);
const wallpaper = computed(() => normalizeWallpaper(props.modelValue));
let unsubscribeTheme = null;
const wallpaperPreview = (preset) => getWallpaperPreviewBackground(preset, isDarkTheme.value);
const wallpaperLabels = { orbit: 'orbitTitle', default: 'wallpaperPresetDefault' };
const setWallpaper = (value) => {
  void applyWallpaper(value);
  emit('update:modelValue', value);
};

const selectWallpaper = (preset) => setWallpaper({ ...wallpaper.value, mode: 'preset', presetId: preset.id });

const adjustWallpaper = (key, value) => setWallpaper({ ...wallpaper.value, [key]: Number(value) });

onMounted(() => {
  if (typeof themeManager.subscribe === 'function') {
    unsubscribeTheme = themeManager.subscribe((effectiveTheme) => {
      isDarkTheme.value = effectiveTheme === ThemeMode.DARK;
    });
  }
});

onUnmounted(() => {
  unsubscribeTheme?.();
  unsubscribeTheme = null;
});
</script>

<style scoped lang="less">
.setting-row-stack {
  min-width: 0;
  border-bottom: 1px solid var(--glass-separator);
  padding: 10px 16px;
  display: grid;
  grid-template-columns: 1fr;
  align-items: stretch;
  gap: 10px;

  &:last-child {
    border-bottom: none;
  }
}

.setting-copy {
  min-width: 0;
}

.setting-label {
  color: var(--text-main);
  font-size: 14px;
  font-weight: 600;
}

.setting-hint {
  margin-top: 2px;
  color: var(--text-sub);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.45;
}

.wallpaper-gallery {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  min-width: 0;
}

.wallpaper-card {
  width: 100%;
  min-width: 0;
  padding: 6px;
  border-radius: calc(var(--glass-radius-sm) + 7px);
  corner-shape: var(--glass-curve, round);
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-sub);
  display: flex;
  flex-direction: column;
  gap: 6px;
  text-align: left;
  cursor: pointer;
  transition:
    background-color var(--glass-dur) var(--glass-ease),
    border-color var(--glass-dur) var(--glass-ease),
    color var(--glass-dur) var(--glass-ease),
    box-shadow var(--glass-dur) var(--glass-ease);

  &:hover {
    color: var(--text-main);
    background: var(--glass-row-hover);
  }

  &:focus-visible {
    outline: 2px solid var(--glass-focus-outline);
    outline-offset: 2px;
  }

  &.active {
    color: var(--text-main);
    background: var(--glass-row-selected);
    border-color: var(--glass-row-stroke);
    box-shadow: var(--glass-row-shadow);
  }
}

.wallpaper-thumb {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  max-height: 124px;
  border-radius: var(--glass-radius-sm);
  corner-shape: inherit;
  overflow: hidden;
  border: 1px solid var(--glass-control-border);
  background-color: var(--glass-field-bg);
  display: flex;
  align-items: center;
  justify-content: center;
}

.wallpaper-check {
  position: absolute;
  top: 5px;
  right: 5px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--glass-row-selected);
  border: 1px solid var(--glass-control-border);
  box-shadow: var(--glass-row-shadow);
  color: var(--text-main);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.wallpaper-card-label {
  padding: 0 2px;
  font-size: 12px;
  font-weight: 560;
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wallpaper-adjustments {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  padding: 10px 4px 2px;
  margin-top: 2px;
  border-top: 1px solid var(--glass-separator);
}

.wallpaper-slider-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.wallpaper-slider-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  font-weight: 550;
  color: var(--text-sub);
}

.wallpaper-slider-val {
  color: var(--text-main);
  font-variant-numeric: tabular-nums;
}

.glass-range {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 6px;
  border-radius: 999px;
  background: var(--glass-field-bg);
  border: 1px solid var(--glass-control-border);
  outline: none;
  cursor: pointer;

  &::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--text-main);
    border: 2px solid var(--glass-popover-bg);
    box-shadow: var(--glass-row-shadow);
    cursor: pointer;
  }

  &::-moz-range-thumb {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--text-main);
    border: 2px solid var(--glass-popover-bg);
    box-shadow: var(--glass-row-shadow);
    cursor: pointer;
  }
}

@media (max-width: 760px) {
  .setting-row-stack {
    padding: 11px 13px;
  }
}

@media (max-width: 520px) {
  .wallpaper-adjustments {
    grid-template-columns: 1fr;
    gap: 10px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .wallpaper-card {
    transition: none;
  }
}
</style>
