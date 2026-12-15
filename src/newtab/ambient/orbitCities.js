import { getPinyinInitialVariants } from '../bookmarks/pinyin.js';
import { WORLD_CLOCK_CITIES } from '../widgets/worldClockCities.js';
import { latLonToVector } from './orbitMath.js';

// Approximate [latitude, longitude] in degrees, rounded to two decimals.
// Wikidata P625 (CC0) cross-checked against Natural Earth Populated Places
// (public domain). Bali is represented by Denpasar and Suzhou by Jiangsu's city.
// https://www.wikidata.org/wiki/Property:P625
// https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/
const coordinates = {
  beijing: [39.9, 116.41],
  shanghai: [31.23, 121.47],
  shenzhen: [22.55, 114.05],
  guangzhou: [23.13, 113.26],
  hangzhou: [30.25, 120.17],
  chengdu: [30.66, 104.06],
  chongqing: [29.55, 106.51],
  wuhan: [30.59, 114.3],
  xian: [34.26, 108.94],
  nanjing: [32.06, 118.78],
  suzhou: [31.3, 120.62],
  tianjin: [39.15, 117.21],
  changsha: [28.2, 112.97],
  zhengzhou: [34.75, 113.66],
  qingdao: [36.12, 120.4],
  dalian: [38.9, 121.6],
  xiamen: [24.48, 118.08],
  kunming: [25.04, 102.71],
  harbin: [45.75, 126.63],
  shenyang: [41.8, 123.43],
  hefei: [31.86, 117.28],
  fuzhou: [26.08, 119.29],
  jinan: [36.67, 116.98],
  ningbo: [29.88, 121.55],
  urumqi: [43.82, 87.61],
  lhasa: [29.65, 91.14],
  'hong-kong': [22.28, 114.16],
  macau: [22.19, 113.54],
  taipei: [25.04, 121.56],
  kaohsiung: [22.61, 120.3],
  tokyo: [35.69, 139.69],
  osaka: [34.69, 135.5],
  kyoto: [35.01, 135.77],
  yokohama: [35.45, 139.63],
  sapporo: [43.06, 141.35],
  fukuoka: [33.59, 130.4],
  seoul: [37.56, 126.99],
  busan: [35.18, 129.07],
  singapore: [1.29, 103.85],
  bangkok: [13.75, 100.52],
  'chiang-mai': [18.79, 98.98],
  'kuala-lumpur': [3.15, 101.7],
  jakarta: [-6.18, 106.83],
  bali: [-8.67, 115.23],
  manila: [14.6, 120.98],
  'ho-chi-minh': [10.78, 106.7],
  hanoi: [21.02, 105.84],
  'phnom-penh': [11.57, 104.92],
  yangon: [16.81, 96.16],
  'new-delhi': [28.61, 77.21],
  mumbai: [19.08, 72.88],
  bengaluru: [12.98, 77.59],
  kathmandu: [27.71, 85.32],
  dhaka: [23.73, 90.39],
  colombo: [6.93, 79.86],
  karachi: [24.86, 67.01],
  almaty: [43.24, 76.92],
  tashkent: [41.31, 69.28],
  dubai: [25.23, 55.28],
  'abu-dhabi': [24.45, 54.4],
  riyadh: [24.64, 46.72],
  doha: [25.29, 51.53],
  'tel-aviv': [32.08, 34.78],
  tehran: [35.69, 51.39],
  istanbul: [41.01, 28.96],
  london: [51.51, -0.13],
  dublin: [53.35, -6.26],
  lisbon: [38.71, -9.14],
  madrid: [40.42, -3.7],
  barcelona: [41.38, 2.18],
  paris: [48.86, 2.35],
  amsterdam: [52.37, 4.88],
  brussels: [50.85, 4.35],
  zurich: [47.37, 8.54],
  geneva: [46.2, 6.15],
  berlin: [52.52, 13.38],
  munich: [48.14, 11.57],
  frankfurt: [50.11, 8.68],
  vienna: [48.21, 16.37],
  rome: [41.89, 12.48],
  milan: [45.47, 9.19],
  prague: [50.09, 14.42],
  warsaw: [52.23, 21.01],
  budapest: [47.5, 19.04],
  copenhagen: [55.68, 12.57],
  stockholm: [59.33, 18.07],
  oslo: [59.91, 10.74],
  helsinki: [60.17, 24.94],
  athens: [37.98, 23.73],
  moscow: [55.75, 37.62],
  'new-york': [40.71, -74.01],
  'washington-dc': [38.9, -77.04],
  boston: [42.36, -71.06],
  miami: [25.77, -80.19],
  atlanta: [33.75, -84.39],
  chicago: [41.88, -87.63],
  austin: [30.27, -97.74],
  dallas: [32.78, -96.81],
  denver: [39.74, -104.98],
  phoenix: [33.45, -112.07],
  'los-angeles': [34.05, -118.24],
  'san-francisco': [37.77, -122.42],
  'san-jose': [37.3, -121.87],
  seattle: [47.6, -122.33],
  honolulu: [21.3, -157.86],
  anchorage: [61.22, -149.89],
  toronto: [43.67, -79.39],
  montreal: [45.5, -73.59],
  calgary: [51.05, -114.06],
  vancouver: [49.28, -123.12],
  'mexico-city': [19.44, -99.13],
  'sao-paulo': [-23.55, -46.63],
  'buenos-aires': [-34.6, -58.38],
  santiago: [-33.44, -70.65],
  bogota: [4.61, -74.08],
  lima: [-12.06, -77.04],
  sydney: [-33.87, 151.21],
  melbourne: [-37.81, 144.96],
  brisbane: [-27.47, 153.03],
  perth: [-31.96, 115.86],
  adelaide: [-34.93, 138.6],
  auckland: [-36.85, 174.77],
  cairo: [30.04, 31.24],
  casablanca: [33.6, -7.62],
  lagos: [6.46, 3.39],
  nairobi: [-1.29, 36.82],
  johannesburg: [-26.2, 28.04],
};

export const orbitCities = WORLD_CLOCK_CITIES.map((city) => {
  const [lat, lon] = coordinates[city.id];
  return { ...city, lat, lon, point: latLonToVector(lat, lon) };
});

// Strip Latin diacritics (including pinyin tones) without dropping the
// voicing marks used by kana. Compact forms also match Xi'an and Hong Kong.
function fold(text) {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s.,'’_-]/g, '');
}

const extraPinyin = { harbin: 'haerbin', urumqi: 'wulumuqi', 'ho-chi-minh': 'huzhimingshi' };
let index;
function cityIndex(city) {
  const names = [city.en, city.zh, city.ja].map(fold);
  const terms = city.keywords.split(' ');
  if (extraPinyin[city.id]) terms.push(extraPinyin[city.id]);
  const countries = [city.countryEn, city.countryZh, city.countryJa].map(fold);
  const aliases = [...terms, ...getPinyinInitialVariants(city.zh)];
  return { city, names, aliases, fields: [...names, ...terms, ...countries] };
}

export function findCities(query = '') {
  const needle = fold(query);
  if (!needle) return orbitCities;
  index ??= orbitCities.map(cityIndex);
  const tokens = query.split(/\s+/).map(fold).filter(Boolean);
  // Exact city names win over aliases (Bali vs. the pinyin for Paris).
  const exact = [],
    keyword = [],
    prefix = [],
    partial = [];
  for (const { city, names, aliases, fields } of index) {
    if (names.includes(needle)) exact.push(city);
    else if (aliases.includes(needle)) keyword.push(city);
    else if (names.some((name) => name.startsWith(needle))) prefix.push(city);
    else if (tokens.every((token) => fields.some((field) => field.includes(token)))) partial.push(city);
  }
  return [...exact, ...keyword, ...prefix, ...partial];
}
