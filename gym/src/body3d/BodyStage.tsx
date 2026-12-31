import { Canvas, useThree } from '@react-three/fiber'
import { Suspense, useCallback, useEffect, useLayoutEffect, useState, type Ref } from 'react'
import { MathUtils, NeutralToneMapping, type PerspectiveCamera } from 'three'
import type { Muscle } from '../types'
import { BodyModel, type BodyModelProps } from './BodyModel'
import { Platform, PLATFORM_HEIGHT, PLATFORM_RADIUS } from './Platform'
import { Studio } from './Studio'
import { Turntable, type TurntableHandle } from './Turntable'

export type BodyStageHandle = TurntableHandle

type Props = BodyModelProps & {
  ref?: Ref<BodyStageHandle>
  onTapMuscle: (muscle: Muscle | null) => void
}

const FIELD_OF_VIEW = 24
/** Space the person keeps clear of, in pixels: the page's links at the top, the buttons and color scale at the bottom. */
const clearPx = (width: number) => ({ top: width < 760 ? 152 : 84, bottom: 100 })

/** The scene around the person: camera, lights, deck and turning. The sky behind it is the page's own. */
export default function BodyStage({ ref, onTapMuscle, ...body }: Props) {
  const [isLoading, setIsLoading] = useState(false)
  const [isReady, setIsReady] = useState(false)
  const showReady = useCallback(() => setIsReady(true), [])

  return (
    <>
      <Canvas
        // Draw only when something changes, to save battery.
        frameloop="demand"
        // Softens very bright spots but leaves other colors alone, so the heatmap matches its legend.
        gl={{ toneMapping: NeutralToneMapping }}
        shadows="percentage"
        dpr={[1, 2]}
        camera={{ fov: FIELD_OF_VIEW, near: 0.1, far: 40 }}
        aria-label="3D body. Drag sideways to turn it, tap a muscle to see its sets."
        role="img"
      >
        <FitCamera heightCm={body.heightCm} />
        <Studio />
        <Platform />
        <Turntable ref={ref} onTap={onTapMuscle}>
          {/* Keeps the stage in view while a body is loading. */}
          <Suspense fallback={<Loading onChange={setIsLoading} />}>
            <BodyModel {...body} onReady={showReady} />
          </Suspense>
        </Turntable>
      </Canvas>
      {(isLoading || !isReady) && <p className="stage-message">Loading 3D body…</p>}
    </>
  )
}

/** Draws nothing. Reports when a body starts and stops loading, so the page can say so. */
function Loading({ onChange }: { onChange: (isLoading: boolean) => void }) {
  useEffect(() => {
    onChange(true)
    return () => onChange(false)
  }, [onChange])
  return null
}

/** Frames the whole person between the stats and the buttons, whatever the stage's shape. */
function FitCamera({ heightCm }: { heightCm: number }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera
  const { width, height } = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)

  useLayoutEffect(() => {
    // Short people look short: only someone above this height moves the camera back.
    const top = Math.max(1.8, heightCm / 100 + 0.04)
    const bottom = -PLATFORM_HEIGHT - 0.06
    const clear = clearPx(width)
    const metresPerPx = Math.max((top - bottom) / Math.max(120, height - clear.top - clear.bottom), (2 * PLATFORM_RADIUS + 0.08) / width)
    const middle = (top + bottom) / 2

    camera.position.set(0, middle + 0.12, (metresPerPx * height) / 2 / Math.tan(MathUtils.degToRad(FIELD_OF_VIEW / 2)))
    camera.lookAt(0, middle, 0)
    camera.aspect = width / height
    // Slide the picture without tilting the view, so the head and the feet are both clear.
    camera.setViewOffset(width, height, 0, (clear.bottom - clear.top) / 2, width, height)
    invalidate()
  }, [camera, width, height, heightCm, invalidate])

  return null
}
