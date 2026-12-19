import { snapshotApi } from './snapshot';

const baseUrl = import.meta.env.VITE_RAYFIN_API_URL as string | undefined;
const publishableKey = import.meta.env.VITE_RAYFIN_PUBLISHABLE_KEY as string | undefined;

export const hasRayfin = Boolean(baseUrl && publishableKey);

const WAREHOUSE_QUERY = `{
  ims__DimPortfolios(first: 500) { items { portfolioKey portfolioCode longName portfolioType strategyName benchmarkName isActive } }
  ims__FactAUMs(first: 500) { items { portfolioCode effectiveDate totalAum securityAum cashAum flowsIn flowsOut fees } }
  ims__FactAUM_Performances(first: 500) { items { portfolioKey netMtd netQtd netYtd net1Month net12Month } }
  ims__FactPositions(first: 500) { items { portfolioKey securityKey asOfDate quantity marketValue bookValue } }
  ims__FactCash_Balances(first: 500) { items { portfolioKey asOfDate cashAccountType closingBalance availableCashBalance } }
  ims__FactBilling_Invoices(first: 500) { items { portfolioCode invoiceNumber invoiceDate feeComponent feePerComponent invoiceAmount invoiceStatus } }
  app__UserRoles(first: 500) { items { userId userPrincipalName displayName roleCode roleName traderCode isActive } }
  app_model_roles(first: 100) { items { code name category scope modulesJson isDefault } }
}`;

let cachePromise: Promise<any> | null = null;
async function loadWarehouse() {
  if (!cachePromise) {
    const endpoint = `${baseUrl!.replace(/\/+$/, '')}/graphql`;
    cachePromise = fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Publishable-Key': publishableKey!,
      },
      body: JSON.stringify({ query: WAREHOUSE_QUERY }),
    })
      .then(async (r) => {
        if (!r.ok) throw new Error(`Rayfin GraphQL ${r.status}`);
        const json = await r.json();
        if (json.errors?.length) throw new Error(json.errors[0].message);
        const d = json.data ?? {};
        return {
          portfolios: d.ims__DimPortfolios?.items ?? [],
          aum: d.ims__FactAUMs?.items ?? [],
          perf: d.ims__FactAUM_Performances?.items ?? [],
          positions: d.ims__FactPositions?.items ?? [],
          cash: d.ims__FactCash_Balances?.items ?? [],
          billing: d.ims__FactBilling_Invoices?.items ?? [],
          users: d.app__UserRoles?.items ?? [],
          roles: d.app_model_roles?.items ?? [],
        };
      })
      .catch((err) => {
        cachePromise = null;
        throw err;
      });
  }
  return cachePromise;
}

export async function rayfinApi<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const [route, queryStr = ''] = path.split('?');
  if (route === '/auth/me') {
    const { useAuth, PUBLIC_USER } = await import('../stores/auth');
    return (useAuth.getState().user ?? PUBLIC_USER) as T;
  }
  const qs = new URLSearchParams(queryStr);
  // Everything except live Fabric role/user tables and the chat summary is served from the exported workbook snapshot.
  if (!['/admin/users', '/admin/roles', '/ai/chat'].includes(route)) {
    const snap = await snapshotApi(route, qs, init);
    if (snap !== undefined) return snap as T;
  }
  const w = await loadWarehouse();

  const dates = [...new Set<string>(w.aum.map((a: any) => String(a.effectiveDate).slice(0, 10)))].sort().reverse();
  const asOf = qs.get('as_of') || dates[0] || new Date().toISOString().slice(0, 10);
  const aumAtDate = w.aum.filter((a: any) => String(a.effectiveDate).slice(0, 10) === asOf);
  const totalAum = aumAtDate.reduce((s: number, a: any) => s + Number(a.totalAum || 0), 0);
  const totalCash = aumAtDate.reduce((s: number, a: any) => s + Number(a.cashAum || 0), 0);
  const netFlows = aumAtDate.reduce((s: number, a: any) => s + Number(a.flowsIn || 0) - Number(a.flowsOut || 0), 0);
  const totalFees = w.billing.reduce((s: number, b: any) => s + Number(b.feePerComponent || 0), 0);

  const perfByKey = new Map<number, any>(w.perf.map((p: any) => [Number(p.portfolioKey), p]));
  const aumByCode = new Map<string, any>(aumAtDate.map((a: any) => [a.portfolioCode, a]));

  if (route === '/dashboard/filters') {
    const strategies = [...new Set<string>(w.portfolios.map((p: any) => p.strategyName).filter(Boolean))].sort().map((x) => ({ code: x, name: x }));
    const groups = [...new Set(w.portfolios.map((p: any) => p.portfolioType).filter(Boolean))].sort().map((g) => ({ code: g, name: g }));
    return { dates, strategies, groups } as T;
  }

  if (route === '/dashboard/overview') {
    const activeCount = w.portfolios.filter((p: any) => p.isActive).length;
    const kpis = [
      { id: 'aum', label: 'Total Assets Under Management', value: totalAum, format: 'currency', change: netFlows, comparison: 'Net flows in period', link: '/portfolios', spark: [], definition: 'Total AUM across all portfolios' },
      { id: 'active', label: 'Active Portfolios', value: activeCount, format: 'number', comparison: `${w.portfolios.length} total`, link: '/portfolios', spark: [], definition: 'Active portfolios in Fabric SQL' },
      { id: 'clients', label: 'Client Portfolios', value: w.portfolios.filter((p: any) => p.portfolioType === 'Client').length, format: 'number', link: '/clients', spark: [], definition: 'Client-type portfolios' },
      { id: 'cash', label: 'Cash Balance', value: totalCash, format: 'currency', link: '/cash', spark: [], definition: 'Total cash AUM' },
      { id: 'fees', label: 'Fee Revenue', value: totalFees, format: 'currency', link: '/billing', spark: [], definition: 'Fee revenue from invoices' },
      { id: 'alerts', label: 'Data & Model Roles', value: w.roles.length, format: 'number', link: '/access', spark: [], definition: 'Default Fabric & FinIn model roles' },
    ];
    return { as_of: asOf, kpis } as T;
  }

  if (route === '/dashboard/aum-history') {
    const byDate = new Map<string, { date: string; aum: number; cash_aum: number; flows_in: number; flows_out: number; net_flows: number }>();
    for (const a of w.aum) {
      const d = String(a.effectiveDate).slice(0, 10);
      const cur = byDate.get(d) ?? { date: d, aum: 0, cash_aum: 0, flows_in: 0, flows_out: 0, net_flows: 0 };
      cur.aum += Number(a.totalAum || 0);
      cur.cash_aum += Number(a.cashAum || 0);
      cur.flows_in += Number(a.flowsIn || 0);
      cur.flows_out += Number(a.flowsOut || 0);
      cur.net_flows += Number(a.flowsIn || 0) - Number(a.flowsOut || 0);
      byDate.set(d, cur);
    }
    return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)) as T;
  }

  if (route === '/dashboard/allocation') {
    const secTotal = aumAtDate.reduce((s: number, a: any) => s + Number(a.securityAum || 0), 0);
    return {
      asset_class: [
        { name: 'Securities', value: secTotal || totalAum * 0.9 },
        { name: 'Cash & Equivalents', value: totalCash || totalAum * 0.1 },
      ],
      sector: [{ name: 'Multi-Asset (Fabric SQL)', value: totalAum, weight: 100 }],
      country: [{ name: 'United States', value: totalAum, weight: 100 }],
      currency: [{ name: 'USD', value: totalAum, weight: 100 }],
      top_holdings: w.positions.slice(0, 10).map((p: any) => ({
        ticker: `SEC-${p.securityKey}`,
        name: `Security ${p.securityKey}`,
        value: Number(p.marketValue || 0),
      })),
    } as T;
  }

  if (route === '/dashboard/insights') {
    return [] as T;
  }

  const watchKey = 'finin-watchlist';
  const readWatch = (): number[] => { try { return JSON.parse(localStorage.getItem(watchKey) || '[]'); } catch { return []; } };

  const watchMatch = route.match(/^\/portfolios\/(\d+)\/watch$/);
  if (watchMatch && init.method === 'POST') {
    const id = Number(watchMatch[1]); const cur = readWatch();
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    localStorage.setItem(watchKey, JSON.stringify(next));
    return { watched: next.includes(id) } as T;
  }

  if (route === '/portfolios') {
    const watched = new Set(readWatch());
    const strategy = qs.get('strategy'); const status = qs.get('status'); const group = qs.get('group');
    const items = w.portfolios
      .filter((p: any) => (!strategy || p.strategyName === strategy) && (!group || p.portfolioType === group) && (!status || (p.isActive ? 'Active' : 'Inactive') === status))
      .map((p: any) => {
        const a = aumByCode.get(p.portfolioCode);
        const pr = perfByKey.get(Number(p.portfolioKey));
        const aum = a ? Number(a.totalAum || 0) : null;
        const cash = a ? Number(a.cashAum || 0) : null;
        return {
          id: p.portfolioKey,
          code: p.portfolioCode,
          name: p.longName,
          type: p.portfolioType,
          strategy_name: p.strategyName ?? 'Core',
          grp: p.portfolioType ?? '',
          benchmark_name: p.benchmarkName ?? 'N/A',
          status: p.isActive ? 'Active' : 'Inactive',
          aum,
          cash,
          cash_pct: aum && cash != null ? (cash / aum) * 100 : null,
          ytd: pr?.netYtd ?? null,
          m1: pr?.net1Month ?? null,
          bm1: null,
          relative: null,
          holdings: w.positions.filter((pos: any) => Number(pos.portfolioKey) === Number(p.portfolioKey)).length,
          watched: watched.has(Number(p.portfolioKey)),
        };
      });
    return { as_of: asOf, items } as T;
  }

  const pfMatch = route.match(/^\/portfolios\/(\d+)(?:\/(holdings|allocation|performance|risk|transactions))?$/);
  if (pfMatch) {
    const pid = Number(pfMatch[1]);
    const sub = pfMatch[2];
    const p = w.portfolios.find((x: any) => Number(x.portfolioKey) === pid) ?? w.portfolios[0];
    const pfAum = w.aum
      .filter((a: any) => p && a.portfolioCode === p.portfolioCode)
      .map((a: any) => ({ date: String(a.effectiveDate).slice(0, 10), aum: Number(a.totalAum || 0), cash: Number(a.cashAum || 0) }))
      .sort((a: any, b: any) => a.date.localeCompare(b.date));
    const pfPos = w.positions.filter((pos: any) => Number(pos.portfolioKey) === pid);
    const pfCash = w.cash.filter((c: any) => Number(c.portfolioKey) === pid);
    const pfPerf = perfByKey.get(pid);

    if (!sub) {
      return {
        portfolio: {
          PortfolioKey: p?.portfolioKey ?? pid,
          PortfolioCode: p?.portfolioCode ?? `PF${pid}`,
          LongName: p?.longName ?? `Portfolio ${pid}`,
          StrategyName: p?.strategyName ?? 'Core',
          GroupName: 'Fabric SQL',
          PortfolioType: p?.portfolioType ?? 'Client',
          IsActive: p?.isActive ?? true,
          BenchMarkName: p?.benchmarkName ?? 'N/A',
          CustodianName: 'Institutional Custody',
          InceptionDate: pfAum[0]?.date ?? null,
        },
        aum_history: pfAum,
        sub_portfolios: [],
        accounts: [],
        cash: pfCash.map((c: any) => ({
          As_Of_Date: String(c.asOfDate).slice(0, 10),
          Cash_Account_Type: c.cashAccountType,
          Closing_Balance: Number(c.closingBalance || 0),
          Available_Cash_Balance: Number(c.availableCashBalance || 0),
        })),
      } as T;
    }

    if (sub === 'holdings') {
      const totMv = pfPos.reduce((s: number, x: any) => s + Number(x.marketValue || 0), 0) || 1;
      return {
        as_of: pfPos[0]?.asOfDate ? String(pfPos[0].asOfDate).slice(0, 10) : asOf,
        items: pfPos.map((x: any) => ({
          SecurityKey: x.securityKey,
          LongName: `Security ${x.securityKey}`,
          Ticker: `SEC-${x.securityKey}`,
          Identifier: `ID-${x.securityKey}`,
          AssetClassName: 'Equity / Fixed Income',
          SectorGICS: 'Diversified',
          Quantity: Number(x.quantity || 0),
          MarketPrice: x.quantity ? Number(x.marketValue || 0) / Number(x.quantity) : 0,
          MarketValue: Number(x.marketValue || 0),
          BookValue: Number(x.bookValue || 0),
          Weight: (Number(x.marketValue || 0) / totMv) * 100,
        })),
      } as T;
    }

    if (sub === 'allocation') {
      const last = pfAum.at(-1);
      const tot = last?.aum || 1;
      return {
        asset_class: [
          { name: 'Securities', value: Math.max(0, tot - (last?.cash ?? 0)) },
          { name: 'Cash', value: last?.cash ?? 0 },
        ],
        sector: [{ name: 'Diversified', value: tot }],
        country: [{ name: 'United States', value: tot }],
        currency: [{ name: 'USD', value: tot }],
        sub_asset_class: [],
        model_allocation: [],
      } as T;
    }

    if (sub === 'performance') {
      return {
        returns: {
          Net_Mtd: pfPerf?.netMtd ?? null,
          Net_Qtd: pfPerf?.netQtd ?? null,
          Net_Ytd: pfPerf?.netYtd ?? null,
          Net_1_Month: pfPerf?.net1Month ?? null,
          Net_12_Month: pfPerf?.net12Month ?? null,
          BenchMarkName: p?.benchmarkName ?? null,
        },
        methodology: 'Net returns from FactAUM_Performance. Benchmark and longer-period returns are not published to Fabric yet.',
        benchmark: {},
        benchmark_history: [],
        securities: [],
      } as T;
    }

    if (sub === 'risk') {
      throw Object.assign(new Error('Risk analytics need warehouse tables that are not published to Fabric yet.'), { status: 501 });
    }

    if (sub === 'transactions') {
      return [] as T;
    }
  }

  if (route === '/cash') {
    const day = (c: any) => String(c.asOfDate).slice(0, 10);
    const byDate = new Map<string, any>();
    for (const c of w.cash) {
      const cur = byDate.get(day(c)) ?? { date: day(c), total: 0, available: 0, settled: 0, unsettled: 0, cash_in: 0, cash_out: 0, net: 0 };
      cur.total += Number(c.closingBalance || 0);
      cur.available += Number(c.availableCashBalance || 0);
      cur.settled += Number(c.availableCashBalance || 0);
      cur.unsettled += Math.max(0, Number(c.closingBalance || 0) - Number(c.availableCashBalance || 0));
      byDate.set(day(c), cur);
    }
    const history = [...byDate.values()].sort((x, y) => x.date.localeCompare(y.date));
    const latest = history.at(-1)?.date ?? asOf;
    return {
      as_of: latest,
      note: 'Balances from FactCash_Balances. Cash in/out and FX rates are not published to Fabric.',
      history,
      fx: [],
      portfolios: w.portfolios.map((p: any) => {
        const rows = w.cash.filter((c: any) => Number(c.portfolioKey) === Number(p.portfolioKey) && day(c) === latest);
        if (!rows.length) return null;
        const balance = rows.reduce((t: number, c: any) => t + Number(c.closingBalance || 0), 0);
        const available = rows.reduce((t: number, c: any) => t + Number(c.availableCashBalance || 0), 0);
        return { id: p.portfolioKey, code: p.portfolioCode, name: p.longName, currency: 'USD', balance, available, unsettled: Math.max(0, balance - available), net: null };
      }).filter(Boolean),
    } as T;
  }

  if (route === '/billing') {
    const month = (b: any) => String(b.invoiceDate).slice(0, 7);
    const sum = (rows: any[], k: (b: any) => string, v: (b: any) => number) => {
      const m = new Map<string, { name: string; value: number; n: number }>();
      for (const r of rows) { const key = k(r) || 'Unspecified'; const cur = m.get(key) ?? { name: key, value: 0, n: 0 }; cur.value += v(r); cur.n++; m.set(key, cur); }
      return [...m.values()].sort((x, y) => y.value - x.value);
    };
    const amt = (b: any) => Number(b.invoiceAmount || 0);
    const monthly = sum(w.billing, month, amt).map((m) => ({ month: m.name, amount: m.value, taxes: 0, discounts: 0, adjustments: 0 })).sort((x, y) => x.month.localeCompare(y.month));
    return {
      monthly,
      status: sum(w.billing, (b) => b.invoiceStatus, amt),
      by_component: sum(w.billing, (b) => b.feeComponent, amt),
      by_profile: [],
      by_portfolio: sum(w.billing, (b) => b.portfolioCode, amt).map((x) => ({ code: x.name, amount: x.value })),
      invoices: w.billing.map((b: any) => ({
        Invoice_Number: b.invoiceNumber, Invoice_Date: b.invoiceDate, Portfolio_Code: b.portfolioCode, Billing_Group_Name: null, Billing_Profile_Name: null,
        Fee_Component: b.feeComponent, Market_Value: null, Discount_Amount: 0, Taxes: 0, Invoice_Amount: amt(b), Invoice_Status: b.invoiceStatus,
      })),
      profiles: [],
    } as T;
  }

  if (route === '/admin/users') {
    return w.users.map((u: any) => ({
      DisplayName: u.displayName, UserPrincipalName: u.userPrincipalName, RoleCode: u.roleCode, IsActive: u.isActive,
      portfolio_scopes: null, advisor_maps: null, book_scopes: null, NextAccessReviewDate: null,
    })) as T;
  }

  if (route === '/admin/roles') {
    const parse = (j: string) => { try { const v = JSON.parse(j); return Array.isArray(v) ? v : []; } catch { return []; } };
    const matrix: Record<string, string[]> = {};
    for (const r of w.roles) for (const m of parse(r.modulesJson)) (matrix[m] ??= []).push(r.code);
    return { roles: w.roles.map((r: any) => r.code), matrix } as T;
  }

  if (route === '/performance') {
    const keys = ['Net_Mtd', 'Net_Qtd', 'Net_Ytd', 'Net_1_Month', 'Net_12_Month'];
    const rows = w.perf.map((p: any) => {
      const pf = w.portfolios.find((x: any) => Number(x.portfolioKey) === Number(p.portfolioKey));
      return { PortfolioKey: p.portfolioKey, PortfolioCode: pf?.portfolioCode ?? `PF${p.portfolioKey}`, LongName: pf?.longName ?? `Portfolio ${p.portfolioKey}`,
        Net_Mtd: p.netMtd, Net_Qtd: p.netQtd, Net_Ytd: p.netYtd, Net_1_Month: p.net1Month, Net_12_Month: p.net12Month, aum: Number(aumByCode.get(pf?.portfolioCode)?.totalAum || 0) };
    });
    const aggregate: Record<string, number | null> = {};
    for (const k of keys) {
      const have = rows.filter((r: any) => r[k] != null);
      const wsum = have.reduce((t: number, r: any) => t + r.aum, 0);
      aggregate[k] = have.length ? (wsum ? have.reduce((t: number, r: any) => t + r[k] * r.aum, 0) / wsum : have.reduce((t: number, r: any) => t + Number(r[k]), 0) / have.length) : null;
    }
    return { aggregate, methodology: 'Net returns from FactAUM_Performance. Aggregates are AUM-weighted where AUM exists, otherwise a simple average. Periods beyond 12 months are not published.',
      portfolios: rows, share_classes: [], attribution: [], best: [], worst: [], peers: [] } as T;
  }

  if (route === '/ai/chat' && init.method === 'POST') {
    return {
      text: `Connected to Fabric SQL (${w.portfolios.length} portfolios, ${w.roles.length} model roles, total AUM $${(totalAum / 1e6).toFixed(2)}M as of ${asOf}).`,
      visuals: [
        {
          kind: 'kpi',
          title: `Fabric SQL Summary (${asOf})`,
          unit: 'currency',
          labels: ['Total AUM', 'Cash', 'Fee Revenue'],
          series: [{ name: 'Value', data: [totalAum, totalCash, totalFees] }],
        },
      ],
      sources: ['Fabric SQL (ims__FactAUM)', 'Fabric SQL (ims__DimPortfolio)'],
      follow_ups: ['Show portfolios', 'Show cash balances'],
    } as T;
  }

  // Anything not backed by a Fabric table (securities, orders, ESG, clients, risk analytics, ...) fails clearly
  // instead of returning {} - pages call .map/.find on those fields and used to crash to a blank screen.
  throw Object.assign(new Error('This view needs warehouse tables that are not published to Fabric yet.'), { status: 501 });
}
