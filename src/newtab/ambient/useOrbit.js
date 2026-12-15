import { onMounted, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { latLonToVector, slerp, sunPosition, vectorToLatLon } from './orbitMath.js';
import { camera, createPlanet } from './planet.js';
import { drawStarfield } from './starfield.js';
import { getTranslateLang } from '../locales/index.js';
import { orbitRegions } from './orbitRegions.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi));
const at = ({ lat, lon }) => latLonToVector(lat, lon);

// The camera is demand-driven. Once a flight settles, only a time change,
// resize or user input can enqueue another frame.
export function useOrbit(date, selected, onClose) {
  const { lat, lon } = orbitRegions[getTranslateLang()];
  const dawn = { lat, lon, orbit: 0, zoom: 1 };
  const sky = ref(null),
    earth = ref(null);
  const status = ref('loading');
  const view = shallowRef(null);
  const abort = new AbortController();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let pose = { ...dawn },
    draw,
    frame = 0,
    flight,
    resizeTimer;
  function paint(time) {
    frame = 0;
    let done;
    if (flight) {
      const { from, to, start, duration } = flight;
      const t = reduced.matches ? 1 : clamp((time - start) / duration, 0, 1);
      const ease = t * t * (3 - 2 * t);
      const location = vectorToLatLon(slerp(at(from), at(to), ease));
      pose = {
        ...location,
        zoom: from.zoom + (to.zoom - from.zoom) * ease,
        orbit: from.orbit + (to.orbit - from.orbit) * ease,
      };
      if (t < 1) schedule();
      else {
        done = flight.done;
        flight = null;
      }
    }
    if (draw) {
      view.value = camera(innerWidth, innerHeight, { ...pose, date: date.value });
      draw(view.value);
    }
    done?.();
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(paint);
  }
  function fly(to, duration = 760, done) {
    flight = { from: pose, to, duration, start: performance.now(), done };
    schedule();
  }
  function center(location = selected.value) {
    if (status.value === 'closing') return;
    fly({ lat: location.lat, lon: location.lon, orbit: 1, zoom: 1 });
  }
  function close() {
    if (status.value === 'closing') return;
    if (status.value === 'loading' || status.value === 'unavailable' || reduced.matches) return onClose();
    status.value = 'closing';
    fly(dawn, 620, onClose);
  }

  const points = new Map();
  let pinch = 0;
  let dragged = false;
  function pickPin(event, city, onSelect) {
    if (!dragged || event.detail === 0) onSelect(city);
  }
  function startDrag(event) {
    if (event.button !== 0 || status.value !== 'ready') return;
    if (!points.size) dragged = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    points.set(event.pointerId, [event.clientX, event.clientY]);
    pinch = 0;
  }
  function zoom(delta) {
    if (status.value !== 'ready') return;
    flight = null;
    pose.zoom = clamp(pose.zoom * Math.exp(delta), 0.65, 2.65);
    schedule();
  }
  function rotate(dx, dy) {
    if (status.value !== 'ready') return;
    flight = null;
    pose.lon = ((pose.lon - dx + 540) % 360) - 180;
    pose.lat = clamp(pose.lat + dy, -88, 88);
    schedule();
  }
  function drag(event) {
    const prev = points.get(event.pointerId);
    if (!prev || !view.value) return;
    const x = event.clientX,
      y = event.clientY;
    if (Math.hypot(x - prev[0], y - prev[1]) > 1 || points.size >= 2) dragged = true;
    points.set(event.pointerId, [x, y]);
    if (points.size >= 2) {
      const [[a, b], [c, d]] = points.values();
      const distance = Math.hypot(a - c, b - d);
      if (pinch && distance) zoom(Math.log(distance / pinch));
      pinch = distance;
    } else {
      const step = 52 / view.value.radius;
      rotate((x - prev[0]) * step, (y - prev[1]) * step);
    }
  }
  function endDrag(event) {
    points.delete(event.pointerId);
    pinch = 0;
  }
  function resize() {
    const scale = Math.min(1.65, devicePixelRatio, Math.sqrt(2950000 / (innerWidth * innerHeight)));
    for (const canvas of [sky.value, earth.value]) {
      canvas.width = Math.round(innerWidth * scale);
      canvas.height = Math.round(innerHeight * scale);
    }
    drawStarfield(sky.value);
    schedule();
  }
  function resizeSoon() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 100);
  }
  function unavailable() {
    if (status.value === 'closing') return onClose();
    flight = null;
    draw = null;
    status.value = 'unavailable';
  }
  watch(date, schedule);
  onMounted(async () => {
    window.addEventListener('resize', resizeSoon);
    earth.value.addEventListener('webglcontextlost', unavailable, { signal: abort.signal });
    try {
      resize();
      draw = await createPlanet(earth.value, abort.signal);
      if (abort.signal.aborted || status.value !== 'loading') return;
      status.value = 'opening';
      const { lat, lon } = selected.value;
      // Frame the selected city toward the limb closest to the terminator.
      const hourAngle = ((lon - sunPosition(date.value).lon + 540) % 360) - 180;
      const shift = Math.abs(hourAngle) > 90 ? -44 : 34;
      fly({ lat: lat * 0.69, lon: lon + shift * Math.sign(hourAngle), orbit: 1, zoom: 1 }, 980, () => {
        status.value = 'ready';
      });
    } catch {
      if (!abort.signal.aborted) unavailable();
    }
  });
  onBeforeUnmount(() => {
    abort.abort();
    clearTimeout(resizeTimer);
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', resizeSoon);
  });
  return { sky, earth, status, view, center, close, zoom, rotate, startDrag, drag, endDrag, pickPin };
}
