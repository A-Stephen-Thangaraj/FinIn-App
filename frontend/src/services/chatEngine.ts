/**
 * FinIn AI answers, computed from the same role-scoped snapshot the pages read, so a chat figure always equals the page figure.
 * Rule-based (keyword intents), not an LLM: it answers what it understands and says so otherwise.
 */
import { snapshotApi } from './snapshot';
import { useAuth } from '../stores/auth';

type Block = { kind: string; title: string; unit: 'currency' | 'percent' | 'number'; labels: string[]; series: { name: string; data: (number | string | null)[] }[] };
type Reply = { text: string; visuals?: Block[]; sources?: string[]; follow_ups?: string[]; sql?: string };

const get = (route: string) => snapshotApi(route, new URLSearchParams(), {});
const money = (n: number) => { const a = Math.abs(n), sg = n < 0 ? '-' : ''; return a >= 1e6 ? `${sg}$${(a / 1e6).toFixed(2)}M` : a >= 1e3 ? `${sg}$${(a / 1e3).toFixed(1)}K` : `${sg}$${a.toFixed(0)}`; };
const pct = (n: number | null | undefined) => n == null ? 'N/A' : `${n.toFixed(2)}%`;
const day = (s: string) => String(s).slice(0, 10);
const has = (q: string, ...w: string[]) => w.some((x) => q.includes(x));
const top = <T,>(a: T[], f: (x: T) => number, n = 5) => [...a].filter((x) => f(x) != null && !Number.isNaN(f(x))).sort((x, y) => f(y) - f(x)).slice(0, n);

const FOLLOW = ['What is the total AUM?', 'Top 5 portfolios by AUM', 'How much cash do we hold?', 'Show management fee revenue'];

const LABEL: Record<string, string> = { billing: 'Billing & Revenue', cash: 'Cash & Liquidity', risk: 'Risk Management', esg: 'ESG & Sustainability', clients: 'Clients & Accounts', advisors: 'Advisors', performance: 'Portfolio performance', portfolios: 'Portfolios' };
const blocked = (m: string): Reply | null => (useAuth.getState().user?.modules ?? []).includes(m) ? null
  : { text: `Your role does not include the ${LABEL[m] ?? m} module, so I can't share those figures. Ask an administrator if you need access.`, sources: [], follow_ups: FOLLOW.slice(0, 2) };

export async function answer(message: string): Promise<Reply> {
  const q = message.toLowerCase();
  const mods = (m: string) => blocked(m);
  const pfs = (await get('/portfolios'))?.items ?? [];
  // a specific portfolio, by code (PF1027, MOD-ESG) or by name
  const named = pfs.find((p: any) => q.includes(String(p.code).toLowerCase()) || q.includes(String(p.name).toLowerCase()));

  const asked = message.match(/\b(?:pf|mod)-?[a-z0-9]*\d[a-z0-9]*\b/i)?.[0];
  if (!named && asked) return { text: `I couldn't find a portfolio "${asked.toUpperCase()}" in the data available to your role. Try "Top 5 portfolios by AUM" to see valid codes.`, sources: [], follow_ups: FOLLOW.slice(0, 2) };

  if (named && has(q, 'holding', 'position', 'top holding', 'hold')) {
    const h = await get(`/portfolios/${named.id}/holdings`);
    const rows = top<any>(h.items, (x) => x.MarketValue, 10);
    return { text: `${named.code} holds ${h.items.length} positions as of ${day(h.as_of)}. The largest is ${rows[0].LongName} at ${money(rows[0].MarketValue)} (${rows[0].Weight.toFixed(2)}%).`,
      visuals: [{ kind: 'table', title: `${named.code} top holdings`, unit: 'currency', labels: rows.map((r: any) => r.LongName), series: [{ name: 'Market value', data: rows.map((r: any) => r.MarketValue) }, { name: 'Weight %', data: rows.map((r: any) => Number(r.Weight.toFixed(2))) }] }],
      sources: ['ims.FactPosition'], follow_ups: [`What is the YTD return of ${named.code}?`, 'Top 5 portfolios by AUM'] };
  }
  if (named) {
    return { text: `${named.name} (${named.code}) · ${named.strategy_name}, ${named.status}. AUM ${money(named.aum)}, cash ${money(named.cash)}, YTD return ${pct(named.ytd)}, 1-month ${pct(named.m1)}. Benchmark: ${named.benchmark_name ?? 'N/A'}.`,
      visuals: [{ kind: 'kpi', title: named.code, unit: 'currency', labels: ['AUM', 'Cash'], series: [{ name: 'Value', data: [named.aum, named.cash] }] }],
      sources: ['ims.FactAUM', 'ims.FactAUM_Performance'], follow_ups: [`Top holdings of ${named.code}`] };
  }

  if (has(q, 'fee', 'revenue', 'invoice', 'billing')) {
    { const d = mods('billing'); if (d) return d; }
    let b: any; try { b = await get('/billing'); } catch (e: any) { return { text: e.message || 'Billing is not available for your role.', sources: [] }; }
    const total = b.monthly.reduce((s: number, m: any) => s + m.amount, 0);
    const paid = b.status.find((s: any) => s.name === 'Paid'), issued = b.status.find((s: any) => s.name === 'Issued');
    return { text: `Total invoiced is ${money(total)} across ${b.invoices.length} invoices (each invoice counted once). Paid: ${money(paid?.value ?? 0)}; issued and unpaid: ${money(issued?.value ?? 0)} (${issued?.n ?? 0} invoices).`,
      visuals: [{ kind: 'bar', title: 'Top portfolios by fees', unit: 'currency', labels: b.by_portfolio.slice(0, 8).map((p: any) => p.code), series: [{ name: 'Fees', data: b.by_portfolio.slice(0, 8).map((p: any) => p.amount) }] }],
      sources: ['ims.FactBilling_Invoice'], follow_ups: ['Top 5 portfolios by AUM'] };
  }
  if (has(q, 'cash', 'liquidity')) {
    { const d = mods('cash'); if (d) return d; }
    const c = await get('/cash'); const last = c.history.at(-1);
    return { text: `Total cash is ${money(last.total)} (available ${money(last.available)}) as of ${day(c.as_of)}. Largest balance: ${top<any>(c.portfolios, (p) => p.balance, 1)[0]?.code}.`,
      visuals: [{ kind: 'bar', title: 'Cash by portfolio (top 8)', unit: 'currency', labels: top<any>(c.portfolios, (p) => p.balance, 8).map((p: any) => p.code), series: [{ name: 'Balance', data: top<any>(c.portfolios, (p) => p.balance, 8).map((p: any) => p.balance) }] }],
      sources: ['ims.FactCash_Balances'], follow_ups: FOLLOW.slice(0, 2) };
  }
  if (has(q, 'flow')) {
    const f: any[] = await get('/dashboard/flows'); const last12 = f.slice(-12);
    return { text: `Net flows over the last ${last12.length} month-ends total ${money(last12.reduce((s, x) => s + x.net_flows, 0))}. Latest month: ${money(f.at(-1).net_flows)} (in ${money(f.at(-1).flows_in)}, out ${money(f.at(-1).flows_out)}).`,
      visuals: [{ kind: 'bar', title: 'Monthly net flows', unit: 'currency', labels: last12.map((x) => day(x.date)), series: [{ name: 'Net flows', data: last12.map((x) => x.net_flows) }] }],
      sources: ['ims.FactAUM'], follow_ups: FOLLOW.slice(0, 2) };
  }
  if (has(q, 'allocation', 'asset class', 'sector', 'country', 'currency', 'exposure') && !has(q, 'risk')) {
    const a = await get('/dashboard/allocation'); const view = has(q, 'sector') ? 'sector' : has(q, 'country') ? 'country' : has(q, 'currency') ? 'currency' : 'asset_class';
    const rows = a[view].slice(0, 8);
    return { text: `By ${view.replace('_', ' ')}: ${rows.slice(0, 3).map((r: any) => `${r.name} ${r.weight.toFixed(1)}%`).join(', ')}.`,
      visuals: [{ kind: 'donut', title: `Allocation by ${view.replace('_', ' ')}`, unit: 'currency', labels: rows.map((r: any) => r.name), series: [{ name: 'Value', data: rows.map((r: any) => r.value) }] }],
      sources: ['ims.FactPosition'], follow_ups: ['Analyze portfolio risk exposure.'] };
  }
  if (has(q, 'risk', 'beta', 'concentrat')) {
    { const d = mods('risk'); if (d) return d; }
    const r = await get('/risk'); const hi = top<any>(r.portfolios, (p) => p.top10, 5);
    return { text: `Most concentrated by top-10 holdings: ${hi.map((p: any) => `${p.code} ${p.top10.toFixed(1)}%`).join(', ')}. Highest beta: ${top<any>(r.portfolios, (p) => p.beta, 1).map((p: any) => `${p.code} ${p.beta.toFixed(2)}`)[0]}.`,
      visuals: [{ kind: 'bar', title: 'Top-10 concentration (%)', unit: 'percent', labels: hi.map((p: any) => p.code), series: [{ name: 'Top 10', data: hi.map((p: any) => Number(p.top10.toFixed(1))) }] }],
      sources: ['ims.FactPosition', 'ims.RptSecurityAnalytics'], follow_ups: ['Explain my current asset allocation.'] };
  }
  if (has(q, 'esg', 'sustainab', 'carbon')) {
    { const d = mods('esg'); if (d) return d; }
    const e = await get('/esg'); const t = top<any>(e.portfolios, (p) => p.esg, 5);
    return { text: `Highest ESG scores: ${t.map((p: any) => `${p.code} ${p.esg.toFixed(1)}`).join(', ')}.`, sources: ['ims.RptPortfolioSummary'], follow_ups: FOLLOW.slice(0, 2) };
  }
  if (has(q, 'client')) {
    { const d = mods('clients'); if (d) return d; }
    const c = await get('/clients'); const t = top<any>(c.items, (x) => x.aum, 5);
    return { text: `${c.items.length} clients in scope. Largest: ${t.map((x: any) => `${x.name} ${money(x.aum)}`).join('; ')}.`,
      visuals: [{ kind: 'bar', title: 'Top clients by AUM', unit: 'currency', labels: t.map((x: any) => x.name), series: [{ name: 'AUM', data: t.map((x: any) => x.aum) }] }], sources: ['ims.DimClient', 'ims.FactAUM'], follow_ups: FOLLOW.slice(0, 2) };
  }
  if (has(q, 'advisor')) {
    { const d = mods('advisors'); if (d) return d; }
    const a = await get('/advisors'); const t = top<any>(a.items, (x) => x.aum, 5);
    return { text: `Top advisors by AUM: ${t.map((x: any) => `${x.name} ${money(x.aum)}`).join('; ')}.`, sources: ['ims.DimAdvisor'], follow_ups: FOLLOW.slice(0, 2) };
  }
  if (has(q, 'benchmark', 'perform', 'return', 'ytd', 'top-perform', 'best', 'worst', 'investment')) {
    { const d = mods('performance'); if (d) return d; }
    const worst = has(q, 'worst', 'lowest', 'underperform');
    // rank funded portfolios only: model portfolios carry no assets, so they are not 'investments' in the book
    const t = top<any>(pfs.filter((p: any) => p.ytd != null && p.aum), (p) => (worst ? -p.ytd : p.ytd), 5);
    const p = await get('/performance');
    return { text: `AUM-weighted YTD return is ${pct(p.aggregate.Net_Ytd)}. ${worst ? 'Lowest' : 'Best'} YTD portfolios: ${t.map((x: any) => `${x.code} ${pct(x.ytd)}`).join(', ')}.`,
      visuals: [{ kind: 'bar', title: `${worst ? 'Lowest' : 'Top'} YTD returns (%)`, unit: 'percent', labels: t.map((x: any) => x.code), series: [{ name: 'YTD', data: t.map((x: any) => Number(x.ytd.toFixed(2))) }] }],
      sources: ['ims.FactAUM_Performance'], follow_ups: ['Show monthly net fund flows.'] };
  }
  if (has(q, 'top', 'largest', 'biggest', 'rank')) {
    const t = top<any>(pfs, (p) => p.aum, 5);
    return { text: `Top portfolios by AUM: ${t.map((p: any) => `${p.code} ${money(p.aum)}`).join(', ')}.`,
      visuals: [{ kind: 'bar', title: 'Top portfolios by AUM', unit: 'currency', labels: t.map((p: any) => p.code), series: [{ name: 'AUM', data: t.map((p: any) => p.aum) }] }], sources: ['ims.FactAUM'], follow_ups: FOLLOW.slice(2) };
  }
  if (has(q, 'aum', 'assets', 'total', 'how many portfolio', 'portfolios')) {
    const o = await get('/dashboard/overview'); const k = (id: string) => o.kpis.find((x: any) => x.id === id);
    return { text: `Total AUM is ${money(pfs.reduce((s: number, p: any) => s + (p.aum || 0), 0))} across ${pfs.filter((p: any) => p.aum).length} portfolios with assets in your scope, as of ${day(o.as_of)}. YTD return ${pct(k('ytd')?.value)}.`,
      visuals: [{ kind: 'kpi', title: `AUM as of ${day(o.as_of)}`, unit: 'currency', labels: ['Total AUM', 'Cash'], series: [{ name: 'Value', data: [pfs.reduce((s: number, p: any) => s + (p.aum || 0), 0), k('cash')?.value ?? 0] }] }],
      sources: ['ims.FactAUM'], follow_ups: FOLLOW.slice(1) };
  }
  return { text: "I can answer questions about AUM, portfolios (by code, e.g. PF1027), holdings, returns, risk, allocation, cash, flows, fees, clients, advisors and ESG. I did not understand that one; try e.g. “Top 5 portfolios by AUM”.", sources: [], follow_ups: FOLLOW };
}
