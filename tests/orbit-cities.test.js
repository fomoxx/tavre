import assert from 'node:assert/strict';
import test from 'node:test';
import { findCities, orbitCities } from '../src/newtab/ambient/orbitCities.js';
import { vectorToLatLon } from '../src/newtab/ambient/orbitMath.js';
import { WORLD_CLOCK_CITIES } from '../src/newtab/widgets/worldClockCities.js';

test('every world clock city has an offline globe position and retains its original metadata', () => {
  assert.equal(orbitCities.length, WORLD_CLOCK_CITIES.length);
  for (const [index, { lat, lon, point, ...city }] of orbitCities.entries()) {
    assert.deepEqual(city, WORLD_CLOCK_CITIES[index]);
    assert.ok(Math.abs(lat) <= 90 && Math.abs(lon) <= 180, city.id);
    assert.ok(Math.abs(Math.hypot(...point) - 1) < 1e-10, city.id);
    const coordinates = vectorToLatLon(point);
    assert.ok(Math.abs(coordinates.lat - lat) < 1e-10 && Math.abs(coordinates.lon - lon) < 1e-10, city.id);
  }
});

test('the catalog disambiguates namesakes and preserves signs in all hemispheres', () => {
  for (const [name, lat, lon] of [
    ['苏州', 31.3, 120.62],
    ['London', 51.51, -0.13],
    ['San Jose', 37.33, -121.89],
    ['シドニー', -33.87, 151.21],
    ['Santiago', -33.45, -70.67],
    ['Denpasar', -8.65, 115.22],
  ]) {
    const [result] = findCities(name);
    assert.ok(Math.abs(result.lat - lat) < 0.05 && Math.abs(result.lon - lon) < 0.05, name);
  }
});

test('exact trilingual names rank first and return the original projected objects', () => {
  assert.deepEqual(findCities('  '), orbitCities);
  assert.deepEqual(findCities('unknowncity'), []);
  for (const city of orbitCities) {
    for (const name of [city.en, city.zh, city.ja]) assert.equal(findCities(name)[0], city, name);
  }
  assert.deepEqual(
    findCities('Bali')
      .slice(0, 2)
      .map((city) => city.id),
    ['bali', 'paris']
  );
});

test('globe search handles pinyin, punctuation, case, initials, country and keyword queries', () => {
  for (const [query, id] of [
    ['  Shàng Hǎi ', 'shanghai'],
    ['wulumuqi', 'urumqi'],
    ['Xi’an', 'xian'],
    ['ＣＱ', 'chongqing'],
    ['DongJing', 'tokyo'],
    ['jjs', 'san-francisco'],
    ['sFo', 'san-francisco'],
    ['HongKong', 'hong-kong'],
    ['NYC', 'new-york'],
    ['Sao Paulo', 'sao-paulo'],
    ['日本 大阪', 'osaka'],
    ['トロント', 'toronto'],
    ['United States San Jose', 'san-jose'],
  ]) {
    assert.equal(findCities(query)[0].id, id, query);
  }
  assert.deepEqual(
    findCities('フランス').map((city) => city.id),
    ['paris']
  );
  assert.deepEqual(
    findCities('Silicon Valley').map((city) => city.id),
    ['san-francisco', 'san-jose']
  );
});
