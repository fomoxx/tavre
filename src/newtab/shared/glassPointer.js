// The glass answers the hand. One delegated listener lights the clear surface under the mouse (a
// soft highlight that follows the pointer, and depth for the icon inside) and sends a small ring of
// light through the glass where it is pressed. glass.less draws both from the variables set here,
// so a new surface gets them just by using .glass-tile, .glass-chrome or .glass-surface. Dense
// panels are left still, so nothing moves under text that is being read.

export const LIT_SURFACES = '.glass-tile, .glass-chrome, .glass-surface';

/** Pointer position inside a rectangle, as percentages and as -1..1 from the centre. */
export function pointerWithin(rect, x, y) {
  const px = rect.width ? Math.min(1, Math.max(0, (x - rect.left) / rect.width)) : 0.5;
  const py = rect.height ? Math.min(1, Math.max(0, (y - rect.top) / rect.height)) : 0.5;
  return { px: px * 100, py: py * 100, nx: px * 2 - 1, ny: py * 2 - 1 };
}

const setPoint = (element, prefix, point) => {
  element.style.setProperty(`--glass-${prefix}x`, `${point.px.toFixed(1)}%`);
  element.style.setProperty(`--glass-${prefix}y`, `${point.py.toFixed(1)}%`);
};

export function installGlassPointer(root = globalThis.document) {
  if (!root?.addEventListener) return () => {};
  let lit = null;
  let last = null;
  let frame = 0;

  const paint = () => {
    frame = 0;
    if (!lit?.isConnected || !last) return;
    const point = pointerWithin(lit.getBoundingClientRect(), last.clientX, last.clientY);
    setPoint(lit, 'p', point);
    lit.style.setProperty('--glass-nx', point.nx.toFixed(3));
    lit.style.setProperty('--glass-ny', point.ny.toFixed(3));
  };

  const light = (next) => {
    if (next === lit) return;
    lit?.classList.remove('glass-lit');
    lit = next;
    lit?.classList.add('glass-lit');
  };

  const move = (event) => {
    if (event.pointerType && event.pointerType !== 'mouse') return;
    light(event.target?.closest?.(LIT_SURFACES) || null);
    last = event;
    if (lit && !frame) frame = requestAnimationFrame(paint);
  };

  const leave = (event) => {
    if (!event.relatedTarget) light(null);
  };

  const press = (event) => {
    if (event.button !== 0) return;
    const surface = event.target?.closest?.(LIT_SURFACES);
    if (!surface) return;
    setPoint(surface, 'r', pointerWithin(surface.getBoundingClientRect(), event.clientX, event.clientY));
    // Restart the ring even when the same surface is pressed again.
    surface.classList.remove('glass-rippling');
    void surface.offsetWidth;
    surface.classList.add('glass-rippling');
  };

  const settle = (event) => {
    if (event.animationName === 'glass-ripple') event.target.classList.remove('glass-rippling');
  };

  root.addEventListener('pointermove', move, { passive: true });
  root.addEventListener('pointerout', leave, { passive: true });
  root.addEventListener('pointerdown', press, { passive: true });
  root.addEventListener('animationend', settle);
  return () => {
    cancelAnimationFrame(frame);
    light(null);
    root.removeEventListener('pointermove', move);
    root.removeEventListener('pointerout', leave);
    root.removeEventListener('pointerdown', press);
    root.removeEventListener('animationend', settle);
  };
}
