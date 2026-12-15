// Clicking an already keyboard-focused button leaves :focus-visible unchanged.
// Keep the activation on that button until the dialog (possibly async) opens.
const activations = new WeakMap();

export function openDialogFrom(event, open) {
  activations.set(event.currentTarget, event.detail === 0);
  return open();
}

// Text fields and Escape can switch the browser to visible focus while a dialog is open.
export function captureDialogFocus() {
  const trigger = document.activeElement;
  const focusVisible = activations.get(trigger) ?? trigger?.matches(':focus-visible');
  activations.delete(trigger);
  return () => {
    if (trigger?.isConnected) trigger.focus({ preventScroll: true, focusVisible });
  };
}
