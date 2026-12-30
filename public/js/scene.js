// The 3D part of the page: the sea, the sun and moon, and the rain cloud, drawn in one WebGL2 canvas.
//
// march() is adapted from GradientWaves by React Bits (https://reactbits.dev),
// Copyright (c) 2026 David Haz, MIT + Commons Clause. See licenses/react-bits-LICENSE.md.
// The camera, water, sun, moon, cloud and rain are written for this page.
import { createFleet } from './boats.js';
import { CAMERA, WAVES } from './waves.js';

const VERTEX = `#version 300 es
in vec2 aPosition;
void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize;      // canvas size in CSS pixels
uniform float uRatio;    // drawn pixels per CSS pixel
uniform float uSea;      // height of the water in CSS pixels
uniform float uTime;
uniform vec2 uSun;       // x, and height above the horizon
uniform float uRadius;
uniform float uMoon;     // 0 sun, 1 moon
uniform float uLow;      // 1 when the sun is near the horizon
uniform float uGlint;
uniform vec3 uLight;
uniform vec3 uMiddle;
uniform vec3 uHaze;
uniform vec3 uHorizon;
uniform vec3 uDeep;
uniform vec4 uCloud;     // x, height, half width, opacity
uniform float uWet;      // 1 while it is raining
uniform float uDay;
out vec4 outColor;

const float FAR = 4000.0;
${CAMERA}

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

${WAVES}
float march(vec3 origin, vec3 dir) {
  float dist = (origin.z - 2.0 * AMPLITUDE) / -dir.z; // nothing to hit above the tallest wave
  for (int i = 0; i < 40; i++) {
    float gap = origin.z + dist * dir.z - surface(origin.xy + dist * dir.xy).x;
    if (abs(gap) < 0.002 * dist + 0.01) break;
    dist += 0.9 * gap / max(-dir.z, 0.35);
    if (!(abs(dist) < FAR)) return FAR;
  }
  return dist;
}

vec3 water(vec2 p) {
  float middle = uSize.x * 0.5;
  vec3 dir = normalize(vec3(1.0, (p.x - middle) * LENS, min(p.y, -0.6) * LENS));
  float dist = march(vec3(0.0, 0.0, EYE), dir);
  vec3 pos = vec3(0.0, 0.0, EYE) + dist * dir;
  vec3 field = surface(pos.xy);

  // Fine ripples on top of the swell. They fade out before they are smaller than a pixel.
  float near = exp(-dist / 380.0);
  vec2 r1 = pos.xy * vec2(0.55, 0.9) + uTime * vec2(5.0, 1.4);
  vec2 r2 = pos.xy * vec2(1.3, 1.7) - uTime * vec2(-7.0, 2.2);
  vec2 ripple = vec2(noise(r1) - noise(r1 + 7.3), noise(r1 + 3.1) - noise(r1 + 11.7)) * 0.16
              + vec2(noise(r2) - noise(r2 + 5.3), noise(r2 + 2.9) - noise(r2 + 9.1)) * 0.10;
  vec3 normal = normalize(vec3(-field.yz * (0.16 + 0.84 * near) - ripple * (0.10 + 0.90 * near), 1.0));

  vec3 bounce = reflect(dir, normal);
  bounce.z = abs(bounce.z);
  vec3 skyline = mix(uHorizon, uHaze, smoothstep(0.0, 0.16, bounce.z));
  skyline = mix(skyline, uMiddle, smoothstep(0.12, 0.5, bounce.z));
  float facing = clamp(dot(normal, -dir), 0.0, 1.0);
  float shine = 0.12 + 0.88 * pow(1.0 - facing, 3.2);
  float crest = smoothstep(-0.2, 1.8 * AMPLITUDE, field.x);
  vec3 col = mix(uDeep * (0.82 + 0.38 * crest), skyline, shine * 0.72);

  vec3 sun = normalize(vec3(1.0, (uSun.x - middle) * LENS, max(uSun.y, 5.0) * LENS));
  float line = max(dot(bounce, sun), 0.0);
  float glint = pow(line, mix(260.0, 900.0, near)) * mix(1.1, 2.4, near) + pow(line, 90.0) * 0.55 + pow(line, 14.0) * 0.14;
  col += uLight * glint * uGlint;

  float haze = 1.0 - exp(-dist / 2600.0);
  col = mix(col, mix(uHorizon, uHaze, 0.45), haze * 0.55);
  float under = exp(-pow((p.x - uCloud.x) / (uCloud.z * 1.1), 2.0) * 1.6) * uCloud.w;
  return col * (1.0 - 0.16 * under);
}

float puff(vec3 q, vec3 c, float r) { return length(q - c) - r; }
float join(float a, float b) {
  float h = clamp(0.5 + 0.5 * (b - a) / 0.14, 0.0, 1.0);
  return mix(b, a, h) - 0.14 * h * (1.0 - h);
}
float cloud(vec3 q) {
  float d = puff(q, vec3(-0.62, -0.10, 0.02), 0.27);
  d = join(d, puff(q, vec3(-0.30, 0.12, -0.04), 0.36));
  d = join(d, puff(q, vec3(0.10, 0.20, 0.00), 0.40));
  d = join(d, puff(q, vec3(0.46, 0.04, 0.05), 0.31));
  d = join(d, puff(q, vec3(0.72, -0.13, -0.02), 0.22));
  d = join(d, puff(q, vec3(-0.12, -0.10, 0.22), 0.29));
  d = join(d, puff(q, vec3(0.28, -0.12, 0.24), 0.26));
  d = max(d, -(q.y + 0.31)); // flat underneath
  float wave = sin(q.x * 9.0 + uTime * 0.7) * sin(q.y * 11.0 - uTime * 0.5) * sin(q.z * 10.0 + 1.3);
  return d + wave * 0.022;
}

// Colour in rgb, already multiplied by the opacity in a.
vec4 drawCloud(vec2 p) {
  vec2 q = (p - uCloud.xy) / uCloud.z;
  if (abs(q.x) > 1.05 || abs(q.y) > 0.75) return vec4(0.0);
  vec3 at = vec3(q, 1.0);
  float closest = 1.0;
  float d = 1.0;
  for (int i = 0; i < 26; i++) {
    d = cloud(at);
    closest = min(closest, d);
    if (d < 0.004 || at.z < -0.7) break;
    at.z -= d * 0.85;
  }
  float cover = 1.0 - smoothstep(0.0, 2.2 / uCloud.z, closest);
  if (cover <= 0.0) return vec4(0.0);
  vec2 e = vec2(0.02, -0.02);
  vec3 n = normalize(e.xyy * cloud(at + e.xyy) + e.yyx * cloud(at + e.yyx) + e.yxy * cloud(at + e.yxy) + e.xxx * cloud(at + e.xxx));
  vec2 toSun = (uSun - uCloud.xy) / max(length(uSun - uCloud.xy), uCloud.z);
  float lit = clamp(dot(n, normalize(vec3(toSun * 1.1, 0.75))) * 0.6 + 0.4, 0.0, 1.0);
  float top = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 shade = mix(uMiddle, uHaze, 0.55) * mix(0.75, 1.0, top);
  vec3 bright = mix(uHaze * 1.1 + 0.08, mix(vec3(1.0), uLight, 0.28), uDay);
  vec3 col = mix(shade, bright, smoothstep(0.1, 0.95, lit * (0.55 + 0.45 * top)));
  float rim = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.5) * smoothstep(4.0, 0.6, length(uSun - uCloud.xy) / uCloud.z);
  col = mix(col, col * vec3(0.66, 0.70, 0.80), uWet); // a heavier cloud while it rains
  col += uLight * rim * 0.5 * uDay * (1.0 - 0.85 * uWet);
  float a = cover * uCloud.w;
  return vec4(min(col, 1.0) * a, a);
}

float rain(vec2 p) {
  vec2 q = (p - uCloud.xy) / uCloud.z;
  if (abs(q.x) > 0.95 || q.y > -0.24) return 0.0;
  float sum = 0.0;
  for (int k = 0; k < 3; k++) {
    float depth = float(k);
    float x = q.x + q.y * -0.22 + depth * 0.037;
    float lanes = 9.0 + depth * 5.0;
    float lane = floor(x * lanes);
    float r = hash(vec2(lane, depth + 3.0));
    float across = abs(fract(x * lanes) - 0.5) / lanes * uCloud.z;
    float fall = fract(q.y * (0.9 + 0.25 * depth) + uTime * (3.4 - 0.6 * depth) * (0.8 + 0.4 * r) + r * 7.0);
    float drop = smoothstep(0.0, 0.10, fall) * smoothstep(0.42, 0.2, fall);
    sum += drop * smoothstep(1.3 - 0.25 * depth, 0.4, across) * (0.85 - 0.22 * depth) * step(abs(lane / lanes), 0.76);
  }
  return min(sum, 1.0) * smoothstep(-0.24, -0.42, q.y) * uCloud.w;
}

vec4 drawLight(vec2 p) {
  vec2 d = p - uSun;
  float away = length(d);
  float edge = 1.0 - smoothstep(uRadius - 0.8, uRadius + 0.8, away);
  vec3 col;
  float halo;
  if (uMoon < 0.5) {
    vec3 body = mix(vec3(1.0, 0.79, 0.24), vec3(1.0, 0.50, 0.22), uLow);
    col = mix(body, vec3(1.0, 0.95, 0.74), 0.55 * smoothstep(uRadius, 0.0, away) * (1.0 - 0.5 * uLow));
    halo = 0.55 * exp(-max(away - uRadius, 0.0) / 17.0) * (1.0 - smoothstep(60.0, 95.0, away));
  } else {
    vec3 n = vec3(d / uRadius, sqrt(max(1.0 - dot(d, d) / (uRadius * uRadius), 0.0)));
    float seas = smoothstep(0.45, 0.75, noise(n.xy * 2.6 + 4.0)) * 0.20 + smoothstep(0.55, 0.8, noise(n.xy * 6.5 + 9.0)) * 0.10;
    float lit = smoothstep(-0.15, 0.75, dot(n, normalize(vec3(-0.62, 0.32, 0.55))));
    col = mix(vec3(0.33, 0.39, 0.62), vec3(0.95, 0.96, 1.0) - seas, lit);
    halo = 0.26 * exp(-max(away - uRadius, 0.0) / 20.0) * (1.0 - smoothstep(60.0, 95.0, away));
  }
  float a = max(edge, halo);
  return vec4(mix(uLight, col, edge) * a, a);
}

vec4 over(vec4 front, vec4 back) { return front + back * (1.0 - front.a); }

void main() {
  vec2 p = gl_FragCoord.xy / uRatio - vec2(0.0, uSea);
  vec4 col = vec4(0.0);
  if (p.y > -1.0) {
    col = drawLight(p);
    col = over(drawCloud(p), col);
  }
  if (p.y < 1.0) col = mix(col, vec4(min(water(p), 1.0), 1.0), 1.0 - smoothstep(-0.7, 0.7, p.y));
  float drops = rain(p) * 0.62;
  col = over(vec4(vec3(0.94, 0.97, 1.0) * drops, drops), col);
  outColor = col;
}`;

const NAMES = ['uSize', 'uRatio', 'uSea', 'uTime', 'uSun', 'uRadius', 'uMoon', 'uLow', 'uGlint', 'uLight', 'uMiddle', 'uHaze', 'uHorizon', 'uDeep', 'uCloud', 'uWet', 'uDay'];
const AMBIENT = 1000 / 30; // the sea moves at 30 frames a second, dragging is drawn at full rate

function build(gl) {
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'The 3D scene did not compile');
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.bindAttribLocation(program, 0, 'aPosition');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'The 3D scene did not link');
  const shape = gl.createVertexArray();
  gl.bindVertexArray(shape);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  return { program, shape, ...Object.fromEntries(NAMES.map((name) => [name, gl.getUniformLocation(program, name)])) };
}

/**
 * Starts the scene on a canvas. Returns null when the browser can't draw it, and calls
 * `onLost` if it stops being able to, so the page can show its flat version instead.
 */
export function createScene(canvas, { still, onLost }) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, depth: true, stencil: false, premultipliedAlpha: true });
  if (!gl) return null;
  let u;
  let fleet = null; // made the first time there are boats to draw
  try {
    u = build(gl);
  } catch (error) {
    console.warn(error.message);
    return null;
  }

  let view = null; // what to draw, set by the page
  let time = 20;
  let last = 0;
  let frame = 0;
  let dirty = true;
  let visible = true;
  let lost = false;
  let sharpness = 1.5; // lowered on slow graphics chips
  let slow = 0;

  function draw() {
    const ratio = Math.min(devicePixelRatio || 1, sharpness);
    const width = Math.max(1, Math.round(view.width * ratio));
    const height = Math.max(1, Math.round(view.height * ratio));
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    gl.viewport(0, 0, width, height);
    gl.useProgram(u.program);
    gl.bindVertexArray(u.shape);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.uniform2f(u.uSize, view.width, view.height);
    gl.uniform1f(u.uRatio, width / view.width);
    gl.uniform1f(u.uSea, view.sea);
    gl.uniform1f(u.uTime, time * 0.32);
    gl.uniform2f(u.uSun, view.sun.x, view.sun.up);
    gl.uniform1f(u.uRadius, view.sun.radius);
    gl.uniform1f(u.uMoon, view.sun.moon ? 1 : 0);
    gl.uniform1f(u.uLow, view.sun.low);
    gl.uniform1f(u.uGlint, view.sun.glint);
    gl.uniform3fv(u.uLight, view.light);
    gl.uniform3fv(u.uMiddle, view.middle);
    gl.uniform3fv(u.uHaze, view.haze);
    gl.uniform3fv(u.uHorizon, view.horizon);
    gl.uniform3fv(u.uDeep, view.deep);
    gl.uniform4f(u.uCloud, view.cloud.x, view.cloud.up, view.cloud.half, view.cloud.opacity);
    gl.uniform1f(u.uWet, view.wet);
    gl.uniform1f(u.uDay, view.day);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (view.boats?.length) {
      fleet ??= createFleet(gl);
      fleet.draw(view, time, still());
    }
    dirty = false;
  }

  function tick(now) {
    frame = 0;
    if (!visible || lost || document.hidden || !view) return;
    const gap = now - last;
    if (dirty || gap >= AMBIENT - 2) {
      if (!still()) time += Math.min(gap, 100) / 1000;
      // Frames that keep arriving late mean the chip is struggling, so draw fewer pixels.
      if (last && gap > 42 && gap < 400) slow += 1; else slow = Math.max(0, slow - 0.25);
      if (slow > 12 && sharpness > 0.6) { sharpness = sharpness > 1 ? 1 : 0.6; slow = 0; }
      last = now;
      draw();
    }
    if (!still()) wake();
  }
  function wake() { if (!frame && !lost) frame = requestAnimationFrame(tick); }

  // When you flip between sections quickly, "gone" and "back" can arrive together. Only the last one is true.
  new IntersectionObserver((news) => { visible = news.at(-1).isIntersecting; last = 0; wake(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { last = 0; wake(); });
  canvas.addEventListener('webglcontextlost', () => { lost = true; onLost(); });

  return {
    set(next) { view = next; dirty = true; wake(); },
    get sharpness() { return sharpness; },
  };
}
