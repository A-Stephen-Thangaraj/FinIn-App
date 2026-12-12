import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

// Decorative candlestick chart (seeded random walk, not real market data).
const UP = '#3A3E47';
const DOWN = '#F97362';
const N = 22;

function candles() {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let price = 0;
  return Array.from({ length: N }, (_, i) => {
    const open = price;
    const close = open + (rnd() - 0.42) * 0.55;
    const high = Math.max(open, close) + rnd() * 0.25;
    const low = Math.min(open, close) - rnd() * 0.25;
    price = close;
    return { x: (i - (N - 1) / 2) * 0.32, open, close, high, low };
  });
}

function Chart() {
  const group = useRef<THREE.Group>(null);
  const data = useMemo(candles, []);
  const shift = useMemo(() => -(Math.min(...data.map((d) => d.low)) + Math.max(...data.map((d) => d.high))) / 2, [data]);
  const line = useMemo(() => {
    const pts = data.map((d) => new THREE.Vector3(d.x, d.close + shift, 0.35));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.018, 8, false);
  }, [data, shift]);

  useFrame((s) => {
    const t = s.clock.getElapsedTime();
    if (group.current) group.current.rotation.y = -0.45 + Math.sin(t * 0.25) * 0.2;
  });

  return (
    <group ref={group} rotation={[0.12, -0.45, 0]} scale={0.62} position={[0, 0.9, 0]}>
      {data.map((d, i) => {
        const c = d.close >= d.open ? UP : DOWN;
        const body = Math.max(Math.abs(d.close - d.open), 0.04);
        return (
          <group key={i} position={[d.x, 0, 0]}>
            <mesh position={[0, (d.open + d.close) / 2 + shift, 0]}>
              <boxGeometry args={[0.2, body, 0.2]} />
              <meshStandardMaterial color={c} metalness={0.35} roughness={0.35} />
            </mesh>
            <mesh position={[0, (d.high + d.low) / 2 + shift, 0]}>
              <cylinderGeometry args={[0.018, 0.018, d.high - d.low, 8]} />
              <meshStandardMaterial color={c} />
            </mesh>
          </group>
        );
      })}
      <mesh geometry={line}>
        <meshStandardMaterial color="#2A2D34" emissive="#2A2D34" emissiveIntensity={0.2} />
      </mesh>
      {/* volume bars on the floor */}
      {data.map((d, i) => (
        <mesh key={`v${i}`} position={[d.x, -1.75 + Math.abs(d.close - d.open) * 0.6, -0.4]}>
          <boxGeometry args={[0.2, 0.05 + Math.abs(d.close - d.open) * 1.2, 0.08]} />
          <meshStandardMaterial color={d.close >= d.open ? UP : DOWN} transparent opacity={0.35} />
        </mesh>
      ))}
      <gridHelper args={[8, 16, '#B9B6AC', '#D6D3CA']} position={[0, -1.8, 0]} />
    </group>
  );
}

export default function LoginScene() {
  return (
    <Canvas camera={{ position: [0, 0.6, 8.5], fov: 40 }} dpr={[1, 1.5]}>
      <color attach="background" args={['#ECEBE6']} />
      <ambientLight intensity={0.7} />
      <directionalLight position={[4, 6, 6]} intensity={2} />
      <directionalLight position={[-5, 2, -4]} intensity={0.6} color="#D6D3CA" />
      <Chart />
    </Canvas>
  );
}
