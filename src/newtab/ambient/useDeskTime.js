import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { orbitRegions } from './orbitRegions.js';
import { paintHorizon } from './orbitLight.js';
import { normalizeWallpaper } from '../shared/wallpaper.js';
import { clockText, parseSession, remainingTime } from './time.js';
import { getTranslateLang, translate as t } from '../locales/index.js';

const focusKey = 'tavre.focus';
export function useDeskTime(settings) {
  const now = ref(new Date());
  const session = ref(parseSession(localStorage.getItem(focusKey)));
  // Reuse the clock. Focus timers tick every second, but the mask only
  // changes once a minute, and hidden tabs catch up when they become visible.
  const orbit = computed(() => normalizeWallpaper(settings.value.wallpaper).presetId === 'orbit');
  let lastMinute, lastRegion;
  function refreshSun() {
    const minute = Math.floor(now.value.getTime() / 60000);
    const region = orbitRegions[getTranslateLang()];
    if (!orbit.value || document.hidden || (minute === lastMinute && region === lastRegion)) return;
    paintHorizon(now.value, document.documentElement, region);
    lastRegion = region;
    lastMinute = minute;
  }
  watch([orbit, getTranslateLang, () => Math.floor(now.value.getTime() / 60000)], refreshSun, { immediate: true });
  const remaining = computed(() => remainingTime(session.value, now.value.getTime()));
  const digits = computed(() => clockText(now.value, session.value));
  const caption = computed(() => {
    if (!session.value) return '';
    if (!remaining.value) return t('focusDone');
    return session.value.paused ? t('focusPaused') : t('focusRunning');
  });
  const originalTitle = document.title;
  let timeout;
  function tick() {
    clearTimeout(timeout);
    now.value = new Date();
    // After a short completion notice, restore the tab title. Do not
    // overwrite a newer session that another tab may just have started.
    if (session.value?.until && now.value.getTime() - session.value.until >= 60000) session.value = null;
    const running = session.value?.until && remaining.value;
    document.title = session.value ? digits.value + ' · ' + caption.value + ' · Tavre' : originalTitle;
    const step = running ? 1000 : 60000;
    const delay = running ? remaining.value % step || step : step - (now.value.getTime() % step);
    const done = session.value?.until && !remaining.value;
    timeout = setTimeout(tick, (done ? session.value.until + 60000 - now.value.getTime() : delay) + 15);
  }
  function resume() {
    if (document.hidden) return;
    tick();
    refreshSun();
  }
  function update(next) {
    session.value = next;
    if (next) localStorage.setItem(focusKey, JSON.stringify(next));
    else localStorage.removeItem(focusKey);
    tick();
  }
  function start(minutes) {
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 99) return;
    const duration = minutes * 60000;
    update({ duration, until: Date.now() + duration });
  }
  function pauseOrResume() {
    const current = session.value;
    const left = remainingTime(current, Date.now());
    if (!left) {
      tick();
      return;
    }
    update(
      current.paused
        ? { duration: current.duration, until: Date.now() + left }
        : { duration: current.duration, paused: left }
    );
  }
  function sync(event) {
    if (event.key === focusKey || event.key === null) {
      session.value = parseSession(localStorage.getItem(focusKey));
      tick();
    }
  }
  onMounted(() => {
    tick();
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('storage', sync);
  });
  onUnmounted(() => {
    clearTimeout(timeout);
    document.title = originalTitle;
    document.removeEventListener('visibilitychange', resume);
    window.removeEventListener('storage', sync);
  });
  return {
    session,
    remaining,
    digits,
    caption,
    start,
    pauseOrResume,
    stop: () => update(null),
  };
}
