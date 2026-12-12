import { lazy, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApi } from '../../services/api';
import { Badge, Card, PageHeader, Q, Stat, Tabs } from '../../components/common/ui';
import { DataTable } from '../../components/common/DataTable';
import { Chart, Donut, Bars, goldArea, compact } from '../../components/charts/Chart';
import { InView } from '../../components/three/InView';
import { money, num, pct, tone, date } from '../../services/format';
import { color } from '../../styles/tokens';

const Blocks = lazy(() => import('../../components/three/AllocationBlocks'));
const TABS = ['Overview', 'Holdings', 'Asset Allocation', 'Performance', 'Risk', 'Cash', 'Transactions', 'ESG', 'Benchmark Comparison'];

export default function PortfolioDetail() {
  const { id } = useParams(); const [tab, setTab] = useState('Overview');
  const d = useApi<any>(`/portfolios/${id}`);
  return (
    <Q q={d}>{(x) => (
      <div>
        <PageHeader title={x.portfolio.LongName} sub={<span className="flex flex-wrap gap-2"><span className="num">{x.portfolio.PortfolioCode}</span>·<span>{x.portfolio.StrategyName}</span>·<span>{x.portfolio.GroupName}</span>·<span>{x.portfolio.PortfolioType}</span><Badge v={x.portfolio.IsActive ? 'Active' : 'Inactive'} /></span>} />
        <Tabs tabs={TABS} value={tab} onChange={setTab} />
        {tab === 'Overview' && <Overview x={x} />}
        {tab === 'Holdings' && <Holdings id={id!} />}
        {tab === 'Asset Allocation' && <Allocation id={id!} />}
        {tab === 'Performance' && <Performance id={id!} />}
        {tab === 'Risk' && <Risk id={id!} />}
        {tab === 'Cash' && <Cash x={x} />}
        {tab === 'Transactions' && <Transactions id={id!} />}
        {tab === 'ESG' && <Esg code={x.portfolio.PortfolioCode} />}
        {tab === 'Benchmark Comparison' && <Performance id={id!} bench />}
      </div>)}</Q>
  );
}

function Overview({ x }: { x: any }) {
  const last = x.aum_history.at(-1); const nav = useNavigate();
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="grid grid-cols-2 gap-3 lg:col-span-1">
        <Stat label="AUM" value={money(last?.aum)} /><Stat label="Cash" value={money(last?.cash)} />
        <Stat label="Benchmark" value={<span className="text-[13px]">{x.portfolio.BenchMarkName ?? 'N/A'}</span>} /><Stat label="Custodian" value={<span className="text-[13px]">{x.portfolio.CustodianName ?? 'N/A'}</span>} />
        <Stat label="Inception" value={<span className="text-[13px]">{date(x.portfolio.InceptionDate)}</span>} /><Stat label="As of" value={<span className="text-[13px]">{date(last?.date)}</span>} />
      </div>
      <Card title="AUM history" className="lg:col-span-2">
        {x.aum_history.length ? <Chart option={{ tooltip: { valueFormatter: (v: number) => money(v) }, xAxis: { type: 'category', data: x.aum_history.map((r: any) => r.date.slice(0, 7)), boundaryGap: false },
          yAxis: { type: 'value', scale: true, axisLabel: { formatter: compact } }, series: [{ name: 'AUM', type: 'line', smooth: true, symbol: 'none', data: x.aum_history.map((r: any) => r.aum), lineStyle: { color: color.gold }, areaStyle: { color: goldArea } }] }} />
          : <p className="text-ti-brushed">No FactAUM records: master and model portfolios are aggregated through their sub-portfolios.</p>}
      </Card>
      {x.sub_portfolios.length > 0 && <Card title="Sub-portfolios (sleeves)" className="lg:col-span-3"><DataTable search={false} rows={x.sub_portfolios} cols={[{ key: 'Sleeve_Id', label: 'Sleeve' }, { key: 'code', label: 'Code', render: (r: any) => <Link className="text-gold" to={`/portfolios/${r.id}`}>{r.code}</Link> }, { key: 'name', label: 'Name' }]} /></Card>}
      {x.accounts.length > 0 && <Card title="Linked accounts" className="lg:col-span-3"><DataTable search={false} rows={x.accounts} onRow={(r) => nav(`/accounts/${r.account_id}`)} cols={[{ key: 'account', label: 'Account', render: (r: any) => <Link className="text-gold hover:underline" to={`/accounts/${r.account_id}`} onClick={(e) => e.stopPropagation()}>{r.account}</Link> }, { key: 'name', label: 'Name' }, { key: 'client', label: 'Client' }]} /></Card>}
    </div>
  );
}

function Holdings({ id }: { id: string }) {
  const q = useApi<any>(`/portfolios/${id}/holdings`);
  return <Card title="Holdings" sub={<>FactPosition as of {date(q.data?.as_of)}</>}><Q q={q}>{(d) => <DataTable rows={d.items} pageSize={20} cols={[
    { key: 'LongName', label: 'Security', render: (r: any) => <Link className="hover:text-gold" to={`/securities/${r.SecurityKey}`}>{r.LongName}</Link> },
    { key: 'Ticker', label: 'Ticker' }, { key: 'Identifier', label: 'Identifier' }, { key: 'AssetClassName', label: 'Asset class' }, { key: 'SectorGICS', label: 'Sector' },
    { key: 'Quantity', label: 'Quantity', num: true, render: (r: any) => num(r.Quantity) }, { key: 'MarketPrice', label: 'Price', num: true, render: (r: any) => num(r.MarketPrice, 2) },
    { key: 'MarketValue', label: 'Market value', num: true, render: (r: any) => money(r.MarketValue, false) }, { key: 'Weight', label: 'Weight', num: true, render: (r: any) => pct(r.Weight, 2, false) },
    { key: 'BookValue', label: 'Book value', num: true, render: (r: any) => money(r.BookValue, false) },
    { key: 'UnrealizedNetGain', label: 'Unrealised G/L', num: true, render: (r: any) => <span className={tone(r.UnrealizedNetGain)}>{money(r.UnrealizedNetGain, false)}</span> },
    { key: 'Currency', label: 'Ccy' }, { key: 'MaturityDate', label: 'Maturity', render: (r: any) => (r.MaturityDate ? date(r.MaturityDate) : '—') }, { key: 'Coupon', label: 'Coupon', num: true, render: (r: any) => (r.Coupon == null ? '—' : num(r.Coupon, 3)) },
  ]} />}</Q></Card>;
}

function Allocation({ id }: { id: string }) {
  const q = useApi<any>(`/portfolios/${id}/allocation`); const [three, setThree] = useState(false);
  return <Q q={q}>{(d) => (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Asset class" action={<button className="btn-secondary py-1 text-[12px]" onClick={() => setThree(!three)}>{three ? '2D view' : '3D view'}</button>}>
        {three ? <InView height={280} fallback={<Donut data={d.asset_class} />}><Blocks data={d.asset_class} /></InView> : <Donut data={d.asset_class} />}</Card>
      <Card title="Sub-asset class"><Donut data={d.sub_asset_class} /></Card>
      <Card title="Sector"><Bars data={d.sector} /></Card>
      <Card title="Country & currency"><Bars data={[...d.country.slice(0, 6), ...d.currency.map((c: any) => ({ ...c, name: `Ccy ${c.name}` }))]} /></Card>
      {d.model_allocation.length > 0 && <Card title="Model allocation" sub="FactPortfolioAllocationDetails (latest)" className="lg:col-span-2">
        <DataTable search={false} rows={d.model_allocation} cols={[{ key: 'AllocationType', label: 'Type' }, { key: 'Ticker', label: 'Ticker' }, { key: 'AllocationPercentage', label: 'Target %', num: true, render: (r: any) => pct(r.AllocationPercentage, 2, false) }]} /></Card>}
    </div>)}</Q>;
}

const PERIODS: [string, string, string][] = [['MTD', 'Net_Mtd', ''], ['QTD', 'Net_Qtd', ''], ['YTD', 'Net_Ytd', ''], ['1M', 'Net_1_Month', 'Bm_1_Month'], ['3M', 'Net_3_Month', 'Bm_3_Month'],
  ['6M', 'Net_6_Month', 'Bm_6_Month'], ['1Y', 'Net_12_Month', 'Bm_12_Month'], ['3Y', 'Net_3_Year', 'Bm_3_Year'], ['5Y', 'Net_5_Year', 'Bm_5_Year']];

function Performance({ id, bench }: { id: string; bench?: boolean }) {
  const q = useApi<any>(`/portfolios/${id}/performance`);
  return <Q q={q}>{(d) => (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title={bench ? `Portfolio vs ${d.returns?.BenchMarkName ?? 'benchmark'}` : 'Returns by period (net)'} sub={d.methodology} className="lg:col-span-2">
        <Chart option={{ tooltip: { valueFormatter: (v: number) => (v == null ? 'N/A' : `${v.toFixed(2)}%`) }, xAxis: { type: 'category', data: PERIODS.map((p) => p[0]) }, yAxis: { type: 'value', axisLabel: { formatter: '{value}%' } },
          series: [{ name: 'Portfolio', type: 'bar', data: PERIODS.map((p) => d.returns?.[p[1]] ?? null), itemStyle: { color: color.gold } },
            { name: 'Benchmark', type: 'bar', data: PERIODS.map((p) => (p[2] ? d.returns?.[p[2]] : null)), itemStyle: { color: color.lightTitanium, decal: { symbol: 'rect', dashArrayX: [1, 0], dashArrayY: [2, 3], color: 'rgba(0,0,0,.25)' } } }] }} />
        <p className="text-[11.5px] text-ti-brushed">MTD/QTD/YTD benchmark figures are not published in FactBenchmark_Performance, so they show as N/A rather than mixing periods.</p>
      </Card>
      {bench && <Card title="Benchmark 1-month history" className="lg:col-span-2"><Chart option={{ xAxis: { type: 'category', data: d.benchmark_history.map((r: any) => r.date.slice(0, 7)) }, yAxis: { type: 'value', axisLabel: { formatter: '{value}%' } },
        series: [{ name: '1M return', type: 'line', data: d.benchmark_history.map((r: any) => r.r1m), lineStyle: { color: color.lightTitanium, type: 'dashed' }, itemStyle: { color: color.lightTitanium } }] }} /></Card>}
      {!bench && <Card title="Security contribution" sub="FactPortfolioSecurityPerformance (latest)" className="lg:col-span-2"><DataTable rows={d.securities} cols={[
        { key: 'LongName', label: 'Security' }, { key: 'ticker', label: 'Ticker' },
        ...['Return_MTD', 'Return_QTD', 'Return_YTD', 'Return_1Year'].map((k) => ({ key: k, label: k.replace('Return_', ''), num: true, render: (r: any) => <span className={tone(r[k])}>{pct(r[k])}</span> }))]} /></Card>}
    </div>)}</Q>;
}

function Risk({ id }: { id: string }) {
  const q = useApi<any>(`/portfolios/${id}/risk`);
  return <Q q={q}>{(d) => (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-2">
        <Stat label="Beta" value={num(d.metrics.Beta, 2)} /><Stat label="Modified duration" value={num(d.metrics.ModifiedDur, 2)} /><Stat label="Convexity" value={num(d.metrics.Convexity, 2)} />
        <Stat label="Top-10 concentration" value={pct(d.top10_concentration, 1, false)} /><Stat label="OAS (bp)" value={num(d.metrics.OAS, 1)} /><Stat label="YTM" value={pct(d.metrics.YTM, 2, false)} />
        <Stat label="Adjusted duration" value={num(d.metrics.AdjustedDur, 2)} /><Stat label="Spread duration" value={num(d.metrics.SpreadDur, 2)} />
      </div>
      <p className="text-[12px] text-ti-brushed lg:col-span-2">{d.methodology} Risk data date {date(d.risk_date)}.</p>
      <Card title="Sector exposure"><Bars data={d.sector} /></Card>
      <Card title="Liquidity" sub="RptEndogenousLiquidity: holdings value vs estimated liquidation amount">
        {d.liquidity.length ? <Chart option={{ tooltip: { valueFormatter: (v: number) => money(v) }, xAxis: { type: 'category', data: d.liquidity.map((r: any) => r.date.slice(0, 10)) }, yAxis: { type: 'value', axisLabel: { formatter: compact } },
          series: [{ name: 'Holdings MV', type: 'bar', data: d.liquidity.map((r: any) => r.mv), itemStyle: { color: color.brushed } }, { name: 'Liquidation amount', type: 'bar', data: d.liquidity.map((r: any) => r.liquidation), itemStyle: { color: color.gold } }] }} />
          : <p className="text-ti-brushed">No liquidity records for this portfolio.</p>}
      </Card>
    </div>)}</Q>;
}

function Cash({ x }: { x: any }) {
  return <Card title="Cash AUM and flows" sub="FactAUM cash component and period flows">
    <Chart option={{ tooltip: { valueFormatter: (v: number) => money(v) }, xAxis: { type: 'category', data: x.aum_history.map((r: any) => r.date.slice(0, 7)) }, yAxis: { type: 'value', axisLabel: { formatter: compact } },
      series: [{ name: 'Cash', type: 'line', data: x.aum_history.map((r: any) => r.cash), lineStyle: { color: color.gold }, itemStyle: { color: color.gold } },
        { name: 'Inflows', type: 'bar', data: x.aum_history.map((r: any) => r.flows_in), itemStyle: { color: color.goldMuted } }, { name: 'Outflows', type: 'bar', data: x.aum_history.map((r: any) => -r.flows_out), itemStyle: { color: color.brushed } }] }} />
  </Card>;
}

function Transactions({ id }: { id: string }) {
  const q = useApi<any[]>(`/portfolios/${id}/transactions`);
  return <Card title="Transactions" sub="FactTransact, cancelled entries excluded"><Q q={q}>{(d) => <DataTable rows={d} cols={[
    { key: 'TradeDate', label: 'Trade date', render: (r: any) => date(r.TradeDate) }, { key: 'SettlementDate', label: 'Settle', render: (r: any) => date(r.SettlementDate) },
    { key: 'TradeType', label: 'Type' }, { key: 'LongName', label: 'Security' }, { key: 'Quantity', label: 'Qty', num: true, render: (r: any) => num(r.Quantity) },
    { key: 'PriceLocal', label: 'Price', num: true, render: (r: any) => num(r.PriceLocal, 2) }, { key: 'NetAmountUSD', label: 'Net (USD)', num: true, render: (r: any) => money(r.NetAmountUSD, false) },
    { key: 'CommissionUSD', label: 'Commission', num: true, render: (r: any) => money(r.CommissionUSD, false) }]} />}</Q></Card>;
}

function Esg({ code }: { code: string }) {
  const q = useApi<any>('/esg');
  return <Q q={q}>{(d) => { const p = d.portfolios.find((x: any) => x.code === code); return (
    <div className="grid gap-3 sm:grid-cols-3"><Stat label="MV-weighted ESG score" value={num(p?.esg, 1)} /><Stat label="ESG data coverage" value={pct(p?.coverage, 1, false)} /><Stat label="Holdings MV" value={money(p?.mv)} />
      <p className="text-[12px] text-ti-brushed sm:col-span-3">From RptPortfolioSummary. Securities without an ESG score are excluded from the average and reflected in coverage.</p></div>); }}</Q>;
}
