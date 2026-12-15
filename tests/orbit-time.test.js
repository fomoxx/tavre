import test from 'node:test';
import assert from 'node:assert/strict';
import { dayDifference, daylight, timeAt, offsetLabel } from '../src/newtab/ambient/orbitTime.js';
import { latLonToVector } from '../src/newtab/ambient/orbitMath.js';

test('daylight and city time use the preview instant across midnight and DST boundaries', () => {
  const solstice = new Date('2026-06-21T12:00:00Z');
  assert.equal(daylight(latLonToVector(89, 0), solstice), 'orbitDay');
  assert.equal(daylight(latLonToVector(-89, 0), solstice), 'orbitNight');
  assert.equal(daylight(latLonToVector(0, 94), solstice), 'orbitTwilight');
  assert.equal(timeAt(new Date('2026-03-08T06:45:00Z'), 'America/New_York'), '01:45');
  assert.equal(timeAt(new Date('2026-03-08T07:00:00Z'), 'America/New_York'), '03:00');
  assert.equal(timeAt(new Date('2026-03-08T15:00:00Z'), 'Asia/Tokyo'), '00:00');
  assert.equal(offsetLabel(-15), '−0:15');
  assert.equal(offsetLabel(720), '+12:00');
});

test('the local date delta crosses months, years and the international date line', () => {
  const date = new Date('2026-12-31T10:30:00Z');
  assert.equal(dayDifference(date, 'Pacific/Kiritimati', 'Pacific/Pago_Pago'), 2);
  assert.equal(dayDifference(date, 'America/Los_Angeles', 'Pacific/Kiritimati'), -1);
});
