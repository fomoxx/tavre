const RAD = Math.PI / 180;
const J2000 = Date.UTC(2000, 0, 1, 12);

function longitude(degrees) {
  return ((((degrees + 180) % 360) + 360) % 360) - 180;
}

// Approximate solar coordinates and equation of time, in UTC.
// https://aa.usno.navy.mil/faq/sun_approx
export function sunPosition(date) {
  const days = (date.getTime() - J2000) / 86400000;
  const anomaly = (357.529 + 0.98560028 * days) * RAD;
  const mean = 280.459 + 0.98564736 * days;
  const ecliptic = (mean + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RAD;
  const tilt = (23.439 - 0.00000036 * days) * RAD;
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(ecliptic), Math.cos(ecliptic)) / RAD;
  return {
    lat: Math.asin(Math.sin(tilt) * Math.sin(ecliptic)) / RAD,
    lon: longitude(ascension - mean - 360 * days),
  };
}

export function normalize([x, y, z]) {
  const length = Math.hypot(x, y, z);
  return length ? [x / length, y / length, z / length] : [0, 0, 1];
}

// North is +Y, Greenwich is +Z and 90° east is +X.
export function latLonToVector(lat, lon) {
  const radius = Math.cos(lat * RAD);
  return [radius * Math.sin(lon * RAD), Math.sin(lat * RAD), radius * Math.cos(lon * RAD)];
}

export function vectorToLatLon([x, y, z]) {
  return { lat: Math.atan2(y, Math.hypot(x, z)) / RAD, lon: longitude(Math.atan2(x, z) / RAD) };
}

function cross([x, y, z], [a, b, c]) {
  return [y * c - z * b, z * a - x * c, x * b - y * a];
}

export function slerp(from, to, t) {
  const a = normalize(from);
  const b = normalize(to);
  if (t <= 0) return a;
  if (t >= 1) return b;

  const axis = cross(a, b);
  const sin = Math.hypot(...axis);
  const cos = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // Antipodes have no unique shortest arc. Pick a stable tangent even at a pole.
  const fallback = Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const tangent = normalize(cross(sin < 1e-12 ? fallback : axis, a));
  const angle = Math.atan2(sin, cos) * t;
  const along = Math.cos(angle);
  const across = Math.sin(angle);
  return a.map((value, i) => value * along + tangent[i] * across);
}

// Distance is along the surface. Only the drawn line rises above the globe.
export function greatCircle(from, to) {
  const cosine = from.reduce((sum, v, i) => sum + v * to[i], 0);
  const angle = Math.acos(Math.max(-1, Math.min(1, cosine)));
  const points = Array.from({ length: 97 }, (_, index) => {
    const t = index / 96;
    const height = 1 + Math.sin(t * Math.PI) * Math.min(0.228, angle * 0.162);
    return slerp(from, to, t).map((v) => v * height);
  });
  // Look slightly across the arc. A camera on its plane would flatten it to a line.
  const mid = slerp(to, from, Math.min(0.46, 0.95 / angle));
  const normal = cross(from, to);
  const side = normal[1] > 0 ? -1 : 1;
  const target = slerp(
    mid,
    normal.map((v) => side * v),
    Math.min(0.28, angle * 0.58)
  );
  return {
    km: Math.round(angle * 6371),
    points,
    focus: vectorToLatLon(target),
  };
}
