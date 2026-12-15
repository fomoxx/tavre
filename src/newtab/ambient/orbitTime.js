import { latLonToVector, sunPosition } from './orbitMath.js';

export function daylight(point, date) {
  const { lat, lon } = sunPosition(date);
  const sun = latLonToVector(lat, lon);
  const altitude = point.reduce((total, v, i) => total + v * sun[i], 0);
  if (altitude > 0) return 'orbitDay';
  return altitude < -0.1045 ? 'orbitNight' : 'orbitTwilight';
}

const clocks = new Map();
export function timeAt(date, timeZone) {
  if (!clocks.has(timeZone)) {
    clocks.set(
      timeZone,
      new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    );
  }
  return clocks.get(timeZone).format(date);
}

export function offsetLabel(minutes) {
  const m = Math.abs(minutes);
  return (minutes < 0 ? '−' : '+') + Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');
}

const calendars = new Map();
function calendarDay(date, timeZone) {
  if (!calendars.has(timeZone)) {
    calendars.set(
      timeZone,
      new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    );
  }
  const parts = Object.fromEntries(
    calendars
      .get(timeZone)
      .formatToParts(date)
      .map((p) => [p.type, p.value])
  );
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day);
}
export function dayDifference(date, timeZone, relativeTo) {
  return (calendarDay(date, timeZone) - calendarDay(date, relativeTo)) / 86400000;
}
