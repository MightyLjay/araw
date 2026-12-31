import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useImperativeHandle, useRef, type ReactNode, type Ref } from 'react'
import { Raycaster, Vector2, type Group } from 'three'
import type { Muscle } from '../types'
import type { MuscleAt } from './BodyModel'

export type TurntableHandle = { turnTo: (side: 'front' | 'back') => void }

type Props = {
  ref?: Ref<TurntableHandle>
  /** Called with null when the tap missed every muscle. */
  onTap: (muscle: Muscle | null) => void
  children: ReactNode
}

const START_ANGLE = -0.35
const RADIANS_PER_PIXEL = 0.012
/** A press that moves less than this many pixels is a tap, not a drag. */
const TAP_DISTANCE = 6
const FULL_TURN = 2 * Math.PI
/** Where to look for a tapped muscle, in pixels: the spot itself, then a small circle around it. */
const TAP_OFFSETS = [
  [0, 0],
  ...Array.from({ length: 8 }, (_, i) => [
    12 * Math.cos((i * Math.PI) / 4),
    12 * Math.sin((i * Math.PI) / 4),
  ]),
] as [number, number][]

/** Turns its children when dragged sideways, with a little spin after letting go. */
export function Turntable({ ref, onTap, children }: Props) {
  const group = useRef<Group>(null)
  const motion = useRef({ angle: START_ANGLE, speed: 0, target: null as number | null, dragging: false })
  const canvas = useThree((state) => state.gl.domElement)
  const camera = useThree((state) => state.camera)
  const invalidate = useThree((state) => state.invalidate)

  useImperativeHandle(
    ref,
    () => ({
      turnTo(side) {
        const m = motion.current
        const angle = side === 'front' ? 0 : Math.PI
        m.speed = 0
        // Take the short way round, however many turns the body has already made.
        m.target = angle + Math.round((m.angle - angle) / FULL_TURN) * FULL_TURN
        invalidate()
      },
    }),
    [invalidate],
  )

  useEffect(() => {
    const m = motion.current
    let startX = 0
    let startY = 0
    let lastX = 0

    const down = (event: PointerEvent) => {
      m.dragging = true
      m.speed = 0
      m.target = null
      startX = lastX = event.clientX
      startY = event.clientY
      canvas.setPointerCapture(event.pointerId)
    }
    const move = (event: PointerEvent) => {
      if (!m.dragging) return
      m.speed = (event.clientX - lastX) * RADIANS_PER_PIXEL
      m.angle += m.speed
      lastX = event.clientX
      invalidate()
    }
    const up = (event: PointerEvent) => {
      m.dragging = false
      const moved = Math.abs(event.clientX - startX) + Math.abs(event.clientY - startY)
      if (moved < TAP_DISTANCE) {
        m.speed = 0
        onTap(muscleAt(event))
      }
      invalidate()
    }
    const cancel = () => {
      m.dragging = false
      invalidate()
    }
    /** The muscle under the pointer, or else one close by, because fingers are not precise. */
    const muscleAt = (event: PointerEvent): Muscle | null => {
      const box = canvas.getBoundingClientRect()
      const ray = new Raycaster()
      for (const [x, y] of TAP_OFFSETS) {
        const point = new Vector2(
          ((event.clientX + x - box.left) / box.width) * 2 - 1,
          1 - ((event.clientY + y - box.top) / box.height) * 2,
        )
        ray.setFromCamera(point, camera)
        const hit = group.current && ray.intersectObject(group.current)[0]
        const muscle = hit && (hit.object.userData.muscleAt as MuscleAt | undefined)?.(hit)
        if (muscle) return muscle
      }
      return null
    }

    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('pointercancel', cancel)
    return () => {
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', cancel)
    }
  }, [canvas, camera, invalidate, onTap])

  // Frames are only drawn on request, so keep asking for one while the body is moving.
  useFrame((_, delta) => {
    const m = motion.current
    // Counted in 60ths of a second, so it feels the same on 60 Hz and 120 Hz screens.
    const steps = Math.min(delta * 60, 3)
    if (!m.dragging) {
      if (Math.abs(m.speed) > 0.0005) {
        m.angle += m.speed * steps
        m.speed *= 0.92 ** steps
        invalidate()
      } else if (m.target !== null) {
        const left = m.target - m.angle
        if (Math.abs(left) < 0.002) {
          m.angle = m.target
          m.target = null
        } else {
          m.angle += left * (1 - 0.86 ** steps)
          invalidate()
        }
      }
    }
    if (group.current) group.current.rotation.y = m.angle
  })

  return (
    <group ref={group} rotation-y={START_ANGLE}>
      {children}
    </group>
  )
}
