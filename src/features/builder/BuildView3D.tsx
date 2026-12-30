import { useMemo } from 'react'
import type { BuildConfig } from '../../domain/builds'
import { partsOf } from '../../domain/parts'
import Canvas3D from '../../ui/Canvas3D'
import { Orbit } from '../../ui/Orbit'
import { PartMesh } from '../../ui/PartMesh'

export default function BuildView3D({ build }: { build: BuildConfig }) {
  const { w, d, h, color } = build
  const parts = useMemo(() => partsOf({ kind: 'custom', w, d, h, color, build }), [w, d, h, color, build])
  const reach = Math.max(w, d, h) / 100
  return (
    <Canvas3D label={`3D preview of ${build.name}`}>
      <color attach="background" args={['#141116']} />
      <hemisphereLight args={['#fffaf2', '#8d7f86', 1.9]} />
      <directionalLight key={reach} position={[-reach, reach * 2, reach * 1.6]} intensity={1.8} castShadow shadow-mapSize={[2048, 2048]} shadow-normalBias={0.01}
        shadow-camera-left={-reach} shadow-camera-right={reach} shadow-camera-top={reach} shadow-camera-bottom={-reach} shadow-camera-far={reach * 6} />
      <group scale={0.01}>
        {parts.map((p, i) => <PartMesh key={i} part={p} />)}
        <mesh rotation-x={-Math.PI / 2} position-y={-0.2} receiveShadow><circleGeometry args={[Math.hypot(w, d) * 0.72, 72]} /><meshStandardMaterial color="#3a333d" roughness={1} /></mesh>
      </group>
      <Orbit size={[w / 100, h / 100, d / 100]} frame={`${build.type}|${w}|${d}|${h}`} angle={[-0.5, 0.34, 1]} />
    </Canvas3D>
  )
}
