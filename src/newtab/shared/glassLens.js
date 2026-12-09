/*
 * Rim lens for liquid glass surfaces (Chromium only).
 *
 * A surface opts in with `v-glass-lens`. Its backdrop bends only inside a rim along the edge, like
 * the thick edge of a glass slab; the middle stays flat so content seen through it is not
 * distorted. The bend is an SVG feDisplacementMap split into red, green and blue passes. glass.less
 * appends it last to backdrop-filter through the non-inherited `--glass-lens` property, so the
 * blur and colour steps run first in one pass and the bend stays crisp.
 *
 * Maps are nine slices: four corners and four one-pixel edge strips, built once per corner radius
 * and rim width and reused by every surface of that shape. A resize only moves the slices. Every
 * surface gets its own <svg> and filter id. Firefox parses url() in backdrop-filter but draws
 * nothing, and Safari does not draw it either, so they keep the CSS-only glass.
 *
 * Leave the lens off surfaces that animate with transforms or get their own compositing layer
 * (menus, dialogs, drawers); Chromium can draw the map itself instead of the bent backdrop there.
 */

export const LENS = Object.freeze({
  maxRim: 44,
  minRim: 4,
  minSide: 32,
  // At the outer edge the slab looks 1.1 rims inward, easing to nothing at the rim's inner edge.
  depth: 1.1,
  falloff: 2.6,
  // Red bends 15% further and blue 15% less than green.
  split: 0.15,
});

/** Rim width for a surface, or 0 when the surface is too small for a lens. */
export function lensRim(width, height) {
  const side = Math.min(width, height);
  if (!(side >= LENS.minSide)) return 0;
  return Math.min(LENS.maxRim, Math.max(LENS.minRim, side / 3.5));
}

/** How far inward, in px, a point `d` px inside the edge looks. */
export function lensOffset(d, rim) {
  if (!(d > 0) || d >= rim) return 0;
  return LENS.depth * rim * (1 - d / rim) ** LENS.falloff;
}

/** The largest offset; feDisplacementMap needs a scale of twice this. */
export const lensMaxOffset = (rim) => LENS.depth * rim;

// 128 is no displacement. Red carries the sideways bend, green the vertical one.
const encode = (value) => Math.max(1, Math.min(255, Math.round(128 + 127 * value)));

const piece = (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4).fill(128) });

/** Field for the top-left corner of a rounded rectangle, matching the corner CSS draws. */
export function lensCorner(radius, rim) {
  const size = Math.max(1, Math.ceil(Math.max(radius, rim)));
  const max = lensMaxOffset(rim);
  const out = piece(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const px = x + 0.5;
      const py = y + 0.5;
      let d;
      if (px < radius && py < radius) d = radius - Math.hypot(radius - px, radius - py);
      else if (px < radius) d = px;
      else if (py < radius) d = py;
      else d = Math.min(px, py);
      const offset = lensOffset(d, rim) / max;
      // Bend toward the inner end of the corner so the direction turns smoothly into both edges,
      // even when the rim is wider than the radius.
      const nx = size - px;
      const ny = size - py;
      const length = Math.hypot(nx, ny) || 1;
      const i = (y * size + x) * 4;
      out.data[i] = encode((offset * nx) / length);
      out.data[i + 1] = encode((offset * ny) / length);
      out.data[i + 3] = 255;
    }
  }
  return out;
}

/** Field for the top edge: one pixel wide, stretched along the edge. */
export function lensEdge(rim) {
  const depth = Math.max(1, Math.ceil(rim));
  const max = lensMaxOffset(rim);
  const out = piece(1, depth);
  for (let y = 0; y < depth; y += 1) {
    out.data[y * 4 + 1] = encode(lensOffset(y + 0.5, rim) / max);
    out.data[y * 4 + 3] = 255;
  }
  return out;
}

// Mirroring a field also flips the sign of the bend along that axis.
function mirror(source, flipX, flipY) {
  const { width, height, data } = source;
  const out = piece(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const from = ((flipY ? height - 1 - y : y) * width + (flipX ? width - 1 - x : x)) * 4;
      const to = (y * width + x) * 4;
      out.data[to] = flipX ? 256 - data[from] : data[from];
      out.data[to + 1] = flipY ? 256 - data[from + 1] : data[from + 1];
      out.data[to + 3] = 255;
    }
  }
  return out;
}

function transpose(source) {
  const { width, height, data } = source;
  const out = piece(height, width);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const from = (y * width + x) * 4;
      const to = (x * height + y) * 4;
      out.data[to] = data[from + 1];
      out.data[to + 1] = data[from];
      out.data[to + 3] = 255;
    }
  }
  return out;
}

export const SLICE_NAMES = ['top', 'bottom', 'left', 'right', 'tl', 'tr', 'bl', 'br'];

/** The nine-slice map for one corner radius and rim width (the middle is a neutral flood). */
export function lensSlices(radius, rim) {
  const tl = lensCorner(radius, rim);
  const top = lensEdge(rim);
  const left = transpose(top);
  return {
    size: tl.width,
    depth: top.height,
    tl,
    tr: mirror(tl, true, false),
    bl: mirror(tl, false, true),
    br: mirror(tl, true, true),
    top,
    bottom: mirror(top, false, true),
    left,
    right: mirror(left, true, false),
  };
}

/** Where each slice goes on a surface of this size, as [x, y, width, height]. */
export function lensLayout(width, height, size, depth) {
  const across = Math.max(0, width - 2 * size);
  const down = Math.max(0, height - 2 * size);
  return {
    top: [size, 0, across, depth],
    bottom: [size, height - depth, across, depth],
    left: [0, size, depth, down],
    right: [width - depth, size, depth, down],
    tl: [0, 0, size, size],
    tr: [width - size, 0, size, size],
    bl: [0, height - size, size, size],
    br: [width - size, height - size, size, size],
  };
}

/** Corner radius in px from a computed border-radius value. */
export function parseRadius(value, width, height) {
  const first =
    String(value || '')
      .trim()
      .split(/\s+/)[0] || '0';
  const number = Number.parseFloat(first) || 0;
  const px = first.endsWith('%') ? (number / 100) * Math.min(width, height) : number;
  return Math.max(0, Math.min(px, width / 2, height / 2));
}

/* ---------------------------------------------------------------- DOM */

const SVG_NS = 'http://www.w3.org/2000/svg';
let supported;

export function lensSupported() {
  if (supported !== undefined) return supported;
  const css = globalThis.CSS;
  const brands = globalThis.navigator?.userAgentData?.brands || [];
  supported = Boolean(
    css?.supports?.('backdrop-filter', 'url(#a)') &&
      !css.supports('-moz-appearance', 'none') &&
      brands.some((entry) => entry.brand === 'Chromium')
  );
  return supported;
}

const sliceCache = new Map();

function toDataUrl({ width, height, data }) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0);
  return canvas.toDataURL('image/png');
}

// The filter draws without its blur if a map image is not decoded yet, so wait for every slice.
function slicesFor(radius, rim) {
  const key = `${radius}:${rim}`;
  if (!sliceCache.has(key)) {
    const slices = lensSlices(radius, rim);
    const urls = Object.fromEntries(SLICE_NAMES.map((name) => [name, toDataUrl(slices[name])]));
    const decoded = Promise.all(
      Object.values(urls).map((url) => {
        const image = new Image();
        image.src = url;
        return image.decode().catch(() => {});
      })
    ).then(() => ({ size: slices.size, depth: slices.depth, urls }));
    sliceCache.set(key, decoded);
  }
  return sliceCache.get(key);
}

function svgElement(name, attributes = {}) {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

function definitionsRoot() {
  let root = document.getElementById('glass-lens-defs');
  if (!root) {
    root = document.createElement('div');
    root.id = 'glass-lens-defs';
    root.setAttribute('aria-hidden', 'true');
    root.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;pointer-events:none';
    document.body.append(root);
  }
  return root;
}

const CHANNELS = [
  ['R', 1 + LENS.split, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'],
  ['G', 1, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0'],
  ['B', 1 - LENS.split, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0'],
];

let nextId = 0;

class Lens {
  constructor(element) {
    this.element = element;
    this.id = `glass-lens-${(nextId += 1)}`;
    this.key = '';
    this.frame = 0;
    this.version = 0;
    this.svg = null;
  }

  schedule() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      void this.update();
    });
  }

  build() {
    const svg = svgElement('svg', { width: 0, height: 0, 'color-interpolation-filters': 'sRGB' });
    const filter = svgElement('filter', {
      id: this.id,
      x: 0,
      y: 0,
      filterUnits: 'userSpaceOnUse',
      primitiveUnits: 'userSpaceOnUse',
      'color-interpolation-filters': 'sRGB',
    });
    this.flood = svgElement('feFlood', { 'flood-color': 'rgb(128,128,128)', result: 'flat' });
    filter.append(this.flood);
    this.images = {};
    const merge = svgElement('feMerge', { result: 'map' });
    merge.append(svgElement('feMergeNode', { in: 'flat' }));
    for (const name of SLICE_NAMES) {
      const image = svgElement('feImage', { preserveAspectRatio: 'none', result: name });
      this.images[name] = image;
      filter.append(image);
      merge.append(svgElement('feMergeNode', { in: name }));
    }
    filter.append(merge);
    this.displacements = CHANNELS.map(([channel, factor, matrix]) => {
      const displacement = svgElement('feDisplacementMap', {
        in: 'SourceGraphic',
        in2: 'map',
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        result: `bent${channel}`,
      });
      filter.append(
        displacement,
        svgElement('feColorMatrix', { in: `bent${channel}`, type: 'matrix', values: matrix, result: channel })
      );
      return [displacement, factor];
    });
    filter.append(
      svgElement('feBlend', { in: 'R', in2: 'G', mode: 'screen', result: 'RG' }),
      svgElement('feBlend', { in: 'RG', in2: 'B', mode: 'screen' })
    );
    svg.append(filter);
    definitionsRoot().append(svg);
    this.svg = svg;
    this.filter = filter;
  }

  async update() {
    const { element } = this;
    const version = (this.version += 1);
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    const rim = Math.round(lensRim(width, height));
    if (!rim || getComputedStyle(element).willChange.includes('transform')) {
      this.detach();
      return;
    }
    const radius = Math.round(parseRadius(getComputedStyle(element).borderTopLeftRadius, width, height));
    const slices = await slicesFor(radius, rim);
    if (version !== this.version || !this.element) return;
    if (!this.svg) this.build();
    const key = `${radius}:${rim}`;
    if (key !== this.key) {
      for (const name of SLICE_NAMES) this.images[name].setAttribute('href', slices.urls[name]);
      const scale = 2 * lensMaxOffset(rim);
      for (const [displacement, factor] of this.displacements) {
        displacement.setAttribute('scale', (scale * factor).toFixed(2));
      }
      this.key = key;
    }
    for (const target of [this.filter, this.flood]) {
      target.setAttribute('width', width);
      target.setAttribute('height', height);
    }
    const layout = lensLayout(width, height, slices.size, slices.depth);
    for (const name of SLICE_NAMES) {
      const [x, y, w, h] = layout[name];
      const image = this.images[name];
      image.setAttribute('x', x);
      image.setAttribute('y', y);
      image.setAttribute('width', w);
      image.setAttribute('height', h);
    }
    element.style.setProperty('--glass-lens', `url(#${this.id})`);
  }

  detach() {
    this.element?.style.removeProperty('--glass-lens');
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.version += 1;
    this.detach();
    this.svg?.remove();
    this.element = null;
  }
}

const lenses = new WeakMap();
let observer = null;

function resizeObserver() {
  observer ??= new ResizeObserver((entries) => {
    for (const entry of entries) lenses.get(entry.target)?.schedule();
  });
  return observer;
}

/** `v-glass-lens` on a .glass-chrome, .glass-surface, .glass-tile or static .glass-panel. */
export const glassLens = {
  mounted(element) {
    if (!lensSupported()) return;
    const lens = new Lens(element);
    lenses.set(element, lens);
    resizeObserver().observe(element);
    lens.schedule();
  },
  unmounted(element) {
    const lens = lenses.get(element);
    if (!lens) return;
    observer?.unobserve(element);
    lens.dispose();
    lenses.delete(element);
  },
};
