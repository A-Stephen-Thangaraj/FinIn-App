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
  const [{ exportRows }, { saveRows }] = await Promise.all([import('./snapshot'), import('./exporter')]);
  const rows: Record<string, unknown>[] = await exportRows(name);
  // readable headers; internal surrogate keys / ids are not useful in a business export
  const keys = (rows.length ? Object.keys(rows[0]) : []).filter((k) => !/(^|_)(id|key)$|[a-z]Key$|^Parent_|^Created_By$|^Updated_(By|Date)$/i.test(k) || /^(Invoice|Order|Trade)_Id$/i.test(k));
  const ALIAS: Record<string, string> = { grp: 'Group', aum: 'AUM', ytd: 'YTD return (%)', m1: '1M return (%)', bm1: '1M benchmark return (%)', relative: '1M relative to benchmark (%)', cash_pct: 'Cash (%)', strategy: 'Strategy code', strategy_name: 'Strategy', benchmark: 'Benchmark code', benchmark_name: 'Benchmark', watched: 'On watchlist' };
  const label = (k: string) => ALIAS[k] ?? k.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\bpct\b/i, '%').replace(/^./, (c) => c.toUpperCase());
  const nice = rows.map((r) => Object.fromEntries(keys.map((k) => [label(k), r[k]])));
  saveRows(name, keys.map(label), nice, fmt);
}
