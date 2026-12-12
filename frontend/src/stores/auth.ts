import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type User = { id: number; email: string; name: string; role: string; role_name: string; modules: string[]; trader_code?: string };

type AuthState = {
  access?: string; refresh?: string; user?: User;
  setSession: (a: string, r: string, u: User) => void; setAccess: (a: string) => void; logout: () => void;
};

export const useAuth = create<AuthState>()(persist((set) => ({
  setSession: (access, refresh, user) => set({ access, refresh, user }),
  setAccess: (access) => set({ access }),
  logout: () => set({ access: undefined, refresh: undefined, user: undefined }),
}), { name: 'finin-auth' }));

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
