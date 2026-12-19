import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ROLES } from './roles';

export type User = { id: number; email: string; name: string; role: string; role_name: string; modules: string[]; trader_code?: string };

type AuthState = {
  access?: string; refresh?: string; user?: User;
  setRole: (code: string) => void;
  setSession: (a: string, r: string, u: User) => void; setAccess: (a: string) => void; logout: () => void;
};

const ALL_MODULES = [
  'dashboard', 'insights', 'portfolios', 'performance', 'benchmarks', 'securities',
  'scenarios', 'glossary', 'finin-ai', 'reports', 'settings',
  'risk', 'cash', 'esg', 'trading', 'clients', 'advisors',
  'billing', 'catalog', 'quality', 'access', 'audit', 'export',
];

export const PUBLIC_USER: User = {
  id: 0,
  email: 'public@finin.example',
  name: 'Public Workspace User',
  role: 'Admin',
  role_name: 'Fabric Workspace Admin',
  modules: ALL_MODULES,
};

export const useAuth = create<AuthState>()(persist((set) => ({
  access: 'rayfin-public',
  user: PUBLIC_USER,
  setRole: (code) => {
    const r = ROLES.find((x) => x.code === code); if (!r) return;
    set({ user: { id: 0, email: `${code.toLowerCase()}@finin.example`, name: `${r.name} (demo)`, role: r.code, role_name: r.name, modules: r.modules } });
  },
  setSession: (access, refresh, user) => set({ access, refresh, user }),
  setAccess: (access) => set({ access }),
  logout: () => set({ access: 'rayfin-public', refresh: undefined, user: PUBLIC_USER }),
}), {
  name: 'finin-auth',
  version: 2,
  migrate: () => ({ access: 'rayfin-public', user: PUBLIC_USER }),
}));

type UiState = {
  collapsed: boolean; chatOpen: boolean; paletteOpen: boolean; recent: { path: string; label: string }[];
  toggleSidebar: () => void; setChat: (v: boolean) => void; setPalette: (v: boolean) => void; visit: (path: string, label: string) => void;
};

export const useUi = create<UiState>()(persist((set) => ({
  collapsed: false, chatOpen: false, paletteOpen: false, recent: [],
  toggleSidebar: () => set((s) => ({ collapsed: !s.collapsed })),
  setChat: (chatOpen) => set({ chatOpen }),
  setPalette: (paletteOpen) => set({ paletteOpen }),
  visit: (path, label) => set((s) => ({ recent: [{ path, label }, ...s.recent.filter((r) => r.path !== path)].slice(0, 6) })),
}), { name: 'finin-ui', partialize: (s) => ({ collapsed: s.collapsed, recent: s.recent }) }));
