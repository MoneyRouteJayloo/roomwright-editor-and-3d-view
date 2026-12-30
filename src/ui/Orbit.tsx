import { useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { PerspectiveCamera } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

/** Mouse and touch camera. It frames a box of the given size, and does so again when `frame` changes. */
export function Orbit({ size, frame, angle = [0.55, 0.62, 0.9] }: { size: [number, number, number]; frame: string; angle?: [number, number, number] }) {
  const { camera, gl, invalidate, size: view } = useThree()
  const controls = useRef<OrbitControls | null>(null)
  const aspect = view.width / Math.max(view.height, 1)

  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement)
    c.maxPolarAngle = Math.PI / 2 - 0.03
    c.addEventListener('change', () => invalidate())
    controls.current = c
    return () => c.dispose()
  }, [camera, gl, invalidate])

  const wide = aspect > 1
  useEffect(() => {
    const c = controls.current
    if (!c || !(camera instanceof PerspectiveCamera)) return
    const [w, h, d] = size
    const half = (camera.fov * Math.PI) / 360
    const fit = (Math.hypot(w, h, d) / 2 / Math.sin(half) / Math.min(1, aspect * 1.05)) * 1.02
    const n = Math.hypot(...angle)
    c.target.set(0, h * 0.36, 0)
    camera.position.set((angle[0] / n) * fit, h * 0.36 + (angle[1] / n) * fit, (angle[2] / n) * fit)
    camera.near = fit / 100
    camera.far = fit * 8
    camera.updateProjectionMatrix()
    c.minDistance = fit * 0.15
    c.maxDistance = fit * 2.5
    c.update()
    invalidate()
    // Reframes when the subject or orientation changes, not on every pixel of a window resize.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame, wide, camera, gl])
  return null
}
