<template>
  <section class="visibility glass-inset" :aria-label="$t('newTabElements')">
    <div class="preview" aria-hidden="true">
      <div class="mini-desk">
        <div class="mini-background"></div>
        <span v-show="settings.showLogo" class="mini-logo"><img src="/img/logo.svg" alt="" />Tavre</span>
        <span class="mini-switcher"><i></i><i></i><i></i></span>
        <span class="mini-search"><i></i></span>
        <span v-show="!settings.hideDock" class="mini-dock"><i v-for="n in 6" :key="n"></i></span>
        <svg v-show="settings.showWallpaperButton !== false" class="mini-wallpaper" viewBox="0 0 58 24">
          <circle cx="13" cy="12" r="9" />
          <ellipse cx="13" cy="12" rx="13" ry="4" transform="rotate(-30 13 12)" />
          <circle cx="49" cy="6" r="3" />
          <path d="M35 19 42 7l5 8 3-5 5 9Z" />
        </svg>
        <svg v-show="settings.showActionBar !== false" class="mini-actions" viewBox="0 0 64 24">
          <path d="M2 10v4m4-9v14m4-17v20m4-15v10m4-7v4M29 3h6m-3 0v3m0 8 3-4" />
          <circle cx="32" cy="14" r="8" />
          <path d="M47 10V5h5m5 0h5v5m0 5v5h-5m-5 0h-5v-5" />
        </svg>
      </div>
    </div>
    <div class="choices">
      <h3>{{ $t('newTabElements') }}</h3>
      <label v-for="[key, position, defaultValue] in elements" :key="key" class="visibility-row">
        <span>{{ $t(key) }}</span>
        <small>{{ $t(position) }}</small>
        <GlassSwitch
          :checked="settings[key] ?? defaultValue"
          :aria-label="$t(key)"
          @change="$emit('settingChanged', { [key]: $event })"
        />
      </label>
    </div>
  </section>
</template>

<script setup>
import GlassSwitch from '../shared/GlassSwitch.vue';

defineProps({ settings: { type: Object, required: true } });
defineEmits(['settingChanged']);

const elements = [
  ['showLogo', 'topLeft', false],
  ['showWallpaperButton', 'bottomLeft', true],
  ['hideDock', 'bottomCenter', false],
  ['showActionBar', 'bottomRight', true],
];
</script>

<style scoped lang="less">
.visibility {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(290px, 1.1fr);
  align-items: center;
  border-radius: var(--glass-radius);
  padding: 16px;
  gap: 24px;
}
.choices h3 {
  font-size: 14px;
  font-weight: 620;
  margin: 0 0 6px;
}
.visibility-row {
  min-height: 40px;
  display: grid;
  grid-template-columns: 1fr auto auto;
  gap: 14px;
  align-items: center;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}
.visibility-row + .visibility-row {
  border-top: 1px solid var(--glass-separator);
}
.visibility-row small {
  color: var(--text-sub);
  font-size: 12px;
  font-weight: 400;
}
.preview {
  container-type: inline-size;
}
.mini-desk {
  position: relative;
  isolation: isolate;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  display: flex;
  justify-content: center;
  border-radius: 10px;
  box-shadow:
    0 0 0 1px var(--glass-inset-border),
    0 3px 8px #13192812;
  color: var(--text-main);
  background: var(--app-bg);
}
:root[data-landscape='orbit'] .mini-desk {
  color: white;
  text-shadow: 0 1px 4px #08143577;
}
.mini-background,
.mini-background::after {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.mini-background {
  z-index: -1;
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
.mini-desk span,
.mini-desk svg {
  position: absolute;
}
.mini-logo {
  top: 5%;
  left: 4%;
  display: flex;
  gap: 1cqw;
  align-items: center;
  font-weight: 650;
  font-size: 2.7cqw;
}
.mini-logo img {
  width: 4cqw;
}
.mini-switcher,
.mini-dock,
.mini-search {
  border-radius: 99px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1cqw;
  background: #fff4;
  box-shadow:
    inset 0 0 0 0.5px #ffffff9e,
    0 1px 4px #18214229;
  i {
    background: currentColor;
    opacity: 0.56;
  }
}
.mini-switcher {
  width: 29%;
  height: 6%;
  top: 6%;
  i {
    width: 25%;
    height: 26%;
    border-radius: 2cqw;
  }
  i:first-child {
    height: 58%;
    opacity: 0.78;
  }
}
.mini-search {
  top: 43%;
  height: 7%;
  width: 45%;
  background: rgba(var(--glass-panel-rgb), 0.84);
  box-shadow: 0 1px 4px #18214220;
}
.mini-search {
  justify-content: flex-start;
  color: var(--text-main);
  i {
    width: 2cqw;
    height: 2cqw;
    border-radius: 50%;
    margin-left: 2cqw;
    border: 1px solid currentColor;
    background: transparent;
  }
}
.mini-dock {
  bottom: 6%;
  width: 26%;
  height: 8%;
  i {
    width: 2.7cqw;
    height: 2.7cqw;
    border-radius: 0.7cqw;
  }
}
.mini-desk svg {
  bottom: 6%;
  height: 8%;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.mini-wallpaper {
  left: 4%;
}
.mini-actions {
  right: 4%;
}
@media (max-width: 900px) {
  .visibility {
    gap: 14px;
    grid-template-columns: minmax(0, 1fr) minmax(235px, 1.3fr);
  }
  .visibility-row {
    gap: 9px;
  }
}
@media (max-width: 620px) {
  .visibility {
    grid-template-columns: 1fr;
    padding: 13px;
  }
  .preview {
    width: min(100%, 270px);
    justify-self: center;
  }
}
</style>
