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
    const strategies = [...new Set(w.portfolios.map((p: any) => p.strategyName).filter(Boolean))].sort();
    return { dates, strategies, groups: [] } as T;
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

  if (route === '/portfolios') {
    const items = w.portfolios.map((p: any) => {
      const a = aumByCode.get(p.portfolioCode);
      const pr = perfByKey.get(Number(p.portfolioKey));
      return {
        id: p.portfolioKey,
        code: p.portfolioCode,
        name: p.longName,
        type: p.portfolioType,
        strategy_name: p.strategyName ?? 'Core',
        benchmark_name: p.benchmarkName ?? 'N/A',
        status: p.isActive ? 'Active' : 'Inactive',
        aum: a ? Number(a.totalAum || 0) : 0,
        cash: a ? Number(a.cashAum || 0) : 0,
        ytd: pr?.netYtd ?? null,
        m1: pr?.net1Month ?? null,
        bm1: null,
        relative: pr?.net1Month ?? null,
        holdings: w.positions.filter((pos: any) => Number(pos.portfolioKey) === Number(p.portfolioKey)).length,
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
          InceptionDate: pfAum[0]?.date ?? asOf,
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
        },
        benchmark: {},
      } as T;
    }

    if (sub === 'risk') {
      return { metrics: {}, top10_concentration: 0, sectors: [] } as T;
    }

    if (sub === 'transactions') {
      return { items: [] } as T;
    }
  }

  if (route === '/cash') {
    return {
      as_of: asOf,
      history: [],
      portfolios: w.portfolios.slice(0, 20).map((p: any) => {
        const rows = w.cash.filter((c: any) => Number(c.portfolioKey) === Number(p.portfolioKey));
        const balance = rows.reduce((s: number, c: any) => s + Number(c.closingBalance || 0), 0);
        return { code: p.portfolioCode, name: p.longName, balance };
      }),
    } as T;
  }

  if (route === '/billing') {
    return {
      monthly: [],
      by_portfolio: [],
      by_component: [],
      status: [],
      items: w.billing.slice(0, 50),
    } as T;
  }

  if (route === '/admin/users' || route === '/admin/access') {
    return { users: w.users, roles: w.roles } as T;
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

  return {} as T;
}
