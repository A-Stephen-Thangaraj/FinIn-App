import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApi } from '../../services/api';
import { Card, PageHeader, Q, Stat } from '../../components/common/ui';
import { DataTable } from '../../components/common/DataTable';
import { Chart, Bars } from '../../components/charts/Chart';
import { pct, tone, date, money } from '../../services/format';
import { color } from '../../styles/tokens';

const P = [['MTD', 'Net_Mtd'], ['QTD', 'Net_Qtd'], ['YTD', 'Net_Ytd'], ['1M', 'Net_1_Month'], ['3M', 'Net_3_Month'], ['6M', 'Net_6_Month'], ['1Y', 'Net_12_Month'], ['3Y', 'Net_3_Year'], ['5Y', 'Net_5_Year']];

export default function Performance({ embedded = false }: { embedded?: boolean }) {
  const q = useApi<any>('/performance'); const nav = useNavigate();
  return (
    <div>
      {!embedded && <PageHeader title="Performance Analytics" sub="Net returns as published in FactAUM_Performance; aggregates are AUM-weighted, never summed." />}
      <Q q={q}>{(d) => (
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 xl:col-span-2 xl:grid-cols-9">
            {P.map(([l, k]) => <Stat key={k} label={`${l} (AUM-wtd)`} value={<span className={tone(d.aggregate[k])}>{pct(d.aggregate[k])}</span>} />)}
          </div>
          <p className="text-[12px] text-ti-brushed xl:col-span-2">{d.methodology}</p>
          <Card title="Portfolio returns" sub="Click a row for detail" className="xl:col-span-2">
            <DataTable rows={d.portfolios} onRow={(r) => nav(`/portfolios/${r.PortfolioKey}`)} cols={[{ key: 'PortfolioCode', label: 'Code' }, { key: 'LongName', label: 'Portfolio' },
              ...P.map(([l, k]) => ({ key: k, label: l, num: true, render: (r: any) => <span className={tone(r[k])}>{pct(r[k])}</span> }))]} />
          </Card>
          <Card title="Share class: gross vs net YTD" sub="FactShare_Class_Performance (latest)">
            <Chart option={{ tooltip: { valueFormatter: (v: number) => pct(v) }, xAxis: { type: 'category', data: d.share_classes.map((s: any) => s.name), axisLabel: { rotate: 35, width: 90, overflow: 'truncate' } }, yAxis: { type: 'value', axisLabel: { formatter: '{value}%' } },
              series: [{ name: 'Gross YTD', type: 'bar', data: d.share_classes.map((s: any) => s.gross_ytd), itemStyle: { color: color.lightTitanium } }, { name: 'Net YTD', type: 'bar', data: d.share_classes.map((s: any) => s.net_ytd), itemStyle: { color: color.gold } },
                { name: 'Benchmark YTD', type: 'line', data: d.share_classes.map((s: any) => s.bm_ytd), lineStyle: { type: 'dashed', color: color.brushed }, itemStyle: { color: color.brushed } }] }} height={300} />
          </Card>
          <Card title="Attribution by sector" sub={`RptPerformanceAttribution · ${date(d.attribution[0]?.date)} · average monthly return by sector`}>
            <Bars signed valueFmt={(v) => `${v.toFixed(2)}%`} data={Object.values(d.attribution.reduce((a: any, r: any) => { const s = r.sector ?? 'Unclassified'; a[s] = a[s] ?? { name: s, sum: 0, n: 0 }; if (r.ret_m != null) { a[s].sum += r.ret_m; a[s].n++; } return a; }, {}))
              .map((x: any) => ({ name: x.name, value: x.n ? x.sum / x.n : null })).sort((a: any, b: any) => (b.value ?? 0) - (a.value ?? 0))} height={300} />
          </Card>
          <Card title="Best securities (YTD)"><DataTable search={false} pageSize={10} rows={d.best} cols={secCols} /></Card>
          <Card title="Worst securities (YTD)"><DataTable search={false} pageSize={10} rows={d.worst} cols={secCols} /></Card>
          <Card title="Peer comparison" sub="RptPortfolioPeerComparison" className="xl:col-span-2">
            <DataTable rows={d.peers} cols={[{ key: 'PortfolioCode', label: 'Portfolio' }, { key: 'FundName', label: 'Peer fund' }, { key: 'Ticker', label: 'Ticker' }, { key: 'NetAssetValue', label: 'NAV', num: true, render: (r: any) => money(r.NetAssetValue) },
              ...['Return1M', 'Return3M', 'Return1Y', 'Return3Y', 'Return5Y'].map((k) => ({ key: k, label: k.replace('Return', ''), num: true, render: (r: any) => <span className={tone(r[k])}>{pct(r[k])}</span> }))]} />
          </Card>
        </div>)}</Q>
    </div>
  );
}
const secCols = [{ key: 'name', label: 'Security' }, { key: 'ticker', label: 'Ticker' }, { key: 'portfolio', label: 'Portfolio' }, { key: 'ytd', label: 'YTD', num: true, render: (r: any) => <span className={tone(r.ytd)}>{pct(r.ytd)}</span> }];

export function Benchmarks() {
  const q = useApi<any>('/performance'); const [pickB, setPickB] = useState<string[] | null>(null);
  return (
    <div>
      <PageHeader title="Benchmark Analysis" sub="Portfolio returns compared to their primary benchmark on identical periods." />
      <Q q={q}>{(d) => {
        const codes = [...new Set(d.benchmarks.map((b: any) => b.code))] as string[];
        const nameOf = (c: string) => d.benchmarks.find((b: any) => b.code === c).name;
        const shown = pickB ?? codes.slice(0, 2);
        const months = [...new Set(d.benchmarks.map((b: any) => b.date.slice(0, 7)))] as string[];
        const latest = codes.map((c) => d.benchmarks.filter((b: any) => b.code === c).at(-1));
        const rows = d.portfolios.map((p: any) => ({ ...p, rel1: p.Net_1_Month != null && p.Bm_1_Month != null ? p.Net_1_Month - p.Bm_1_Month : null, rel12: p.Net_12_Month != null && p.Bm_12_Month != null ? p.Net_12_Month - p.Bm_12_Month : null }));
        return (<div className="grid gap-4 xl:grid-cols-2">
          <Card title="Benchmark 1-month returns over time" sub="Pick up to 3 benchmarks to compare" className="xl:col-span-2">
            <div className="mb-3 flex flex-wrap gap-1.5">
              {codes.map((c) => { const on = shown.includes(c); return (
                <button key={c} onClick={() => setPickB(on ? shown.filter((x) => x !== c) : [...shown, c].slice(-3))}
                  className={`rounded-full border px-3 py-1 text-[12px] transition-colors ${on ? 'border-gold bg-gold text-white' : 'border-ti-gun text-ti-satin hover:border-ti-brushed'}`}>{nameOf(c)}</button>); })}
            </div>
            <Chart height={300} option={{ tooltip: { valueFormatter: (v: number) => pct(v) }, grid: { left: 48, right: 16, top: 32, bottom: 28 },
              xAxis: { type: 'category', boundaryGap: false, data: months.map((m) => new Date(m + '-01').toLocaleDateString('en-US', { month: 'short', year: '2-digit' })) },
              yAxis: { type: 'value', axisLabel: { formatter: '{value}%' } },
              series: shown.map((c, i) => ({ name: nameOf(c), type: 'line', smooth: true, symbol: 'none', data: d.benchmarks.filter((b: any) => b.code === c).map((b: any) => b.r1m),
                lineStyle: { width: 2.5, color: ['#2A2D34', '#8A8F99', '#D97706'][i] }, itemStyle: { color: ['#2A2D34', '#8A8F99', '#D97706'][i] },
                ...(i === 0 ? { markLine: { silent: true, symbol: 'none', data: [{ yAxis: 0 }], lineStyle: { color: '#8A8F99', type: 'dashed' }, label: { show: false } } } : {}) })) }} /></Card>
          <Card title="Latest benchmark returns"><DataTable search={false} rows={latest} cols={[{ key: 'name', label: 'Benchmark' }, ...['r1m', 'r3m', 'r1y', 'r3y', 'r5y'].map((k) => ({ key: k, label: k.slice(1).toUpperCase(), num: true, render: (r: any) => <span className={tone(r[k])}>{pct(r[k])}</span> }))]} /></Card>
          <Card title="Relative return by portfolio"><DataTable pageSize={9} rows={rows} cols={[{ key: 'PortfolioCode', label: 'Portfolio' }, { key: 'BenchMarkName', label: 'Benchmark' },
            { key: 'rel1', label: '1M rel.', num: true, render: (r: any) => <span className={tone(r.rel1)}>{pct(r.rel1)}</span> }, { key: 'rel12', label: '1Y rel.', num: true, render: (r: any) => <span className={tone(r.rel12)}>{pct(r.rel12)}</span> }]} /></Card>
        </div>);
      }}</Q>
    </div>
  );
}
