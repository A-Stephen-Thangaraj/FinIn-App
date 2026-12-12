import { useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

const LATLON: Record<string, [number, number]> = { US: [39, -98], CA: [56, -106], GB: [54, -2], DE: [51, 10], FR: [46, 2], NL: [52, 5], JP: [36, 138],
  CH: [47, 8], CN: [35, 104], IN: [21, 78], BR: [-10, -52], KR: [36, 128], MX: [23, -102], AU: [-25, 134], SG: [1.3, 103.8] };
const toV = (lat: number, lon: number, r: number) => {
  const phi = (90 - lat) * (Math.PI / 180), th = (lon + 180) * (Math.PI / 180);
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th));
};

export type Exposure = { name: string; code?: string | null; value: number; weight: number | null };

function Graticule() {
  const geo = useMemo(() => {
    const pts: number[] = [];
    for (let lat = -60; lat <= 60; lat += 30) for (let lon = -180; lon < 180; lon += 4) { const a = toV(lat, lon, 1.002), b = toV(lat, lon + 4, 1.002); pts.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    for (let lon = -180; lon < 180; lon += 30) for (let lat = -90; lat < 90; lat += 4) { const a = toV(lat, lon, 1.002), b = toV(lat + 4, lon, 1.002); pts.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    return new Float32Array(pts);
  }, []);
  return <lineSegments><bufferGeometry><bufferAttribute attach="attributes-position" args={[geo, 3]} /></bufferGeometry><lineBasicMaterial color="#60656C" transparent opacity={0.35} /></lineSegments>;
}

export default function Globe({ data, onSelect }: { data: Exposure[]; onSelect?: (e: Exposure) => void }) {
  const [hover, setHover] = useState<string | null>(null); const [sel, setSel] = useState<string | null>(null);
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <Canvas camera={{ position: [0, 0.6, 2.9], fov: 45 }} dpr={[1, 1.5]}>
      <color attach="background" args={['#0A0A0A']} />
      <ambientLight intensity={0.4} /><directionalLight position={[3, 2, 3]} intensity={1.6} color="#F5F5F5" /><pointLight position={[-3, 0, -3]} intensity={6} color="#C4C7CC" />
      <mesh><sphereGeometry args={[1, 64, 64]} /><meshStandardMaterial color="#1C1E20" metalness={0.6} roughness={0.55} /></mesh>
      <mesh scale={1.04}><sphereGeometry args={[1, 48, 48]} /><meshBasicMaterial color="#141414" transparent opacity={0.18} side={THREE.BackSide} /></mesh>
      <Graticule />
      {data.filter((d) => d.code && LATLON[d.code]).map((d) => {
        const h = 0.05 + (d.value / max) * 0.45; const [lat, lon] = LATLON[d.code!];
        const p = toV(lat, lon, 1 + h / 2); const active = hover === d.name || sel === d.name;
        return (
          <mesh key={d.name} position={p} onUpdate={(m) => m.lookAt(0, 0, 0)} onPointerOver={(e) => { e.stopPropagation(); setHover(d.name); }} onPointerOut={() => setHover(null)}
            onClick={(e) => { e.stopPropagation(); setSel(d.name); onSelect?.(d); }}>
            <boxGeometry args={[0.035, 0.035, h]} /><meshStandardMaterial color={active ? '#F5F5F5' : '#D9DCE1'} emissive="#60656C" emissiveIntensity={active ? 0.6 : 0.2} metalness={0.7} roughness={0.3} />
            {hover === d.name && <Html distanceFactor={4} style={{ pointerEvents: 'none' }}><div className="whitespace-nowrap rounded-btn border border-ti-gun bg-ti-dark px-2 py-1 text-[11px] text-ti-plat">{d.name} · {d.weight?.toFixed(1)}%</div></Html>}
          </mesh>);
      })}
      <OrbitControls enablePan={false} minDistance={1.8} maxDistance={2.96} autoRotate autoRotateSpeed={0.35} />
    </Canvas>
  );
}
