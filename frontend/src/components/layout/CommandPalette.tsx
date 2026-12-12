import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Briefcase, BarChart3, CornerDownLeft } from 'lucide-react';
import { useAuth, useUi } from '../../stores/auth';
import { flatNav } from './nav';
import { api } from '../../services/api';

export function TopSearch() {
  const recent = useUi((s) => s.recent);
  const mods = useAuth((s) => s.user?.modules ?? []);
  const [term, setTerm] = useState(''); const [res, setRes] = useState<any>(); const [sel, setSel] = useState(0); const [open, setOpen] = useState(false);
  const nav = useNavigate(); const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const out = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', out); return () => document.removeEventListener('mousedown', out);
  }, []);
  useEffect(() => { if (term.length < 2) return setRes(undefined); const t = setTimeout(() => api(`/search?term=${encodeURIComponent(term)}`).then(setRes).catch(() => 0), 180); return () => clearTimeout(t); }, [term]);
  const items = [
    ...flatNav.filter((n) => mods.includes(n.m) && n.label.toLowerCase().includes(term.toLowerCase())).map((n) => ({ label: n.label, to: n.to, icon: n.icon, kind: 'Page' })),
    ...(res?.portfolios ?? []).map((p: any) => ({ label: `${p.code} · ${p.name}`, to: `/portfolios/${p.id}`, icon: Briefcase, kind: 'Portfolio' })),
    ...(res?.securities ?? []).map((s: any) => ({ label: `${s.code} · ${s.name}`, to: `/securities/${s.id}`, icon: BarChart3, kind: 'Security' })),
    ...(!term ? recent.map((r) => ({ label: r.label, to: r.path, icon: CornerDownLeft, kind: 'Recent' })) : []),
  ].slice(0, 8);
  const go = (to: string) => { setOpen(false); setTerm(''); nav(to); };
  return (
    <div ref={box} className="relative hidden w-72 xl:block">
      <div className="flex items-center gap-2 rounded-btn border border-[#CFCBBF] bg-white/70 px-3 py-1.5 text-[#2A2D34] focus-within:border-[#2A2D34]/50 focus-within:bg-white"><Search size={14} className="shrink-0 text-[#6E737E]" />
        <input className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-[#6E737E]" placeholder="Search portfolios, securities…" aria-label="Search" value={term}
          onFocus={() => setOpen(true)} onChange={(e) => { setTerm(e.target.value); setSel(0); setOpen(true); }}
          onKeyDown={(e) => { if (e.key === 'ArrowDown') setSel(Math.min(sel + 1, items.length - 1)); if (e.key === 'ArrowUp') setSel(Math.max(sel - 1, 0)); if (e.key === 'Enter' && items[sel]) go(items[sel].to); if (e.key === 'Escape') setOpen(false); }} />
      </div>
      {open && items.length > 0 && (
        <ul className="card absolute left-0 right-0 top-full z-50 mt-1 text-[#2A2D34] max-h-80 overflow-y-auto p-1.5">
          {items.map((it, i) => (
            <li key={it.kind + it.to + i}><button onMouseEnter={() => setSel(i)} onClick={() => go(it.to)} className={`flex w-full items-center gap-2.5 rounded-btn px-2.5 py-1.5 text-left text-[13px] ${i === sel ? 'bg-hover' : ''}`}>
              <it.icon size={14} className="shrink-0" /><span className="flex-1 truncate">{it.label}</span><span className="text-[11px] text-ti-brushed">{it.kind}</span></button></li>))}
        </ul>)}
    </div>
  );
}
