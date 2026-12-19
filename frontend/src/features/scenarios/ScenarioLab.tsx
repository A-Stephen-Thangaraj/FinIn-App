import { ReactNode, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Banknote, Users, Building2, Globe2, Landmark, LineChart, RotateCcw, Save, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import { post, useApi } from '../../services/api';
import { Card, PageHeader, Q, Tabs } from '../../components/common/ui';
import { DataTable } from '../../components/common/DataTable';
import { Chart, compact } from '../../components/charts/Chart';
import { money, pct, tone, date } from '../../services/format';
import { color } from '../../styles/tokens';

type Shocks = { equity_pct: number; rate_bp: number; spread_bp: number; fx_pct: number; redemption_pct: number };
const ZERO: Shocks = { equity_pct: 0, rate_bp: 0, spread_bp: 0, fx_pct: 0, redemption_pct: 0 };

// Example starting points the user can apply and then adjust. They are illustrative inputs, not forecasts.
const PRESETS: { name: string; group: string; s: Shocks }[] = [
  { group: 'Historical', name: '2008 financial crisis', s: { equity_pct: -38, rate_bp: -150, spread_bp: 400, fx_pct: -10, redemption_pct: 15 } },
  { group: 'Historical', name: '2020 COVID crash', s: { equity_pct: -34, rate_bp: -100, spread_bp: 250, fx_pct: -5, redemption_pct: 8 } },
  { group: 'Historical', name: '2022 rate shock', s: { equity_pct: -19, rate_bp: 250, spread_bp: 100, fx_pct: -12, redemption_pct: 6 } },
  { group: 'Historical', name: '2013 taper tantrum', s: { equity_pct: -6, rate_bp: 100, spread_bp: 50, fx_pct: -4, redemption_pct: 3 } },
  { group: 'Hypothetical', name: 'Rate hike', s: { equity_pct: -5, rate_bp: 100, spread_bp: 25, fx_pct: 0, redemption_pct: 0 } },
  { group: 'Hypothetical', name: 'Credit stress', s: { equity_pct: -10, rate_bp: 0, spread_bp: 250, fx_pct: 0, redemption_pct: 5 } },
  { group: 'Hypothetical', name: 'Client run', s: { equity_pct: -5, rate_bp: 0, spread_bp: 50, fx_pct: 0, redemption_pct: 25 } },
  { group: 'Hypothetical', name: 'Bull market', s: { equity_pct: 15, rate_bp: -25, spread_bp: -25, fx_pct: 0, redemption_pct: 0 } },
];

function Shock({ icon, label, help, value, set, min, max, step, unit }: { icon: ReactNode; label: string; help: string; value: number; set: (v: number) => void; min: number; max: number; step: number; unit: string }) {
  const zero = ((0 - min) / (max - min)) * 100, at = ((value - min) / (max - min)) * 100;
  const fill = value === 0 ? 'transparent' : value > 0 ? '#22A05A' : color.negative;
  return (
    <div className="rounded-card border border-[#2A2D34]/10 bg-white p-3">
      <div className="flex items-center gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#F4F3EF] text-[#2A2D34] ring-1 ring-[#2A2D34]/10">{icon}</span>
        <div className="min-w-0 flex-1"><div className="text-[13px] font-medium text-ti-plat">{label}</div><div className="text-[11px] text-ti-brushed">{help}</div></div>
        <span className={`num rounded-full px-2 py-0.5 text-[13px] font-semibold ${value === 0 ? 'bg-carbon text-ti-satin' : value > 0 ? 'bg-[#22A05A]/10 text-[#22A05A]' : 'bg-neg/10 text-neg'}`}>{value > 0 ? '+' : ''}{value}{unit}</span>
      </div>
      <div className="relative mt-3">
        <div className="absolute top-1/2 h-1.5 w-full -translate-y-1/2 rounded-full bg-carbon" />
        <div className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full" style={{ left: `${Math.min(zero, at)}%`, width: `${Math.abs(at - zero)}%`, background: fill }} />
        <div className="absolute top-1/2 h-3 w-px -translate-y-1/2 bg-ti-brushed" style={{ left: `${zero}%` }} />
        {/* handle sits on the track, coloured by direction; the invisible native input above it takes the drag */}
        <div className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow ring-1 ring-black/10"
          style={{ left: `${at}%`, background: value === 0 ? '#9A9DA4' : fill }} />
        <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(+e.target.value)} aria-label={label}
          className="relative z-10 h-4 w-full cursor-pointer appearance-none bg-transparent opacity-0" />
      </div>
      <div className="mt-0.5 flex justify-between text-[10.5px] text-ti-brushed"><span>{min}{unit}</span><span>0</span><span>+{max}{unit}</span></div>
    </div>
  );
}

function Metric({ label, value, sub, cls = 'text-ti-plat' }: { label: string; value: ReactNode; sub?: ReactNode; cls?: string }) {
  return <div className="min-w-0 rounded-card border border-[#2A2D34]/10 bg-white p-3"><div className="label truncate">{label}</div>
    <div className={`num mt-1 text-[19px] font-semibold ${cls}`}>{value}</div>{sub && <div className="mt-0.5 text-[11.5px] text-ti-brushed">{sub}</div>}</div>;
}

// What the scenario means for the firm: assets, fee revenue, liquidity and the portfolio's sensitivities.
function BusinessImpact({ m }: { m: any }) {
  const aumChg = m.aum_after - m.aum_before, cov = m.liquidity_coverage;
  const covCls = cov == null ? 'text-ti-plat' : cov >= 1 ? 'text-pos' : cov >= 0.5 ? 'text-warn' : 'text-neg';
  const steps = [{ name: 'AUM today', v: m.aum_before }, { name: 'Market move', v: m.market_pnl }, { name: 'Redemptions', v: m.redemptions }, { name: 'AUM after', v: m.aum_after }];
  let run = 0; const base: number[] = [], bar: any[] = [];
  steps.forEach((x, i) => { const total = i === 0 || i === steps.length - 1; if (total) { base.push(0); bar.push({ value: x.v, itemStyle: { color: color.gold, borderRadius: 3 } }); run = x.v; }
    else { base.push(Math.min(run, run + x.v)); bar.push({ value: Math.abs(x.v), itemStyle: { color: x.v >= 0 ? color.positive : color.negative, borderRadius: 3 } }); run += x.v; } });
  return (
    <Card title="Business impact" sub="What this scenario means for assets under management, fee revenue and liquidity.">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="AUM after scenario" value={money(m.aum_after)} sub={<span className={tone(aumChg)}>{money(aumChg)} ({pct(aumChg / m.aum_before * 100)})</span>} />
        <Metric label="Annual fee revenue" value={m.revenue_after == null ? '—' : money(m.revenue_after)}
          sub={m.revenue_change == null ? 'No billing history' : <span className={tone(m.revenue_change)}>{money(m.revenue_change)} at {m.fee_bps.toFixed(0)} bps</span>} />
        <Metric label="Liquidity coverage" value={cov == null ? 'No redemptions' : `${cov.toFixed(2)}×`} cls={covCls}
          sub={cov == null ? `${money(m.liquid_assets)} available` : `${money(m.liquid_assets)} liquid vs ${money(-m.redemptions)} out`} />
        <Metric label="Non-USD exposure" value={`${(m.fx_exposure_pct ?? 0).toFixed(1)}%`} sub={money(m.fx_exposure)} />
        <Metric label="Equity delta" value={money(m.equity_delta)} sub="per 1% market move" />
        <Metric label="DV01" value={money(m.dv01)} sub="per 1bp rise in rates" />
        <Metric label="CS01" value={money(m.cs01)} sub="per 1bp wider spreads" />
        <Metric label="Redemptions" value={money(-m.redemptions)} sub="client outflows modelled" />
      </div>
      <div className="mt-4"><div className="label mb-1">AUM bridge</div>
        <Chart height={200} option={{ legend: false, grid: { left: 8, right: 8, top: 10, bottom: 8, containLabel: true },
          tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any[]) => `${steps[ps[0].dataIndex].name}: ${money(steps[ps[0].dataIndex].v)}` },
          xAxis: { type: 'category', data: steps.map((x) => x.name) }, yAxis: { type: 'value', scale: true, axisLabel: { formatter: compact } },
          series: [{ type: 'bar', stack: 'a', silent: true, itemStyle: { color: 'transparent' }, data: base }, { type: 'bar', stack: 'a', barMaxWidth: 56, data: bar }] }} />
      </div>
    </Card>
  );
}

export default function ScenarioLab() {
  const pfs = useApi<any>('/portfolios'); const qc = useQueryClient();
  const [pid, setPid] = useState<number>(); const [s, setS] = useState<Shocks>(ZERO);
  const [sector, setSector] = useState(''); const [sectorShock, setSectorShock] = useState(0); const [name, setName] = useState('');
  const [debounced, setDebounced] = useState(s); const [detail, setDetail] = useState('Holdings');
  useEffect(() => { const t = setTimeout(() => setDebounced({ ...s }), 250); return () => clearTimeout(t); }, [s]);
  useEffect(() => { if (!pid && pfs.data) setPid(pfs.data.items.find((p: any) => p.aum)?.id); }, [pfs.data, pid]);
  const body = { portfolio_id: pid, ...debounced, sector_shocks: sector ? { [sector]: sectorShock } : {} };
  const res = useQuery({ queryKey: ['scenario', body], queryFn: () => post<any>('/scenarios/calculate', body), enabled: !!pid, placeholderData: (p) => p });
  const saved = useApi<any[]>('/scenarios');
  const set = (k: keyof Shocks) => (v: number) => setS({ ...s, [k]: v });
  const sectors = useMemo(() => [...new Set((res.data?.by_security ?? []).map((x: any) => x.SectorGICS).filter(Boolean))] as string[], [res.data]);
  const reset = () => { setS(ZERO); setSector(''); setSectorShock(0); };
  const active = PRESETS.find((p) => JSON.stringify(p.s) === JSON.stringify(s))?.name;
  const pfList = (pfs.data?.items ?? []).filter((p: any) => p.holdings > 0);

  return (
    <div>
      <PageHeader title="Investment Scenario Lab" sub="Ask “what if markets move?” and see how the selected portfolio's current holdings would be revalued. Nothing is traded and no records change." />

      {/* Step 1: portfolio and quick scenarios */}
      <section className="card mb-4 flex flex-col gap-3 p-4 lg:flex-row lg:items-end">
        <label className="block lg:w-80"><span className="label">1 · Portfolio</span>
          <select className="input mt-1 w-full" value={pid ?? ''} onChange={(e) => setPid(+e.target.value)}>
            {pfList.map((p: any) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</select></label>
        <div className="min-w-0 flex-1"><span className="label flex items-center gap-1"><Sparkles size={12} />2 · Start from an example (adjust below)</span>
          <div className="mt-1 flex flex-wrap gap-2">
            {['Historical', 'Hypothetical'].map((g) => <span key={g} className="contents"><span className="self-center text-[11px] text-ti-brushed">{g}</span>
            {PRESETS.filter((p) => p.group === g).map((p) => <button key={p.name} onClick={() => { setS(p.s); }}
              className={`rounded-full border px-3 py-1.5 text-[12.5px] transition-colors ${active === p.name ? 'border-[#2A2D34] bg-[#2A2D34] text-white' : 'border-[#2A2D34]/15 bg-white text-ti-satin hover:border-[#2A2D34]/40'}`}>{p.name}</button>)}</span>)}
            <button onClick={reset} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[12.5px] text-ti-brushed hover:text-ti-plat"><RotateCcw size={12} />Reset</button>
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-12">
        {/* Step 3: shocks */}
        <div className="space-y-3 xl:sticky xl:top-4 xl:col-span-4 xl:self-start">
          <div className="label px-1">3 · Market moves</div>
          <Shock icon={<LineChart size={15} />} label="Stock markets" help="Move in equity prices" value={s.equity_pct} set={set('equity_pct')} min={-40} max={40} step={1} unit="%" />
          <Shock icon={<Landmark size={15} />} label="Interest rates" help="100bp = 1 percentage point" value={s.rate_bp} set={set('rate_bp')} min={-300} max={300} step={5} unit="bp" />
          <Shock icon={<Building2 size={15} />} label="Credit spreads" help="Extra yield investors demand on bonds" value={s.spread_bp} set={set('spread_bp')} min={-200} max={500} step={5} unit="bp" />
          <Shock icon={<Globe2 size={15} />} label="Foreign currencies vs USD" help="Value of non-USD holdings in dollars" value={s.fx_pct} set={set('fx_pct')} min={-30} max={30} step={1} unit="%" />
          <Shock icon={<Users size={15} />} label="Client redemptions" help="Share of assets clients withdraw after the move" value={s.redemption_pct} set={set('redemption_pct')} min={0} max={40} step={1} unit="%" />
          <div className="rounded-card border border-[#2A2D34]/10 bg-white p-3">
            <label className="block"><span className="text-[13px] font-medium text-ti-plat">One sector only</span>
              <select className="input mt-1.5 w-full" value={sector} onChange={(e) => setSector(e.target.value)}><option value="">No sector shock</option>{sectors.map((x) => <option key={x}>{x}</option>)}</select></label>
            {sector && <div className="mt-2"><Shock icon={<Banknote size={15} />} label={`${sector} move`} help="Applied on top of the market move" value={sectorShock} set={setSectorShock} min={-50} max={50} step={1} unit="%" /></div>}
          </div>
          <div className="flex gap-2 pt-1"><input className="input min-w-0 flex-1" placeholder="Name this scenario" value={name} onChange={(e) => setName(e.target.value)} aria-label="Scenario draft name" />
            <button className="btn-primary" disabled={!pid} onClick={async () => { await post('/scenarios', { ...body, name }); setName(''); qc.invalidateQueries({ queryKey: ['/scenarios'] }); }}><Save size={14} />Save</button></div>
        </div>

        {/* Results */}
        <div className="space-y-4 xl:col-span-8">
          <Q q={res}>{(r) => {
            const up = (r.pnl ?? 0) >= 0, flat = !r.pnl;
            const secs = [...r.by_security].filter((x: any) => x.pnl).sort((a: any, b: any) => a.pnl - b.pnl);
            const movers = [...secs.slice(0, 5), ...secs.slice(-5).filter((x: any) => !secs.slice(0, 5).includes(x))].filter((x: any, i, a) => a.indexOf(x) === i).sort((a: any, b: any) => a.pnl - b.pnl);
            const bySector = Object.entries(r.by_security.reduce((m: Record<string, number>, x: any) => { const k = x.SectorGICS ?? 'Unclassified'; m[k] = (m[k] ?? 0) + (x.pnl ?? 0); return m; }, {}))
              .map(([name, value]) => ({ name, value: value as number })).filter((x) => x.value).sort((a, b) => a.value - b.value);
            // Waterfall: baseline → each asset class's change → scenario value
            const ac = r.by_asset_class.map((a: any) => ({ name: a.name, d: a.scenario - a.baseline }));
            let run = r.baseline_value; const wfBase: number[] = [0], wfUp: (number | string)[] = [r.baseline_value], wfDown: (number | string)[] = ['-'];
            for (const a of ac) { const lo = Math.min(run, run + a.d); wfBase.push(lo); wfUp.push(a.d >= 0 ? a.d : '-'); wfDown.push(a.d < 0 ? -a.d : '-'); run += a.d; }
            wfBase.push(0); wfUp.push(r.scenario_value); wfDown.push('-');
            const wfCats = ['Today', ...ac.map((a: any) => a.name), 'After'];
            return (<>
              {/* Headline */}
              <section className={`card overflow-hidden p-0 ${flat ? '' : up ? 'border-pos/30' : 'border-neg/30'}`}>
                <div className="grid gap-4 p-5 md:grid-cols-[1fr_auto_1fr] md:items-center">
                  <div><div className="label">Value today</div><div className="num mt-1 text-[26px] text-ti-plat">{money(r.baseline_value)}</div></div>
                  <ArrowRight className="hidden text-ti-brushed md:block" />
                  <div><div className="label">Value in this scenario</div><div className="num mt-1 text-[26px] text-ti-plat">{money(r.scenario_value)}</div></div>
                </div>
                <div className={`flex flex-wrap items-center gap-3 border-t px-5 py-3 ${flat ? 'border-ti-gun bg-carbon/60' : up ? 'border-pos/20 bg-pos/5' : 'border-neg/20 bg-neg/5'}`}>
                  {flat ? <span className="text-[13px] text-ti-satin">No change yet. Pick an example or move a slider.</span> : <>
                    {up ? <TrendingUp className="text-pos" size={20} /> : <TrendingDown className="text-neg" size={20} />}
                    <span className={`num text-[22px] font-semibold ${tone(r.pnl)}`}>{money(r.pnl)}</span>
                    <span className={`num rounded-full px-2 py-0.5 text-[13px] font-medium ${up ? 'bg-pos/10 text-pos' : 'bg-neg/10 text-neg'}`}>{pct(r.pnl_pct)}</span>
                    <span className="text-[13px] text-ti-satin">estimated {up ? 'gain' : 'loss'} on current holdings</span></>}
                </div>
              </section>

              {r.metrics && <BusinessImpact m={r.metrics} />}

              <div className="grid gap-4 lg:grid-cols-2">
                <Card title="From today's value to the scenario" sub="How each asset class adds to or takes away from the total.">
                  <Chart height={260} option={{ legend: false, grid: { left: 8, right: 8, top: 16, bottom: 8, containLabel: true },
                    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any[]) => { const i = ps[0].dataIndex; if (i === 0) return `Today: ${money(r.baseline_value)}`; if (i === wfCats.length - 1) return `After: ${money(r.scenario_value)}`; return `${wfCats[i]}: ${money(ac[i - 1].d)}`; } },
                    xAxis: { type: 'category', data: wfCats, axisLabel: { interval: 0, fontSize: 10, overflow: 'truncate', width: 70 } }, yAxis: { type: 'value', scale: true, axisLabel: { formatter: compact } },
                    series: [{ type: 'bar', stack: 'w', silent: true, itemStyle: { color: 'transparent' }, data: wfBase },
                      { type: 'bar', stack: 'w', barMaxWidth: 40, data: wfUp.map((v, i) => ({ value: v, itemStyle: { color: i === 0 || i === wfCats.length - 1 ? color.gold : color.positive, borderRadius: 3 } })) },
                      { type: 'bar', stack: 'w', barMaxWidth: 40, data: wfDown.map((v) => ({ value: v, itemStyle: { color: color.negative, borderRadius: 3 } })) }] }} />
                </Card>
                <Card title="Impact by sector" sub="Estimated gain or loss in each sector.">
                  {bySector.length ? <Chart height={260} option={{ legend: false, grid: { left: 8, right: 16, top: 8, bottom: 8, containLabel: true }, tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: number) => money(v) },
                    xAxis: { type: 'value', axisLabel: { formatter: compact } }, yAxis: { type: 'category', data: bySector.map((x) => x.name), axisLabel: { width: 120, overflow: 'truncate', fontSize: 10 } },
                    series: [{ type: 'bar', barMaxWidth: 14, data: bySector.map((x) => ({ value: x.value, itemStyle: { color: x.value >= 0 ? color.positive : color.negative, borderRadius: 3 } })) }] }} />
                    : <p className="py-16 text-center text-[13px] text-ti-brushed">No sector impact for these inputs.</p>}
                </Card>
              </div>

              <Card title="Biggest winners and losers" sub="The holdings that would move most, in dollars.">
                {movers.length ? <Chart height={Math.max(200, movers.length * 26)} option={{ legend: false, grid: { left: 8, right: 16, top: 8, bottom: 8, containLabel: true },
                  tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: number) => money(v) }, xAxis: { type: 'value', axisLabel: { formatter: compact } },
                  yAxis: { type: 'category', data: movers.map((x: any) => x.LongName), axisLabel: { width: 180, overflow: 'truncate', fontSize: 10.5 } },
                  series: [{ type: 'bar', barMaxWidth: 14, data: movers.map((x: any) => ({ value: x.pnl, itemStyle: { color: x.pnl >= 0 ? color.positive : color.negative, borderRadius: 3 } })) }] }} />
                  : <p className="py-10 text-center text-[13px] text-ti-brushed">No holding changes value for these inputs.</p>}
              </Card>

              <Card title="Stress map" sub="Gain or loss (%) for combinations of stock-market and interest-rate moves, with your other inputs held. Outlined cell = closest to your current inputs.">
                {(() => {
                  const eqs = [...new Set(r.landscape.map((g: any) => g.equity_pct))] as number[], rts = [...new Set(r.landscape.map((g: any) => g.rate_bp))] as number[];
                  const near = (xs: number[], v: number) => xs.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
                  const ce = near(eqs, s.equity_pct), cr = near(rts, s.rate_bp);
                  const mx = Math.max(...r.landscape.map((g: any) => Math.abs(g.pnl_pct ?? 0)), 1);
                  return <Chart height={300} option={{ legend: false, grid: { left: 8, right: 8, top: 8, bottom: 30, containLabel: true },
                    tooltip: { trigger: 'item', formatter: (p: any) => `Stocks ${p.data[0]}% · Rates ${p.data[1]}bp<br/><b>${pct(p.data[2])}</b>` },
                    xAxis: { type: 'category', name: 'Stock market move %', nameLocation: 'middle', nameGap: 26, data: eqs.map(String) }, yAxis: { type: 'category', name: 'Rates bp', data: rts.map(String) },
                    visualMap: { show: false, min: -mx, max: mx, inRange: { color: [color.negative, '#FCA5A5', '#F7F6F2', '#86EFAC', color.positive] } },
                    series: [{ type: 'heatmap', itemStyle: { borderColor: '#fff', borderWidth: 2 },
                      data: r.landscape.map((g: any) => ({ value: [String(g.equity_pct), String(g.rate_bp), g.pnl_pct], itemStyle: g.equity_pct === ce && g.rate_bp === cr ? { borderColor: color.gold, borderWidth: 3 } : undefined })),
                      label: { show: true, color: color.platinum, fontSize: 10, formatter: (p: any) => (p.data.value?.[2] ?? p.data[2])?.toFixed(1) } }] }} />;
                })()}
              </Card>

              <Card>
                <Tabs tabs={['Holdings', 'How it is calculated', 'Saved scenarios']} value={detail} onChange={setDetail} />
                {detail === 'Holdings' && <><p className="mb-2 text-[12px] text-ti-brushed">Positions as of {date(r.as_of)}</p><DataTable rows={r.by_security} pageSize={10} cols={[{ key: 'LongName', label: 'Security' }, { key: 'AssetClassGroup', label: 'Asset class' }, { key: 'SectorGICS', label: 'Sector' },
                  { key: 'baseline', label: 'Today', num: true, render: (x: any) => money(x.baseline, false) }, { key: 'scenario', label: 'Scenario', num: true, render: (x: any) => money(x.scenario, false) },
                  { key: 'pnl', label: 'Gain / loss', num: true, render: (x: any) => <span className={tone(x.pnl)}>{money(x.pnl, false)}</span> }]} /></>}
                {detail === 'How it is calculated' && <ul className="list-disc space-y-1.5 pl-5 text-[12.5px] text-ti-satin">{[...r.assumptions, ...(r.metrics?.notes ?? [])].map((a: string) => <li key={a}>{a}</li>)}
                  <li>The example buttons only fill in the sliders; they are illustrations, not forecasts.</li></ul>}
                {detail === 'Saved scenarios' && <Q q={saved}>{(d) => <DataTable search={false} rows={d.map((x) => ({ ...x, ...JSON.parse(x.result_json) }))} cols={[{ key: 'name', label: 'Name' }, { key: 'portfolio_code', label: 'Portfolio' },
                  { key: 'pnl', label: 'Gain / loss', num: true, render: (x: any) => <span className={tone(x.pnl)}>{money(x.pnl)}</span> }, { key: 'pnl_pct', label: '%', num: true, render: (x: any) => pct(x.pnl_pct) }, { key: 'created_at', label: 'Saved', render: (x: any) => x.created_at ? new Date(x.created_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '' }]} />}</Q>}
              </Card>
            </>);
          }}</Q>
        </div>
      </div>
    </div>
  );
}
