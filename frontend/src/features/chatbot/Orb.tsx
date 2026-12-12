import { Suspense, lazy } from 'react';
import { useReducedMotion } from 'framer-motion';

const OrbScene = lazy(() => import('../../components/three/OrbScene'));

/** Decorative only. Falls back to a CSS orb without WebGL or with reduced motion. */
export function Orb({ size = 140 }: { size?: number }) {
  const reduce = useReducedMotion();
  const webgl = typeof window !== 'undefined' && !!document.createElement('canvas').getContext('webgl2');
  const css = <div aria-hidden style={{ width: size, height: size }} className="rotate-45 rounded-[22%] bg-[radial-gradient(circle_at_35%_30%,#8A8F99_0%,#3A3E47_45%,#2A2D34_75%)] shadow-[0_8px_24px_-8px_rgba(42,45,52,.5)]" />;
  if (reduce || !webgl) return css;
  return <div aria-hidden style={{ width: size, height: size }}><Suspense fallback={css}><OrbScene /></Suspense></div>;
}
