import { reactive } from 'vue';

export const toastState = reactive({
  items: [],
});

let nextToastId = 1;
const MAX_TOASTS = 3;
const DEFAULT_DURATION_SECONDS = 2;

const normalizeInput = (input, fallbackDuration = DEFAULT_DURATION_SECONDS) => {
  if (input && typeof input === 'object') {
    return {
      content: String(input.content ?? ''),
      duration: Number.isFinite(Number(input.duration)) ? Number(input.duration) : fallbackDuration,
    };
  }
  return {
    content: String(input ?? ''),
    duration: fallbackDuration,
  };
};

export const dismissToast = (id) => {
  const index = toastState.items.findIndex((item) => item.id === id);
  if (index >= 0) {
    clearTimeout(toastState.items[index].timer);
    toastState.items.splice(index, 1);
  }
};

const pushToast = (type, input) => {
  const { content, duration } = normalizeInput(input);
  if (!content) return;
  const id = nextToastId++;
  while (toastState.items.length >= MAX_TOASTS) {
    const oldest = toastState.items.shift();
    if (oldest?.timer) clearTimeout(oldest.timer);
  }
  const timer =
    duration > 0
      ? setTimeout(() => {
          dismissToast(id);
        }, duration * 1000)
      : null;
  toastState.items.push({ id, type, content, timer });
};

export const toast = {
  success: (input) => pushToast('success', input),
  error: (input) => pushToast('error', input),
  warning: (input) => pushToast('warning', input),
  info: (input) => pushToast('info', input),
};
