// The colour of the sky for any minute, and where the sun or moon sits in it.
import { at } from './time.js';
import { rains, sunrise, sunset } from './data.js';

// Colours at the top, the middle, the haze above the horizon, and the horizon.
// White text sits between the first two, so both must stay dark enough to read on (the tests check).
const KEYS = [
  [at(0), '#080e2c', '#0e1740', '#151e4c', '#1c2557'],
  [at(4), '#080e2c', '#0e1740', '#151e4c', '#1c2557'],
  [at(5, 15), '#0e1846', '#2b2c70', '#5b3f7a', '#8d5480'],
  [at(6, 5), '#1a2f80', '#4a4f9f', '#b0789f', '#ff9f7d'],
  [at(7), '#1a4aa0', '#3f68b4', '#93aede', '#ffd3a1'],
  [at(8, 30), '#0f56b3', '#2a6fc0', '#6faade', '#c3e4f7'],
  [at(12), '#0a55b5', '#1f6dc4', '#5ea6e0', '#a6daf6'],
  [at(15, 30), '#1157b0', '#2c6dbb', '#7fb2dc', '#cbe3ee'],
  [at(16, 50), '#27509f', '#5b5fa6', '#a690bd', '#ffd08a'],
  [at(17, 35), '#263a8c', '#7a4a94', '#c56c8d', '#ff9a5c'],
  [at(18, 10), '#1a2a70', '#57397f', '#944b80', '#e0687a'],
  [at(19), '#101b50', '#232b69', '#343571', '#4b4488'],
  [at(21), '#0a1238', '#121d4e', '#1a265a', '#26306b'],
  [at(23), '#080e2c', '#0e1740', '#151e4c', '#1c2557'],
];

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const css = (c) => `rgb(${c.map(Math.round).join(' ')})`;
const ease = (k) => k * k * (3 - 2 * k);
const ramp = (t, from, to) => Math.min(1, Math.max(0, (t - from) / (to - from)));

// The colours above are set for the sample day's sunrise and sunset.
const SAMPLE = { sunrise, sunset, rains };

/** Moves a time so that any day's sunrise and sunset line up with the sample day's. */
export function solar(t, light) {
  if (t < light.sunrise) return (t * sunrise) / light.sunrise;
  if (t < light.sunset) return sunrise + ((t - light.sunrise) * (sunset - sunrise)) / (light.sunset - light.sunrise);
  return sunset + ((t - light.sunset) * (1440 - sunset)) / (1440 - light.sunset);
}

/** 0 on the horizon, 1 at its highest. The moon takes over at sunset. */
function altitude(t) {
  if (t >= sunrise && t < sunset) return Math.sin((Math.PI * (t - sunrise)) / (sunset - sunrise));
  const since = t >= sunset ? t - sunset : t + 1440 - sunset;
  return Math.sin((Math.PI * since) / (sunrise + 1440 - sunset));
}

/** 0 dry, 1 raining, easing in and out. */
const wetness = (t, list) => Math.max(0, ...list.map((r) => ease(ramp(t, r.start - 25, r.start + 10)) * (1 - ease(ramp(t, r.end - 20, r.end + 25)))));

export function colours(time, light = SAMPLE) {
  const t = solar(time, light);
  let i = KEYS.findIndex((k) => k[0] > t);
  if (i === -1) i = KEYS.length - 1;
  i = Math.max(1, i);
  const [t0, ...a] = KEYS[i - 1];
  const [t1, ...b] = KEYS[i];
  const k = ramp(t, t0, t1);
  let stops = a.map((hex, n) => mix(rgb(hex), rgb(b[n]), k));

  const wet = wetness(time, light.rains);
  if (wet) {
    const grey = [[43, 66, 104], [74, 93, 128], [112, 130, 158], [158, 173, 190]];
    stops = stops.map((c, n) => mix(c, grey[n], wet * 0.7));
  }
  return stops;
}

export function sky(time, light = SAMPLE) {
  const t = solar(time, light);
  const stops = colours(time, light);
  const [top, middle, haze, horizon] = stops;
  const day = Math.min(ramp(t, sunrise - 20, sunrise + 60), 1 - ramp(t, sunset - 25, sunset + 40));
  const high = altitude(t);
  const deep = mix(top, [10, 96, 124], 0.12 + 0.34 * day).map((v) => v * (0.62 + 0.2 * day));
  return {
    top: css(top),
    middle: css(middle),
    haze: css(haze),
    horizon: css(horizon),
    altitude: high,
    deep: css(deep),
    // The same colours as numbers from 0 to 1, for the 3D scene.
    paint: Object.fromEntries(Object.entries({ middle, haze, horizon, deep }).map(([name, c]) => [name, c.map((v) => v / 255)])),
    day,
    // Close to the horizon the sun and moon sink the rest of the way into the sea.
    sunk: 1 - ease(ramp(high, 0, 0.16)),
    wet: wetness(time, light.rains),
    moon: t >= sunset || t < sunrise,
    night: t >= sunset + 30 || t < sunrise - 20,
    stars: Math.max(ramp(t, sunset + 25, sunset + 100), 1 - ramp(t, at(5, 15), sunrise)),
  };
}

const skies = new Map();
/** A whole day of sky as a gradient, from a minute of the day until midnight. */
export function wholeSky(light, from, direction = '180deg') {
  const key = JSON.stringify([light.sunrise, light.sunset, light.rains, from, direction]);
  if (!skies.has(key)) {
    const stops = [];
    for (let t = from; t <= 1440; t += 30) stops.push(`rgb(${colours(Math.min(t, 1439), light)[3].map(Math.round).join(' ')}) ${(((t - from) / (1440 - from)) * 100).toFixed(1)}%`);
    skies.set(key, `linear-gradient(${direction}, ${stops.join(', ')})`);
  }
  return skies.get(key);
}
