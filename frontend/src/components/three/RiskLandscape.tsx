import { useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Html, OrbitControls, Text } from '@react-three/drei';

type Pt = { equity_pct: number; rate_bp: number; pnl_pct: number | null };

/** Bar-surface of scenario P&L: x = equity shock, z = rate shock, height = P&L %. */
export default function RiskLandscape({ grid, current }: { grid: Pt[]; current?: { equity: number; rate: number } }) {
  const [hover, setHover] = useState<Pt | null>(null);
  const eqs = useMemo(() => [...new Set(grid.map((g) => g.equity_pct))], [grid]);
  const rts = useMemo(() => [...new Set(grid.map((g) => g.rate_bp))], [grid]);
  const max = Math.max(...grid.map((g) => Math.abs(g.pnl_pct ?? 0)), 1);
  return (
    <Canvas camera={{ position: [5, 4.5, 6], fov: 40 }} dpr={[1, 1.5]}>
      <color attach="background" args={['#0A0A0A']} />
      <ambientLight intensity={0.45} /><directionalLight position={[4, 6, 3]} intensity={1.8} color="#F5F5F5" /><directionalLight position={[-4, 2, -3]} intensity={0.8} color="#C4C7CC" />
      {grid.map((g) => {
        const x = (eqs.indexOf(g.equity_pct) - (eqs.length - 1) / 2) * 0.8, z = (rts.indexOf(g.rate_bp) - (rts.length - 1) / 2) * 0.8;
        const h = ((g.pnl_pct ?? 0) / max) * 2; const sel = current && Math.abs(current.equity - g.equity_pct) < 5 && Math.abs(current.rate - g.rate_bp) < 50;
        return (
          <mesh key={`${g.equity_pct}-${g.rate_bp}`} position={[x, h / 2, z]} onPointerOver={(e) => { e.stopPropagation(); setHover(g); }} onPointerOut={() => setHover(null)}>
            <boxGeometry args={[0.62, Math.max(Math.abs(h), 0.02), 0.62]} />
            <meshStandardMaterial color={sel || hover === g ? '#D9DCE1' : h < 0 ? '#60656C' : '#A6ABB2'} metalness={0.85} roughness={0.3} />
            {hover === g && <Html distanceFactor={7} style={{ pointerEvents: 'none' }}><div className="whitespace-nowrap rounded-btn border border-ti-gun bg-ti-dark px-2 py-1 text-[11px] text-ti-plat">Equity {g.equity_pct}% · Rates {g.rate_bp}bp → {g.pnl_pct?.toFixed(2)}%</div></Html>}
          </mesh>);
      })}
      <gridHelper args={[6, 12, '#36393D', '#292C30']} />
      <Text position={[0, -0.05, 2.6]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.22} color="#A6ABB2">Equity shock % →</Text>
      <Text position={[-2.8, -0.05, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} fontSize={0.22} color="#A6ABB2">Rate shock bp →</Text>
      <OrbitControls enablePan={false} minDistance={4} maxDistance={14} />
    </Canvas>
  );
}
