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
        :class="{ active: wallpaper.mode === 'preset' && wallpaper.presetId === preset.id }"
        :aria-pressed="wallpaper.mode === 'preset' && wallpaper.presetId === preset.id"
        :data-wallpaper-preset="preset.id"
        @click="selectWallpaper(preset)"
      >
        <span class="wallpaper-thumb" :style="{ background: getWallpaperPreviewBackground(preset, isDarkTheme) }">
          <span
            v-if="wallpaper.mode === 'preset' && wallpaper.presetId === preset.id"
            class="wallpaper-check"
            aria-hidden="true"
          >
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

      <div class="wallpaper-custom-slot">
        <button
          type="button"
          class="wallpaper-card glass-row"
          :class="{ active: wallpaper.mode === 'custom' && customWallpaperUrl }"
          :aria-pressed="wallpaper.mode === 'custom' && !!customWallpaperUrl"
          data-testid="wallpaper-custom-tile"
          @click="handleCustomTileClick"
        >
          <span
            class="wallpaper-thumb"
            :class="{ 'is-empty': !customWallpaperUrl }"
            :style="
              customWallpaperUrl
                ? {
                    backgroundImage: `url(${customWallpaperUrl})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }
                : undefined
            "
          >
            <svg
              v-if="!customWallpaperUrl"
              class="wallpaper-upload-icon"
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M12 16V4" />
              <path d="m7 9 5-5 5 5" />
              <path d="M20 16v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2" />
            </svg>
            <span v-if="wallpaper.mode === 'custom' && customWallpaperUrl" class="wallpaper-check" aria-hidden="true">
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
          <span class="wallpaper-card-label">{{
            customWallpaperUrl ? $t('wallpaperPresetCustom') : $t('wallpaperUpload')
          }}</span>
        </button>
        <div v-if="customWallpaperExists" class="wallpaper-custom-actions">
          <button
            type="button"
            class="wallpaper-text-action"
            data-testid="wallpaper-replace-btn"
            @click="wallpaperInput?.click()"
          >
            {{ $t('wallpaperReplace') }}
          </button>
          <span class="wallpaper-action-sep" aria-hidden="true">·</span>
          <button
            type="button"
            class="wallpaper-text-action danger"
            data-testid="wallpaper-remove-btn"
            @click="removeWallpaper"
          >
            {{ $t('wallpaperRemove') }}
          </button>
        </div>
      </div>
      <input ref="wallpaperInput" type="file" accept="image/*" hidden @change="uploadWallpaper" />
    </div>

    <div v-if="wallpaper.mode === 'custom' || wallpaper.presetId !== 'default'" class="wallpaper-adjustments">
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
import { computed, getCurrentInstance, onMounted, onUnmounted, ref } from 'vue';
import { themeManager, ThemeMode } from '../theme.js';
import {
  WALLPAPER_PRESETS,
  applyWallpaper,
  clearCustomWallpaper,
  getWallpaperPreviewBackground,
  loadCustomWallpaper,
  normalizeWallpaper,
  saveCustomWallpaper,
} from '../shared/wallpaper.js';

const props = defineProps({
  modelValue: {
    type: Object,
    default: () => ({}),
  },
});

const emit = defineEmits(['update:modelValue']);
const { proxy } = getCurrentInstance();

const wallpaperInput = ref(null);
const customWallpaperUrl = ref('');
const customWallpaperExists = computed(() => Boolean(customWallpaperUrl.value));
const isDarkTheme = ref(themeManager.getEffectiveTheme?.() === ThemeMode.DARK);
const wallpaper = computed(() => normalizeWallpaper(props.modelValue));
let unsubscribeTheme = null;

const wallpaperLabels = {
  default: 'wallpaperPresetDefault',
  fjord: 'wallpaperPresetFjord',
  dune: 'wallpaperPresetDune',
  sage: 'wallpaperPresetSage',
  prism: 'wallpaperPresetPrism',
};

const revokeCustomPreviewUrl = () => {
  if (customWallpaperUrl.value?.startsWith('blob:')) {
    URL.revokeObjectURL(customWallpaperUrl.value);
  }
  customWallpaperUrl.value = '';
};

const refreshCustomPreview = async () => {
  try {
    const loaded = await loadCustomWallpaper();
    const nextUrl = loaded?.objectUrl || '';
    if (
      customWallpaperUrl.value &&
      customWallpaperUrl.value !== nextUrl &&
      customWallpaperUrl.value.startsWith('blob:')
    ) {
      URL.revokeObjectURL(customWallpaperUrl.value);
    }
    customWallpaperUrl.value = nextUrl;
  } catch {
    revokeCustomPreviewUrl();
  }
};

const setWallpaper = (value) => {
  void applyWallpaper(value);
  emit('update:modelValue', value);
};

const selectWallpaper = (preset) => setWallpaper({ ...wallpaper.value, mode: 'preset', presetId: preset.id });

const adjustWallpaper = (key, value) => setWallpaper({ ...wallpaper.value, [key]: Number(value) });

const handleCustomTileClick = () => {
  if (customWallpaperUrl.value) {
    setWallpaper({ ...wallpaper.value, mode: 'custom' });
    return;
  }
  wallpaperInput.value?.click();
};

const uploadWallpaper = async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    await saveCustomWallpaper(file);
    await refreshCustomPreview();
    setWallpaper({ ...wallpaper.value, mode: 'custom' });
    proxy?.$message?.success(proxy.$t('wallpaperSaved'));
  } catch (error) {
    proxy?.$message?.error(
      proxy.$t(error?.message === 'wallpaperTooLarge' ? 'wallpaperTooLarge' : 'wallpaperInvalidFile')
    );
  } finally {
    event.target.value = '';
  }
};

const removeWallpaper = async () => {
  try {
    await clearCustomWallpaper();
    revokeCustomPreviewUrl();
    setWallpaper({ ...wallpaper.value, mode: 'preset' });
    proxy?.$message?.success(proxy.$t('wallpaperRemoved'));
  } catch {
    proxy?.$message?.error(proxy.$t('wallpaperInvalidFile'));
  }
};

onMounted(async () => {
  if (typeof themeManager.subscribe === 'function') {
    unsubscribeTheme = themeManager.subscribe((effectiveTheme) => {
      isDarkTheme.value = effectiveTheme === ThemeMode.DARK;
    });
  }
  await refreshCustomPreview();
});

onUnmounted(() => {
  revokeCustomPreviewUrl();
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
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  min-width: 0;
}

.wallpaper-custom-slot {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.wallpaper-card {
  width: 100%;
  min-width: 0;
  padding: 6px;
  border-radius: 10px;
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
  border-radius: 6px;
  overflow: hidden;
  border: 1px solid var(--glass-control-border);
  background-color: var(--glass-field-bg);
  display: flex;
  align-items: center;
  justify-content: center;

  &.is-empty {
    border-style: dashed;
    background-color: transparent;
  }
}

.wallpaper-upload-icon {
  color: var(--text-muted);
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

.wallpaper-custom-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  padding: 0 2px;
}

.wallpaper-text-action {
  border: none;
  padding: 1px 2px;
  background: transparent;
  color: var(--text-sub);
  font: inherit;
  font-size: 11px;
  font-weight: 550;
  cursor: pointer;

  &:hover {
    color: var(--text-main);
    text-decoration: underline;
  }

  &.danger:hover {
    color: var(--status-error);
  }
}

.wallpaper-action-sep {
  color: var(--text-muted);
  font-size: 11px;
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
  .wallpaper-gallery {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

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
