import { Download } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApi, download } from '../../services/api';
import { Card, PageHeader, Q, Stat } from '../../components/common/ui';
import { DataTable } from '../../components/common/DataTable';
import { Chart, compact } from '../../components/charts/Chart';
import { money, tone, date } from '../../services/format';
import { color } from '../../styles/tokens';
import { useAuth } from '../../stores/auth';

export default function Cash() {
  const q = useApi<any>('/cash'); const nav = useNavigate(); const canExport = useAuth((s) => s.user?.modules.includes('export'));
  return (
    <div>
      <PageHeader title="Cash & Liquidity" sub={<>FactCash_Balances as of <span className="num">{date(q.data?.as_of)}</span></>} actions={canExport && <button className="btn-secondary" onClick={() => download('cash', 'xlsx')}><Download size={14} />Excel</button>} />
      <Q q={q}>{(d) => { const l = d.history.at(-1) ?? {}; const pairs = [...new Set(d.fx.map((f: any) => f.pair))] as string[]; return (
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:col-span-2">
            <Stat label="Total cash" value={money(l.total)} /><Stat label="Available" value={money(l.available)} /><Stat label="Settled" value={money(l.settled)} /><Stat label="Unsettled" value={money(l.unsettled)} />
            <Stat label="Cash in (period)" value={money(l.cash_in)} /><Stat label="Cash out (period)" value={money(l.cash_out)} /><Stat label="Net movement" value={money(l.net)} tone={tone(l.net)} /><Stat label="Currency" value="USD" />
          </div>
          <p className="text-[12px] text-ti-brushed xl:col-span-2">{d.note}</p>
          <Card title="Cash balances over time"><Chart option={{ tooltip: { valueFormatter: (v: number) => money(v) }, xAxis: { type: 'category', data: d.history.map((h: any) => h.date.slice(0, 7)) }, yAxis: { type: 'value', axisLabel: { formatter: compact } },
            series: [{ name: 'Available', type: 'line', data: d.history.map((h: any) => h.available), lineStyle: { color: color.gold }, itemStyle: { color: color.gold } }, { name: 'Settled', type: 'line', data: d.history.map((h: any) => h.settled), lineStyle: { color: color.lightTitanium, type: 'dashed' }, itemStyle: { color: color.lightTitanium } }] }} /></Card>
          <Card title="Cash inflows vs outflows"><Chart option={{ tooltip: { valueFormatter: (v: number) => money(v) }, xAxis: { type: 'category', data: d.history.map((h: any) => h.date.slice(0, 7)) }, yAxis: { type: 'value', axisLabel: { formatter: compact } },
            series: [{ name: 'Cash in', type: 'bar', data: d.history.map((h: any) => h.cash_in), itemStyle: { color: color.goldMuted } }, { name: 'Cash out', type: 'bar', data: d.history.map((h: any) => -h.cash_out), itemStyle: { color: color.brushed } }] }} /></Card>
          <Card title="FX rates (reference)" sub="FactFx_Rate, last 3 years · used for any non-USD conversion" className="xl:col-span-2">
            <Chart option={{ xAxis: { type: 'category', data: [...new Set(d.fx.map((f: any) => f.date.slice(0, 7)))] }, yAxis: { type: 'value', scale: true },
              series: pairs.map((p, i) => ({ name: p, type: 'line', symbol: 'none', data: d.fx.filter((f: any) => f.pair === p).map((f: any) => f.rate), lineStyle: { type: i % 2 ? 'dashed' : 'solid' } })) }} /></Card>
          <Card title="Portfolio cash balances" className="xl:col-span-2"><DataTable rows={d.portfolios} onRow={(r) => nav(`/portfolios/${r.id}`)} cols={[{ key: 'code', label: 'Code' }, { key: 'name', label: 'Portfolio' }, { key: 'currency', label: 'Ccy' },
            { key: 'balance', label: 'Balance', num: true, render: (r: any) => money(r.balance, false) }, { key: 'available', label: 'Available', num: true, render: (r: any) => money(r.available, false) },
            { key: 'unsettled', label: 'Unsettled', num: true, render: (r: any) => money(r.unsettled, false) }, { key: 'net', label: 'Net move', num: true, render: (r: any) => <span className={tone(r.net)}>{money(r.net, false)}</span> }]} /></Card>
        </div>); }}</Q>
    </div>
  );
}
