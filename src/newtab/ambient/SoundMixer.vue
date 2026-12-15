<template>
  <section class="mix" :aria-label="$t('sounds')">
    <div class="panel-heading">
      <strong>{{ $t('sounds') }}</strong>
      <button type="button" class="glass-row panel-link" :disabled="!playing" @click="mute">{{ $t('muteAll') }}</button>
    </div>
    <div v-for="(sound, i) of sounds" :key="sound" class="sound-row">
      <button
        type="button"
        class="sound-play glass-row"
        :aria-pressed="levels[i] > 0"
        @click="setLevel(i, levels[i] ? 0 : previous[i])"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path v-if="levels[i]" d="M7 5v14M17 5v14" stroke-width="4" />
          <path v-else d="m7 4 12 8-12 8z" fill="currentColor" />
        </svg>
        {{ $t(sound) }}
      </button>
      <input
        type="range"
        class="glass-range"
        min="0"
        max="100"
        :value="levels[i]"
        :style="{ '--level': levels[i] + '%' }"
        :aria-label="$t(sound)"
        @input="setLevel(i, +$event.target.value)"
      />
    </div>
  </section>
</template>
<script setup>
import { computed, onUnmounted, ref, watch } from 'vue';
import { createSoundscape } from './soundscape.js';
import { toast } from '../shared/glassToast.js';
import { translate as t } from '../locales/index.js';

const sounds = ['lakeWaves', 'softRain', 'harmonics'];
const levels = ref([0, 0, 0]);
const previous = [58, 42, 55];
const playing = computed(() => levels.value.some(Boolean));
const emit = defineEmits(['playing']);
watch(playing, (value) => emit('playing', value));
let audio, closeTimer;
function release() {
  clearTimeout(closeTimer);
  void audio?.close();
  audio = null;
}
function applyMix() {
  clearTimeout(closeTimer);
  try {
    if (playing.value) audio ??= createSoundscape();
    audio?.mix(levels.value);
    if (!playing.value) closeTimer = setTimeout(release, 600);
  } catch {
    levels.value = [0, 0, 0];
    release();
    toast.error(t('audioError'));
  }
}
function setLevel(index, value) {
  levels.value[index] = value;
  if (value) previous[index] = value;
  applyMix();
}
function mute() {
  levels.value = [0, 0, 0];
  applyMix();
}
onUnmounted(release);
</script>
<style scoped>
.sound-row,
.sound-play {
  display: flex;
  gap: 10px;
  align-items: center;
}
.sound-row {
  justify-content: space-between;
  margin-top: 5px;
}
.sound-play {
  border: 0;
  font-size: 13px;
  cursor: pointer;
  height: 40px;
  padding-inline: 6px;
}
.sound-play svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-linejoin: round;
}
.sound-row input {
  appearance: none;
  margin: 0 6px;
  width: 44%;
  height: 5px;
  cursor: pointer;
  border-radius: 10px;
  background: linear-gradient(to right, var(--text-main) var(--level), var(--glass-separator) var(--level));
}
.sound-row input::-webkit-slider-thumb {
  appearance: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: white;
  box-shadow: 0 1px 4px #1b213b50;
  border: 1px solid #25385e24;
}
.sound-play[aria-pressed='true'] {
  font-weight: 620;
}
</style>
