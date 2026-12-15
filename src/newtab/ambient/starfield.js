// The dust and the stars use the same density map. Only the faint nebula
// needs interpolation; the points of light stay sharp at the display resolution.
function milkyWay(random, width, height) {
  const sky = new OffscreenCanvas(width, height);
  const ctx = sky.getContext('2d');
  const image = ctx.createImageData(width, height);
  const dust = new Float32Array(width * height);
  const field = new Float32Array(128 * 128);
  const mask = field.length - 1;
  for (let i = 0; i < field.length; i++) field[i] = random() - 0.5;

  function noise(x, y) {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const p = (i + j * 128) & mask;
    x -= i;
    y -= j;
    x *= x * (3 - 2 * x);
    y *= y * (3 - 2 * y);
    const a = field[p] * (1 - x) + field[(p + 1) & mask] * x;
    const b = field[(p + 128) & mask] * (1 - x) + field[(p + 129) & mask] * x;
    return a * (1 - y) + b * y;
  }

  for (let i = 0; i < dust.length; i++) {
    const u = (i % width) / width - 0.5;
    const v = Math.floor(i / width) / height;
    const x = (u * width) / height;
    const y = v + 0.58 * u - 0.225;
    image.data[4 * i] = 3;
    image.data[4 * i + 1] = 6;
    image.data[4 * i + 2] = 17;
    image.data[4 * i + 3] = 255;
    if (Math.abs(y) > 0.5) continue;
    // Warping the ridge before adding fine grain produces a split dust lane.
    const warp = noise(6 * x, 5 * y) + 0.55 * noise(12 * x, 14 * y);
    const ridge = y + 0.095 * warp;
    const structure =
      noise(9 * x, 10 * y + warp) +
      0.66 * noise(19 * x, 21 * y) +
      0.43 * noise(36 * x, 45 * y) +
      0.28 * noise(79 * x, 88 * y) +
      0.15 * noise(161 * x, 160 * y);
    const lane = Math.exp(-170 * ridge * ridge) * (1 - 0.84 * Math.exp(-1400 * (ridge + 0.05 * structure) ** 2));
    const clouds = 0.57 * Math.exp(-16 * y * y) + lane;
    const haze = clouds * Math.max(0, 0.62 + structure) ** 2;
    const violet = Math.max(0, 0.4 + noise(3.7 * x, 4 * y));
    const light = 0.68 + 0.32 * Math.min(1, 3.6 * Math.abs(u));
    const glow = light * (1.25 * haze + 0.4 * clouds);
    dust[i] = Math.min(1, glow * 0.55);
    image.data[4 * i] += glow * (8 + 16 * violet);
    image.data[4 * i + 1] += glow * (15 + 5 * violet);
    image.data[4 * i + 2] += glow * (31 + 9 * violet);
  }
  ctx.putImageData(image, 0, 0);
  return { sky, dust };
}

export function drawStarfield(canvas) {
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d');
  if (!width || !height || !ctx) return;
  let seed = 0x83b037c3;
  function random() {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  }

  // Bound the cost of evaluating cloud noise, even on a Retina display.
  const scale = Math.min(1, 224 / Math.max(width, height));
  const { sky, dust } = milkyWay(random, Math.ceil(width * scale), Math.ceil(height * scale));
  ctx.save();
  ctx.drawImage(sky, 0, 0, width, height);
  const pixel = Math.max(0.68, Math.sqrt((width * height) / 1440000));
  // Draw the same candidates on every resize. Density affects visibility
  // but never changes the random sequence of the stars that follow.
  for (let i = 0; i < 14500; i++) {
    const u = random();
    const v = random();
    const brightness = random() ** 7;
    const size = (0.62 + random() * 0.55 + 0.6 * brightness) * pixel;
    const hue = random();
    const alpha = 0.13 + 0.71 * brightness + 0.15 * random();
    const density = dust[Math.floor(v * sky.height) * sky.width + Math.floor(u * sky.width)];
    if (random() > 0.165 + density) continue;
    const x = u * width;
    const y = v * height;
    const color = hue < 0.12 ? '#ffd2a7' : hue < 0.5 ? '#97baff' : '#dceaff';
    if (brightness > 0.93) {
      const radius = size * (3 + 92 * (brightness - 0.93));
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, color + 'bd');
      glow.addColorStop(0.16, color + '36');
      glow.addColorStop(0.44, color + '0e');
      glow.addColorStop(1, color + '00');
      ctx.globalAlpha = 1;
      ctx.fillStyle = glow;
      ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
      if (brightness > 0.99) {
        ctx.globalAlpha = 0.15;
        ctx.fillStyle = color;
        ctx.fillRect(x - radius * 0.55, y - pixel / 2, 1.1 * radius, pixel);
        ctx.fillRect(x - pixel / 2, y - radius * 0.55, pixel, 1.1 * radius);
      }
    }
    ctx.globalAlpha = alpha;
    ctx.fillStyle = brightness > 0.93 ? '#fff' : color;
    ctx.fillRect(x - size / 2, y - size / 2, size, size);
  }
  ctx.restore();
}
