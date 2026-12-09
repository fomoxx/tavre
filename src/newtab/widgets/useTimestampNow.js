import { onMounted, onUnmounted, ref, watch } from 'vue';

const sharedNowMs = ref(Date.now());
const subscribers = new Map();
let nextSubId = 0;
let timerId = null;
let listenersBound = false;

const anyNeedsMilliseconds = () => {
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
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

  const nowMs = Date.now();
  const delay = anyNeedsMilliseconds() ? 50 : 1000 - (nowMs % 1000) + 15;

  timerId = setTimeout(() => {
    timerId = null;
    sharedNowMs.value = Date.now();
    scheduleTick();
  }, delay);
  timerId?.unref?.();
};

const syncNow = () => {
  sharedNowMs.value = Date.now();
  scheduleTick();
};

const handleVisibilityOrFocus = () => {
  if (typeof document === 'undefined' || document.visibilityState === 'visible') {
    syncNow();
  } else {
    clearScheduledTick();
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

export function useTimestampNow(needsMsSource = () => false) {
  const id = ++nextSubId;
  const readNeedsMs = typeof needsMsSource === 'function' ? needsMsSource : () => Boolean(needsMsSource?.value);

  onMounted(() => {
    subscribers.set(id, Boolean(readNeedsMs()));
    bindListeners();
    syncNow();
  });

  watch(
    readNeedsMs,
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

  return sharedNowMs;
}
