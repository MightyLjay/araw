import { useEffect, useMemo } from 'react'
import { CanvasTexture, Vector2 } from 'three'

export const PLATFORM_RADIUS = 0.62
export const PLATFORM_HEIGHT = 0.045

const BEVEL = 0.012
/** The platform's outline from the bottom edge to the middle of the top, spun into a disc. */
const OUTLINE = [
  [PLATFORM_RADIUS, -PLATFORM_HEIGHT],
  [PLATFORM_RADIUS, -BEVEL],
  [PLATFORM_RADIUS - BEVEL, 0],
  [0, 0],
].map(([radius, y]) => new Vector2(radius, y))

/** A low round deck of pale wood with a ring in the color of Araw's sun. Its top is at height 0, under the feet. */
export function Platform() {
  const shade = useMemo(createShade, [])
  useEffect(() => () => shade.dispose(), [shade])

  return (
    <group>
      <mesh receiveShadow>
        <latheGeometry args={[OUTLINE, 96]} />
        <meshStandardMaterial color="#d9b98c" roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.001}>
        <ringGeometry args={[PLATFORM_RADIUS - 0.075, PLATFORM_RADIUS - 0.055, 96]} />
        {/* Always the exact color, whatever the light. */}
        <meshBasicMaterial color="#ffc533" toneMapped={false} />
      </mesh>
      {/* Darkens the spot where the feet touch the platform, which the light's shadow misses. */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.002, 0.04]}>
        <planeGeometry args={[0.78, 0.6]} />
        <meshBasicMaterial map={shade} transparent depthWrite={false} />
      </mesh>
    </group>
  )
}

/** A soft dark spot that fades out toward its edge. */
function createShade() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const context = canvas.getContext('2d')
  if (context) {
    const fade = context.createRadialGradient(64, 64, 0, 64, 64, 64)
    fade.addColorStop(0, 'rgba(60,30,10,0.55)')
    fade.addColorStop(0.5, 'rgba(60,30,10,0.28)')
    fade.addColorStop(1, 'rgba(60,30,10,0)')
    context.fillStyle = fade
    context.fillRect(0, 0, 128, 128)
  }
  return new CanvasTexture(canvas)
}
