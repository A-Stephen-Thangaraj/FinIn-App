import type { ReactNode } from 'react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApi } from '../../services/api';
import { Card, PageHeader, Q, Stat } from '../../components/common/ui';
import { DataTable } from '../../components/common/DataTable';
import { Chart, goldArea } from '../../components/charts/Chart';
import { money, num, pct, tone, date } from '../../services/format';
import { color } from '../../styles/tokens';

export default function Securities() {
  const [ac, setAc] = useState(''); const nav = useNavigate();
  const q = useApi<any[]>(`/securities${ac ? `?asset_class=${encodeURIComponent(ac)}` : ''}`);
  return (
    <div>
      <PageHeader title="Security Explorer" sub="DimSecurity with latest RptSecurityAnalytics"
        actions={<label className="flex flex-col gap-1"><span className="label">Asset class</span><select className="input py-1.5" value={ac} onChange={(e) => setAc(e.target.value)}>
          <option value="">All</option>{['Equity', 'Fixed Income', 'Funds & ETFs', 'Cash & Equivalents'].map((x) => <option key={x}>{x}</option>)}</select></label>} />
      <Card><Q q={q}>{(d) => <DataTable rows={d} pageSize={20} onRow={(r) => nav(`/securities/${r.id}`)} cols={[
        { key: 'name', label: 'Security' }, { key: 'ticker', label: 'Ticker' }, { key: 'asset_class', label: 'Asset class' }, { key: 'sector', label: 'Sector' }, { key: 'country', label: 'Country' }, { key: 'currency', label: 'Ccy' },
        { key: 'price', label: 'Price', num: true, render: (r: any) => num(r.price, 2) }, { key: 'PE', label: 'P/E', num: true, render: (r: any) => num(r.PE, 1) },
        { key: 'DividendYield', label: 'Div. yld', num: true, render: (r: any) => pct(r.DividendYield, 2, false) }, { key: 'Beta', label: 'Beta', num: true, render: (r: any) => num(r.Beta, 2) },
        { key: 'ModifiedDur', label: 'Dur', num: true, render: (r: any) => num(r.ModifiedDur, 2) }, { key: 'YTM', label: 'YTM', num: true, render: (r: any) => pct(r.YTM, 2, false) },
        { key: 'ret_12m', label: '12M', num: true, render: (r: any) => <span className={tone(r.ret_12m)}>{pct(r.ret_12m)}</span> }, { key: 'ESG', label: 'ESG', num: true, render: (r: any) => num(r.ESG, 1) }]} />}</Q></Card>
    </div>
  );
}

// Label/value rows; missing values are left out instead of shown as N/A.
function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className="text-[12.5px]">{rows.map(([k, v]) => (
    <div key={k} className="flex items-baseline justify-between gap-4 border-b border-ti-gun/60 py-2 last:border-0">
      <dt className="text-ti-brushed">{k}</dt><dd className="min-w-0 break-words text-right">{v ?? 'N/A'}</dd>
    </div>))}</dl>;
}

const Meter = ({ pctWidth }: { pctWidth: number }) => (
  <div className="h-1.5 overflow-hidden rounded-full bg-ti-gun/40"><div className="h-full rounded-full bg-gold" style={{ width: `${Math.min(100, Math.max(0, pctWidth))}%` }} /></div>
);

export function SecurityDetail() {
  const { id } = useParams(); const q = useApi<any>(`/securities/${id}`);
  return <Q q={q}>{(d) => {
    const s = d.security, a = d.analytics ?? {};
    const stats: [string, ReactNode][] = ([
      ['Market price', a.MarketPrice, num(a.MarketPrice, 2)], ['Dividend yield', a.DividendYield, pct(a.DividendYield, 2, false)],
      ['P/E', a.PE, num(a.PE, 1)], ['Beta', a.Beta, num(a.Beta, 2)], ['Coupon', s.Coupon, pct(s.Coupon, 3, false)],
      ['Maturity', s.MaturityDate, date(s.MaturityDate)], ['Modified duration', a.ModifiedDur, num(a.ModifiedDur, 2)], ['YTM', a.YTM, pct(a.YTM, 2, false)],
    ] as const).filter(([, raw]) => raw != null).map(([label, , shown]) => [label, shown]);
    const lo = a.FiftyTwoWeekLow, hi = a.FiftyTwoWeekHigh;
    const range = lo != null && hi > lo && a.MarketPrice != null ? Math.min(100, Math.max(0, ((a.MarketPrice - lo) / (hi - lo)) * 100)) : null;
    const esg = ([['Overall', a.ESG], ['Environment', a.ENV], ['Social', a.SOC], ['Governance', a.GOV]] as const).filter(([, v]) => v != null);
    const ids = d.identifiers.some((i: any) => i.type === 'FIGI') ? d.identifiers : [...d.identifiers, { type: 'FIGI', value: s.FIGI }];
    const maxMv = Math.max(1, ...d.portfolios.map((r: any) => Math.abs(r.MarketValue ?? 0)));
    return (
    <div>
      <PageHeader title={s.LongName} sub={[s.ShortName, s.ProductType, s.SectorGICS, s.IndustryGICS, s.country, s.currency].filter(Boolean).join(' · ')} />
      <div className="grid gap-4">
        {stats.length > 0 && <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{stats.map(([k, v]) => <Stat key={k} label={k} value={v} />)}</div>}
        <div className="grid gap-4 xl:grid-cols-3">
          <Card title="Price history" className={range != null || esg.length ? 'min-w-0 xl:col-span-2' : 'min-w-0 xl:col-span-3'}>
            <Chart height={340} option={{ legend: false, tooltip: { valueFormatter: (v: number) => num(v, 2) }, xAxis: { type: 'time' }, yAxis: { type: 'value', scale: true },
              series: [{ name: 'Price', type: 'line', symbol: 'none', data: d.prices.map((p: any) => [p.date.slice(0, 10), p.price]), lineStyle: { color: color.gold, width: 2 }, areaStyle: { color: goldArea } }] }} />
          </Card>
          {(range != null || esg.length > 0) && <div className="flex flex-col gap-4">
            {range != null && <Card title="52-week range" sub={`Price ${num(a.MarketPrice, 2)}`}>
              <div className="relative h-1.5 rounded-full bg-ti-gun/40" role="img" aria-label={`Price ${num(a.MarketPrice, 2)} between ${num(lo, 2)} and ${num(hi, 2)}`}>
                <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-gold" style={{ left: `${range}%` }} />
              </div>
              <div className="num mt-2 flex justify-between text-[12px] text-ti-satin"><span>Low {num(lo, 2)}</span><span>High {num(hi, 2)}</span></div>
            </Card>}
            {esg.length > 0 && <Card title="ESG scores" sub="Out of 100" className="flex flex-1 flex-col">
              <div className="grid flex-1 content-around gap-3">{esg.map(([k, v]) => <div key={k}>
                <div className="mb-1 flex justify-between text-[12.5px]"><span className="text-ti-satin">{k}</span><span className="num">{num(v, 1)}</span></div><Meter pctWidth={v} />
              </div>)}</div>
            </Card>}
          </div>}
        </div>
        <div className="grid gap-4 xl:grid-cols-3">
          <div className="flex min-w-0 flex-col gap-4">
            <Card title="Identifiers"><Facts rows={ids.map((i: any) => [i.type, <span className="num">{i.value ?? 'N/A'}</span>])} /></Card>
            <Card title="Profile" className="flex-1"><Facts rows={[['Issuer', s.issuer], ['Industry group', s.IndustryGroupGICS], ['Sub-industry', s.SubindustryGICS], ['Asset class', s.AssetClassName], ['Payment freq.', s.PaymentFrequencyCode], ['Origination', date(s.OrginationDt)]]} /></Card>
          </div>
          <Card title="Held in authorised portfolios" className="min-w-0 xl:col-span-2"><DataTable search={false} pageSize={11} rows={d.portfolios} cols={[
            { key: 'code', label: 'Portfolio', render: (r: any) => <Link className="text-gold hover:underline" to={`/portfolios/${r.id}`}>{r.code}</Link> },
            { key: 'Quantity', label: 'Qty', num: true, render: (r: any) => num(r.Quantity) },
            { key: 'MarketValue', label: 'Market value', num: true, render: (r: any) => <div className="flex items-center justify-end gap-3">
              <div className="hidden w-40 md:block"><Meter pctWidth={(Math.abs(r.MarketValue ?? 0) / maxMv) * 100} /></div><span className="w-20">{money(r.MarketValue)}</span></div> },
          ]} /></Card>
        </div>
      </div>
    </div>); }}</Q>;
}
