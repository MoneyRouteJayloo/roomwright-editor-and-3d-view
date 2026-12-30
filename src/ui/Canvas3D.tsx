import { Canvas } from '@react-three/fiber'
import { Component, type ReactNode } from 'react'

function webglWorks() {
  try {
    const c = document.createElement('canvas')
    const gl = c.getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  } catch { return false }
}
const supported = webglWorks()

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <No3D /> : this.props.children }
}

const No3D = () => (
  <div className="no-3d"><p>3D needs WebGL, which this browser has turned off or does not support. The rest of the app still works.</p></div>
)

export default function Canvas3D({ label, onMiss, children }: { label: string; onMiss?(): void; children: ReactNode }) {
  if (!supported) return <No3D />
  return (
    <Boundary>
      <div className="canvas-3d" role="img" aria-label={label}>
        <Canvas flat shadows frameloop="demand" dpr={[1, 2]} camera={{ fov: 38 }} onPointerMissed={onMiss}
          gl={{ antialias: true, preserveDrawingBuffer: true }}>
          {children}
        </Canvas>
      </div>
    </Boundary>
  )
}
