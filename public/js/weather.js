// Live weather from Open-Meteo (https://open-meteo.com, CC BY 4.0). No key and no account.
import { keyOf } from './dates.js';
import { DAY_START, clamp } from './time.js';

const AHEAD = 14; // days
const BACK = 7; // how the past week really was

const HOUR = 60;
const DAY = 24 * HOUR;

async function getJson(url, patience = 12000) {
  const response = await fetch(url, { signal: AbortSignal.timeout(patience) });
  if (!response.ok) throw new Error(`Weather service answered ${response.status}`);
  return response.json();
}

// Browsers still use the old name of some time zones.
const NOW_CALLED = { Calcutta: 'Kolkata', Saigon: 'Ho Chi Minh City', Kiev: 'Kyiv', Katmandu: 'Kathmandu', Rangoon: 'Yangon' };
const sameZone = (a, b) => { try { const [x, y] = [a, b].map((timeZone) => new Intl.DateTimeFormat('en', { timeZone }).resolvedOptions().timeZone); return x === y; } catch { return false; } };

/** The city a time zone is named after, which is near enough for the sun. Null for ones like "UTC". */
export async function cityOf(zone) {
  const name = zone?.includes('/') && !zone.startsWith('Etc/') ? zone.split('/').at(-1).replaceAll('_', ' ') : '';
  return name ? findCity(NOW_CALLED[name] ?? name, (place) => sameZone(place.timezone, zone), 5000) : null; // the weather waits for this, so not for long
}

/** Looks a city up by name. Returns { name, lat, lon } or null. `fits` picks between places that share a name. */
export async function findCity(name, fits = () => true, patience) {
  const { results } = await getJson(`https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&name=${encodeURIComponent(name)}`, patience);
  const place = results?.find(fits);
  // One decimal is about 11 km: close enough for rain, too coarse to point at a home.
  return place ? { name: place.name, lat: +place.latitude.toFixed(1), lon: +place.longitude.toFixed(1) } : null;
}

/** Whether something is a city the way findCity gives it. */
export const isPlace = (city) => typeof city?.name === 'string' && city.name !== '' && city.name.length <= 100
  && Number.isFinite(city.lat) && Number.isFinite(city.lon) && Math.abs(city.lat) <= 90 && Math.abs(city.lon) <= 180;
export const samePlace = (a, b) => a?.name === b?.name && a?.lat === b?.lat && a?.lon === b?.lon;

export async function fetchWeather({ lat, lon }) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const forecast = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}`
    + `&hourly=precipitation,precipitation_probability&daily=sunrise,sunset,temperature_2m_max&past_days=${BACK}&forecast_days=${AHEAD}&timezone=${encodeURIComponent(zone)}`);
  const days = Object.fromEntries(forecast.daily.time.map((date, i) => [date, readForecast(forecast, i)]));
  return { ...days[keyOf()] ?? readForecast(forecast), days };
}

/** Sunrise, sunset, the high, and the stretches of a day when rain is likely. Day 0 is the first in the forecast. */
export function readForecast({ hourly, daily }, day = 0) {
  const rains = [];
  // Each value covers the hour before its time, so the first belongs to the day before.
  for (let hour = 1; hour <= 24; hour++) {
    const at = day * 24 + hour;
    const likely = hourly.precipitation[at] >= 0.2 && (hourly.precipitation_probability?.[at] ?? 100) >= 50;
    if (!likely) continue;
    const last = rains.at(-1);
    if (last && (hour - 1) * HOUR - last.end <= HOUR) last.end = hour * HOUR;
    else rains.push({ start: (hour - 1) * HOUR, end: hour * HOUR });
  }
  const minutes = (iso) => { const [h, m] = (iso?.split('T')[1] ?? '').split(':').map(Number); return h * 60 + m; };
  const sunrise = minutes(daily.sunrise[day]);
  const sunset = minutes(daily.sunset[day]);
  // Near the poles there may be no sunrise at all. Fall back to an ordinary day.
  const ordinary = sunrise >= 60 && sunset <= DAY - 30 && sunset - sunrise >= 120;
  return { ...(ordinary ? { sunrise, sunset } : { sunrise: 6 * 60, sunset: 18 * 60 }), rains: rains.filter((r) => r.end > DAY_START), ...(daily.temperature_2m_max && { high: Math.round(daily.temperature_2m_max[day]) }) };
}

/** The rain that is falling, or the next to come. Null when the rest of the day is dry. */
export const nextRain = (rains, t) => rains.find((r) => t < r.end) ?? null;

/** Which rain the cloud stands for at a given minute, and how solid it is. */
export function cloudAt(rains, t) {
  const i = rains.findIndex((r) => t < r.end + 30);
  const index = i === -1 ? rains.length - 1 : i;
  const rain = rains[index];
  if (!rain) return null;
  const more = index < rains.length - 1;
  const fade = clamp((t - rain.end) / 30, 0, 1) * (more ? 1 : 0.65);
  const before = rains[index - 1];
  const arrive = before ? clamp((t - before.end - 30) / 20, 0, 1) : 1;
  return { rain, opacity: Math.min(1 - fade, arrive) };
}
