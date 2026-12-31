import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  type Group,
  type Intersection,
  type Object3D,
  type MeshStandardMaterial,
  type SkinnedMesh,
  type Texture,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { BodyType, Muscle, SkinTone } from '../types'
import { bodyLook, type BodyLook, type BodyNumbers } from './look'
import { createPersonMaterials, PARTS, TEXTURE_MUSCLES, type MuscleControls, type Part } from './materials'
import { MODEL_URLS } from './modelUrls'

export type BodyModelProps = BodyNumbers & { bodyType: BodyType; skinTone: SkinTone }
type Props = BodyModelProps & {
  /** Runs once the person can be drawn, a moment after everything has downloaded. */
  onReady: () => void
}

/**
 * The person, standing at the origin and facing +z. New numbers ease the body into its new shape.
 *
 * The models come from scripts/body-model. Each has a skeleton for later poses, one morph target
 * (a stored alternative shape) for lean, heavy and every muscle, and separate parts for the body,
 * clothes, hair, eyes and shoes.
 */
export function BodyModel({ bodyType, skinTone, onReady, ...numbers }: Props) {
  const urls = MODEL_URLS[bodyType]
  const gltf = useLoader(GLTFLoader, urls.body)
  // While another skin tone downloads, the person keeps the one they have.
  const skinUrl = useDeferredValue(urls.skins[skinTone])
  const [skin, details] = useLoader(TextureLoader, [skinUrl, urls.details], undefined) as [Texture, Texture]
  const { gl, camera, scene: world, invalidate } = useThree()
  const group = useRef<Group>(null)
  const isMoving = useRef(false)

  const { scene, meshes, muscleMap, tapTarget } = useMemo(() => prepare(gltf.scene), [gltf])
  // One set for every body and skin, because building the shaders takes a moment.
  const [materials] = useState(createPersonMaterials)
  useEffect(() => () => Object.values(materials.parts).forEach((material) => material.dispose()), [materials])
  useLayoutEffect(() => {
    materials.show({ muscleMap, skin: asColor(skin), details: asColor(details) })
    for (const part of PARTS) meshes[part].material = materials.parts[part]
    invalidate()
  }, [materials, meshes, muscleMap, skin, details, invalidate])

  // The shaders are built in the background. Drawing before that would hold up the whole page.
  const [isReady, setIsReady] = useState(false)
  useLayoutEffect(() => {
    if (isReady) return
    let isGone = false
    const done = () => {
      if (isGone) return
      setIsReady(true)
      onReady()
    }
    gl.compileAsync(scene, camera, world).then(done, done)
    return () => {
      isGone = true
    }
  }, [isReady, gl, scene, camera, world, onReady])

  const { heightCm, fat, growth, weeklySets, heatmap, highlight } = numbers
  const look = useMemo(
    () => bodyLook({ heightCm, fat, growth, weeklySets, heatmap, highlight }),
    [heightCm, fat, growth, weeklySets, heatmap, highlight],
  )
  useEffect(() => invalidate(), [look, invalidate])

  useFrame((_, delta) => {
    if (!group.current) return
    // Counted in 60ths of a second, so it takes the same time on fast and slow screens. The first
    // frame after a pause counts as one, because its delta includes the whole pause.
    const steps = isMoving.current ? Math.min(delta * 60, 15) : 1
    const share = prefersReducedMotion() ? 1 : 1 - 0.9 ** steps
    isMoving.current = easeToward(look, share, group.current, meshes, materials.controls)
    if (isMoving.current) {
      tapTarget.userData.isStale = true
      invalidate()
    }
  })

  return (
    <group ref={group} visible={isReady}>
      <primitive object={scene} />
      <primitive object={tapTarget} />
    </group>
  )
}

const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

type PartMesh = SkinnedMesh<BufferGeometry, MeshStandardMaterial>
type PartMeshes = Record<Part, PartMesh>

/** Finds the parts of a loaded model, and makes a copy of the body that can be checked for taps. */
function prepare(scene: Object3D) {
  if (!scene.getObjectByName('strandEnds')) {
    const strands = scene.getObjectByName('strands') as PartMesh
    const ends = strands.clone()
    ends.name = 'strandEnds'
    strands.parent!.add(ends)
  }
  const meshes = Object.fromEntries(
    PARTS.map((part) => {
      const mesh = scene.getObjectByName(part) as PartMesh
      // Its stored size ignores the morph targets, so never skip drawing it.
      mesh.frustumCulled = false
      // Taps go through clothes and hair to the copy of the body made below.
      mesh.raycast = () => {}
      mesh.castShadow = mesh.receiveShadow = part !== 'clear' && part !== 'strandEnds'
      return [part, mesh]
    }),
  ) as PartMeshes
  // Loaded models are kept and reused, so remember the map before the material is replaced.
  const muscleMap: Texture = (scene.userData.muscleMap ??= meshes.body.material.aoMap)
  return { scene, meshes, muscleMap, tapTarget: createTapTarget(meshes.body) }
}

/** Sets up a loaded image as colors for a glTF model, whose images are stored top row first. */
function asColor(texture: Texture) {
  if (texture.colorSpace === SRGBColorSpace) return texture
  texture.colorSpace = SRGBColorSpace
  texture.flipY = false
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

/** Moves everything part of the way to its goal. Returns false once it has arrived. */
function easeToward(look: BodyLook, share: number, group: Group, meshes: PartMeshes, controls: MuscleControls) {
  let isMoving = false
  const ease = (value: number, goal: number) => {
    if (Math.abs(goal - value) < 0.001) return goal
    isMoving = true
    return value + (goal - value) * share
  }

  group.scale.setScalar(ease(group.scale.x, look.scale))
  // The body has every shape. The other parts only have the ones that move them, and follow along.
  const easeShape = (name: string, goal: number) => {
    const { body } = meshes
    const now = ease(body.morphTargetInfluences![body.morphTargetDictionary![name]!]!, goal)
    for (const { morphTargetDictionary, morphTargetInfluences } of Object.values(meshes)) {
      const i = morphTargetDictionary?.[name]
      if (i !== undefined) morphTargetInfluences![i] = now
    }
  }
  easeShape('lean', look.lean)
  easeShape('heavy', look.heavy)

  const { color, strength, glow, definition } = controls
  TEXTURE_MUSCLES.forEach((muscle, i) => {
    const slot = i + 1
    const goal = look.muscles[muscle]
    easeShape(muscle, goal.size)
    // A muscle fading out keeps its color; one fading in starts with the right one.
    if (goal.strength > 0) {
      const isHidden = strength.value[slot]! < 0.01
      color.value[slot]!.lerp(GOAL_COLOR.set(goal.color), isHidden ? 1 : share)
    }
    strength.value[slot] = ease(strength.value[slot]!, goal.strength)
    glow.value[slot] = ease(glow.value[slot]!, goal.glow)
    definition.value[slot] = ease(definition.value[slot]! * 100, goal.definition * 100) / 100
  })
  return isMoving
}
const GOAL_COLOR = new Color()

/** Finds the muscle at a spot where a ray hit the body. Turntable looks for this in `userData`. */
export type MuscleAt = (hit: Intersection) => Muscle | null

/**
 * An invisible copy of the body as it looks right now. Testing taps against the real one would
 * bend all 22,000 triangles for every tap; this bends them once per shape.
 */
function createTapTarget(body: SkinnedMesh): Mesh {
  const geometry = new BufferGeometry()
  const points = new Float32BufferAttribute(new Float32Array(body.geometry.attributes.position!.count * 3), 3)
  geometry.setAttribute('position', points)
  geometry.setIndex(body.geometry.index)

  const target = new Mesh(geometry)
  target.visible = false
  const raycast = target.raycast.bind(target)
  target.raycast = (raycaster, hits) => {
    if (target.userData.isStale) {
      const point = new Vector3()
      for (let i = 0; i < points.count; i++) {
        body.getVertexPosition(i, point)
        points.setXYZ(i, point.x, point.y, point.z)
      }
      geometry.computeBoundingSphere()
      geometry.boundingBox = null
      target.userData.isStale = false
    }
    raycast(raycaster, hits)
  }

  const muscleIds = body.geometry.attributes._muscle!
  const muscleAt: MuscleAt = ({ face }) => {
    const ids = face ? [face.a, face.b, face.c].map((vertex) => muscleIds.getX(vertex)) : []
    const id = ids.find((value) => value > 0)
    return id ? TEXTURE_MUSCLES[id - 1]! : null
  }
  target.userData = { isStale: true, muscleAt }
  return target
}
