// The surface of the sea and the camera looking at it, shared by the water and the boats on it.
//
// surface() is adapted from GradientWaves by React Bits (https://reactbits.dev),
// Copyright (c) 2026 David Haz, MIT + Commons Clause. See licenses/react-bits-LICENSE.md.

export const EYE = 24; // how high the camera is above the water
export const LENS = 0.0017; // how far one pixel turns the view

export const CAMERA = `const float EYE = ${EYE.toFixed(1)};
const float LENS = ${LENS};`;

export const WAVES = `const float AMPLITUDE = 0.62;

// Height of the water and its slope. x runs away from the viewer, y across.
vec3 surface(vec2 xy) {
  vec2 freq = vec2(0.40, 0.25);
  vec4 tc = vec4(uTime / 0.130, uTime / 0.810, uTime / 0.200, uTime / 0.710);
  float a = xy.x + tc.x;
  float swellPhase = (xy.y + a) / 20.0 + tc.y;
  float bend = 9.0 * cos(swellPhase) / 20.0;
  float mx = a + 9.0 * sin(swellPhase);
  float crossPhase = xy.x / 23.0 + tc.w;
  float my = xy.y - tc.z + 8.0 * cos(crossPhase);
  float twist = -8.0 * sin(crossPhase) / 23.0;
  float cx = cos(mx * freq.x);
  float cy = cos(my * freq.y);
  float amp = AMPLITUDE * (1.0 + 0.5 * uWet);
  float h = (sin(mx * freq.x) + sin(my * freq.y)) * amp;
  float dx = amp * (freq.x * cx * (1.0 + bend) + freq.y * cy * twist);
  float dy = amp * (freq.x * cx * bend + freq.y * cy);
  return vec3(h, dx, dy);
}
`;
