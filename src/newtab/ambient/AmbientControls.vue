<template>
  <div ref="control" class="ambient-controls" data-workspace-reserved @contextmenu.stop @keydown.esc.stop="dismiss">
    <div v-if="showWallpaper" class="ambient-left">
      <button
        type="button"
        class="desk-tool explore"
        :aria-label="$t('exploreEarth')"
        aria-haspopup="dialog"
        @click="
          panel = '';
          emit('explore');
        "
      >
        <svg viewBox="0 0 28 28" aria-hidden="true">
          <circle cx="14" cy="14" r="9.2" />
          <path d="M4.9 13.7C2 16.3.8 18.7 1.7 20.2s7.8 1 15.1-2.9S27.5 9.4 26.2 7.6c-.8-1.2-3.2-1.2-6.1-.5" />
          <circle cx="22.5" cy="13.8" r="1.55" fill="currentColor" />
        </svg>
        <span>{{ $t('exploreEarth') }}</span>
      </button>
      <span class="divider"></span>
      <button
        class="desk-tool change-wallpaper"
        type="button"
        :title="$t('wallpaper')"
        :aria-label="$t('wallpaper')"
        aria-haspopup="dialog"
        @click="appearance"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="16" cy="6" r="3" />
          <path d="M2 19 9 7l5 8 3-5 5 9Z" />
          <path d="m6 12 3 1 2-2" />
        </svg>
        <span>{{ $t('wallpaper') }}</span>
        <svg class="chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6" /></svg>
      </button>
    </div>
    <div v-if="showActions || panel === 'focus'" class="ambient-right">
      <template v-if="showActions">
        <button
          class="desk-tool"
          type="button"
          :aria-label="$t('sounds')"
          :aria-expanded="panel === 'sound'"
          @click="toggle('sound', $event)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 10v4m5-9v14m5-17v20m5-15v10m5-7v4" /></svg>
          <span class="tool-label">{{ $t('sounds') }}</span
          ><i v-if="playing" class="sound-status"></i>
        </button>
        <div v-show="panel === 'sound'" class="tool-panel glass-panel"><SoundMixer @playing="playing = $event" /></div>
        <button
          ref="focusButton"
          class="desk-tool"
          type="button"
          :aria-label="$t('focusTitle')"
          :aria-expanded="panel === 'focus'"
          @click="toggle('focus', $event)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="14" r="8" />
            <path d="M10 2h4m-2 4V2m6 6 2-2m-8 8 3-4" />
          </svg>
          <span :class="{ 'tool-label': !session }">{{ session ? digits : $t('focusTitle') }}</span>
        </button>
      </template>
      <section v-if="panel === 'focus'" class="tool-panel glass-panel" :aria-label="$t('focusTitle')">
        <div class="panel-heading">
          <strong>{{ $t('focusTitle') }}</strong
          ><span>{{ session ? caption : $t('focusLength') }}</span>
        </div>
        <div v-if="session" class="session-time">{{ digits }}</div>
        <div v-else class="duration">
          <button
            v-for="n in [15, 25, 50]"
            :key="n"
            type="button"
            class="glass-row"
            :aria-pressed="duration === n"
            @click="
              duration = n;
              custom = '';
            "
          >
            {{ n }}
          </button>
          <input
            type="number"
            min="1"
            max="99"
            :value="custom"
            :placeholder="$t('focusCustom')"
            @input="setCustom($event.target.value)"
            class="glass-field"
            :aria-label="$t('focusLength')"
            @keydown.enter="begin"
          />
        </div>
        <div class="timer-actions">
          <button
            v-if="session"
            class="glass-control"
            type="button"
            @click="
              stop();
              dismiss();
            "
          >
            {{ $t('focusEnd') }}
          </button>
          <button v-if="session && remaining" class="primary" type="button" @click="pauseOrResume">
            {{ $t(session.paused ? 'focusResume' : 'focusPause') }}
          </button>
          <button v-else class="primary" type="button" :disabled="!validDuration" @click="begin">
            {{ $t('focusStart') }}
          </button>
        </div>
      </section>
      <span v-if="showActions" class="divider"></span>
      <button
        v-if="showActions"
        class="desk-tool view-tool"
        type="button"
        :aria-pressed="quiet"
        :title="$t(quiet ? 'showDesk' : 'quietView')"
        :aria-label="$t(quiet ? 'showDesk' : 'quietView')"
        @click="
          panel = '';
          emit('quiet');
        "
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            v-if="!quiet"
            d="M3 9V4a1 1 0 0 1 1-1h5m6 0h5a1 1 0 0 1 1 1v5m0 6v5a1 1 0 0 1-1 1h-5m-6 0H4a1 1 0 0 1-1-1v-5"
          />
          <path v-else d="M9 3v6H3m12-6v6h6m0 6h-6v6m-6 0v-6H3" />
        </svg>
      </button>
    </div>
  </div>
</template>
<script setup>
import { computed, inject, onMounted, onUnmounted, ref, watch } from 'vue';
import SoundMixer from './SoundMixer.vue';
const props = defineProps({
  quiet: Boolean,
  showWallpaper: Boolean,
  showActions: Boolean,
});
const emit = defineEmits(['quiet', 'appearance', 'explore']);
const { session, remaining, digits, caption, start, stop, pauseOrResume } = inject('deskTime');
const control = ref(null),
  focusButton = ref(null),
  panel = ref(''),
  playing = ref(false),
  duration = ref(25);
const custom = ref('');
function setCustom(value) {
  custom.value = value;
  duration.value = Number(value);
}
const validDuration = computed(() => Number.isInteger(duration.value) && duration.value > 0 && duration.value <= 99);
let anchor;
function appearance() {
  panel.value = '';
  emit('appearance');
}
function toggle(name, event) {
  anchor = event?.currentTarget || focusButton.value || document.activeElement;
  panel.value = panel.value === name ? '' : name;
}
function dismiss() {
  if (!panel.value && props.quiet) emit('quiet');
  else if (panel.value) anchor?.focus();
  panel.value = '';
}
function begin() {
  if (!validDuration.value || (session.value && remaining.value)) return;
  start(duration.value);
  dismiss();
}
function outside(event) {
  if (!control.value?.contains(event.target)) panel.value = '';
}

watch(
  () => props.showActions,
  (visible) => {
    if (visible) return;
    panel.value = '';
    playing.value = false;
  }
);
onMounted(() => {
  document.addEventListener('pointerdown', outside);
  document.addEventListener('focusin', outside);
});
onUnmounted(() => {
  document.removeEventListener('pointerdown', outside);
  document.removeEventListener('focusin', outside);
});
defineExpose({
  dismiss,
});
</script>
<style scoped lang="less">
.ambient-left,
.ambient-right {
  position: fixed;
  display: flex;
  align-items: center;
  bottom: 36px;
  z-index: 17;
  gap: 8px;
}
.ambient-left {
  left: 26px;
}
.ambient-right {
  right: 26px;
  min-height: 42px;
}
.desk-tool {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 42px;
  min-height: 42px;
  background: transparent;
  color: var(--desk-ink);
  text-shadow: var(--desk-shadow);
  font-size: 14px;
  font-weight: 530;
  gap: 9px;
  border: 1px solid transparent;
  border-radius: 24px;
  cursor: pointer;
  padding: 0 10px;
  transition: background-color 0.18s ease;
}
.desk-tool:is(:hover, [aria-expanded='true']) {
  background: color-mix(in srgb, var(--desk-ink) 14%, transparent);
}
.desk-tool svg {
  width: 19px;
  height: 19px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.75;
  stroke-linejoin: round;
  stroke-linecap: round;
  filter: var(--desk-icon-shadow);
}
.ambient-left .explore svg {
  width: 25px;
  height: 25px;
  stroke-width: 1.42;
  transition: transform 320ms var(--glass-ease);
}
@media (prefers-reduced-motion: no-preference) {
  .explore:hover svg {
    transform: rotate(-22deg);
  }
}
.ambient-left .change-wallpaper {
  opacity: 0.86;
}
.desk-tool .chevron {
  width: 15px;
  height: 15px;
}
.desk-tool[aria-expanded='true'] .chevron {
  transform: rotate(180deg);
}
.divider {
  width: 1px;
  height: 18px;
  background: var(--desk-ink);
  opacity: 0.34;
}
.sound-status {
  width: 6px;
  height: 6px;
  border-radius: 100%;
  background: var(--glass-live-dot);
}
.tool-panel {
  position: absolute;
  bottom: calc(100% + 12px);
  width: min(314px, calc(100vw - 32px));
  border-radius: var(--glass-radius-lg);
  padding: 18px;
  max-height: calc(100dvh - 128px);
  overflow: auto;
  @media (prefers-reduced-motion: no-preference) {
    animation: tool-appear 100ms var(--glass-ease);
  }
}
.ambient-left .tool-panel {
  left: 0;
}
.ambient-right .tool-panel {
  right: 0;
}
.tool-panel :deep(.panel-heading) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  min-height: 32px;
  margin-bottom: 10px;
}
.tool-panel :deep(.panel-heading strong) {
  font-size: 16px;
  letter-spacing: -0.02em;
  font-weight: 630;
}
.tool-panel :deep(.panel-link) {
  border: none;
  cursor: pointer;
  padding: 8px;
  color: var(--text-sub);
  font-weight: 500;
}
.tool-panel :deep(.panel-link:disabled) {
  opacity: 0.6;
  cursor: default;
}
.duration,
.timer-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.duration button,
.duration input {
  height: 40px;
  border-radius: 12px;
  border: 1px solid var(--glass-separator);
  flex: 1;
  min-width: 0;
  text-align: center;
  padding: 0;
  font-size: 14px;
}
.duration button[aria-pressed='true'] {
  background: var(--text-main);
  color: var(--app-bg);
}
.duration input {
  width: 76px;
  padding-left: 6px;
  flex: 1.5;
}
.duration input::placeholder {
  font-size: 12px;
}
.session-time {
  text-align: center;
  font-size: 42px;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.045em;
}
.timer-actions {
  margin-top: 16px;
}
.timer-actions button {
  flex: 1;
  height: 40px;
  border-radius: 12px;
  font-size: 14px;
  font-weight: 560;
}
.tool-panel button {
  cursor: pointer;
}
.primary {
  border: none;
  background: var(--text-main);
  color: var(--app-bg);
}
.primary:disabled {
  opacity: 0.5;
  cursor: default;
}
@keyframes tool-appear {
  from {
    opacity: 0.3;
  }
}
@media (max-width: 1100px) {
  .change-wallpaper span,
  .change-wallpaper .chevron,
  .ambient-right .tool-label {
    display: none;
  }
  .ambient-left {
    left: 16px;
  }
  .ambient-right {
    right: 16px;
  }
  .ambient-right,
  .ambient-left {
    gap: 2px;
  }
}
@media (max-width: 940px) {
  .ambient-right,
  .ambient-left {
    bottom: var(--tools-bottom, 90px);
  }
  .tool-panel {
    max-height: calc(100dvh - 200px);
  }
}
@media (max-width: 410px) {
  .ambient-left .explore {
    font-size: 12px;
    gap: 5px;
    padding-inline: 5px;
  }
}
@media (max-width: 355px) {
  .ambient-left .explore span {
    display: none;
  }
}
@media (max-width: 380px) {
  .ambient-left {
    left: 10px;
  }
  .ambient-left .desk-tool {
    gap: 6px;
    font-size: 12px;
  }
  .ambient-right {
    right: 10px;
  }
}
@media (max-height: 540px) and (min-width: 520px) and (max-width: 940px) {
  .ambient-left .desk-tool span,
  .ambient-left .chevron,
  .ambient-right .desk-tool span {
    display: none;
  }
}
@media (max-width: 380px) {
  .ambient-right .desk-tool span {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .tool-panel {
    animation: none;
  }
  .desk-tool {
    transition: none;
  }
}
</style>
