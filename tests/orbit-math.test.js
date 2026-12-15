import test from 'node:test';
import assert from 'node:assert/strict';
import {
  greatCircle,
  latLonToVector,
  normalize,
  slerp,
  sunPosition,
  vectorToLatLon,
} from '../src/newtab/ambient/orbitMath.js';

function close(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} should be close to ${expected}`);
}

test('solar illumination follows UTC, seasons and the equation of time', () => {
  const position = (iso) => sunPosition(new Date(iso));
  close(position('2024-03-20T03:06Z').lat, 0, 0.03);
  close(position('2024-06-20T12:00Z').lat, 23.44, 0.03);
  close(position('2024-12-21T12:00Z').lat, -23.44, 0.03);
  close(position('2024-11-03T12:00Z').lon, -4.11, 0.03);
  close(position('2024-06-20T00:00Z').lon, -179.6, 0.03);
  close(position('2024-06-20T14:00+08:00').lon, 90.41, 0.03);
  close(position('2024-06-20T18:00Z').lon, -89.56, 0.03);
});

test('Earth vectors face Greenwich, with east to the right and north up', () => {
  assert.deepEqual(normalize([0, 0, 5]), [0, 0, 1]);
  assert.deepEqual(normalize([0, 0, 0]), [0, 0, 1]);
  assert.deepEqual(latLonToVector(0, 0), [0, 0, 1]);
  close(latLonToVector(0, 90)[0], 1);
  close(latLonToVector(90, 0)[1], 1);
  for (const [lat, lon] of [
    [-33, 151],
    [51.5, -0.1],
    [89.999, -180],
    [-89.999, 179.99],
  ]) {
    const direction = latLonToVector(lat, lon);
    close(Math.hypot(...direction), 1);
    const point = vectorToLatLon(direction);
    close(point.lat, lat);
    close(point.lon, lon);
  }
});

test('great-circle travel takes the short route across the date line', () => {
  const start = latLonToVector(0, 170);
  const end = latLonToVector(0, -170);
  close(vectorToLatLon(slerp(start, end, 0.25)).lon, 175);
  close(vectorToLatLon(slerp(start, end, 0.75)).lon, -175);
  close(vectorToLatLon(slerp(start, end, -1)).lon, 170);
  close(vectorToLatLon(slerp(start, end, 2)).lon, -170);
});

test('great-circle interpolation remains stable for coincident and antipodal points', () => {
  for (const a of [[0, 1, 0], [0, 0, 1], latLonToVector(30, -60)]) {
    const anti = a.map((x) => -x);
    const middle = slerp(a, anti, 0.5);
    close(Math.hypot(...middle), 1);
    close(
      middle.reduce((sum, x, i) => sum + x * a[i], 0),
      0
    );
    assert.deepEqual(slerp(a, a, 0.5), normalize(a));
  }
  for (const lon of [179.999999, -179.999999]) {
    const halfway = slerp([0, 0, 1], latLonToVector(0, lon), 0.5);
    close(vectorToLatLon(halfway).lon, lon / 2);
  }
});

test('routes take the short way across the date line and lift only the visible path', () => {
  const a = latLonToVector(0, 179),
    b = latLonToVector(0, -179);
  const route = greatCircle(a, b);
  assert.equal(route.km, 222);
  assert.deepEqual(route.points[0], a);
  assert.deepEqual(route.points.at(-1), b);
  assert.ok(Math.hypot(...route.points[48]) > 1);
  assert.ok(Math.abs(route.focus.lon) > 178);
  assert.equal(greatCircle(a, a).km, 0);
});
