// The reflection follows a single surface. Keep the changing highlight on a
// separate paint layer; the backdrop and its displacement map stay stationary.
export const LIT_SURFACES = '.glass-tile, .glass-chrome, .glass-surface';

/** Pointer position inside a rectangle, as percentages and as -1..1 from the centre. */
export function pointerWithin(rect, x, y) {
  const px = rect.width ? Math.min(1, Math.max(0, (x - rect.left) / rect.width)) : 0.5;
  const py = rect.height ? Math.min(1, Math.max(0, (y - rect.top) / rect.height)) : 0.5;
  return { px: px * 100, py: py * 100, nx: px * 2 - 1, ny: py * 2 - 1 };
}

export function installGlassPointer(root = globalThis.document) {
  if (!root?.addEventListener) return () => {};
  const reduced = root.defaultView?.matchMedia?.(
    '(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)'
  );
  let lit = null;
  let pending = null;
  let x, y;
  let frame = 0;

  const reset = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    pending = null;
    lit?.classList.remove('glass-lit');
    lit = null;
  };

  const paint = () => {
    frame = 0;
    if (!pending?.isConnected) return reset();
    // Read once before changing any styles, even on a fast pass between buttons.
    const point = pointerWithin(pending.getBoundingClientRect(), x, y);
    if (pending !== lit) {
      lit?.classList.remove('glass-lit');
      lit = pending;
      lit.classList.add('glass-lit');
    }
    if (lit.classList.contains('glass-tile')) {
      lit.style.setProperty('--glass-nx', point.nx.toFixed(2));
      lit.style.setProperty('--glass-ny', point.ny.toFixed(2));
    } else {
      lit.style.setProperty('--glass-px', point.px.toFixed(1) + '%');
      lit.style.setProperty('--glass-py', point.py.toFixed(1) + '%');
    }
  };

  const move = (event) => {
    if (event.buttons || reduced?.matches || (event.pointerType && event.pointerType !== 'mouse')) return reset();
    const surface = event.target?.closest?.(LIT_SURFACES);
    if (!surface) return reset();
    if (pending === surface && x === event.clientX && y === event.clientY) return;
    pending = surface;
    x = event.clientX;
    y = event.clientY;
    if (!frame) frame = requestAnimationFrame(paint);
  };
  const leave = (event) => {
    if (!event.relatedTarget || (pending && !pending.contains(event.relatedTarget))) reset();
  };

  reduced?.addEventListener('change', reset);
  root.defaultView?.addEventListener('blur', reset);
  root.addEventListener('pointermove', move, { passive: true });
  root.addEventListener('pointerout', leave, { passive: true });
  root.addEventListener('pointercancel', reset);
  root.addEventListener('dragstart', reset);
  return () => {
    reset();
    reduced?.removeEventListener('change', reset);
    root.defaultView?.removeEventListener('blur', reset);
    root.removeEventListener('pointermove', move);
    root.removeEventListener('pointerout', leave);
    root.removeEventListener('pointercancel', reset);
    root.removeEventListener('dragstart', reset);
  };
}
