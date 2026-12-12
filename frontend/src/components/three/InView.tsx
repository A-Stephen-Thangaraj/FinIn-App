import { ReactNode, Suspense, useEffect, useRef, useState } from 'react';

export const hasWebGL = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };

/** Mounts 3D content only while on screen (pauses rendering off-screen) and falls back without WebGL. */
export function InView({ children, height, fallback }: { children: ReactNode; height: number; fallback: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null); const [show, setShow] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setShow(e.isIntersecting), { rootMargin: '100px' });
    if (ref.current) io.observe(ref.current); return () => io.disconnect();
  }, []);
  return <div ref={ref} style={{ height }}>{!hasWebGL() ? fallback : show ? <Suspense fallback={<div className="skeleton h-full" />}>{children}</Suspense> : null}</div>;
}
