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
  const { exportRows } = await import('./snapshot');
  const rows: Record<string, unknown>[] = await exportRows(name);
  const cols = rows.length ? Object.keys(rows[0]) : [];
  const cell = (v: unknown) => (v == null ? '' : String(v));
  let blob: Blob, file: string;
  if (fmt === 'csv') {
    const esc = (v: unknown) => `"${cell(v).replace(/"/g, '""')}"`;
    blob = new Blob([[cols.map(esc).join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n')], { type: 'text/csv' }); file = `${name}.csv`;
  } else {
    // Excel opens an HTML table saved as .xls
    const h = (v: unknown) => cell(v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    blob = new Blob([`<table><tr>${cols.map((c) => `<th>${h(c)}</th>`).join('')}</tr>${rows.map((r) => `<tr>${cols.map((c) => `<td>${h(r[c])}</td>`).join('')}</tr>`).join('')}</table>`], { type: 'application/vnd.ms-excel' }); file = `${name}.xls`;
  }
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: file }).click();
  URL.revokeObjectURL(url);
}
