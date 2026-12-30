// Live weather from Open-Meteo (https://open-meteo.com, CC BY 4.0). No key and no account.
import { DAY_START, clamp } from './time.js';

const AHEAD = 14; // days

const HOUR = 60;
const DAY = 24 * HOUR;

async function getJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`Weather service answered ${response.status}`);
  return response.json();
}

/** Looks a city up by name. Returns { name, lat, lon } or null. */
export async function findCity(name) {
  const { results } = await getJson(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=${encodeURIComponent(name)}`);
  const place = results?.[0];
  // One decimal is about 11 km: close enough for rain, too coarse to point at a home.
  return place ? { name: place.name, lat: +place.latitude.toFixed(1), lon: +place.longitude.toFixed(1) } : null;
}

export async function fetchWeather({ lat, lon }) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const forecast = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}`
    + `&hourly=precipitation,precipitation_probability&daily=sunrise,sunset,temperature_2m_max&forecast_days=${AHEAD}&timezone=${encodeURIComponent(zone)}`);
  const days = Object.fromEntries(forecast.daily.time.map((date, i) => [date, readForecast(forecast, i)]));
  return { ...readForecast(forecast), days };
}

/** Sunrise, sunset, the high, and the stretches of a day when rain is likely. Day 0 is today. */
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
