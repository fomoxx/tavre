import { ref, watch } from 'vue';

// Fixed-size dialogs can start the plate transition and take focus before
// measuring their lists. An early key can request the content immediately.
// Closing (or cancelling a press) invalidates the scheduled mount.
export function usePanelContent(visible) {
  const ready = ref(false);
  watch(
    visible,
    (shown, _, onCleanup) => {
      ready.value = shown && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!shown || ready.value) return;
      const frame = requestAnimationFrame(() => {
        ready.value = true;
      });
      onCleanup(() => cancelAnimationFrame(frame));
    },
    { immediate: true, flush: 'sync' }
  );
  return ready;
}
