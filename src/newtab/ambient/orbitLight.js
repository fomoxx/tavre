import { latLonToVector, sunPosition } from './orbitMath.js';
import { orbitRegions } from './orbitRegions.js';

// Same camera as the 2400 × 1440 horizon plates. Small alpha samples suffice
// for twilight, while the actual continents and city lights stay full resolution.
const width = 160,
  height = 96,
  distance = 2.35;
export function solarVector(date, region = orbitRegions.zh) {
  const axes = [
    latLonToVector(0, region.lon + 90),
    latLonToVector(region.lat + 90, region.lon),
    latLonToVector(region.lat, region.lon),
  ];
  const { lat, lon } = sunPosition(date);
  const sun = latLonToVector(lat, lon);
  return axes.map((axis) => axis.reduce((sum, value, i) => sum + value * sun[i], 0));
}
function normal(x, y) {
  const f = Math.sqrt(distance * distance - 1);
  const r = x * x + y * y;
  const t = (f * (distance - Math.sqrt(Math.max(0, 1 - r)))) / (r + f * f);
  return [x * t, y * t, distance - f * t];
}
function smooth(value) {
  const x = Math.min(1, Math.max(0, value));
  return x * x * (3 - 2 * x);
}
export function horizonLight(date, pixels, region) {
  const [sx, sy, sz] = solarVector(date, region);
  let previous,
    closest = Infinity,
    flareX = 0,
    flareY = 0;
  for (let col = 0; col < width; col++) {
    const x = ((col + 0.5) / width - 0.566) / 0.96;
    const edge = Math.sqrt(1 - x * x);
    const [a, b, c] = normal(x, edge);
    // Interpolate the zero crossing so the glint moves between mask texels.
    const dot = a * sx + b * sy + c * sz;
    const separation = Math.abs(dot);
    if (separation < closest) {
      closest = separation;
      flareX = (col + 0.5) / width;
      flareY = 0.425 + (1 - edge) * 1.6;
    }
    if (previous * dot < 0) {
      closest = 0;
      flareX = (col - 0.5 + previous / (previous - dot)) / width;
      const edgeX = (flareX - 0.566) / 0.96;
      flareY = 0.425 + (1 - Math.sqrt(1 - edgeX * edgeX)) * 1.6;
    }
    previous = dot;
    for (let row = 0; row < height; row++) {
      const y = Math.min(edge, 1 + (0.425 - (row + 0.5) / height) / 1.6);
      const [nx, ny, nz] = normal(x, y);
      const light = nx * sx + ny * sy + nz * sz;
      pixels[(row * width + col) * 4 + 3] =
        255 * smooth((light + 0.14) / 0.36) * (0.53 + 0.47 * Math.sqrt(Math.max(0, light)));
    }
  }
  return { flareX, flareY, intensity: smooth(1 - closest / 0.14) * smooth(Math.min(flareX, 1 - flareX) * 10) };
}
export function paintHorizon(date, root, region) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const image = ctx.createImageData(width, height);
  const { flareX, flareY, intensity } = horizonLight(date, image.data, region);
  ctx.putImageData(image, 0, 0);
  root.style.setProperty('--sun-mask', 'url("' + canvas.toDataURL() + '")');
  root.style.setProperty('--sun-x', String(flareX - 0.5));
  root.style.setProperty('--sun-y', String(flareY - 0.5));
  root.style.setProperty('--sun-glow', String(intensity));
}
