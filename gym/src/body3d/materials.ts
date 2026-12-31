import {
  AdditiveBlending,
  Color,
  DoubleSide,
  MeshStandardMaterial,
  ShaderChunk,
  type IUniform,
  type Texture,
} from 'three'
import type { Muscle } from '../types'

/** Must match the order in scripts/body-model/muscles.mjs. In the texture, 0 means no muscle. */
export const TEXTURE_MUSCLES: Muscle[] = [
  'chest', 'shoulders', 'back', 'biceps', 'triceps', 'forearms',
  'abs', 'glutes', 'quads', 'hamstrings', 'calves',
]
/** Slot 0 is bare skin; muscle n of the list above is slot n + 1. */
const SLOTS = TEXTURE_MUSCLES.length + 1

/** Must match the part names in scripts/body-model/build.mjs, except strandEnds: strands again. */
export const PARTS = ['body', 'clothes', 'solid', 'strands', 'strandEnds', 'clear'] as const
export type Part = (typeof PARTS)[number]

export type MuscleControls = {
  /** Per muscle: its color, how strongly it shows (0 to 1), its glow, and how deep its lines are. */
  color: IUniform<Color[]>
  strength: IUniform<Float32Array>
  glow: IUniform<Float32Array>
  definition: IUniform<Float32Array>
}

export type PersonMaterials = {
  parts: Record<Part, MeshStandardMaterial>
  controls: MuscleControls
  /** Changes the body, skin or hair that is drawn, without rebuilding the shaders. */
  show: (images: Images) => void
}

export type Images = {
  /** Which muscle is where, from the model file. */
  muscleMap: Texture
  /** A photo-based skin. */
  skin: Texture
  /** Hair, eyes, eyebrows, eyelashes and shoes on one image. */
  details: Texture
}

const MUSCLE_PARS = /* glsl */ `
uniform sampler2D muscleMap;
uniform sampler2D skinMap;
uniform vec3 color[${SLOTS}];
uniform float strength[${SLOTS}];
uniform float glow[${SLOTS}];
uniform float definition[${SLOTS}];
varying vec2 vMuscleUv;

// Set once per pixel by readMuscleMap.
int muscle;
float muscleWeight;
float clothed;

void readMuscleMap() {
  // Red is a number, not a color, so it must not be blended by the graphics card.
  ivec2 size = textureSize(muscleMap, 0);
  vec2 texel = vMuscleUv * vec2(size) - 0.5;
  ivec2 corner = ivec2(floor(texel));
  vec2 part = fract(texel);
  vec4 fabric;
  for (int i = 0; i < 4; i++) {
    ivec2 at = clamp(corner + ivec2(i & 1, i >> 1), ivec2(0), size - 1);
    int packedValue = int(texelFetch(muscleMap, at, 0).r * 255.0 + 0.5);
    fabric[i] = float(packedValue >> 4) / 15.0;
    if (i == (part.x > 0.5 ? 1 : 0) + (part.y > 0.5 ? 2 : 0)) muscle = packedValue & 15;
  }
  clothed = mix(mix(fabric.x, fabric.y, part.x), mix(fabric.z, fabric.w, part.x), part.y);
  muscleWeight = smoothstep(0.02, 1.0, texture2D(muscleMap, vMuscleUv).g);
}

// How raised the surface is, from a slightly blurred copy of the map so that lines look like flesh.
float raisedAt(vec2 at) {
  return texture2D(muscleMap, at, 1.5).b;
}

// Tilts the surface by the muscle map's height, so grooves and edges catch the light.
vec3 addMuscleRelief(vec3 surfaceNormal, vec3 viewPosition, float depth) {
  vec2 reach = 3.0 / vec2(textureSize(muscleMap, 0));
  vec2 slope = vec2(
    raisedAt(vMuscleUv + vec2(reach.x, 0.0)) - raisedAt(vMuscleUv - vec2(reach.x, 0.0)),
    raisedAt(vMuscleUv + vec2(0.0, reach.y)) - raisedAt(vMuscleUv - vec2(0.0, reach.y))
  ) / (2.0 * reach);
  vec3 acrossX = dFdx(viewPosition);
  vec3 acrossY = dFdy(viewPosition);
  float riseX = dot(slope, dFdx(vMuscleUv)) * depth;
  float riseY = dot(slope, dFdy(vMuscleUv)) * depth;
  vec3 sideX = cross(acrossY, surfaceNormal);
  vec3 sideY = cross(surfaceNormal, acrossX);
  float area = dot(acrossX, sideX);
  return normalize(abs(area) * surfaceNormal - sign(area) * (riseX * sideX + riseY * sideY));
}
`

const SKIN_COLOR = /* glsl */ `
readMuscleMap();
// Covered skin is not drawn, so it can never show through the clothes.
if (clothed > 0.5) discard;
float shown = muscleWeight * strength[muscle];
vec3 skin = texture2D(skinMap, vMuscleUv).rgb;
// How much lighter or darker this spot is than the skin around it, so freckles, veins and
// creases stay visible through the heat colors.
float detail = luminance(skin) / max(0.02, luminance(texture2D(skinMap, vMuscleUv, 5.5).rgb));
vec3 heat = color[muscle] * 0.84 * clamp(detail, 0.6, 1.35);
diffuseColor.rgb = mix(skin, heat, shown * 0.74);
`

/** Colors are linear here, so these greys look lighter on screen than their numbers suggest. */
const CLOTHES_COLOR = /* glsl */ `
readMuscleMap();
float shown = muscleWeight * strength[muscle];
vec3 trim = vTrim * 8.0;
vec3 fabric = vec3(0.032, 0.035, 0.042);
// A lighter elastic band: around the waist of the shorts, and under the chest on the top.
float band = 1.0 - smoothstep(0.36, 0.375, trim.x);
fabric = mix(fabric, vec3(0.055, 0.058, 0.066), band);
// A stitched line above the hem of the shorts. The third number is 0 there and 1 on the top.
fabric *= 1.0 - 0.55 * smoothstep(0.02, 0.0, abs(trim.y - 0.16)) * step(trim.z, 0.5);
// Trained muscles glow through the clothes like embers: dark fabric stays dark, only warmer.
diffuseColor.rgb = fabric + pow(color[muscle], vec3(2.4)) * 0.07 * shown * (1.0 - band);
`

/** Light soaks into skin and comes back out redder, which softens the edge of a shadow. */
const SKIN_LIGHTS = ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
  /* glsl */ `
  const vec3 softness = vec3(0.42, 0.16, 0.1);
  vec3 soaked = saturate((dot(geometryNormal, directLight.direction) + softness) / (1.0 + softness));
  reflectedLight.directDiffuse += soaked * directLight.color * diffuseBRDF * (1.0 - F);
  `,
)

/** Less light reaches creases and covered spots. It was measured when the model was built. */
const lessLightInCreases = (shadowColor: string) => /* glsl */ `
#include <aomap_fragment>
reflectedLight.indirectDiffuse *= pow(vec3(mix(0.16, 1.0, vLight)), ${shadowColor});
reflectedLight.indirectSpecular *= vLight;
float direct = mix(0.6, 1.0, smoothstep(0.0, 0.5, vLight));
reflectedLight.directDiffuse *= direct;
reflectedLight.directSpecular *= direct;
`
const NEUTRAL_SHADOW = 'vec3(1.0)'
/** Shadows on skin are warm, because light bounces between skin. */
const SKIN_SHADOW = 'vec3(0.6, 0.85, 0.95)'

type Change = { uniforms?: Record<string, IUniform>; vertexPars?: string; vertex?: string; fragment?: [string, string][] }

/** Adds to one of three.js's own materials by swapping pieces of its shader code. */
function extend(material: MeshStandardMaterial, { uniforms, vertexPars = '', vertex = '', fragment = [] }: Change) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float _light;\nvarying float vLight;\n${vertexPars}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLight = _light;\n${vertex}`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLight;')
    for (const [from, to] of fragment) shader.fragmentShader = shader.fragmentShader.replace(from, to)
  }
  // Materials with different code must not share a compiled program.
  material.customProgramCacheKey = () => vertex + fragment.join()
  return material
}

/** The materials for every part of the person. Call `show` with the images before drawing. */
export function createPersonMaterials(): PersonMaterials {
  const perMuscle = () => ({ value: new Float32Array(SLOTS) })
  const controls: MuscleControls = {
    color: { value: Array.from({ length: SLOTS }, () => new Color('#cdb9a6')) },
    strength: perMuscle(),
    glow: perMuscle(),
    definition: perMuscle(),
  }
  const muscleMap: IUniform<Texture | null> = { value: null }
  const skinMap: IUniform<Texture | null> = { value: null }
  const uniforms = { ...controls, muscleMap, skinMap }
  const muscles = { uniforms, vertexPars: 'varying vec2 vMuscleUv;', vertex: 'vMuscleUv = uv;' }
  const muscleGlow: [string, string] = [
    '#include <emissivemap_fragment>',
    'totalEmissiveRadiance += color[muscle] * shown * glow[muscle];',
  ]
  const strands = { roughness: 0.58, side: DoubleSide }
  const creases: [string, string] = ['#include <aomap_fragment>', lessLightInCreases(NEUTRAL_SHADOW)]

  const parts = {
    body: extend(new MeshStandardMaterial({ roughness: 0.52 }), {
      ...muscles,
      fragment: [
        ['#include <common>', `#include <common>\n${MUSCLE_PARS}`],
        ['#include <map_fragment>', SKIN_COLOR],
        ['#include <lights_physical_pars_fragment>', SKIN_LIGHTS],
        [
          '#include <normal_fragment_maps>',
          'normal = addMuscleRelief(normal, -vViewPosition, definition[muscle]);',
        ],
        muscleGlow,
        ['#include <aomap_fragment>', lessLightInCreases(SKIN_SHADOW)],
      ],
    }),
    clothes: extend(new MeshStandardMaterial({ roughness: 0.86 }), {
      uniforms,
      vertexPars: 'attribute vec3 _trim;\nvarying vec3 vTrim;\nvarying vec2 vMuscleUv;',
      vertex: 'vMuscleUv = uv;\nvTrim = _trim;',
      fragment: [
        ['#include <common>', `#include <common>\nvarying vec3 vTrim;\n${MUSCLE_PARS}`],
        ['#include <map_fragment>', CLOTHES_COLOR],
        // Only a tapped muscle lights up the fabric over it.
        ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += color[muscle] * shown * 0.4 * max(0.0, glow[muscle] - 0.1);'],
        creases,
      ],
    }),
    solid: extend(new MeshStandardMaterial({ roughness: 0.6 }), { fragment: [creases] }),
    // Strands of hair are painted on see-through strips. The dense middle is drawn as solid, and
    // the thin ends are blended on top of it.
    strands: extend(new MeshStandardMaterial({ ...strands, alphaTest: 0.65 }), { fragment: [creases] }),
    strandEnds: extend(new MeshStandardMaterial({ ...strands, transparent: true, depthWrite: false }), {
      fragment: [creases],
    }),
    // The wet front of the eye is clear, so it only adds its reflections.
    clear: extend(
      new MeshStandardMaterial({ color: '#000', roughness: 0.08, blending: AdditiveBlending, depthWrite: false, transparent: true }),
      { fragment: [creases] },
    ),
  }

  const show = (images: Images) => {
    muscleMap.value = images.muscleMap
    skinMap.value = images.skin
    for (const material of [parts.solid, parts.strands, parts.strandEnds]) {
      // Only the first image changes the shader. Later ones are swapped in place.
      if (!material.map) material.needsUpdate = true
      material.map = images.details
    }
  }
  return { parts, controls, show }
}
