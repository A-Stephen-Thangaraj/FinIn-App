import { lazy, Suspense, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApi } from '../../services/api';
import { Badge, Card, Loading, PageHeader, Q, Stat, Tabs } from '../../components/common/ui';
import { DataTable } from '../../components/common/DataTable';
import { Chart, Bars, Donut, compact } from '../../components/charts/Chart';
import { num, pct, money, date } from '../../services/format';
import { color } from '../../styles/tokens';

const WorldMap = lazy(() => import('../../components/charts/WorldMap'));

// Review guides used for colouring only. They are FinIn display guides, not regulatory or mandate limits.
const GUIDE = { sector: 35, top10: 60 };

type Pf = { code: string; id: number; mv: number; beta: number | null; mod_dur: number | null; convexity: number | null; oas: number | null; ytm: number | null;
  top10: number | null; max_sector: string | null; max_sector_pct: number | null; sectors: Record<string, number> };

const vals = (xs: (number | null | undefined)[]) => xs.filter((x): x is number => x != null).sort((a, b) => a - b);
const median = (xs: number[]) => (xs.length ? (xs.length % 2 ? xs[(xs.length - 1) / 2] : (xs[xs.length / 2 - 1] + xs[xs.length / 2]) / 2) : null);

/** Portfolio count per value range. Stays the same size for 60 portfolios or 60,000. */
function Distribution({ values, fmt }: { values: number[]; fmt: (v: number) => string }) {
  const min = Math.min(...values), max = Math.max(...values);
  const raw = (max - min) / 12 || 1, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((x) => x >= raw)!;
  const first = Math.floor(min / step), count = Math.floor(max / step) - first + 1;
  const bins = Array.from({ length: count }, (_, i) => ({ from: (first + i) * step, n: 0 }));
  values.forEach((x) => { bins[Math.min(count - 1, Math.max(0, Math.floor(x / step) - first))].n += 1; });
  const label = (b: { from: number }) => `${fmt(b.from)} to ${fmt(b.from + step)}`;
  return <Chart height={260} option={{ legend: false, tooltip: { valueFormatter: (n: number) => `${n} portfolios` },
    xAxis: { type: 'category', data: bins.map(label), axisTick: { show: false }, axisLabel: { fontSize: 10, hideOverlap: true } }, yAxis: { type: 'value', minInterval: 1 },
    series: [{ name: 'Count', type: 'bar', barCategoryGap: '8%', label: { show: true, position: 'top', fontSize: 11 },
      data: bins.map((b) => ({ value: b.n, itemStyle: { color: color.darkTitanium, borderRadius: [3, 3, 0, 0] } })) }] }} />;
}

const METRICS = ['Market sensitivity (beta)', 'Interest-rate sensitivity (duration)', 'Top-10 holdings', 'Largest sector'] as const;

const TABS = ['Overview', 'Exposure', 'Rates & liquidity', 'History', 'All portfolios'];

export default function Risk() {
  const q = useApi<any>('/risk'); const nav = useNavigate();
  const [metric, setMetric] = useState<string>(METRICS[0]);
  const [tab, setTab] = useState(TABS[0]);
  return (
    <div>
      <PageHeader title="Risk Management" sub={q.data ? <>Holdings as of <span className="num">{date(q.data.as_of)}</span> · risk analytics as of <span className="num">{date(q.data.risk_date)}</span></> : undefined} />
      <Q q={q}>{(d) => {
        const pfs: Pf[] = d.portfolios;
        const mBeta = median(vals(pfs.map((p) => p.beta))), mDur = median(vals(pfs.map((p) => p.mod_dur))), mTop = median(vals(pfs.map((p) => p.top10)));
        const usd = d.currency.find((c: any) => c.name === 'USD');
        const liq = d.liquidity.filter((l: any) => l.mv).map((l: any) => ({ name: l.code, value: (l.liquidation / l.mv) * 100 })).sort((a: any, b: any) => a.value - b.value);
        const sectorOver = (p: Pf) => (p.max_sector_pct ?? 0) >= GUIDE.sector, topOver = (p: Pf) => (p.top10 ?? 0) >= GUIDE.top10;
        const watch = pfs.filter((p) => sectorOver(p) || topOver(p))
          .map((p) => ({ ...p, status: sectorOver(p) && topOver(p) ? 'High' : 'Medium', breaches: [sectorOver(p) && 'Sector', topOver(p) && 'Top-10'].filter(Boolean).join(' + ') }))
          .sort((a, b) => Number(b.status === 'High') - Number(a.status === 'High') || (b.max_sector_pct ?? 0) - (a.max_sector_pct ?? 0));
        const metricCfg: Record<string, { key: keyof Pf; fmt: (v: number) => string; ref?: number; refName?: string; note: string }> = {
          [METRICS[0]]: { key: 'beta', fmt: (v) => v.toFixed(2), ref: 1, refName: 'Market = 1.00', note: 'Above 1.00 a portfolio tends to swing more than the market; below, less.' },
          [METRICS[1]]: { key: 'mod_dur', fmt: (v) => `${v.toFixed(1)} yrs`, note: 'Longer duration loses more value when rates rise. Only portfolios holding bonds have a duration.' },
          [METRICS[2]]: { key: 'top10', fmt: (v) => `${v.toFixed(0)}%`, ref: GUIDE.top10, refName: `${GUIDE.top10}% review guide`, note: 'Share of the portfolio in its 10 biggest holdings. Higher means more depends on a few names.' },
          [METRICS[3]]: { key: 'max_sector_pct', fmt: (v) => `${v.toFixed(0)}%`, ref: GUIDE.sector, refName: `${GUIDE.sector}% review guide`, note: 'Share of the portfolio in its single biggest sector.' },
        };
        const mc = metricCfg[metric];
        const rows = pfs.filter((p) => p[mc.key] != null).sort((a, b) => (a[mc.key] as number) - (b[mc.key] as number));


        return (<div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
            <Stat label="Market value" value={money(pfs.reduce((t, p) => t + p.mv, 0))} sub={`${pfs.length} portfolios`} />
            <Stat label="Beta (median)" value={num(mBeta, 2)} sub="Market = 1.00" />
            <Stat label="Duration (median)" value={mDur == null ? 'N/A' : `${num(mDur, 1)}y`} sub="Modified, bond holders" />
            <Stat label="Top-10 weight (median)" value={pct(mTop, 0, false)} sub={`Guide ${GUIDE.top10}%`} />
            <Stat label="Liquidity (median)" value={pct(median(liq.map((l: any) => l.value)), 0, false)} sub="Liquidation / market value" />
            <Stat label="On watchlist" value={`${watch.length} / ${pfs.length}`} tone={watch.length ? 'text-neg' : ''} sub={`${watch.filter((w) => w.status === 'High').length} high`} />
          </div>

          <div><Tabs tabs={TABS} value={tab} onChange={setTab} />
          <div className="grid gap-4">
          {tab === 'Overview' && <>
            <Card title="Concentration watchlist" sub={`Review guides: largest sector ${GUIDE.sector}%, top-10 holdings ${GUIDE.top10}%. Display guides, not regulatory or mandate limits.`}>
              {watch.length ? <DataTable pageSize={8} rows={watch} onRow={(r) => nav(`/portfolios/${r.id}`)} cols={[
                { key: 'status', label: 'Status', render: (r: any) => <Badge v={r.status} /> }, { key: 'code', label: 'Portfolio' }, { key: 'breaches', label: 'Over guide' },
                { key: 'mv', label: 'Market value', num: true, render: (r: any) => money(r.mv) }, { key: 'top10', label: 'Top-10', num: true, render: (r: any) => pct(r.top10, 1, false) },
                { key: 'max_sector', label: 'Largest sector' }, { key: 'max_sector_pct', label: 'Sector weight', num: true, render: (r: any) => pct(r.max_sector_pct, 1, false) }]} />
                : <p className="text-[13px] text-ti-brushed">No portfolio is over a review guide.</p>}
            </Card>
          <Card title="Compare portfolios" sub={mc.note}>
            <Tabs tabs={[...METRICS]} value={metric} onChange={setMetric} />
            {rows.length ? (() => {
              const v = (r: Pf) => r[mc.key] as number; const lo = rows[0], hi = rows[rows.length - 1];
              const over = mc.ref == null ? null : rows.filter((r) => v(r) >= mc.ref!).length;
              const chip = (label: string, value: string, sub?: string) => <Stat label={label} value={value} sub={sub} />;
              return (<>
                <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {chip('Lowest', mc.fmt(v(lo)), lo.code)}
                  {chip('Typical (median)', mc.fmt(median(rows.map(v))!), `${rows.length} portfolios`)}
                  {chip('Highest', mc.fmt(v(hi)), hi.code)}
                  {over == null ? chip('Spread', mc.fmt(v(hi) - v(lo)), 'highest minus lowest') : chip(mc.key === 'beta' ? 'Above market' : 'At or above guide', `${over} of ${rows.length}`, mc.refName)}
                </div>
                <Distribution values={rows.map(v)} fmt={mc.fmt} />
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {([['Highest 5', rows.slice(-5).reverse()], ['Lowest 5', rows.slice(0, 5)]] as const).map(([title, list]) => (
                    <div key={title}>
                      <h4 className="label mb-1">{title}</h4>
                      {list.map((r) => (
                        <button key={r.id} onClick={() => nav(`/portfolios/${r.id}`)} className="flex w-full items-center justify-between gap-3 border-b border-ti-gun/60 px-1 py-2 text-[12.5px] last:border-0 hover:bg-carbon">
                          <span>{r.code}</span><span className="ml-auto text-ti-brushed">{money(r.mv)}</span><span className="num w-20 text-right">{mc.fmt(v(r))}</span>
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              </>);
            })() : <p className="text-[13px] text-ti-brushed">No portfolios have this measure.</p>}
          </Card>
          </>}
          {tab === 'Exposure' && <>
            <div className="grid gap-4 xl:grid-cols-2">
            <Card title="Sector exposure" sub="Share of total market value by industry sector. A very tall bar means one industry's bad news hits hard.">
              <Bars data={d.sector.map((s: any) => ({ name: s.name, value: s.weight }))} valueFmt={(v) => `${v.toFixed(1)}%`} height={Math.max(260, d.sector.length * 26)} />
            </Card>
            <Card title="Concentration map" sub={`Each dot is a portfolio. Right = more in top-10 holdings; up = more in one sector. Red: both at or above the review guides (${GUIDE.top10}% / ${GUIDE.sector}%); amber: sector only.`}>
              <Chart height={Math.max(260, d.sector.length * 26)} option={{ legend: false, grid: { left: 8, right: 24, top: 28, bottom: 24, containLabel: true },
                tooltip: { trigger: 'item', formatter: (p: any) => `<b>${p.data[2]}</b><br/>Top-10 holdings ${p.data[0].toFixed(1)}%<br/>Largest sector (${p.data[3]}) ${p.data[1].toFixed(1)}%` },
                xAxis: { type: 'value', name: 'Top-10 holdings %', nameLocation: 'middle', nameGap: 24, min: 0, max: 100 }, yAxis: { type: 'value', name: 'Largest sector %', nameTextStyle: { align: 'left' }, min: 0, max: 100 },
                series: [{ type: 'scatter', symbolSize: 10, data: pfs.filter((p) => p.max_sector_pct != null && p.top10 != null).map((p) => [p.top10, p.max_sector_pct, p.code, p.max_sector]),
                  itemStyle: { opacity: 0.85, color: (p: any) => (p.data[1] >= GUIDE.sector && p.data[0] >= GUIDE.top10 ? color.negative : p.data[1] >= GUIDE.sector ? color.warning : color.gold) },
                  markArea: { silent: true, itemStyle: { color: 'rgba(220,38,38,0.06)' }, data: [[{ xAxis: GUIDE.top10, yAxis: GUIDE.sector }, { xAxis: 100, yAxis: 100 }]] },
                  markLine: { silent: true, symbol: 'none', label: { show: false }, lineStyle: { color: color.brushed, type: 'dashed' }, data: [{ yAxis: GUIDE.sector }, { xAxis: GUIDE.top10 }] } }] }} />
            </Card>
            </div>
          <Card title="Country exposure" sub="Darker = larger share of market value. Exposure to one country means its economy and politics matter more.">
            <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
              <Suspense fallback={<Loading />}><WorldMap data={d.country} height={300} /></Suspense>
              <Bars data={d.country.map((c: any) => ({ name: c.name, value: c.weight }))} valueFmt={(v) => `${v.toFixed(1)}%`} height={300} />
            </div>
          </Card>
            <Card title="Currency exposure" sub={`Holdings outside USD gain or lose value as exchange rates move.${usd ? ` ${pct(usd.weight, 1, false)} is in USD.` : ''}`}>
              <Donut data={d.currency.map((c: any) => ({ name: `${c.name} · ${c.weight.toFixed(1)}%`, value: c.value }))} />
            </Card>
          </>}
          {tab === 'Rates & liquidity' && <>
            <Card title="Interest-rate sensitivity by maturity" sub="Key-rate duration: how much bond values react to a rate change at each maturity (average across fixed-income securities). Taller = more sensitive.">
              <Chart height={260} option={{ legend: false, tooltip: { valueFormatter: (v: number) => v.toFixed(2) }, xAxis: { type: 'category', data: Object.keys(d.key_rate_duration), name: 'Maturity' }, yAxis: { type: 'value' },
                series: [{ type: 'bar', barMaxWidth: 28, data: Object.values(d.key_rate_duration), itemStyle: { color: color.info, borderRadius: 3 } }] }} />
            </Card>
            <div className="grid gap-4 xl:grid-cols-2">
            <Card title="Least liquid portfolios" sub="Liquidation amount as % of holdings value, lowest 15 portfolios. Shorter bars = harder to sell quickly.">
              <Bars valueFmt={(v) => `${v.toFixed(0)}%`} data={liq.slice(0, 15)} height={340} />
            </Card>
            <Card title="Most volatile stocks" sub="Annualised equity volatility (FactRiskAnalytics, latest): how much a stock's price typically swings in a year.">
              <Bars valueFmt={(v) => `${(v * 100).toFixed(1)}%`} data={d.volatility.map((v: any) => ({ name: `${v.ticker} · ${v.name}`, value: v.vol }))} height={340} />
            </Card>
            </div>
          </>}
          {tab === 'History' && <>
          <Card title="Past big market-value moves" sub="RptThresholdPeriod: periods with a large change in market value, and what happened in the six months after. Green = rose, red = fell.">
            <DataTable rows={d.thresholds} cols={[{ key: 'PFBMCode', label: 'Code' }, { key: 'PFBMType', label: 'Type' }, { key: 'MVDateRange', label: 'Period' },
              { key: 'MVPercentageChange', label: 'Change', num: true, render: (r: any) => <span className={r.MVPercentageChange >= 0 ? 'text-pos' : 'text-neg'}>{pct(r.MVPercentageChange)}</span> }, { key: 'MVDateRangeFuture6Months', label: 'Next 6 months' },
              { key: 'MVPercentageChangeFuture6Months', label: 'Change after', num: true, render: (r: any) => r.MVPercentageChangeFuture6Months == null ? 'N/A' : <span className={r.MVPercentageChangeFuture6Months >= 0 ? 'text-pos' : 'text-neg'}>{pct(r.MVPercentageChangeFuture6Months)}</span> }]} />
          </Card>
          </>}
          {tab === 'All portfolios' && <Card title="Risk figures by portfolio">
            <DataTable rows={pfs} onRow={(r) => nav(`/portfolios/${r.id}`)} cols={[
              { key: 'code', label: 'Portfolio' }, { key: 'mv', label: 'Market value', num: true, render: (r: any) => money(r.mv) }, { key: 'beta', label: 'Beta', num: true, render: (r: any) => num(r.beta, 2) },
              { key: 'mod_dur', label: 'Duration', num: true, render: (r: any) => num(r.mod_dur, 2) }, { key: 'convexity', label: 'Convexity', num: true, render: (r: any) => num(r.convexity, 2) },
              { key: 'oas', label: 'OAS', num: true, render: (r: any) => num(r.oas, 1) }, { key: 'ytm', label: 'Yield', num: true, render: (r: any) => pct(r.ytm, 2, false) },
              { key: 'top10', label: 'Top-10', num: true, render: (r: any) => pct(r.top10, 1, false) }, { key: 'max_sector', label: 'Largest sector' }, { key: 'max_sector_pct', label: 'Sector weight', num: true, render: (r: any) => pct(r.max_sector_pct, 1, false) }]} />
          </Card>}
          </div></div>
          <p className="text-[11.5px] text-ti-brushed">{d.methodology}</p>
        </div>);
      }}</Q>
    </div>
  );
}
export { compact };
