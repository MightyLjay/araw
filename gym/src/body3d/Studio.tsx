import { useThree } from '@react-three/fiber'
import { useLayoutEffect } from 'react'
import { BackSide, BoxGeometry, Color, Mesh, MeshBasicMaterial, PMREMGenerator, Scene, SphereGeometry } from 'three'

/** Light panels, as in a photo studio but in the colors of a bright sky: where each one is, its width and height, color and brightness. */
const PANELS: { at: [number, number, number]; size: [number, number]; color: string; power: number }[] = [
  // A big soft panel up front to one side, and a weaker one to fill the other side.
  { at: [3.2, 3.4, 4], size: [3.4, 3.4], color: '#fff8f0', power: 9 },
  { at: [-4.6, 1.6, 3], size: [2.4, 4], color: '#dfe9ff', power: 1.9 },
  // Tall strips behind the person, which draw a bright line down each side.
  { at: [-4, 2, -3.4], size: [0.9, 5], color: '#ffd9a0', power: 7 },
  { at: [4.2, 2, -3.2], size: [0.9, 5], color: '#cfe4ff', power: 7 },
  { at: [0, 6, 0], size: [3, 3], color: '#ffffff', power: 3 },
]

/**
 * Soft light from all around, with a key light that casts the shadow. The panels are never seen:
 * they are drawn once into a small image that three.js uses for soft light and reflections.
 */
export function Studio() {
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const invalidate = useThree((state) => state.invalidate)

  useLayoutEffect(() => {
    const generator = new PMREMGenerator(gl)
    const studio = createStudio()
    const surroundings = generator.fromScene(studio, 0.02)
    scene.environment = surroundings.texture
    invalidate()
    generator.dispose()
    studio.traverse((object) => {
      if (!(object instanceof Mesh)) return
      object.geometry.dispose()
      object.material.dispose()
    })
    return () => {
      scene.environment = null
      surroundings.dispose()
    }
  }, [gl, scene, invalidate])

  return (
    <>
      <directionalLight
        position={[1.9, 3.4, 3]}
        intensity={1.9}
        color="#fff5ea"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-radius={5}
        shadow-intensity={0.5}
        shadow-bias={-0.0004}
        shadow-normalBias={0.012}
        shadow-camera-left={-1.3}
        shadow-camera-right={1.3}
        shadow-camera-top={1.6}
        shadow-camera-bottom={-1.6}
        shadow-camera-near={1}
        shadow-camera-far={9}
      />
      <directionalLight position={[-2.8, 2.6, -3]} intensity={1.2} color="#ffcf8f" />
      <directionalLight position={[3, 1.8, -3]} intensity={0.8} color="#bccdff" />
    </>
  )
}

function createStudio() {
  const studio = new Scene()
  const room = new Mesh(new SphereGeometry(12), new MeshBasicMaterial({ color: new Color('#3c5578'), side: BackSide }))
  studio.add(room)
  for (const { at, size, color, power } of PANELS) {
    const panel = new Mesh(new BoxGeometry(...size, 0.05), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }))
    panel.position.set(...at)
    panel.lookAt(0, 1, 0)
    studio.add(panel)
  }
  return studio
}
