<template>
  <dialog
    ref="dialog"
    class="atlas"
    :data-state="status"
    :aria-label="$t('exploreEarth')"
    @cancel.prevent="escape"
    @keydown.stop="keys"
    @click.stop
    @dblclick.stop
    @contextmenu.stop
  >
    <div class="cosmos" aria-hidden="true">
      <canvas ref="sky"></canvas>
      <canvas ref="earth"></canvas>
    </div>
    <div
      v-if="status === 'ready'"
      class="trackball"
      @pointerdown="startDrag"
      @pointermove="drag"
      @lostpointercapture="endDrag"
      @wheel.prevent="zoom(-$event.deltaY * 0.0016)"
      @dblclick="center()"
    ></div>
    <div class="atlas-header" :inert="choosing">
      <button type="button" class="back" :aria-label="$t('orbitReturn')" @click="close">
        <svg viewBox="0 0 24 24"><path d="M20 12H4m7-7-7 7 7 7" /></svg>
        <span>{{ $t('orbitReturn') }}</span>
      </button>
      <span class="gesture" v-if="ready">{{ $t('orbitDrag') }}</span>
    </div>
    <template v-if="ready || status === 'unavailable'">
      <div v-if="ready" class="locations" :inert="choosing">
        <svg v-if="route" class="flight-path" aria-hidden="true">
          <path :key="home.id + selected.id" :d="arc" pathLength="1" />
        </svg>
        <button
          v-for="{ city, x, y } in markers"
          :key="city.id"
          class="pin"
          type="button"
          :class="{ selected: city === selected, origin: city === home && !pinned }"
          :style="{ left: x + 'px', top: y + 'px' }"
          :aria-label="nameOf(city) + ' ' + timeAt(date, city.timezone)"
          @pointerdown="startDrag"
          @pointermove="drag"
          @lostpointercapture="endDrag"
          @wheel.prevent="zoom(-$event.deltaY * 0.0016)"
          tabindex="-1"
          @click="pickPin($event, city, select)"
        >
          <i></i>
          <span :class="{ reverse: x > view.width - 140 || (route && x < view.cx && x > 152) }"
            >{{ nameOf(city) }} <b v-if="city.id !== selected.id">{{ timeAt(date, city.timezone) }}</b></span
          >
        </button>
      </div>
      <aside class="readout" :inert="choosing">
        <div class="coordinate">{{ coordinate }}</div>
        <div class="city-line">
          <button
            class="city-switch"
            type="button"
            :aria-label="$t('orbitCities')"
            :aria-expanded="choosing"
            @click="openPicker"
          >
            <span>{{ nameOf(selected) }}</span>
            <svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></svg>
          </button>
          <button
            class="star"
            type="button"
            :aria-label="$t(pinned ? 'orbitPinned' : 'orbitPin')"
            :title="$t(pinned ? 'orbitPinned' : 'orbitPin')"
            :aria-pressed="pinned"
            :disabled="pinned"
            @click="pin"
          >
            <svg viewBox="0 0 24 24">
              <path d="m12 2 2.94 6.29 6.91.85-5.05 4.75 1.36 6.81L12 17.31 5.84 20.7l1.36-6.81-5.05-4.75 6.91-.85Z" />
            </svg>
          </button>
        </div>
        <time class="city-time">{{ timeAt(date, selected.timezone) }}</time>
        <div class="city-date">
          <span>{{ calendar }}</span>
          <span class="daylight" :class="light"><i></i>{{ $t(light) }}</span>
        </div>
        <div class="distance" v-if="route">
          <span>{{ nameOf(home) }}</span> <svg viewBox="0 0 24 24"><path d="M2 12h20m-5-5 5 5-5 5" /></svg>
          {{ route.km.toLocaleString(getTranslateLang()) }} km
        </div>
        <div class="comparisons">
          <button v-for="city in comparisons" :key="city.id" type="button" @click="select(city)">
            <i :class="daylight(city.point, date)"></i>
            <span>{{ nameOf(city) }}</span
            ><time
              ><small>{{ dayLabels[city.id] }}</small
              >{{ timeAt(date, city.timezone) }}</time
            >
            <svg viewBox="0 0 24 24"><path d="M5 19 19 5M7 5h12v12" /></svg>
          </button>
        </div>
        <button class="browse" type="button" @click="openPicker">
          <svg viewBox="0 0 24 24">
            <circle cx="10" cy="10" r="7" />
            <path d="m15 15 6 6" />
          </svg>
          {{ $t('orbitJump') }}
        </button>
      </aside>
      <p v-if="!ready" class="notice">{{ $t('orbitUnavailable') }}</p>
      <div v-else class="navigation" :inert="choosing">
        <button type="button" :aria-label="$t('orbitZoomIn')" @click="zoom(0.25)">
          <svg viewBox="0 0 24 24"><path d="M4 12h16M12 4v16" /></svg>
        </button>
        <button type="button" :aria-label="$t('orbitHome')" @click="center()">
          <svg viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="7" />
            <circle cx="12" cy="12" r="2" />
            <path d="M2 12h3m14 0h3M12 2v3m0 14v3" />
          </svg>
        </button>
        <button type="button" :aria-label="$t('orbitZoomOut')" @click="zoom(-0.25)">
          <svg viewBox="0 0 24 24"><path d="M4 12h16" /></svg>
        </button>
      </div>
      <div class="chronograph" :inert="choosing">
        <div class="local">
          <span>{{ $t('orbitLocal') }}</span> <b>{{ timeAt(date) }}</b>
        </div>
        <div class="timeline">
          <div class="scale" aria-hidden="true">
            <i
              v-for="(phase, n) in daylightScale"
              :key="n"
              :class="[phase, { medium: n % 4 === 0, major: n % 12 === 0 }]"
            ></i>
          </div>
          <div class="scale-labels" aria-hidden="true">
            <span v-for="n in [-12, -6, 0, 6, 12]" :key="n">{{ n > 0 ? '+' : '' }}{{ n }}h</span>
          </div>
          <input
            v-model.number="offset"
            type="range"
            min="-720"
            max="720"
            step="15"
            :aria-label="$t('orbitTimeline')"
            :aria-valuetext="offset ? offsetLabel(offset) : $t('orbitNow')"
          />
        </div>
        <button
          type="button"
          class="now"
          :class="{ live: !offset }"
          :aria-label="$t('orbitNow')"
          :title="$t('orbitNow')"
          @click="offset = 0"
        >
          <i v-if="!offset"></i>
          <svg v-else viewBox="0 0 24 24"><path d="M4 4v6h6M4 10a8.3 8.3 0 1 1 1 7" /></svg>
          {{ offset ? offsetLabel(offset) : $t('orbitNow') }}
        </button>
      </div>
      <div v-if="choosing" class="picker-overlay" @click.self="dismissPicker">
        <section class="picker" @keydown.esc.prevent.stop="dismissPicker">
          <div class="picker-input">
            <svg viewBox="0 0 24 24">
              <circle cx="10" cy="10" r="7" />
              <path d="m15 15 6 6" />
            </svg>
            <input
              v-model="query"
              ref="search"
              :aria-label="$t('orbitJump')"
              :placeholder="$t('orbitJump')"
              @keydown.enter.prevent="!$event.isComposing && matches.length && select(matches[0])"
              @keydown.down.prevent="list?.firstElementChild?.focus()"
            />
            <button type="button" :aria-label="$t('close')" @click="dismissPicker">
              <svg viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6" /></svg>
            </button>
          </div>
          <div
            class="results"
            ref="list"
            @keydown.down.prevent="$event.target.nextElementSibling?.focus()"
            @keydown.up.prevent="($event.target.previousElementSibling || search)?.focus()"
          >
            <button v-for="city in matches" :key="city.id" type="button" @click="select(city)">
              <span>{{ nameOf(city) }}</span
              ><small>{{ city[countryKey] }}</small
              ><time>{{ timeAt(date, city.timezone) }}</time>
            </button>
            <p v-if="!matches.length">{{ $t('orbitNoMatch') }}</p>
          </div>
        </section>
      </div>
    </template>
  </dialog>
</template>

<script setup>
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { getTranslateLang } from '../locales/index.js';
import { storage } from '../sync/storage.js';
import { findCities, orbitCities } from './orbitCities.js';
import { greatCircle } from './orbitMath.js';
import { daylight, timeAt, offsetLabel, dayDifference } from './orbitTime.js';
import { orbitRegions } from './orbitRegions.js';
import { useOrbit } from './useOrbit.js';

const emit = defineEmits(['close']);
const settings = inject('settings');
const cityById = new Map(orbitCities.map((city) => [city.id, city]));
const home = computed(
  () => cityById.get(settings.value.orbitCity) || cityById.get(orbitRegions[getTranslateLang()].city)
);
const selected = shallowRef(home.value);
const pinned = computed(() => selected.value.id === home.value.id);
const nameOf = (city) => city[getTranslateLang()] || city.en;
const countryKey = computed(() => ({ en: 'countryEn', zh: 'countryZh', ja: 'countryJa' })[getTranslateLang()]);
const dialog = ref(null),
  search = ref(null),
  list = ref(null);
const query = ref(''),
  choosing = ref(false);
const matches = computed(() => findCities(query.value));
const now = ref(Date.now()),
  offset = ref(0);
const date = computed(() => new Date(now.value + offset.value * 60000));
const { sky, earth, status, view, center, close, zoom, rotate, drag, startDrag, endDrag, pickPin } = useOrbit(
  date,
  selected,
  () => {
    dialog.value.close();
    emit('close');
  }
);
const ready = computed(() => status.value === 'ready');
const cities = [
  'shanghai',
  'tokyo',
  'london',
  'new-york',
  'sydney',
  'san-francisco',
  'paris',
  'dubai',
  'singapore',
  'cairo',
  'new-delhi',
  'buenos-aires',
  'sao-paulo',
  'nairobi',
  'johannesburg',
  'honolulu',
  'vancouver',
  'moscow',
  'perth',
  'taipei',
  'mexico-city',
  'seoul',
  'beijing',
  'jakarta',
  'hong-kong',
  'los-angeles',
  'stockholm',
  'madrid',
  'berlin',
  'auckland',
].map((id) => cityById.get(id));
const comparisons = computed(() =>
  [...new Set([home.value, ...cities])].filter((city) => city !== selected.value).slice(0, 4)
);
const daylightScale = computed(() =>
  Array.from({ length: 97 }, (_, i) => daylight(selected.value.point, new Date(now.value + (i - 48) * 900000)))
);
const route = computed(() => (pinned.value ? null : greatCircle(home.value.point, selected.value.point)));
const arc = computed(() => {
  let path = '',
    pen = 'M';
  for (const point of route.value.points) {
    const position = view.value.project(point);
    if (!position) {
      pen = 'M';
      continue;
    }
    path += pen + position.x.toFixed(1) + ' ' + position.y.toFixed(1);
    pen = 'L';
  }
  return path;
});
const dayLabels = computed(() =>
  Object.fromEntries(
    comparisons.value.map((city) => {
      const days = dayDifference(date.value, city.timezone, selected.value.timezone);
      return [city.id, days ? (days > 0 ? '+' : '') + days : ''];
    })
  )
);
const markers = computed(() => {
  const result = [];
  if (!view.value) return result;
  for (const city of [selected.value, home.value, ...cities, ...(view.value.zoom > 1.44 ? orbitCities : [])]) {
    const point = view.value.project(city.point);
    if (!point || point.x < 20 || point.x > innerWidth - 20 || point.y < 55 || point.y > innerHeight - 88) continue;
    if (result.some((marker) => Math.hypot(point.x - marker.x, point.y - marker.y) < 38)) continue;
    result.push({ city, ...point });
  }
  return result;
});
const light = computed(() => daylight(selected.value.point, date.value));
const calendar = computed(() =>
  new Intl.DateTimeFormat(getTranslateLang(), {
    month: 'short',
    day: 'numeric',
    weekday: 'short',
    timeZone: selected.value.timezone,
  }).format(date.value)
);
const coordinate = computed(() => {
  const { lat, lon } = selected.value;
  return (
    Math.abs(lat).toFixed(2) +
    '° ' +
    (lat >= 0 ? 'N' : 'S') +
    '   ' +
    Math.abs(lon).toFixed(2) +
    '° ' +
    (lon >= 0 ? 'E' : 'W')
  );
});
async function openPicker() {
  query.value = '';
  choosing.value = true;
  await nextTick();
  search.value?.focus();
}
function dismissPicker() {
  choosing.value = false;
  dialog.value.querySelector('.city-switch')?.focus({ preventScroll: true });
}
function select(city) {
  selected.value = city;
  if (choosing.value) dismissPicker();
  if (ready.value) center(route.value?.focus);
}
function pin() {
  if (pinned.value) return;
  const base = settings.value;
  void storage.set('settings', { ...base, orbitCity: selected.value.id }, { base });
}
function escape() {
  if (choosing.value) dismissPicker();
  else close();
}
function keys(event) {
  if (choosing.value || event.target.matches('input') || event.altKey || event.metaKey || event.ctrlKey) return;
  const actions = {
    ArrowLeft: () => rotate(-12, 0),
    ArrowRight: () => rotate(12, 0),
    ArrowUp: () => rotate(0, 10),
    ArrowDown: () => rotate(0, -10),
    '+': () => zoom(0.2),
    '-': () => zoom(-0.2),
    '/': openPicker,
  };
  if (actions[event.key] && ready.value) {
    event.preventDefault();
    actions[event.key]();
  }
}
let timer;
function tick() {
  clearTimeout(timer);
  if (document.hidden) return;
  now.value = Date.now();
  timer = setTimeout(tick, 60015 - (now.value % 60000));
}
watch(query, () => {
  if (list.value) list.value.scrollTop = 0;
});
onMounted(() => {
  dialog.value.showModal();
  document.addEventListener('visibilitychange', tick);
  tick();
});
onBeforeUnmount(() => {
  clearTimeout(timer);
  document.removeEventListener('visibilitychange', tick);
});
</script>
<style scoped lang="less" src="./orbit.less"></style>
