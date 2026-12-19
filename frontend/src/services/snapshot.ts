import { useAuth } from '../stores/auth';
import { dataSetFor } from '../stores/roles';

/**
 * Serves the original FinIn API responses from static JSON exported from the warehouse workbook
 * (see scripts/export_snapshot.py). One manifest per data scope (firm-wide, trader, PM, advisor, client service);
 * identical responses are shared by content hash so the bundle stays small.
 */
type Entry = string | { status: number; message?: string };
const manifests = new Map<string, Promise<Record<string, Entry>>>();
const blobs = new Map<string, Promise<any>>();

const fail = (status: number, message: string) => Object.assign(new Error(message), { status });

function manifest(set: string) {
  if (!manifests.has(set)) {
    manifests.set(set, fetch(`/snapshot/${set}.json`).then((r) => {
      if (!r.ok) throw fail(r.status, `Data snapshot "${set}" is missing from this deployment.`);
      return r.json();
    }).catch((e) => { manifests.delete(set); throw e; }));
  }
  return manifests.get(set)!;
}
function blob(hash: string) {
  if (!blobs.has(hash)) blobs.set(hash, fetch(`/snapshot/blobs/${hash}.json`).then((r) => { if (!r.ok) throw fail(r.status, 'Snapshot data missing'); return r.json(); }));
  return blobs.get(hash)!;
}
const roleCode = () => useAuth.getState().user?.role ?? 'Admin';
const currentSet = () => dataSetFor(roleCode());

async function read(path: string, params: Record<string, string> = {}) {
  const m = await manifest(currentSet());
  const q = Object.entries(params).filter(([, v]) => v).sort(([a], [b]) => a.localeCompare(b));
  const key = path + (q.length ? '?' + q.map(([k, v]) => `${k}=${encodeURIComponent(v).replace(/%20/g, '+')}`).join('&') : '');
  const e = m[key];
  if (e === undefined) throw /\/\d+(\/|$)/.test(path) ? fail(403, 'This record is outside your portfolio scope.') : fail(404, 'No data for this view in the snapshot.');
  if (typeof e !== 'string') throw fail(e.status, e.message || 'Request failed');
  return blob(e);
}

const watchKey = 'finin-watchlist';
const readWatch = (): number[] => { try { return JSON.parse(localStorage.getItem(watchKey) || '[]'); } catch { return []; } };
const savedKey = () => `finin-scenarios-${roleCode()}`;

const has = (v: unknown, s: string) => String(v ?? '').toLowerCase().includes(s.toLowerCase());

// ---- scenario engine (port of backend finance.scenario / _scenario_metrics) ----
const pctChange = (n: number, o: number) => (!o ? null : ((n - o) / Math.abs(o)) * 100);
const isEq = (r: any) => r.ProductType === 'Equity' || r.ProductType === 'Fund' || String(r.AssetClassGroup ?? '').startsWith('Equity') || String(r.AssetClassGroup ?? '').startsWith('Funds');
function groupMv(rows: any[], key: string) {
  const out: Record<string, number> = {};
  for (const r of rows) out[r[key] || 'Unclassified'] = (out[r[key] || 'Unclassified'] ?? 0) + (r.MarketValue || 0);
  const tot = Object.values(out).reduce((a, b) => a + b, 0);
  return Object.entries(out).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value, weight: tot ? (value / tot) * 100 : null }));
}
function scenario(inp: any, b: any) {
  const { rows, risk } = inp;
  const shocks = b.sector_shocks ?? {};
  const total = rows.reduce((s: number, r: any) => s + (r.MarketValue || 0), 0);
  const scale: Record<string, number> = {};
  if (b.allocation) {
    const cur = Object.fromEntries(groupMv(rows, 'AssetClassGroup').map((g) => [g.name, g.value]));
    for (const k of Object.keys(b.allocation)) if (cur[k]) scale[k] = ((b.allocation[k] / 100) * total) / cur[k];
  }
  const dy = (b.rate_bp ?? 0) / 10000, ds = (b.spread_bp ?? 0) / 10000;
  const out = rows.map((r: any) => {
    const v = (r.MarketValue || 0) * (scale[r.AssetClassGroup] ?? 1);
    const rk = risk[String(r.SecurityKey)] ?? {};
    let d = 0;
    if (isEq(r)) d += (v * (rk.Beta || 1) * (b.equity_pct ?? 0)) / 100;
    if (rk.ModifiedDur) d += v * (-rk.ModifiedDur * dy + 0.5 * (rk.Convexity || 0) * dy * dy);
    if (rk.SpreadDur) d += v * (-rk.SpreadDur * ds);
    if (r.Currency && r.Currency !== 'USD') d += (v * -(b.fx_pct ?? 0)) / 100;
    d += (v * (shocks[r.SectorGICS || ''] ?? 0)) / 100;
    return { SecurityKey: r.SecurityKey, LongName: r.LongName, Ticker: r.Ticker, AssetClassGroup: r.AssetClassGroup, SectorGICS: r.SectorGICS,
      baseline: r.MarketValue || 0, adjusted: v, scenario: v + d, pnl: v + d - (r.MarketValue || 0) };
  });
  const base = out.reduce((s: number, o: any) => s + o.baseline, 0);
  const now = out.reduce((s: number, o: any) => s + o.scenario, 0);
  const byAc: Record<string, any> = {};
  for (const o of out) { const k = o.AssetClassGroup || 'Unclassified'; const a = (byAc[k] ??= { name: k, baseline: 0, scenario: 0 }); a.baseline += o.baseline; a.scenario += o.scenario; }
  return { as_of: inp.as_of, portfolio_code: inp.code, baseline_value: base, scenario_value: now, pnl: now - base, pnl_pct: pctChange(now, base),
    by_security: out.sort((a: any, c: any) => a.pnl - c.pnl), by_asset_class: Object.values(byAc),
    assumptions: ['Prices as of the latest FactPosition snapshot', 'Equity/fund sensitivity uses RptSecurityAnalytics beta (1.0 if missing)',
      'Rate impact uses modified duration and convexity', 'Spread impact uses spread duration', 'FX shock applies to non-USD denominated securities',
      'Hypothetical only: no warehouse writes, no trades'] } as any;
}
function metrics(inp: any, b: any, res: any) {
  const { rows, risk } = inp;
  const base = res.baseline_value, afterMkt = res.scenario_value;
  let dv01 = 0, cs01 = 0, eqDelta = 0, fx = 0;
  for (const r of rows) {
    const v = r.MarketValue || 0, rk = risk[String(r.SecurityKey)] ?? {};
    dv01 += (v * (rk.ModifiedDur || 0)) / 10000; cs01 += (v * (rk.SpreadDur || 0)) / 10000;
    if (isEq(r)) eqDelta += (v * (rk.Beta || 1)) / 100;
    if (r.Currency && r.Currency !== 'USD') fx += v;
  }
  const feeBps = inp.fee_bps as number | null;
  const redemption = (afterMkt * (b.redemption_pct ?? 0)) / 100;
  const aumAfter = afterMkt - redemption;
  const liquid = rows.filter((r: any) => /^(Cash|Money)/.test(r.AssetClassGroup ?? '')).reduce((s: number, r: any) => s + (r.MarketValue || 0), 0);
  const rev = (aum: number) => (feeBps != null ? (aum * feeBps) / 10000 : null);
  return { aum_before: base, aum_after: aumAfter, market_pnl: afterMkt - base, redemptions: -redemption, fee_bps: feeBps,
    revenue_before: rev(base), revenue_after: rev(aumAfter), revenue_change: feeBps != null ? rev(aumAfter)! - rev(base)! : null,
    cash: inp.cash, liquid_assets: inp.cash + liquid, liquidity_coverage: redemption ? (inp.cash + liquid) / redemption : null,
    dv01, cs01, equity_delta: eqDelta, fx_exposure: fx, fx_exposure_pct: base ? (fx / base) * 100 : null,
    notes: ['Fee rate = fees charged over the last 12 months ÷ average billed market value',
      'Revenue figures are annual run-rates at the new AUM, before any change in fee schedule',
      'Redemptions are taken after the market move; liquidity coverage = available cash and cash-like holdings ÷ redemptions',
      'DV01 / CS01 = dollar change for a 1bp move in rates / credit spreads; equity delta = dollar change for a 1% market move'] };
}

async function scenarioInputs(pid: number) {
  const all = await read('__scenario_inputs');
  const inp = all[String(pid)];
  if (!inp) throw fail(403, 'This portfolio is outside your scope.');
  return inp;
}

/** Returns undefined when the route is not a snapshot route, so the caller can fall back. */
export async function snapshotApi(route: string, qs: URLSearchParams, init: RequestInit): Promise<any | undefined> {
  const method = (init.method ?? 'GET').toUpperCase();
  const body = () => { try { return JSON.parse(String(init.body ?? '{}')); } catch { return {}; } };

  if (method === 'POST') {
    const w = route.match(/^\/portfolios\/(\d+)\/watch$/);
    if (w) {
      const id = Number(w[1]); const cur = readWatch();
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      localStorage.setItem(watchKey, JSON.stringify(next));
      return { watched: next.includes(id) };
    }
    if (route === '/portfolios/compare') {
      const cmp = await read('__compare');
      return (body().ids as number[]).slice(0, 6).map((id) => cmp[String(id)]).filter(Boolean);
    }
    if (route === '/scenarios/calculate') {
      const b = body();
      if (b.allocation && Math.abs(Object.values<number>(b.allocation).reduce((a, c) => a + c, 0) - 100) > 0.5) throw fail(422, 'Allocation weights must sum to 100%');
      const inp = await scenarioInputs(b.portfolio_id);
      const res = scenario(inp, b);
      res.landscape = [];
      for (let e = -30; e <= 30; e += 10) for (let r = -200; r <= 200; r += 100) res.landscape.push({ equity_pct: e, rate_bp: r, pnl_pct: scenario(inp, { ...b, equity_pct: e, rate_bp: r }).pnl_pct });
      res.metrics = metrics(inp, b, res);
      return res;
    }
    if (route === '/scenarios') {
      const b = body(); const inp = await scenarioInputs(b.portfolio_id); const res = scenario(inp, b);
      const list = JSON.parse(localStorage.getItem(savedKey()) || '[]');
      const id = (list[0]?.id ?? 0) + 1;
      list.unshift({ id, name: b.name || `${inp.code} scenario`, portfolio_code: inp.code, params_json: JSON.stringify(b),
        result_json: JSON.stringify({ baseline_value: res.baseline_value, scenario_value: res.scenario_value, pnl: res.pnl, pnl_pct: res.pnl_pct, as_of: res.as_of }), created_at: new Date().toISOString() });
      localStorage.setItem(savedKey(), JSON.stringify(list));
      return { id };
    }
    return undefined;
  }

  if (route === '/scenarios') return JSON.parse(localStorage.getItem(savedKey()) || '[]');

  if (route === '/search') {
    const term = qs.get('term') ?? '';
    const [pl, sec] = await Promise.all([read('/portfolios').catch(() => ({ items: [] })), read('/securities').catch(() => [])]);
    return {
      portfolios: pl.items.filter((p: any) => has(p.name, term) || has(p.code, term)).slice(0, 8).map((p: any) => ({ id: p.id, code: p.code, name: p.name })),
      securities: (sec as any[]).filter((s) => has(s.name, term) || has(s.ticker, term)).slice(0, 8).map((s) => ({ id: s.id, code: s.ticker, name: s.name })),
    };
  }

  if (route === '/portfolios') {
    const d = await read('/portfolios');
    const watched = new Set(readWatch());
    const strategy = qs.get('strategy'), group = qs.get('group'), status = qs.get('status'), search = qs.get('search');
    return { ...d, items: d.items.filter((p: any) => (!strategy || p.strategy === strategy) && (!group || p.grp === group) && (!status || p.status === status)
      && (!search || has(p.name, search) || has(p.code, search))).map((p: any) => ({ ...p, watched: watched.has(p.id) })) };
  }
  if (route === '/securities') {
    const d: any[] = await read('/securities'); const s = qs.get('search'), ac = qs.get('asset_class');
    return d.filter((x) => (!ac || x.asset_class === ac) && (!s || has(x.name, s) || has(x.ticker, s)));
  }
  if (route === '/clients') {
    const d = await read('/clients'); const s = qs.get('search');
    return s ? { ...d, items: d.items.filter((c: any) => has(c.name, s)) } : d;
  }
  if (route === '/orders') {
    const d = await read('/orders'); const st = qs.get('status'); const lim = Number(qs.get('limit') || 500);
    return { ...d, items: d.items.filter((o: any) => !st || o.Order_Status === st).slice(0, lim) };
  }
  if (route === '/trades') { const d = await read('/trades'); return { ...d, items: d.items.slice(0, Number(qs.get('limit') || 500)) }; }

  if (route.startsWith('/dashboard/')) {
    const keep = route === '/dashboard/allocation' ? ['as_of'] : route === '/dashboard/overview' ? ['as_of', 'strategy', 'group'] : ['strategy', 'group'];
    const p: Record<string, string> = {};
    for (const k of keep) { const v = qs.get(k); if (v) p[k] = v; }
    // as_of is exported only without strategy/group filters; fall back to the unfiltered view
    try { return await read(route, p); } catch (e: any) {
      if (e.status === 404 && p.as_of) return read(route, { as_of: p.as_of });
      throw e;
    }
  }

  const known = /^\/(portfolios\/\d+(\/(holdings|allocation|performance|risk|transactions))?|performance|risk|cash|esg|advisors|billing|clients\/\d+|accounts\/\d+|orders\/\d+|securities\/\d+|governance\/[a-z]+|admin\/audit-logs)$/;
  if (known.test(route)) return read(route);
  return undefined;
}

/** Rows behind each export button, built from the same snapshot data. */
export async function exportRows(name: string): Promise<any[]> {
  if (name === 'portfolios') return (await snapshotApi('/portfolios', new URLSearchParams(), {})).items;
  if (name === 'billing') return (await read('/billing')).invoices;
  if (name === 'orders') return (await read('/orders')).items;
  if (name === 'cash') return (await read('/cash')).portfolios;
  throw fail(403, 'Export not permitted');
}
