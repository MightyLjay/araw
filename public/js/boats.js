// The boats: each project is a vinta, the outrigger sailboat with striped sails from the south of
// the Philippines. arrange() decides where each one floats. createFleet() draws them in 3D on the
// same waves as the sea, using the same camera.
import { CAMERA, EYE, LENS, WAVES } from './waves.js';

const DYE = { red: '#d8392b', yellow: '#ffc62e', green: '#1f9c66', blue: '#1d63c8', violet: '#7b42b3', orange: '#f57c22', white: '#fff4dc', pink: '#ee5f8f', teal: '#0f9fa8', navy: '#2b3f8f' };
/** Every sail has six stripes. */
export const SAILS = [
  'red yellow green violet yellow red', 'blue white orange white blue orange', 'violet pink yellow pink violet white',
  'green yellow white yellow green orange', 'orange red yellow red orange navy', 'teal white pink white teal navy',
  'navy yellow blue yellow navy white', 'pink orange yellow green teal violet', 'white red white navy white red',
  'yellow violet yellow green yellow violet', 'teal orange white orange teal yellow', 'red white green white red yellow',
  'blue teal green yellow orange red', 'pink white violet white pink yellow', 'navy teal white teal navy orange', 'green blue white blue green pink',
].map((names) => names.split(' ').map((name) => DYE[name]));

function hash(text) {
  let n = 2166136261;
  for (const c of text) n = Math.imul(n ^ c.codePointAt(0), 16777619) >>> 0;
  return n;
}
/** Gives each boat its own sail, and the same one every time. */
export function chooseSails(ids) {
  const taken = new Set();
  return new Map([...ids].sort().map((id) => {
    let n = hash(id) % SAILS.length;
    for (let i = 0; i < SAILS.length && taken.has(n) && taken.size < SAILS.length; i++) n = (n + 1) % SAILS.length;
    taken.add(n);
    return [id, SAILS[n]];
  }));
}

/* ---------- where each boat floats ---------- */

const LENGTH = 19; // of the hull, in the same units as the camera's height
const HEIGHT = 27; // up to the top of the mast
const FLAG = 4;
/** How far up the sail is. A boat without any steps just sails. */
const hoist = (share) => (share == null ? 1 : 0.24 + 0.76 * share);

const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/**
 * Places the boats on `width` by `sea` pixels of water. The one used last comes closest, and each
 * day away takes a boat further out. list: { id, name, days, state }, in any order.
 */
export function arrange(list, { width, sea }) {
  const small = width < 700;
  const near = sea * (small ? 0.6 : 0.66);
  const far = Math.min(32, sea * 0.1);
  const scale = small ? 0.76 : 1;
  const sorted = [...list].sort((a, b) => a.days - b.days || (a.id < b.id ? -1 : 1));
  const placed = [];
  sorted.forEach((boat, i) => {
    const byDays = 1 / (1 + Math.max(0, boat.days) * 0.45);
    // Only the first few sail close, even in a week when you touched everything.
    const byOrder = Math.max(0, 1 - i / Math.max(1, Math.min(sorted.length, 8) - 1)) ** 1.35;
    const room = 1 / (1 + Math.max(0, i - 2) * 0.3);
    const down = far + (near - far) * (0.42 * byDays * room + 0.58 * byOrder * Math.min(1, byDays * 2.2));
    const unit = (down / EYE) * scale; // pixels per unit of length, this far away
    const w = LENGTH * unit;
    const h = HEIGHT * unit;
    const seed = hash(boat.id);
    const tag = { w: Math.max(boat.name.length * 7.4, boat.state === 'waiting' ? 98 : 0) + 22, // "Waiting for you" can be the longer line
      h: (boat.state === 'waiting' ? 46 : 28) + (boat.share == null ? 0 : 6) };
    const margin = Math.max(w * 0.55, Math.min(tag.w / 2, width * 0.4)) + 6;
    const home = margin + ((seed % 997) / 996) * Math.max(0, width - margin * 2);
    const rects = (x) => ({
      hull: { x: x - w * 0.42, y: down - h, w: w * 0.84, h: h + 4 },
      label: { x: x - tag.w / 2, y: down + 3 * unit + 4, w: tag.w, h: tag.h },
    });
    let best = null;
    for (let k = 0; k <= 60; k++) {
      const x = margin + (k / 60) * Math.max(0, width - margin * 2);
      const r = rects(x);
      let cost = (Math.abs(x - home) / width) * 260;
      for (const p of placed) cost += (overlap(r.hull, p.hull) / (r.hull.w * r.hull.h)) * 900 + overlap(r.label, p.label) * 6 + overlap(r.label, p.hull) * 2.5 + overlap(r.hull, p.label) * 2.5;
      if (!best || cost < best.cost) best = { x, cost, ...r };
    }
    const away = EYE / (down * LENS);
    const across = (best.x - width / 2) * LENS * away;
    const left = (seed >> 4) % 2 ? 1 : -1;
    const hidden = placed.some((p) => p.labelled && overlap(best.label, p.label) > 0) || placed.some((p) => overlap(best.label, p.hull) > best.label.w * best.label.h * 0.45);
    // What can be clicked is the part that shows beside the closer boats.
    const reach = Math.max(44, w * 0.86) / 2;
    const seen = placed.reduce(([from, to], p) => {
      const [l, r] = [p.x - p.w * 0.34, p.x + p.w * 0.34];
      if (r <= from || l >= to || p.down - p.h > down) return [from, to];
      return l - from > to - r ? [from, Math.max(l, from + 28)] : [Math.min(r, to - 28), to];
    }, [best.x - reach, best.x + reach]);
    placed.push({
      ...best, seen, id: boat.id, state: boat.state, share: boat.share ?? null, down, w, h, unit, labelled: !hidden || boat.state === 'waiting',
      away, across, scale,
      // Side on to the viewer, wherever it floats, and turned a little. Some go left and some go right.
      heading: Math.atan2(across, away) + left * (Math.PI / 2 + 0.12 + ((seed >> 7) % 100) / 250),
      phase: ((seed >> 3) % 628) / 100,
    });
  });
  return placed;
}

/* ---------- the shape of a vinta ---------- */

const [HULL, TRIM, WOOD, YARD, SAIL] = [0, 1, 2, 2.4, 3];

/** Points along x (bow), y (side) and z (up), as triangles of position, normal, part and stripe. */
function shape() {
  const out = [];
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
  const point = (p, n, part, along = 0) => out.push(...p, ...n, part, along);
  const quad = (a, b, c, d, part, u = [0, 0, 0, 0]) => {
    const n = unit(cross(sub(c, a), sub(d, b)));
    for (const [p, along] of [[a, u[0]], [b, u[1]], [c, u[2]], [a, u[0]], [c, u[2]], [d, u[3]]]) point(p, n, part, along);
  };
  /** A round pole from one point to another. */
  const pole = (a, b, r, part, r2 = r, sides = 7) => {
    const along = unit(sub(b, a));
    const side = unit(cross(along, Math.abs(along[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]));
    const up = cross(side, along);
    const ring = (at, size, k) => { const t = (k / sides) * Math.PI * 2; const n = side.map((v, i) => v * Math.cos(t) + up[i] * Math.sin(t)); return [at.map((v, i) => v + n[i] * size), n]; };
    for (let k = 0; k < sides; k++) {
      const [p1, n1] = ring(a, r, k); const [p2, n2] = ring(a, r, k + 1); const [p3, n3] = ring(b, r2, k + 1); const [p4, n4] = ring(b, r2, k);
      for (const [p, n] of [[p1, n1], [p2, n2], [p3, n3], [p1, n1], [p3, n3], [p4, n4]]) point(p, n, part);
    }
  };

  // The hull: narrow, with both ends swept up. A painted band runs along the top edge.
  const STEPS = 22;
  const half = LENGTH / 2;
  const section = (i) => {
    const s = (i / STEPS) * 2 - 1;
    const wide = 1.35 * Math.max(0, 1 - Math.abs(s) ** 2.4);
    const top = 1.35 + 2.5 * Math.abs(s) ** 3.6;
    const keel = -1.1 + 3.4 * Math.abs(s) ** 3.8;
    return [[0, keel], [0.62, keel + (top - keel) * 0.28], [0.93, keel + (top - keel) * 0.66], [1, top], [0.72, top - 0.12], [0, Math.max(keel, top - 0.75)]]
      .map(([y, z]) => [s * half, y * wide, z]);
  };
  for (let i = 0; i < STEPS; i++) {
    const [a, b] = [section(i), section(i + 1)];
    for (let k = 0; k < a.length - 1; k++) {
      const part = k === 2 ? TRIM : k > 2 ? WOOD : HULL;
      const flip = (p) => [p[0], -p[1], p[2]];
      quad(a[k], b[k], b[k + 1], a[k + 1], part);
      quad(flip(a[k]), flip(a[k + 1]), flip(b[k + 1]), flip(b[k]), part);
    }
  }

  // The outriggers: two booms across the hull, each end holding up a float.
  for (const x of [-3.6, 3.4]) {
    pole([x, -5.4, 0.5], [x, 0, 1.75], 0.15, WOOD);
    pole([x, 0, 1.75], [x, 5.4, 0.5], 0.15, WOOD);
  }
  for (const y of [-5.4, 5.4]) {
    pole([-6.6, y, 0.12], [5.6, y, 0.12], 0.32, WOOD);
    pole([5.6, y, 0.12], [7.4, y, 0.75], 0.32, WOOD, 0.08);
  }

  // The mast and sail. The sail hangs between a boom and a slanting yard, and fills with wind.
  const corner = { frontLow: [5.4, 3.1], backLow: [-7.4, 3.9], frontHigh: [4.7, 16.6], backHigh: [-5.2, 24.6] };
  const cloth = (u, v) => {
    const [fl, bl, fh, bh] = [corner.frontLow, corner.backLow, corner.frontHigh, corner.backHigh];
    const at = (i) => (fl[i] * (1 - u) + bl[i] * u) * (1 - v) + (fh[i] * (1 - u) + bh[i] * u) * v;
    return [at(0), 0.35 + 2.3 * Math.sin(Math.PI * Math.min(1, u * 0.94 + 0.03)) * Math.sin(Math.PI * (0.12 + v * 0.8)), at(1)];
  };
  const [U, V] = [18, 10];
  const normalAt = (u, v) => unit(cross(sub(cloth(u + 0.01, v), cloth(u - 0.01, v)), sub(cloth(u, v + 0.01), cloth(u, v - 0.01))));
  for (let i = 0; i < U; i++) {
    for (let j = 0; j < V; j++) {
      const at = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]];
      for (const [a, b] of at) point(cloth(a / U, b / V), normalAt(a / U, b / V), SAIL, a / U);
    }
  }
  pole([0.9, 0, 0.6], [0.5, 0, HEIGHT], 0.24, WOOD, 0.12);
  pole([5.9, 0.35, 3.05], [-7.9, 0.35, 3.95], 0.16, WOOD);
  pole([5.4, 0.35, 15.9], [-5.9, 0.35, 25.3], 0.17, YARD, 0.1); // comes down with the sail

  // The flag, flying from the top of the mast.
  const [WAVES_LONG, WAVES_HIGH] = [12, 3];
  const flagAt = (i, j) => { const t = i / WAVES_LONG; const v = j / WAVES_HIGH; return [0.5 - t * 7.2, 0, HEIGHT - 0.1 - 3.9 * (v + (0.5 - v) * t * 0.55)]; };
  for (let i = 0; i < WAVES_LONG; i++) {
    for (let j = 0; j < WAVES_HIGH; j++) {
      for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) point(flagAt(a, b), [0, 1, 0], FLAG, a / WAVES_LONG);
    }
  }
  return new Float32Array(out);
}

/* ---------- drawing ---------- */

const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aPart;
uniform vec2 uSize;
uniform float uSea;
uniform float uTime;
uniform float uWet;
uniform vec4 uAt;      // how far away, how far across, heading, scale
uniform float uPhase;
uniform float uFlag;   // 0 down, 1 at the top of the mast
uniform float uHoist;  // the same for the sail
uniform float uMirror; // 1 while drawing the reflection
out vec3 vWorld;
out vec3 vNormal;
out float vAlong;
flat out float vPart;
${CAMERA}
${WAVES}
void main() {
  vec3 p = aPosition;
  vec3 n = aNormal;
  float along = aPart.y;
  if (aPart.x > 3.5) {
    float ripple = along * 6.5 - uTime * 24.0 + uPhase;
    p.y += sin(ripple) * 0.75 * along;
    p.z += sin(ripple * 0.6) * 0.3 * along - (1.0 - uFlag) * 20.0;
    p.x = mix(0.5, p.x, smoothstep(0.0, 0.3, uFlag));
    n = normalize(vec3(cos(ripple) * 0.7, 1.0, 0.0));
  } else if (aPart.x > 2.2) {
    // The sail and the yard it hangs from slide down towards the boom, and the cloth gathers there.
    float back = aPart.x > 2.5 ? along : (5.4 - p.x) / 11.3;
    p.xz = mix(mix(vec2(5.4, 3.1), vec2(-7.4, 3.9), back), p.xz, uHoist);
    if (aPart.x > 2.5) p.y = p.y * mix(0.7, 1.0, uHoist) + sin(uTime * 4.0 + uPhase + along * 2.5) * 0.16;
  }
  p *= uAt.w;

  // Rides the waves, damped so a long hull doesn't rock like a cork.
  vec2 ahead = vec2(cos(uAt.z), sin(uAt.z));
  vec2 side = vec2(-ahead.y, ahead.x);
  vec3 sea = surface(uAt.xy);
  float pitch = dot(sea.yz, ahead) * 0.26;
  float roll = dot(sea.yz, side) * 0.20 + 0.05 + 0.03 * sin(uTime * 3.1 + uPhase);
  p = vec3(p.x - p.z * pitch, p.y - p.z * roll, p.z + p.x * pitch + p.y * roll);
  vec3 world = vec3(uAt.xy + ahead * p.x + side * p.y, sea.x * 0.7 + p.z);
  if (uMirror > 0.5) world.z = 2.0 * sea.x * 0.7 - world.z;

  vWorld = world;
  vNormal = vec3(ahead * n.x + side * n.y, n.z);
  vAlong = along;
  vPart = aPart.x;
  vec2 pixel = vec2(uSize.x * 0.5 + world.y / (world.x * LENS), uSea + (world.z - EYE) / (world.x * LENS));
  vec2 screen = pixel / uSize * 2.0 - 1.0;
  float depth = (2000.0 + 10.0) / (2000.0 - 10.0) - (2.0 * 2000.0 * 10.0) / ((2000.0 - 10.0) * world.x);
  gl_Position = vec4(screen, depth, 1.0) * world.x;
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in float vAlong;
flat in float vPart;
uniform float uTime;
uniform float uWet;
uniform float uMirror;
uniform float uDay;
uniform float uLit;    // 1 for the boat that is picked
uniform vec3 uStripes[6];
uniform vec3 uLight;
uniform vec3 uMiddle;
uniform vec3 uHaze;
uniform vec3 uHorizon;
uniform vec3 uSunward;
uniform float uGlint;
out vec4 outColor;
${CAMERA}
${WAVES}
void main() {
  float level = surface(vWorld.xy).x;
  float above = (vWorld.z - level) * (uMirror > 0.5 ? -1.0 : 1.0);
  if (above < 0.0) discard;

  vec3 base = vec3(0.24, 0.12, 0.08);
  if (vPart > 3.5) base = vec3(0.96, 0.13, 0.12);
  else if (vPart > 2.5) {
    float at = vAlong * 6.0;
    base = uStripes[clamp(int(at), 0, 5)];
    float seam = abs(fract(at + 0.5) - 0.5);
    base *= 1.0 - 0.22 * (1.0 - smoothstep(0.0, max(0.05, fwidth(at)), seam)) * step(0.5, at) * step(at, 5.5);
  }
  else if (vPart > 1.5) base = vec3(0.60, 0.42, 0.25);
  else if (vPart > 0.5) base = mix(uStripes[1], vec3(1.0, 0.95, 0.85), 0.35);

  vec3 eye = normalize(vec3(0.0, 0.0, EYE) - vWorld);
  vec3 n = normalize(vNormal);
  if (dot(n, eye) < 0.0) n = -n;
  float front = max(dot(n, normalize(uSunward * vec3(-0.6, 1.0, 1.0) + vec3(0.0, 0.0, 0.35))), 0.0);
  float through = vPart > 2.5 ? max(dot(-n, uSunward), 0.0) : 0.0; // sun shining through the cloth
  vec3 around = mix(vec3(0.36, 0.42, 0.66), mix(vec3(0.92, 0.95, 1.0), uHorizon, 0.35), uDay);
  vec3 col = base * (around * (0.60 + 0.24 * n.z) + uLight * (front * 0.55 + through * 0.75) * mix(0.55, 1.0, uDay) * uGlint);
  col += base * uLit * 0.16;
  col = mix(col, vec3(dot(col, vec3(0.3, 0.6, 0.1))), 0.25 * uWet);

  float haze = (1.0 - exp(-vWorld.x / 1100.0)) * 0.75;
  if (vPart > 3.5) haze *= 0.25; // a raised flag has to be seen from anywhere
  col = mix(col, mix(uHorizon, uHaze, 0.45), haze);

  if (uMirror > 0.5) {
    // Broken up by the ripples, and fading the higher it reaches.
    float bands = 0.55 + 0.45 * sin(vWorld.z * 2.1 + sin(vWorld.y * 0.7 + uTime * 7.0) * 1.4 + uTime * 9.0);
    float a = 0.46 * bands * exp(-above / 13.0);
    outColor = vec4(col * a, a);
    return;
  }
  // A little foam where the hull meets the water.
  col = mix(col, mix(uHaze, vec3(1.0), 0.5 * uDay), 0.55 * smoothstep(0.5, 0.0, above) * step(vPart, 2.5));
  col = mix(col, 0.7 + 0.3 * (1.0 - exp((0.7 - col) / 0.3)), step(0.7, col)); // bright dyes keep their colour in full sun
  outColor = vec4(min(col, 1.0), 1.0);
}`;

const UNIFORMS = ['uSize', 'uSea', 'uTime', 'uWet', 'uAt', 'uPhase', 'uFlag', 'uHoist', 'uMirror', 'uDay', 'uLit', 'uStripes', 'uLight', 'uMiddle', 'uHaze', 'uHorizon', 'uSunward', 'uGlint'];
const ease = (k) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
const paint = new Map(); // stripes as numbers, worked out once for each sail
const numbers = (stripes) => {
  if (!paint.has(stripes)) paint.set(stripes, new Float32Array(stripes.flatMap((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255))));
  return paint.get(stripes);
};

export function createFleet(gl) {
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(shader));
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  const u = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]));

  const points = shape();
  const STRIDE = 8;
  const count = points.length / STRIDE;
  const mesh = gl.createVertexArray();
  gl.bindVertexArray(mesh);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
  [[0, 3, 0], [1, 3, 3], [2, 2, 6]].forEach(([at, size, from]) => {
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, STRIDE * 4, from * 4);
  });

  const seen = new Map(); // id -> when the boat, and its flag, first appeared
  return {
    draw(view, time, still) {
      gl.useProgram(program);
      gl.bindVertexArray(mesh);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform2f(u.uSize, view.width, view.height);
      gl.uniform1f(u.uSea, view.sea);
      gl.uniform1f(u.uTime, time * 0.32);
      gl.uniform1f(u.uWet, view.wet);
      gl.uniform1f(u.uDay, view.day);
      gl.uniform3fv(u.uLight, view.light);
      gl.uniform3fv(u.uMiddle, view.middle);
      gl.uniform3fv(u.uHaze, view.haze);
      gl.uniform3fv(u.uHorizon, view.horizon);
      gl.uniform1f(u.uGlint, 0.35 + 0.65 * view.sun.glint);
      const sunward = [1, (view.sun.x - view.width / 2) * LENS * 1.6, Math.max(view.sun.up, 20) * LENS * 3];
      const far = Math.hypot(...sunward);
      gl.uniform3fv(u.uSunward, sunward.map((v) => v / far));

      const ids = new Set(view.boats.map((b) => b.id));
      for (const id of seen.keys()) if (!ids.has(id)) seen.delete(id);
      const boats = [...view.boats].sort((a, b) => b.away - a.away);
      for (const mirror of [1, 0]) {
        gl.uniform1f(u.uMirror, mirror);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        for (const boat of boats) {
          const since = seen.get(boat.id) ?? { boat: time, flag: null, sail: 0.24, at: time };
          // A sail goes up or down slowly, also when you tick something off.
          const pull = still ? 1 : 1 - Math.exp(-(time - since.at) * 1.6);
          since.sail += (hoist(boat.share) - since.sail) * pull;
          since.at = time;
          if (boat.state !== 'waiting') since.flag = null; else since.flag ??= time;
          seen.set(boat.id, since);
          // Each one glides in to its place, then its flag goes up.
          const arrived = still ? 1 : ease((time - since.boat) / 2.4);
          const raised = since.flag == null ? 0 : still ? 1 : ease((time - since.flag - 1.1) / 1.6);
          const drift = (1 - arrived) * -26 + (still ? 0 : Math.sin(time * 0.11 + boat.phase) * 0.8);
          gl.uniform4f(u.uAt, boat.away + Math.cos(boat.heading) * drift, boat.across + Math.sin(boat.heading) * drift, boat.heading, boat.scale);
          gl.uniform1f(u.uPhase, boat.phase);
          gl.uniform1f(u.uFlag, raised);
          gl.uniform1f(u.uHoist, since.sail);
          gl.uniform1f(u.uLit, boat.lit ? 1 : 0);
          gl.uniform3fv(u.uStripes, numbers(boat.stripes));
          // The flag is the last thing in the shape, so a boat without one stops short of it.
          gl.drawArrays(gl.TRIANGLES, 0, raised > 0.01 ? count : count - 12 * 3 * 6);
        }
      }
    },
  };
}

/** The same boat as a small flat drawing, for lists and for browsers without WebGL2. */
export function boatIcon(stripes, share) {
  const make = (tag, props) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(props)) el.setAttribute(key, value);
    return el;
  };
  const svg = make('svg', { viewBox: '0 0 40 48', class: 'vinta', 'aria-hidden': 'true' });
  const up = hoist(share);
  const low = [[8, 38], [34, 36]];
  const high = [[12, 3], [32, 18]].map((p, i) => p.map((v, k) => low[i][k] + (v - low[i][k]) * up));
  const mix = (line, t) => line[0].map((v, i) => (v + (line[1][i] - v) * t).toFixed(2)).join(' ');
  if (up < 0.95) svg.append(make('path', { d: 'M20 37V5', stroke: '#8a6238', 'stroke-width': 1.6, 'stroke-linecap': 'round' })); // the bare mast
  stripes.forEach((fill, i) => svg.append(make('path', { fill, d: `M${mix(low, i / 6)}L${mix(high, i / 6)}L${mix(high, (i + 1) / 6)}L${mix(low, (i + 1) / 6)}z` })));
  svg.append(make('path', { d: 'M2 39q18 5 36-2l-3 6q-15 4-29 0z', fill: '#5a3320' }));
  return svg;
}
