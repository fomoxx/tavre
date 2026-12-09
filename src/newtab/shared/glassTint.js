// The user's glass effect level, stored in `settings.glassTint`.
// Three discrete steps: 0 (default, crystal-clear glass), 0.5 (50, soft frost), 1 (100, dense frost).

export const GLASS_TINT_STEPS = Object.freeze([0, 0.5, 1]);
export const GLASS_TINT_RANGE = Object.freeze({ min: 0, max: 1, step: 0.5 });

const clampTint = (value) => {
  if (value === null || value === undefined || value === '') return 0;
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  const scaled = number === 50 || number === 100 ? number / 100 : number;
  if (scaled <= 0.25) return 0;
  if (scaled <= 0.75) return 0.5;
  return 1;
};

export function normalizeGlassTint(value) {
  if (typeof value === 'number' || typeof value === 'string') {
    const unified = clampTint(value);
    return { light: unified, dark: unified };
  }
  return { light: clampTint(value?.light), dark: clampTint(value?.dark) };
}

/** Sets the per-theme scale on :root. On first paint there is nothing to glide from. */
export function applyGlassTint(value, { root = globalThis.document?.documentElement, animate = true } = {}) {
  if (!root) return normalizeGlassTint(value);
  const tint = normalizeGlassTint(value);
  if (!animate) root.style.transition = 'none';
  root.style.setProperty('--glass-tint-light', String(tint.light));
  root.style.setProperty('--glass-tint-dark', String(tint.dark));
  if (!animate) {
    void getComputedStyle(root).getPropertyValue('--glass-tint-scale');
    root.style.removeProperty('transition');
  }
  return tint;
}
