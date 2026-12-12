import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

// FinIn AI mark: a graphite "neural" crystal. Wireframe icosahedron with pulsing nodes on its
// vertices around a faceted core; reads as connected intelligence rather than a plain ball.
function Crystal() {
  const g = useRef<THREE.Group>(null); const core = useRef<THREE.Mesh>(null);
  const nodes = useRef<(THREE.Mesh | null)[]>([]);
  const { edges, verts } = useMemo(() => {
    const geo = new THREE.IcosahedronGeometry(1.15, 1);
    const p = geo.attributes.position; const seen = new Map<string, THREE.Vector3>();
    for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i); seen.set(v.toArray().map((n) => n.toFixed(3)).join(), v); }
    return { edges: new THREE.EdgesGeometry(geo), verts: [...seen.values()] };
  }, []);
  useFrame((s, d) => {
    const t = s.clock.getElapsedTime();
    if (g.current) { g.current.rotation.y += d * 0.3; g.current.rotation.x = Math.sin(t * 0.4) * 0.25; g.current.position.y = Math.sin(t * 1.1) * 0.05; }
    if (core.current) { core.current.rotation.y -= d * 0.6; core.current.scale.setScalar(1 + Math.sin(t * 2) * 0.04); }
    nodes.current.forEach((m, i) => m && m.scale.setScalar(0.8 + Math.max(0, Math.sin(t * 2.2 + i * 0.9)) * 0.9));
  });
  return (
    <group ref={g}>
      <lineSegments geometry={edges}><lineBasicMaterial color="#2A2D34" transparent opacity={0.55} /></lineSegments>
      <mesh ref={core}><octahedronGeometry args={[0.55, 0]} /><meshStandardMaterial color="#2A2D34" metalness={0.6} roughness={0.25} flatShading /></mesh>
      {verts.map((v, i) => (
        <mesh key={i} position={v} ref={(el) => { nodes.current[i] = el; }}>
          <sphereGeometry args={[0.045, 12, 12]} />
          <meshStandardMaterial color="#1C1E22" />
        </mesh>))}
    </group>
  );
}

export default function OrbScene() {
  return (
    <Canvas camera={{ position: [0, 0, 4], fov: 45 }} dpr={[1, 1.5]} gl={{ alpha: true }}>
      <ambientLight intensity={0.6} /><directionalLight position={[3, 3, 4]} intensity={2} /><directionalLight position={[-3, -1, -2]} intensity={0.6} color="#D6D3CA" />
      <Crystal />
    </Canvas>
  );
}
