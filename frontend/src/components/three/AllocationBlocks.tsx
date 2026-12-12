import { useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';

/** Blocks sized by actual market value (volume proportional to value). */
export default function AllocationBlocks({ data }: { data: { name: string; value: number; weight: number | null }[] }) {
  const [sel, setSel] = useState<string | null>(null);
  const max = Math.max(...data.map((d) => d.value), 1);
  let x = -((data.length - 1) * 1.1) / 2;
  return (
    <Canvas camera={{ position: [0, 3, 7], fov: 40 }} dpr={[1, 1.5]}>
      <color attach="background" args={['#0A0A0A']} />
      <ambientLight intensity={0.45} /><directionalLight position={[3, 5, 4]} intensity={1.8} color="#F5F5F5" /><directionalLight position={[-3, 2, -2]} intensity={0.8} color="#C4C7CC" />
      {data.map((d) => {
        const s = Math.cbrt(d.value / max) * 1; const pos: [number, number, number] = [x, s / 2, 0]; x += 1.1;
        return (
          <mesh key={d.name} position={pos} onClick={() => setSel(d.name === sel ? null : d.name)} onPointerOver={() => setSel(d.name)}>
            <boxGeometry args={[s, s, s]} /><meshStandardMaterial color={sel === d.name ? '#D9DCE1' : '#A6ABB2'} metalness={0.9} roughness={0.3} />
            <Html position={[0, s / 2 + 0.25, 0]} center distanceFactor={8} style={{ pointerEvents: 'none' }}>
              <div className={`whitespace-nowrap text-center text-[11px] ${sel === d.name ? 'text-gold' : 'text-ti-satin'}`}>{d.name}<br />{d.weight?.toFixed(1)}%</div></Html>
          </mesh>);
      })}
      <OrbitControls enablePan={false} minDistance={4} maxDistance={12} />
    </Canvas>
  );
}
