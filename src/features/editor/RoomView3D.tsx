import { useFrame, useThree } from '@react-three/fiber'
import { memo, useEffect, useMemo, useRef } from 'react'
import { BoxGeometry, CanvasTexture, EdgesGeometry, type Group, RepeatWrapping, SRGBColorSpace } from 'three'
import { entryOf } from '../../domain/catalog'
import { partsOf, shade } from '../../domain/parts'
import type { FloorFinish, Item, Room } from '../../domain/types'
import { capture3d } from '../../services/files'
import { useEditor } from '../../state/editorStore'
import Canvas3D from '../../ui/Canvas3D'
import { Orbit } from '../../ui/Orbit'
import { PartMesh } from '../../ui/PartMesh'

/** White texture with darker joints; the floor colour tints it. */
function useFloorTexture(finish: FloorFinish, width: number, depth: number) {
  const texture = useMemo(() => {
    if (finish === 'plain') return null
    const [tw, th] = finish === 'planks' ? [180, 42] : [40, 40]
    const k = 1024 / 180
    const c = document.createElement('canvas')
    c.width = tw * k
    c.height = th * k
    const g = c.getContext('2d')!
    g.scale(k, k)
    g.fillStyle = '#fff'
    g.fillRect(0, 0, tw, th)
    if (finish === 'planks') {
      g.fillStyle = '#ece8e4'
      g.fillRect(60, 0, 120, 21)
      g.fillStyle = '#f6f3ef'
      g.fillRect(0, 21, 150, 21)
    }
    g.fillStyle = '#b5aca4'
    if (finish === 'planks') [[0, 0, 180, 0.7], [0, 21, 180, 0.7], [60, 0, 0.7, 21], [150, 21, 0.7, 21]].forEach(([x, y, w, h]) => g.fillRect(x, y, w, h))
    else { g.fillRect(0, 0, 40, 1); g.fillRect(0, 0, 1, 40) }
    const t = new CanvasTexture(c)
    t.wrapS = t.wrapT = RepeatWrapping
    t.colorSpace = SRGBColorSpace
    t.anisotropy = 8
    t.repeat.set(width / tw, depth / th)
    return t
  }, [finish, width, depth])
  useEffect(() => () => texture?.dispose(), [texture])
  return texture
}

function Shell({ room }: { room: Room }) {
  const { width: w, depth: d, height: h } = room
  const floor = useFloorTexture(room.floorFinish, w, d)
  // Walls only have an inner face, so the ones between you and the room vanish as you orbit.
  const walls: [number, number, number, number, number][] = [
    [0, -d / 2, w, 0, 0], [0, d / 2, w, Math.PI, 0], [-w / 2, 0, d, Math.PI / 2, -0.05], [w / 2, 0, d, -Math.PI / 2, -0.05],
  ]
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial key={room.floorFinish} color={room.floorColor} map={floor} roughness={0.75} />
      </mesh>
      <mesh position-y={-6.2}><boxGeometry args={[w + 16, 12, d + 16]} /><meshStandardMaterial color="#39323c" /></mesh>
      {walls.map(([x, z, len, turn, tone], i) => (
        <group key={i} position={[x, 0, z]} rotation-y={turn}>
          <mesh position-y={h / 2} receiveShadow><planeGeometry args={[len, h]} /><meshStandardMaterial color={shade(room.wallColor, tone)} roughness={0.95} /></mesh>
          <mesh position={[0, 5, 0.6]} receiveShadow><planeGeometry args={[len, 10]} /><meshStandardMaterial color="#f1ece4" roughness={0.8} /></mesh>
        </group>
      ))}
    </>
  )
}

const ItemMesh = memo(function ItemMesh({ item, room, selected }: { item: Item; room: Room; selected: boolean }) {
  const select = useEditor((s) => s.select)
  const { kind, w, d, h, color, build } = item
  const parts = useMemo(() => partsOf({ kind, w, d, h, color, build }), [kind, w, d, h, color, build])
  const outline = useMemo(() => new EdgesGeometry(new BoxGeometry(w + 3, h + 3, d + 3)), [w, d, h])
  useEffect(() => () => outline.dispose(), [outline])
  const group = useRef<Group>(null)
  const onWall = entryOf(kind)?.wall
  const turn = (item.rotation * Math.PI) / 180
  // Things hung on a wall disappear with that wall when you look at it from behind.
  useFrame(({ camera }) => {
    if (!group.current || !onWall) return
    const cx = camera.position.x * 100 - (item.x - room.width / 2)
    const cz = camera.position.z * 100 - (item.y - room.depth / 2)
    group.current.visible = -Math.sin(turn) * cx + Math.cos(turn) * cz > 0
  })
  return (
    <group ref={group} position={[item.x - room.width / 2, item.elevation, item.y - room.depth / 2]} rotation-y={-turn}
      onClick={(e) => { if (!group.current?.visible) return; e.stopPropagation(); if (e.delta < 5) select(item.id) }}>
      {parts.map((p, i) => <PartMesh key={i} part={p} />)}
      {selected && <lineSegments geometry={outline} position-y={h / 2} raycast={() => null}><lineBasicMaterial color="#f0906f" /></lineSegments>}
    </group>
  )
})

function Capture() {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    const take = () => {
      gl.render(scene, camera)
      return new Promise<Blob | null>((ok) => gl.domElement.toBlob(ok, 'image/png'))
    }
    capture3d.current = take
    return () => { if (capture3d.current === take) capture3d.current = null }
  }, [gl, scene, camera])
  return null
}

export default function RoomView3D({ frame }: { frame: number }) {
  const design = useEditor((s) => s.project?.design)
  const selectedId = useEditor((s) => s.selectedId)
  const select = useEditor((s) => s.select)
  if (!design) return null
  const { room, items } = design
  const reach = (Math.max(room.width, room.depth) / 100) * 0.8
  return (
    <Canvas3D label="3D preview of the room" onMiss={() => select(null)}>
      <color attach="background" args={['#141116']} />
      <hemisphereLight args={['#fffaf2', '#8d7f86', 2]} />
      <directionalLight key={reach} position={[reach * 0.9, reach * 2.2, reach * 0.7]} intensity={1.7} castShadow
        shadow-mapSize={[2048, 2048]} shadow-normalBias={0.03} shadow-radius={5}
        shadow-camera-left={-reach} shadow-camera-right={reach} shadow-camera-top={reach} shadow-camera-bottom={-reach} shadow-camera-far={reach * 6} />
      <group scale={0.01}>
        <Shell room={room} />
        {items.map((i) => <ItemMesh key={i.id} item={i} room={room} selected={i.id === selectedId} />)}
      </group>
      <Orbit size={[room.width / 100, room.height / 100, room.depth / 100]} frame={`${room.width}|${room.depth}|${room.height}|${frame}`} />
      <Capture />
    </Canvas3D>
  )
}
