<template>
  <section class="settings-section">
    <div class="settings-list glass-inset">
      <div class="setting-row">
        <div class="setting-copy">
          <div class="setting-label">{{ $t('theme') }}</div>
        </div>
        <GlassSelect
          v-model:value="themeMode"
          class="command-select command-select-compact"
          :options="themeOptions"
          @change="onThemeChange"
        />
      </div>

      <div class="setting-row">
        <div class="setting-copy">
          <div class="setting-label">{{ $t('glassTint') }}</div>
          <div class="setting-hint">{{ $t('glassTintHint') }}</div>
        </div>
        <div class="glass-tint-segments" role="radiogroup" :aria-label="$t('glassTint')">
          <button
            v-for="step in glassEffectSteps"
            :key="step.value"
            type="button"
            role="radio"
            class="glass-tint-segment"
            :class="{ active: glassEffectLevel === step.value }"
            :aria-checked="glassEffectLevel === step.value"
            @click="selectGlassTint(step.value)"
          >
            {{ step.label }}
          </button>
        </div>
      </div>

      <WallpaperSettings :model-value="wallpaper" @update:model-value="onWallpaperChange" />
    </div>
  </section>
</template>

<script setup>
import { computed, getCurrentInstance, onMounted, onUnmounted, ref, watch } from 'vue';
import { storage } from '../shared/index.js';
import { GLASS_TINT_STEPS, applyGlassTint, normalizeGlassTint } from '../shared/glassTint.js';
import { themeManager, ThemeMode } from '../theme.js';
import GlassSelect from '../shared/GlassSelect.vue';
import WallpaperSettings from './WallpaperSettings.vue';

const props = defineProps({
  settings: {
    type: Object,
    default: () => ({}),
  },
});

const emit = defineEmits(['settingChanged']);
const { proxy } = getCurrentInstance();
let unsubscribeStorage = null;

const themeOptions = computed(() => [
  { label: proxy.$t('themeLight'), value: ThemeMode.LIGHT },
  { label: proxy.$t('themeDark'), value: ThemeMode.DARK },
  { label: proxy.$t('themeAuto'), value: ThemeMode.AUTO },
]);

const themeMode = ref(ThemeMode.AUTO);
const wallpaper = ref(props.settings?.wallpaper);
const glassEffectLevel = ref(0);
const glassEffectSteps = GLASS_TINT_STEPS.map((value) => ({
  value,
  label: String(Math.round(value * 100)),
}));

watch(
  () => props.settings,
  (newSettings) => {
    wallpaper.value = newSettings?.wallpaper;
    const normalizedTint = normalizeGlassTint(newSettings?.glassTint);
    const effective = themeManager.getEffectiveTheme?.() === ThemeMode.DARK ? 'dark' : 'light';
    glassEffectLevel.value = normalizedTint[effective] ?? normalizedTint.light ?? 0;
  },
  { immediate: true, deep: true }
);

const selectGlassTint = (val) => {
  glassEffectLevel.value = val;
  const nextTint = applyGlassTint(val, { animate: false });
  emit('settingChanged', { ...props.settings, glassTint: nextTint });
};

const onWallpaperChange = (value) => {
  wallpaper.value = value;
  emit('settingChanged', { ...props.settings, wallpaper: value });
};

const onThemeChange = async (value) => {
  await themeManager.setMode(value);
};

onMounted(() => {
  themeMode.value = themeManager.getMode();
  unsubscribeStorage = storage.subscribe(({ keys }) => {
    if (keys.includes('theme')) themeMode.value = themeManager.getMode();
  });
});

onUnmounted(() => {
  unsubscribeStorage?.();
  unsubscribeStorage = null;
});
</script>

<style scoped lang="less">
.settings-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 100%;
  font-family:
    Inter,
    -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    'Helvetica Neue',
    Arial,
    sans-serif;
}

.settings-list {
  border-radius: 14px;
  overflow: hidden;
}

.setting-row {
  min-width: 0;
  min-height: 50px;
  border-bottom: 1px solid var(--glass-separator);
  padding: 10px 16px;
  display: grid;
  grid-template-columns: minmax(140px, 0.34fr) minmax(0, 1fr);
  align-items: center;
  gap: 14px;

  &:last-child {
    border-bottom: none;
  }
}

.setting-row-stack {
  grid-template-columns: 1fr;
  align-items: stretch;
  gap: 10px;
}

.setting-copy {
  min-width: 0;
  flex: 1;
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

.glass-tint-segments {
  justify-self: end;
  display: inline-grid;
  grid-template-columns: repeat(3, minmax(48px, 1fr));
  gap: 4px;
  padding: 3px;
  border-radius: 10px;
  background: var(--glass-field-bg);
  border: 1px solid var(--glass-control-border);
}

.glass-tint-segment {
  height: 28px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-sub);
  font-size: 12.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition:
    background-color var(--glass-dur) var(--glass-ease),
    color var(--glass-dur) var(--glass-ease),
    border-color var(--glass-dur) var(--glass-ease),
    box-shadow var(--glass-dur) var(--glass-ease);

  &:hover:not(.active) {
    color: var(--text-main);
    background: var(--glass-row-hover);
  }

  &.active {
    color: var(--text-main);
    background: var(--glass-row-selected);
    border-color: var(--glass-row-stroke);
    box-shadow: var(--glass-row-shadow);
  }
}

.command-select {
  width: 100%;
  max-width: none;

  &.command-select-compact {
    width: min(100%, 240px);
    justify-self: end;
  }
}

@media (max-width: 760px) {
  .setting-row {
    align-items: stretch;
    grid-template-columns: 1fr;
    min-height: 0;
    padding: 11px 13px;
    gap: 8px;
  }

  .command-select.command-select-compact {
    width: 100%;
    justify-self: stretch;
  }
}
</style>
