import { lazy, Suspense, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ReactECharts from 'echarts-for-react';
import { Briefcase, Users, Wallet, Receipt, ShieldAlert, ArrowUpRight, ArrowDownRight, ChevronRight, AlertTriangle, AlertCircle, Info } from 'lucide-react';
import { useApi } from '../../services/api';
import { Card, Q, Loading, Tip, PageHeader, Select } from '../../components/common/ui';
import type { KpiT } from '../../components/financial/Kpi';
import { Chart, Bars, compact } from '../../components/charts/Chart';
import { money, pct, tone, date, fmtBy, num } from '../../services/format';

const WorldMap = lazy(() => import('../../components/charts/WorldMap'));
const G = '#2A2D34';
const STONE = ['#2A2D34', '#525660', '#8A8F99', '#B9B6AC', '#D6D3CA', '#3A3E47', '#6E737E', '#A6ABB2', '#C8C5BA', '#E2E0D8'];
const delta = (k?: KpiT) => (k?.change == null ? null : k.change_type === 'pct' ? pct(k.change) : k.format === 'currency' ? money(k.change) : num(k.change));

export default function Dashboard() {
  const [f, setF] = useState({ as_of: '', strategy: '', group: '' });
  const nav = useNavigate();
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const filters = useApi<any>('/dashboard/filters');
  const ov = useApi<{ as_of: string; kpis: KpiT[] }>(`/dashboard/overview?${qs}`);
  const hist = useApi<any[]>(`/dashboard/aum-history?${new URLSearchParams(Object.entries({ strategy: f.strategy, group: f.group }).filter(([, v]) => v))}`);
  const alloc = useApi<any>('/dashboard/allocation');
  const pfs = useApi<any>('/portfolios');
  const ins = useApi<any[]>('/dashboard/insights');
  const ranked = (pfs.data?.items ?? []).filter((p: any) => p.relative != null);
  const k = Object.fromEntries((ov.data?.kpis ?? []).map((x) => [x.id, x])) as Record<string, KpiT>;
  const set = (key: string) => (v: string) => setF({ ...f, [key]: v });

  return (
    <div className="space-y-5">
      <PageHeader title="Executive Dashboard" sub={<>Historical warehouse snapshot · data as of <span className="num">{date(ov.data?.as_of)}</span> · not live market data</>}
        actions={filters.data && (<>
          <label className="flex flex-col gap-1"><span className="label">As-of date</span>
            <select className="input py-1.5" value={f.as_of} onChange={(e) => set('as_of')(e.target.value)}>
              {filters.data.dates.map((d: string) => <option key={d} value={d}>{date(d)}</option>)}</select></label>
          <Select label="Strategy" value={f.strategy} onChange={set('strategy')} options={filters.data.strategies} />
          <Select label="Group" value={f.group} onChange={set('group')} options={filters.data.groups} />
        </>)} />

      {/* KPI cards */}
      <Q q={ov} rows={1}>{() => (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
          {['active', 'clients', 'cash', 'fees', 'alerts'].map((id) => k[id] && <Tile key={id} k={k[id]} all={k} />)}
        </div>)}</Q>

      {/* Hero: allocation on left, AUM headline + trend on graphite on right */}
      <div className="grid gap-5 xl:grid-cols-12">
        <Card title="Asset allocation" sub="Client portfolios, latest positions" className="xl:col-span-4">
          <Q q={alloc}>{(a) => { const tot = a.asset_class.reduce((t: number, x: any) => t + x.value, 0); return (
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] items-center gap-4">
              <div className="relative">
                <Chart height={240} option={{ legend: false, tooltip: { trigger: 'item', valueFormatter: (v: number) => money(v) },
                  series: [{ type: 'pie', radius: ['62%', '96%'], center: ['50%', '50%'], padAngle: 2, itemStyle: { borderRadius: 4 }, label: { show: false },
                    data: a.asset_class.map((x: any, i: number) => ({ ...x, itemStyle: { color: STONE[i % STONE.length] } })) }] }} />
                <div className="pointer-events-none absolute inset-0 grid place-items-center text-center"><div><div className="text-[11px] text-ti-brushed">Total</div><div className="num text-[18px] font-medium">${compact(tot)}</div></div></div>
              </div>
              <ul className="space-y-3">{a.asset_class.map((x: any, i: number) => (
                <li key={x.name} className="text-[12.5px]"><div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: STONE[i % STONE.length] }} />{x.name}</span>
                  <span className="num font-medium">{((x.value / tot) * 100).toFixed(1)}%</span></div>
                  <div className="num mt-0.5 pl-[18px] text-[11px] text-ti-brushed">{money(x.value)}</div></li>))}</ul>
            </div>); }}</Q>
        </Card>
        <section className="relative overflow-hidden rounded-card bg-[#2A2D34] p-6 text-[#ECEBE6] shadow-[0_20px_40px_-20px_rgba(42,45,52,.6)] xl:col-span-8 !p-5">
          {ov.isLoading ? <Loading /> : (<>
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div>
                <div className="flex items-center gap-1.5 text-[13px] text-[#A6ABB2]">Total assets under management {k.aum && <Tip text={k.aum.definition} />}</div>
                <div className="num mt-2 text-[32px] font-medium leading-none tracking-tight text-white">{fmtBy(k.aum?.format ?? 'currency', k.aum?.value ?? null)}</div>
                <Change k={k.aum} dark />
              </div>
              <div className="grid grid-cols-3 gap-px overflow-hidden rounded-xl bg-white/10">
                {[k.flows, k.ytd, k.rel].filter(Boolean).map((x) => (
                  <Link key={x.id} to={x.link} className="bg-[#2A2D34] px-4 py-2 transition-colors hover:bg-[#33363E]">
                    <div className="text-[11.5px] text-[#A6ABB2]">{x.label}</div>
                    <div className="num mt-0.5 text-[18px] text-white">{fmtBy(x.format, x.value)}</div>
                    <div className="max-w-[180px] truncate text-[11px] text-[#8A8F99]" title={x.comparison}>{delta(x) ?? x.comparison}</div>
                  </Link>))}
              </div>
            </div>
            <Q q={hist}>{(h) => <ReactECharts style={{ height: 80, marginTop: 4 }} opts={{ renderer: 'canvas' }} option={{
              grid: { left: 0, right: 0, top: 10, bottom: 22 }, tooltip: { trigger: 'axis', valueFormatter: (v: number) => money(v), backgroundColor: '#fff', textStyle: { color: G } },
              xAxis: { type: 'category', boundaryGap: false, data: h.map((r) => r.date.slice(0, 7)), axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: '#8A8F99', fontSize: 11 } },
              yAxis: { type: 'value', scale: true, show: false },
              series: [{
                name: 'Total AUM', type: 'line', smooth: true, symbol: 'none', data: h.map((r) => r.aum), lineStyle: { color: '#ECEBE6', width: 2 },
                areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(236,235,230,.28)' }, { offset: 1, color: 'rgba(236,235,230,0)' }] } }
              },
              { name: 'Cash AUM', type: 'line', smooth: true, symbol: 'none', data: h.map((r) => r.cash_aum), lineStyle: { color: '#8A8F99', type: 'dashed', width: 1.2 } }]
            }} />}</Q>
          </>)}
        </section>
      </div>

      {/* Flows + relative performance */}
      <div className="grid gap-5 xl:grid-cols-12">
        <Card title="Fund flows" sub="Period totals and net flow by month" className="xl:col-span-7">
          <Q q={hist}>{(h) => <Flows rows={h} />}</Q>
        </Card>
        <Card title="Portfolio vs benchmark" sub="1-month net return relative to primary benchmark" className="xl:col-span-5">
          <Q q={pfs}>{() => <BeatRate rows={ranked} />}</Q>
        </Card>
      </div>

      {/* Where the money is */}
      <div className="grid gap-5 xl:grid-cols-12">
        <Card title="Geographic exposure" sub="Darker = more AUM · click a country" className="xl:col-span-7">
          <Q q={alloc}>{(a) => (
            <div className="grid gap-4 md:grid-cols-[1fr_200px]">
              <Suspense fallback={<Loading />}><WorldMap data={a.country} height={300} onSelect={(c) => nav(`/risk?country=${encodeURIComponent(c.name)}`)} /></Suspense>
              <ul className="space-y-2.5 self-center">{a.country.slice(0, 7).map((c: any) => (
                <li key={c.name} className="text-[12.5px]"><div className="flex justify-between"><span>{c.name}</span><span className="num text-ti-satin">{pct(c.weight, 1, false)}</span></div>
                  <div className="mt-1 h-1 rounded-full bg-[#ECEBE6]"><div className="h-1 rounded-full bg-[#2A2D34]" style={{ width: `${Math.min(100, c.weight ?? 0)}%` }} /></div></li>))}</ul>
            </div>)}</Q>
        </Card>
        <Card title="Sector allocation" sub="Share of client market value" className="xl:col-span-5">
          <Q q={alloc}>{(a) => <Chart height={280} option={{
            legend: false, tooltip: { trigger: 'item', valueFormatter: (v: number) => money(v) },
            series: [{
              type: 'treemap', roam: false, nodeClick: false, breadcrumb: { show: false }, width: '100%', height: '100%',
              data: a.sector.map((s: any, i: number) => ({ ...s, itemStyle: { color: STONE[i % STONE.length], borderColor: '#fff', borderWidth: 2, gapWidth: 2 } })),
              label: { fontSize: 11, formatter: (p: any) => `${p.name}\n${p.data.weight?.toFixed(1)}%`, color: '#fff' }
            }]
          }} />}</Q>
        </Card>
      </div>

      {/* Leaders, laggards, holdings */}
      <div className="grid gap-5 xl:grid-cols-12">
        <Card title="Leaders & laggards" sub="1-month net return relative to primary benchmark" className="xl:col-span-7">
          {pfs.isLoading ? <Loading rows={2} /> : (
            <div className="grid gap-5 md:grid-cols-2">
              <Rank title="Outperforming" up rows={[...ranked].sort((a, b) => b.relative - a.relative).slice(0, 5)} onPick={(id) => nav(`/portfolios/${id}`)} />
              <Rank title="Underperforming" rows={[...ranked].sort((a, b) => a.relative - b.relative).slice(0, 5)} onPick={(id) => nav(`/portfolios/${id}`)} />
            </div>)}
        </Card>
        <Card title="Largest holdings" sub="Aggregated across client portfolios" className="xl:col-span-5">
          <Q q={alloc}>{(a) => <Bars data={a.top_holdings.slice(0, 8).map((t: any) => ({ name: t.ticker ?? t.name, value: t.value }))} height={210} />}</Q>
        </Card>
      </div>

      <Card title="Risk alerts & insights" sub="Deterministic rules on warehouse data">
        <Q q={ins}>{(i) => <Alerts items={i.slice(0, 6)} />}</Q>
      </Card>
    </div>
  );
}

function Change({ k, dark }: { k?: KpiT; dark?: boolean }) {
  const d = delta(k); if (!k) return null;
  const up = (k.change ?? 0) >= 0; const I = up ? ArrowUpRight : ArrowDownRight;
  return (
    <div className={`mt-2 flex items-center gap-2 text-[12.5px] ${dark ? 'text-[#A6ABB2]' : 'text-ti-satin'}`}>
      {d && <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-medium ${dark ? 'bg-white/10 text-white' : up ? 'bg-pos/10 text-pos' : 'bg-neg/10 text-neg'}`}><I size={12} />{d}</span>}
      {k.comparison}
    </div>
  );
}

const TILE_ICON: Record<string, any> = { active: Briefcase, clients: Users, cash: Wallet, fees: Receipt, alerts: ShieldAlert };

// All tiles share the light outlined surface; each keeps its own mini visual.
const TILE_SKIN = { shell: 'bg-white border-[#2A2D34]/10', chip: 'bg-[#F4F3EF] text-[#2A2D34] ring-1 ring-[#2A2D34]/10', label: 'text-ti-satin' };

const miniBars = (data: number[], color: string, last: string) => ({
  grid: { left: 0, right: 0, top: 2, bottom: 0 }, xAxis: { type: 'category', show: false },
  yAxis: { type: 'value', show: false, min: (v: any) => v.min - (v.max - v.min || v.min || 1) * 0.6 },
  series: [{ type: 'bar', barWidth: '62%', data: data.map((v, i) => ({ value: v, itemStyle: { color: i === data.length - 1 ? last : color, borderRadius: [2, 2, 0, 0] } })) }], animation: false
});

function Tile({ k, all }: { k: KpiT; all: Record<string, KpiT> }) {
  const I = TILE_ICON[k.id] ?? Briefcase; const d = delta(k); const up = (k.change ?? 0) >= 0;
  const alert = k.id === 'alerts'; const hot = alert && (k.value ?? 0) > 0;
  const s = TILE_SKIN;
  const dark = false;
  const ratio = all.active?.value && k.value ? (all.active.value as number) / (k.value as number) : null;

  return (
    <Link to={k.link} className={`group relative flex flex-col gap-4 rounded-card border p-4 shadow-[0_1px_2px_rgba(42,45,52,.04)] transition-all hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-12px_rgba(42,45,52,.35)] ${s.shell}`}>
      <div className="flex items-center gap-2.5">
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${s.chip}`}><I size={15} /></span>
        <span className={`min-w-0 flex-1 text-[12.5px] font-medium leading-tight ${s.label}`} title={k.label}>{k.label}</span>
        <Tip text={k.definition} align="end" />
      </div>
      <div className={`num text-[26px] leading-none tracking-tight ${dark ? 'text-white' : hot ? 'text-neg' : ''}`}>{fmtBy(k.format, k.value)}</div>
      <div className="mt-auto flex items-end justify-between gap-2">
        {d ? <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11.5px] font-medium ${dark ? 'bg-white/10 text-white' : up ? 'bg-pos/10 text-pos' : 'bg-neg/10 text-neg'}`}>{up ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}{d}</span>
          : alert ? <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-medium ${hot ? 'bg-neg/10 text-neg' : 'bg-pos/10 text-pos'}`}>{hot ? 'Needs review' : 'All clear'}</span>
          : k.id === 'clients' && ratio ? <span className="text-[11.5px] text-[#525660]"><span className="num font-medium text-[#2A2D34]">{ratio.toFixed(2)}</span> portfolios per client</span>
          : <span className={`text-[11.5px] ${dark ? 'text-[#A6ABB2]' : 'text-ti-brushed'}`}>{k.comparison}</span>}

        {k.id === 'active' && k.spark.length > 1 && <ReactECharts style={{ height: 28, width: 64 }} opts={{ renderer: 'svg' }} option={miniBars(k.spark, '#D6D3CA', '#2A2D34')} />}
        {k.id === 'fees' && k.spark.length > 1 && <ReactECharts style={{ height: 28, width: 72 }} opts={{ renderer: 'svg' }} option={miniBars(k.spark, '#D6D3CA', '#2A2D34')} />}
        {k.id === 'cash' && k.spark.length > 1 && <ReactECharts style={{ height: 30, width: 76 }} opts={{ renderer: 'svg' }} option={{
          grid: { left: 0, right: 0, top: 2, bottom: 0 }, xAxis: { type: 'category', show: false, boundaryGap: false }, yAxis: { type: 'value', show: false, scale: true },
          series: [{ type: 'line', data: k.spark, smooth: true, symbol: 'none', lineStyle: { color: up ? '#16A34A' : '#DC2626', width: 1.5 },
            areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: up ? 'rgba(22,163,74,.22)' : 'rgba(220,38,38,.18)' }, { offset: 1, color: 'rgba(255,255,255,0)' }] } } }], animation: false
        }} />}
      </div>
    </Link>
  );
}

// Totals strip + running net flow: one bad month reads as a step, not a spike that flattens everything else.
function Flows({ rows }: { rows: any[] }) {
  const inT = rows.reduce((s, r) => s + (r.flows_in ?? 0), 0), outT = rows.reduce((s, r) => s + (r.flows_out ?? 0), 0);
  const byMonth = Object.fromEntries(rows.map((r) => [r.date.slice(0, 7), r]));
  const years = [...new Set(rows.map((r) => r.date.slice(0, 4)))].sort();
  const maxAbs = Math.max(...rows.map((r) => Math.abs(r.net_flows ?? 0)), 1);
  const best = rows.reduce((a, r) => (r.net_flows > a.net_flows ? r : a), rows[0]), worst = rows.reduce((a, r) => (r.net_flows < a.net_flows ? r : a), rows[0]);
  const stats = [
    { l: 'Inflows', v: money(inT), c: '' }, { l: 'Outflows', v: money(-outT), c: '' }, { l: 'Net', v: money(inT - outT), c: tone(inT - outT) },
    { l: 'Best month', v: money(best?.net_flows), s: best?.date.slice(0, 7), c: 'text-pos' }, { l: 'Worst month', v: money(worst?.net_flows), s: worst?.date.slice(0, 7), c: 'text-neg' },
  ];
  return (
    <div className="flex h-[280px] flex-col">
      <div className="grid grid-cols-5 gap-px overflow-hidden rounded-xl border border-[#2A2D34]/10 bg-[#2A2D34]/10">
        {stats.map((x) => (
          <div key={x.l} className="bg-[#FAFAF8] px-3 py-2">
            <div className="text-[11px] text-ti-brushed">{x.l}</div>
            <div className={`num mt-0.5 truncate text-[15px] ${x.c}`}>{x.v}</div>
            <div className="num text-[10.5px] text-ti-brushed">{x.s ?? ' '}</div>
          </div>))}
      </div>
      <div className="mt-4 flex min-h-0 flex-1 flex-col gap-1.5">
        <div className="grid grid-cols-[36px_repeat(12,minmax(0,1fr))] gap-1.5 text-[10.5px] text-ti-brushed">
          <span />{MONTHS.map((m) => <span key={m} className="text-center">{m}</span>)}
        </div>
        {years.map((y) => (
          <div key={y} className="grid flex-1 grid-cols-[36px_repeat(12,minmax(0,1fr))] gap-1.5">
            <span className="num self-center text-[11px] text-ti-satin">{y}</span>
            {MONTHS.map((_, i) => {
              const r = byMonth[`${y}-${String(i + 1).padStart(2, '0')}`];
              if (!r) return <span key={i} className="rounded-md bg-[#F4F3EF]" />;
              const v = r.net_flows ?? 0; const a = 0.12 + 0.78 * Math.sqrt(Math.abs(v) / maxAbs);
              return (
                <span key={i} title={`${r.date.slice(0, 7)}\nInflows ${money(r.flows_in)}\nOutflows ${money(-r.flows_out)}\nNet ${money(v)}`}
                  className={`grid cursor-default place-items-center rounded-md text-[10.5px] font-medium transition-transform hover:scale-105 ${a > 0.5 ? 'text-white' : v >= 0 ? 'text-[#166534]' : 'text-[#991B1B]'}`}
                  style={{ background: v >= 0 ? `rgba(22,163,74,${a})` : `rgba(220,38,38,${a})` }}>
                  <span className="num">{compact(v)}</span>
                </span>);
            })}
          </div>))}
        <div className="mt-1 flex items-center justify-end gap-3 text-[10.5px] text-ti-brushed">
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#16A34A]" />Net inflow</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#DC2626]" />Net outflow</span>
          <span>Darker = larger</span>
        </div>
      </div>
    </div>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Hit rate headline + how far portfolios sit from their benchmark, bucketed in 0.5pt steps.
const BUCKETS = [
  { label: '< −1.5', lo: -Infinity, hi: -1.5 }, { label: '−1.5', lo: -1.5, hi: -1 }, { label: '−1', lo: -1, hi: -0.5 }, { label: '−0.5', lo: -0.5, hi: 0 },
  { label: '+0', lo: 0, hi: 0.5 }, { label: '+0.5', lo: 0.5, hi: 1 }, { label: '+1', lo: 1, hi: 1.5 }, { label: '> +1.5', lo: 1.5, hi: Infinity },
];

function BeatRate({ rows }: { rows: any[] }) {
  if (!rows.length) return <p className="text-[13px] text-ti-brushed">No portfolios with a benchmark.</p>;
  const rel = rows.map((r) => r.relative as number).sort((a, b) => a - b);
  const out = rel.filter((v) => v >= 0).length; const rate = (out / rel.length) * 100;
  const median = rel[Math.floor(rel.length / 2)];
  const counts = BUCKETS.map((b) => rel.filter((v) => v >= b.lo && v < b.hi).length);
  return (
    <div className="flex h-[280px] flex-col">
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="num text-[34px] leading-none tracking-tight">{rate.toFixed(0)}%</div>
          <div className="mt-1.5 text-[12px] text-ti-satin"><span className="num font-medium text-[#2A2D34]">{out}</span> of <span className="num">{rel.length}</span> portfolios beat their benchmark</div>
        </div>
        <div className="text-right">
          <div className="label">Median gap</div>
          <div className={`num mt-1 text-[16px] ${tone(median)}`}>{pct(median)}</div>
        </div>
      </div>
      <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-[#D6D3CA]"><div className="rounded-full bg-[#2A2D34]" style={{ width: `${rate}%` }} /></div>
      <div className="mt-1 flex justify-between text-[11px] text-ti-brushed"><span>Outperforming</span><span>Underperforming {rel.length - out}</span></div>
      <div className="min-h-0 flex-1">
        <Chart height={170} option={{
          legend: false, grid: { left: 0, right: 0, top: 18, bottom: 20 },
          tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps: any) => { const b = BUCKETS[ps[0].dataIndex];
            const range = b.lo === -Infinity ? `below −1.5%` : b.hi === Infinity ? `above +1.5%` : `${pct(b.lo)} to ${pct(b.hi)}`; return `${range}<br/><b>${ps[0].value}</b> portfolios`; } },
          xAxis: { type: 'category', data: BUCKETS.map((b) => b.label), axisTick: { show: false }, axisLine: { lineStyle: { color: '#D6D3CA' } }, axisLabel: { color: '#8A8F99', fontSize: 10.5 } },
          yAxis: { type: 'value', show: false },
          series: [{
            type: 'bar', barCategoryGap: '18%', label: { show: true, position: 'top', color: '#525660', fontSize: 11, formatter: (p: any) => (p.value ? p.value : '') },
            data: counts.map((c, i) => ({ value: c, itemStyle: { color: BUCKETS[i].lo >= 0 ? G : '#C8C5BA', borderRadius: [4, 4, 0, 0] } })),
          }]
        }} />
      </div>
    </div>
  );
}

function Rank({ title, rows, up, onPick }: { title: string; rows: any[]; up?: boolean; onPick: (id: number) => void }) {
  const max = Math.max(...rows.map((r) => Math.abs(r.relative)), 0.01);
  return (
    <div>
      <div className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-ti-satin">{up ? <ArrowUpRight size={13} className="text-pos" /> : <ArrowDownRight size={13} className="text-neg" />}{title}</div>
      <ul className="space-y-1">{rows.map((r) => (
        <li key={r.id}><button onClick={() => onPick(r.id)} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-[#F4F3EF]">
          <span className="w-14 shrink-0 text-[12px] font-medium">{r.code}</span>
          <span className="h-1.5 flex-1 rounded-full bg-[#ECEBE6]"><span className={`block h-1.5 rounded-full ${up ? 'bg-[#2A2D34]' : 'bg-[#B9B6AC]'}`} style={{ width: `${(Math.abs(r.relative) / max) * 100}%` }} /></span>
          <span className={`num w-16 shrink-0 text-right text-[12px] ${tone(r.relative)}`}>{pct(r.relative)}</span>
        </button></li>))}</ul>
    </div>
  );
}

function Alerts({ items }: { items: any[] }) {
  if (!items.length) return <p className="text-[13px] text-ti-brushed">No rules triggered for this snapshot.</p>;
  return (
    <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
      {items.map((i, n) => {
        const hi = i.severity === 'High'; const I = hi ? AlertTriangle : i.severity === 'Medium' ? AlertCircle : Info; return (
          <li key={n}><Link to={i.link} className="flex h-full items-start gap-3 rounded-xl border border-[#2A2D34]/10 bg-[#F7F6F2] p-3 transition-colors hover:border-[#2A2D34]/40">
            <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full ${hi ? 'bg-[#FEE2E2] text-[#DC2626]' : 'bg-[#FEF3C7] text-[#B45309]'}`}><I size={14} /></span>
            <span className="min-w-0 flex-1"><span className="block text-[13px] font-medium">{i.title}</span><span className="line-clamp-2 block text-[12px] text-ti-satin">{i.explanation}</span></span>
            <ChevronRight size={15} className="mt-1 shrink-0 text-ti-brushed" />
          </Link></li>);
      })}
    </ul>
  );
}
