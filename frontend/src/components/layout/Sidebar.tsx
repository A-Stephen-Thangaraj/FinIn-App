import { NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { NAV } from './nav';
import { useAuth, useUi } from '../../stores/auth';
import { layout } from '../../styles/tokens';

export function Logo({ small, dark }: { small?: boolean; dark?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="8" fill={dark ? '#ECEBE6' : '#2A2D34'} /><path d="M11 23V9h11M11 16h8" stroke={dark ? '#2A2D34' : '#F4F3EF'} strokeWidth="2.4" strokeLinecap="round" /></svg>
      {!small && <div className="leading-tight"><div className="font-head text-[14.5px] font-semibold tracking-tight">FinIn</div><div className={`text-[10.5px] tracking-wide ${dark ? 'text-[#A6ABB2]' : 'text-ti-brushed'}`}>Intelligence</div></div>}
    </div>
  );
}

export function Sidebar({ mobile, onNavigate }: { mobile?: boolean; onNavigate?: () => void }) {
  const mods = useAuth((s) => s.user?.modules ?? []);
  const { collapsed: c0, toggleSidebar } = useUi();
  const collapsed = !mobile && c0;
  return (
    <motion.aside animate={{ width: collapsed ? layout.sidebarCollapsed : layout.sidebar }} transition={{ duration: 0.22, ease: 'easeOut' }}
      className="flex h-full shrink-0 flex-col border-r border-[#CFCBBF] bg-[#E4E1D8] text-[#2A2D34]" aria-label="Primary">
      <div className="flex h-16 items-center justify-between px-4"><Logo small={collapsed} />
        {!mobile && !collapsed && <button aria-label="Collapse sidebar" onClick={toggleSidebar} className="text-[#5F6068] hover:text-[#2A2D34]"><PanelLeftClose size={17} /></button>}
      </div>
      {collapsed && <button aria-label="Expand sidebar" onClick={toggleSidebar} className="mx-auto mb-2 text-[#5F6068] hover:text-[#2A2D34]"><PanelLeftOpen size={17} /></button>}
      <nav className="flex-1 overflow-y-auto px-3 pb-4">
        {NAV.map((g) => {
          const items = g.items.filter((i) => mods.includes(i.m));
          if (!items.length) return null;
          return (
            <div key={g.group} className="mt-4">
              {!collapsed && <div className="mb-1.5 px-2 text-[11px] font-medium text-[#6E737E]">{g.group}</div>}
              {items.map((i) => (
                <NavLink key={i.to} to={i.to} end={i.to === '/'} onClick={onNavigate} title={collapsed ? i.label : undefined}
                  className={({ isActive }) => `relative mb-0.5 flex items-center gap-3 rounded-btn px-2.5 py-2 text-[13px] transition-colors duration-150 ${isActive ? 'bg-[#D3CFC3] font-medium text-[#1D1F24]' : 'text-[#45484F] hover:bg-[#D3CFC3]/60 hover:text-[#1D1F24]'}`}>
                  {({ isActive }) => (<>
                    {isActive && <motion.span layoutId="nav-ind" className="absolute -left-3 top-1.5 bottom-1.5 w-0.5 rounded bg-[#2A2D34]" />}
                    <i.icon size={17} className={isActive ? 'text-[#1D1F24]' : 'text-[#6E737E]'} />
                    {!collapsed && <span className="flex-1 truncate">{i.label}</span>}                  </>)}
                </NavLink>
              ))}
            </div>
          );
        })}
      </nav>
    </motion.aside>
  );
}
