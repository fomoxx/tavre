import { onMounted, onUnmounted, ref, watch } from 'vue';

const sharedNow = ref(new Date());
const subscribers = new Map();
let nextSubId = 0;
let timerId = null;
let listenersBound = false;

const anyNeedsSeconds = () => {
  for (const needs of subscribers.values()) {
    if (needs) return true;
  }
  return false;
};

const clearScheduledTick = () => {
  if (timerId !== null) {
    clearTimeout(timerId);
    timerId = null;
  }
};

const scheduleTick = () => {
  clearScheduledTick();
  if (!subscribers.size) return;

  const nowMs = Date.now();
  const interval = anyNeedsSeconds() ? 1000 : 60000;
  const delay = interval - (nowMs % interval) + 20;

  timerId = setTimeout(() => {
    timerId = null;
    sharedNow.value = new Date();
    scheduleTick();
  }, delay);
  timerId?.unref?.();
};

const syncNow = () => {
  sharedNow.value = new Date();
  scheduleTick();
};

const handleVisibilityOrFocus = () => {
  if (typeof document === 'undefined' || document.visibilityState === 'visible') {
    syncNow();
  }
};

const bindListeners = () => {
  if (listenersBound || typeof window === 'undefined') return;
  document?.addEventListener?.('visibilitychange', handleVisibilityOrFocus);
  window.addEventListener?.('focus', handleVisibilityOrFocus);
  listenersBound = true;
};

const unbindListeners = () => {
  if (!listenersBound || typeof window === 'undefined') return;
  document?.removeEventListener?.('visibilitychange', handleVisibilityOrFocus);
  window.removeEventListener?.('focus', handleVisibilityOrFocus);
  listenersBound = false;
};

export function useWorldClockNow(needsSecondsSource = () => false) {
  const id = ++nextSubId;
  const readNeedsSeconds =
    typeof needsSecondsSource === 'function' ? needsSecondsSource : () => Boolean(needsSecondsSource?.value);

  onMounted(() => {
    subscribers.set(id, Boolean(readNeedsSeconds()));
    bindListeners();
    syncNow();
  });

  watch(
    readNeedsSeconds,
    (next) => {
      if (!subscribers.has(id)) return;
      subscribers.set(id, Boolean(next));
      scheduleTick();
    },
    { flush: 'post' }
  );

  onUnmounted(() => {
    subscribers.delete(id);
    if (!subscribers.size) {
      clearScheduledTick();
      unbindListeners();
    } else {
      scheduleTick();
    }
  });

  return sharedNow;
}
