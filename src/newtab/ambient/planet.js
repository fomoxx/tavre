import shader from './planet.glsl?raw';
import { latLonToVector, sunPosition } from './orbitMath.js';

const vertex = `#version 300 es
void main(){
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position=vec4(p*2.-1.,0.,1.);
}`;
const mix = (a, b, t) => a + (b - a) * t;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Use the same perspective for the texture and the geographic DOM hit targets.
export function camera(width, height, { lat, lon, orbit, zoom, date }) {
  const slim = width < 760 && height > 540;
  const horizonRadius = Math.max(width * 0.96, height * 0.84);
  const short = height <= 540;
  const globeRadius =
    (slim
      ? Math.min(height * 0.23, width * 0.44, (height - 352) / 2)
      : Math.min(height * (short ? 0.36 : 0.403), width * 0.302)) * zoom;
  const radius = mix(horizonRadius, globeRadius, orbit);
  const cx = mix(width * 0.566, width * (slim ? 0.5 : 0.647), orbit);
  const cy = radius + mix(height * 0.425, height * (slim ? 0.45 : short ? 0.445 : 0.467) - globeRadius, orbit);
  const distance = mix(2.35, 7, orbit);
  const right = latLonToVector(0, lon + 90);
  const up = latLonToVector(lat + 90, lon);
  const front = latLonToVector(lat, lon);
  const project = (v) => [dot(v, right), dot(v, up), dot(v, front)];
  const solar = sunPosition(date);
  const sun = project(latLonToVector(solar.lat, solar.lon));
  return {
    width,
    height,
    radius,
    cx,
    cy,
    distance,
    zoom,
    basis: [...right, ...up, ...front],
    sun,
    orbit,
    project(point) {
      const [x, y, z] = project(point);
      // A route above the limb can be visible even behind the tangent plane.
      if (z <= 1 / distance && (x * x + y * y) * (distance * distance - 1) <= (distance - z) ** 2) return null;
      const scale = (radius * Math.sqrt(distance * distance - 1)) / (distance - z);
      return { x: cx + x * scale, y: cy - y * scale };
    },
  };
}

function program(gl) {
  const id = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, shader],
  ]) {
    const s = gl.createShader(kind);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    gl.attachShader(id, s);
    gl.deleteShader(s);
  }
  gl.linkProgram(id);
  if (!gl.getProgramParameter(id, gl.LINK_STATUS)) {
    throw new Error(
      gl
        .getAttachedShaders(id)
        .map((s) => gl.getShaderInfoLog(s))
        .join('\n') || gl.getProgramInfoLog(id)
    );
  }
  gl.useProgram(id);
  return id;
}

export async function createPlanet(canvas, signal) {
  const gl = canvas.getContext('webgl2', { alpha: true, depth: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) throw new Error('WebGL 2 unavailable');
  const resources = [];
  const id = program(gl);
  const dispose = () => {
    for (const texture of resources) gl.deleteTexture(texture);
    gl.deleteProgram(id);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
  signal.addEventListener('abort', dispose, { once: true });
  const uniform = (name) => gl.getUniformLocation(id, 'u' + name);
  try {
    await Promise.all(
      ['Day', 'Night', 'Clouds', 'Water'].map(async (name, index) => {
        const image = new Image();
        image.src = './orbit/' + name.toLowerCase() + '.webp';
        await image.decode();
        signal.throwIfAborted();
        const texture = gl.createTexture();
        resources.push(texture);
        gl.activeTexture(gl.TEXTURE0 + index);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, index ? gl.R8 : gl.RGB8, index ? gl.RED : gl.RGB, gl.UNSIGNED_BYTE, image);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.uniform1i(uniform(name), index);
      })
    );
  } catch (error) {
    dispose();
    throw error;
  }
  const u = Object.fromEntries(
    ['Center', 'Resolution', 'Basis', 'Sun', 'Radius', 'Distance', 'Orbit'].map((k) => [k, uniform(k)])
  );
  return (view) => {
    const scale = canvas.width / view.width;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.Resolution, canvas.width, canvas.height);
    gl.uniform2f(u.Center, view.cx * scale, view.cy * scale);
    gl.uniformMatrix3fv(u.Basis, false, view.basis);
    gl.uniform3fv(u.Sun, view.sun);
    gl.uniform1f(u.Radius, view.radius * scale);
    gl.uniform1f(u.Distance, view.distance);
    gl.uniform1f(u.Orbit, view.orbit);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
