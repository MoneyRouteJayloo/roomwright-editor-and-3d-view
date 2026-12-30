import { useEffect, useMemo } from 'react'
import { BoxGeometry, type BufferGeometry, CylinderGeometry, SphereGeometry } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Part } from '../domain/parts'

function geometryFor(p: Part): BufferGeometry {
  if (p.shape === 'cylinder') return new CylinderGeometry(p.w / 2, p.w / 2, p.h, 28)
  if (p.shape === 'ball') return new SphereGeometry(0.5, 18, 12).scale(p.w, p.h, p.d)
  const r = Math.min(p.round ?? 0, Math.min(p.w, p.h, p.d) / 2 - 0.05)
  return r > 0.3 ? new RoundedBoxGeometry(p.w, p.h, p.d, 3, r) : new BoxGeometry(p.w, p.h, p.d)
}

export function PartMesh({ part }: { part: Part }) {
  const { shape, w, h, d, round } = part
  const geometry = useMemo(() => geometryFor({ shape, w, h, d, round, x: 0, y: 0, z: 0, color: '' }), [shape, w, h, d, round])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry} position={[part.x, part.y + h / 2, part.z]} castShadow={!part.glow} receiveShadow>
      <meshStandardMaterial color={part.color} roughness={0.82} emissive={part.glow ? part.color : '#000000'} emissiveIntensity={part.glow ? 0.45 : 0} />
    </mesh>
  )
}
