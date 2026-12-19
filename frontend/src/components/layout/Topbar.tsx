import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Menu, Sparkles, LogOut, ChevronRight, AlertTriangle, AlertCircle, Info, CheckCircle2 } from 'lucide-react';
import { TopSearch } from './CommandPalette';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth, useUi } from '../../stores/auth';
import { flatNav } from './nav';
import { useQueryClient } from '@tanstack/react-query';
import { ROLES } from '../../stores/roles';
import { api, useApi } from '../../services/api';

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const { user, logout, setRole } = useAuth(); const qc = useQueryClient();
  const { setChat } = useUi();
  const loc = useLocation(); const nav = useNavigate();
  const [bell, setBell] = useState(false); const [menu, setMenu] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null); const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const out = (e: MouseEvent) => { const t = e.target as Node; if (!bellRef.current?.contains(t)) setBell(false); if (!menuRef.current?.contains(t)) setMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setBell(false); setMenu(false); } };
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc); };
  }, []);
  const insights = useApi<any[]>('/dashboard/insights');
  const page = flatNav.find((n) => n.to !== '/' && loc.pathname.replace(/^\/accounts/, '/clients').startsWith(n.to)) ?? flatNav[0];
  const sub = loc.pathname.split('/')[2];
  const alerts = (insights.data ?? []).filter((i) => i.severity !== 'Low').slice(0, 8);
  // Viewed alerts are remembered per browser so the badge only counts unread ones.
  const [seen, setSeen] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('finin-seen-alerts') ?? '[]'); } catch { return []; } });
  const markSeen = (title: string) => { if (seen.includes(title)) return; const n = [...seen, title]; setSeen(n); try { localStorage.setItem('finin-seen-alerts', JSON.stringify(n)); } catch { /* ignore */ } };
  const unread = alerts.filter((a) => !seen.includes(a.title)).length;
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-[#CFCBBF] bg-[#EDEBE4] px-4 text-[#2A2D34] md:px-6">
      <button className="text-[#5F6068] lg:hidden" aria-label="Open navigation" onClick={onMenu}><Menu size={20} /></button>
      <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-[13px] text-[#5F6068] sm:flex">
        <Link to="/" className="hover:text-[#1D1F24]">FinIn</Link><ChevronRight size={13} />
        <Link to={page.to} className={sub ? 'hover:text-[#1D1F24]' : 'font-medium text-[#1D1F24]'}>{page.label}</Link>
        {sub && (<><ChevronRight size={13} /><span className="truncate font-medium text-[#1D1F24]">{decodeURIComponent(sub)}</span></>)}
      </nav>
      <div className="flex-1" />
      <TopSearch />
      <div className="relative" ref={bellRef}>
        <button aria-label="Notifications" aria-expanded={bell} onClick={() => setBell(!bell)} className={`relative rounded-btn p-2 text-[#45484F] hover:bg-[#D3CFC3]/70 hover:text-[#1D1F24] ${bell ? 'bg-[#D3CFC3]/70 text-[#1D1F24]' : ''}`}>
          <Bell size={18} />{unread > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#2A2D34] px-1 text-[10px] font-semibold text-white">{unread}</span>}
        </button>
        <AnimatePresence>{bell && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15 }}
            className="absolute right-0 z-50 mt-2 w-[380px] overflow-hidden rounded-card border border-[#2A2D34]/10 bg-white text-[#2A2D34] shadow-[0_16px_40px_-12px_rgba(42,45,52,.35)]">
            <div className="flex items-center justify-between border-b border-[#2A2D34]/10 px-4 py-3">
              <span className="font-head text-[14px] font-semibold">Alerts</span>
              <span className="rounded-full bg-[#ECEBE6] px-2 py-0.5 text-[11px] text-ti-satin">{unread} unread</span>
            </div>
            {alerts.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-8 text-ti-brushed"><CheckCircle2 size={22} /><span className="text-[13px]">All clear for this snapshot</span></div>
            ) : (
              <ul className="max-h-[400px] divide-y divide-[#2A2D34]/[0.06] overflow-y-auto">
                {alerts.map((a, i) => { const hi = a.severity === 'High'; const Icon = hi ? AlertTriangle : a.severity === 'Medium' ? AlertCircle : Info; return (
                  <li key={i}><Link to={a.link} onClick={() => { markSeen(a.title); setBell(false); }} className={`flex gap-3 px-4 py-3 transition-colors hover:bg-[#F4F3EF] ${seen.includes(a.title) ? 'opacity-55' : ''}`}>
                    <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full ${hi ? 'bg-[#FEE2E2] text-[#DC2626]' : 'bg-[#FEF3C7] text-[#B45309]'}`}><Icon size={14} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-[13px] font-medium leading-snug">{!seen.includes(a.title) && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#1C1E22]" />}{a.title}</span>
                      <span className="mt-0.5 line-clamp-2 block text-[12px] leading-snug text-ti-satin">{a.explanation}</span>
                      <span className={`mt-1 inline-block text-[10.5px] font-semibold uppercase tracking-wide ${hi ? 'text-[#DC2626]' : 'text-[#B45309]'}`}>{a.severity}</span>
                    </span>
                    <ChevronRight size={15} className="mt-1 shrink-0 text-ti-brushed" />
                  </Link></li>); })}
              </ul>)}
          </motion.div>)}</AnimatePresence>
      </div>
      <button onClick={() => setChat(true)} className="btn border border-[#2A2D34]/25 bg-white/60 py-1.5 text-[#2A2D34] hover:bg-white"><Sparkles size={15} /><span className="hidden sm:inline">FinIn AI</span></button>
      <div className="relative" ref={menuRef}>
        <button onClick={() => setMenu(!menu)} aria-label="User menu" className="flex items-center gap-2 rounded-btn p-1 hover:bg-[#D3CFC3]/70">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-[#2A2D34] text-[12px] font-semibold text-white">
            {(user?.name ?? 'Public User').split(' ').filter((s) => /^[A-Za-z]/.test(s)).map((s) => s[0]).join('').slice(0, 3)}</span>
          <span className="hidden text-left leading-tight lg:block"><span className="block text-[12.5px]">{user?.name}</span><span className="block text-[11px] text-[#5F6068]">{user?.role_name}</span></span>
        </button>
        <AnimatePresence>{menu && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute right-0 z-50 mt-2 w-56 rounded-card border border-[#2A2D34]/10 bg-white p-2 text-[#2A2D34] shadow-[0_16px_40px_-12px_rgba(42,45,52,.35)]">
            <div className="px-2 py-1.5 text-[12px] text-ti-brushed">{user?.email}</div>
            <label className="block px-2 py-1.5 text-[12px] text-ti-brushed">View as role
              <select aria-label="View as role" className="input mt-1 w-full py-1.5 text-[13px] text-[#2A2D34]" value={user?.role ?? 'Admin'}
                onChange={(e) => { setRole(e.target.value); qc.clear(); setMenu(false); nav('/'); }}>
                {ROLES.map((r) => <option key={r.code} value={r.code}>{r.name} ({r.code})</option>)}
              </select></label>
            <Link to="/settings" onClick={() => setMenu(false)} className="block rounded-btn px-2 py-2 hover:bg-hover">Settings</Link>
            <button className="flex w-full items-center gap-2 rounded-btn px-2 py-2 text-left hover:bg-hover"
              onClick={async () => { await api('/auth/logout', { method: 'POST' }).catch(() => 0); logout(); nav('/login'); }}><LogOut size={14} />Sign out</button>
          </motion.div>)}</AnimatePresence>
      </div>
    </header>
  );
}
