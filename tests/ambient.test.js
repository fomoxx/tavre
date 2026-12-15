import test from 'node:test';
import assert from 'node:assert/strict';
import { clockText, parseSession, remainingTime } from '../src/newtab/ambient/time.js';

import { horizonLight } from '../src/newtab/ambient/orbitLight.js';
test('the orbital sunrise crosses the fixed horizon and night hides the sun', () => {
  const sample = (hour) => {
    const pixels = new Uint8ClampedArray(160 * 96 * 4);
    const state = horizonLight(new Date(Date.UTC(2026, 2, 21, hour - 8)), pixels);
    return { ...state, alpha: pixels.reduce((a, b) => a + b, 0) / (160 * 96) };
  };
  const midnight = sample(0),
    dawn = sample(6),
    morning = sample(8),
    noon = sample(12);
  assert.equal(midnight.alpha, 0);
  assert.equal(midnight.intensity, 0);
  assert.ok(noon.alpha > 200 && noon.intensity === 0);
  assert.ok(dawn.alpha > 0 && dawn.alpha < morning.alpha && morning.alpha < noon.alpha);
  assert.ok(dawn.intensity > 0.9 && dawn.flareX > morning.flareX);
});

test('focus display uses the end time, rounds partial seconds up, and keeps pauses stable', () => {
  const at = new Date(2026, 11, 12, 8, 5);
  const duration = 25 * 60000;
  const session = parseSession(JSON.stringify({ duration, until: at.getTime() + duration }));
  assert.equal(clockText(at, null), '08:05');
  assert.equal(clockText(at, session), '25:00');
  assert.equal(clockText(new Date(session.until - 1), session), '00:01');
  assert.equal(clockText(new Date(session.until + 100), session), '00:00');
  const paused = parseSession(JSON.stringify({ duration, paused: 37000 }));
  assert.equal(remainingTime(paused, session.until + 30000), 37000);
  for (const invalid of [
    'bad',
    '{}',
    JSON.stringify({ duration, paused: duration + 1 }),
    JSON.stringify({ duration: 0, until: 1 }),
  ]) {
    assert.equal(parseSession(invalid), null);
  }
});
