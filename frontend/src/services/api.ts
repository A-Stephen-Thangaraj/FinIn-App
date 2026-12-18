import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../stores/auth';
import { hasRayfin, rayfinApi } from './rayfin';

export class ApiError extends Error { constructor(public status: number, msg: string) { super(msg); } }

async function refresh(): Promise<boolean> {
  const { refresh: rt, setAccess, logout } = useAuth.getState();
  if (!rt) return false;
  const r = await fetch('/api/v1/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: rt }) });
  if (!r.ok) { logout(); return false; }
  setAccess((await r.json()).access_token);
  return true;
}

export async function api<T = any>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  if (hasRayfin) return rayfinApi<T>(path, init);
  const token = useAuth.getState().access;
  const r = await fetch(`/api/v1${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
  });
  if (r.status === 401 && retry && (await refresh())) return api(path, init, false);
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw new ApiError(r.status, body.detail ? String(body.detail) : r.statusText);
  }
  return r.json();
}

export const post = <T = any>(path: string, body: unknown) => api<T>(path, { method: 'POST', body: JSON.stringify(body) });

export function useApi<T = any>(path: string | null) {
  return useQuery<T>({ queryKey: [path], queryFn: () => api<T>(path!), enabled: !!path, staleTime: 5 * 60_000 });
}

export async function download(name: string, fmt: 'csv' | 'xlsx') {
  const r = await fetch(`/api/v1/exports/${name}?fmt=${fmt}`, { headers: { Authorization: `Bearer ${useAuth.getState().access}` } });
  if (!r.ok) throw new ApiError(r.status, 'Export not permitted');
  const url = URL.createObjectURL(await r.blob());
  Object.assign(document.createElement('a'), { href: url, download: `${name}.${fmt}` }).click();
  URL.revokeObjectURL(url);
}
