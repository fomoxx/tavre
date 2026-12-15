import { onBeforeUnmount } from 'vue';

// One unscaled label for the entire board. Never measure every tile on mount
// or on mousemove, and never show a duplicate of an already readable name.
export function useCanvasTitle(tip) {
  let anchor, timer;
  function hide(event) {
    if (event?.type === 'scroll' && event.target === tip.value) return;
    clearTimeout(timer);
    anchor = null;
    if (tip.value) tip.value.hidden = true;
    window.removeEventListener('blur', hide);
    window.removeEventListener('resize', hide);
    window.removeEventListener('scroll', hide, true);
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('wheel', onWheel, true);
  }
  function onKey(event) {
    const label = tip.value;
    if (!label.hidden && label.scrollHeight > label.clientHeight && ['PageUp', 'PageDown'].includes(event.key)) {
      event.preventDefault();
      label.scrollTop += (event.key === 'PageUp' ? -1 : 1) * (label.clientHeight - 24);
    } else hide();
  }
  function onWheel(event) {
    if (event.ctrlKey || !anchor?.contains(event.target)) return;
    event.preventDefault();
    tip.value.scrollTop += event.deltaY;
  }
  function reveal() {
    if (!anchor?.isConnected || !tip.value) return;
    const text = anchor.querySelector('.item-title');
    if (!text || (text.scrollWidth <= text.clientWidth && text.scrollHeight <= text.clientHeight)) return;
    const box = anchor.getBoundingClientRect();
    const label = tip.value;
    label.textContent = text.textContent;
    label.hidden = false;
    label.scrollTop = 0;
    if (label.scrollHeight > label.clientHeight)
      window.addEventListener('wheel', onWheel, { capture: true, passive: false });
    const { width, height } = label.getBoundingClientRect();
    const left = Math.min(innerWidth - width - 12, box.left + (box.width - width) / 2);
    const top =
      box.top >= height + 18 || box.bottom + height + 18 > innerHeight ? box.top - height - 6 : box.bottom + 6;
    label.style.left = Math.round(Math.max(12, left)) + 'px';
    label.style.top = Math.round(Math.max(12, top)) + 'px';
  }
  function enter(event) {
    const tile = event.target.closest('button.canvas-item');
    if (!tile || tile === anchor || event.buttons || event.pointerType === 'touch') return;
    const keyboard = event.type === 'focusin';
    if (keyboard && !tile.matches(':focus-visible')) return;
    hide();
    anchor = tile;
    timer = setTimeout(reveal, keyboard ? 120 : 420);
    window.addEventListener('blur', hide);
    window.addEventListener('resize', hide);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('keydown', onKey, true);
  }
  function leave(event) {
    if (anchor && !anchor.contains(event.relatedTarget)) hide();
  }
  onBeforeUnmount(hide);
  return { enter, leave, hide };
}
