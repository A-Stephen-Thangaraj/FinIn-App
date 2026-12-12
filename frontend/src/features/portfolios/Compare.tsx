import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { post } from '../../services/api';
import { Card, Q } from '../../components/common/ui';
import { Chart } from '../../components/charts/Chart';
import { money, num, pct, tone } from '../../services/format';

export function Compare({ ids, onClose }: { ids: number[]; onClose: () => void }) {
  const q = useQuery({ queryKey: ['compare', ids], queryFn: () => post<any[]>('/portfolios/compare', { ids }) });
  const rows: [string, (p: any) => any][] = [
    ['AUM', (p) => money(p.aum)], ['Cash %', (p) => pct(p.cash_pct, 1, false)], ['YTD (net)', (p) => <span className={tone(p.returns.Net_Ytd)}>{pct(p.returns.Net_Ytd)}</span>],
    ['1M (net)', (p) => pct(p.returns.Net_1_Month)], ['1M benchmark', (p) => pct(p.returns.Bm_1_Month)],
    ['1M relative', (p) => { const v = p.returns.Net_1_Month != null && p.returns.Bm_1_Month != null ? p.returns.Net_1_Month - p.returns.Bm_1_Month : null; return <span className={tone(v)}>{pct(v)}</span>; }],
    ['12M (net)', (p) => pct(p.returns.Net_12_Month)], ['Beta (MV-wtd)', (p) => num(p.beta, 2)], ['Mod. duration', (p) => num(p.duration, 2)],
  ];
  return (
    <Card title="Portfolio comparison" action={<button aria-label="Close comparison" onClick={onClose}><X size={16} /></button>} className="mb-4">
      <Q q={q}>{(d) => {
        const cats = [...new Set(d.flatMap((p) => p.asset_class.map((a: any) => a.name)))];
        const secs = [...new Set(d.flatMap((p) => p.sector.slice(0, 6).map((a: any) => a.name)))];
        return (<div className="grid gap-4 lg:grid-cols-2">
          <table className="w-full text-[13px]"><thead><tr><th />{d.map((p) => <th key={p.id} className="px-2 py-1.5 text-right font-medium text-gold">{p.code}</th>)}</tr></thead>
            <tbody>{rows.map(([l, f]) => <tr key={l} className="border-t border-ti-gun"><td className="py-1.5 text-ti-satin">{l}</td>{d.map((p) => <td key={p.id} className="num px-2 text-right">{f(p)}</td>)}</tr>)}</tbody></table>
          <div>
            <Chart height={190} option={{ tooltip: { valueFormatter: (v: number) => `${v?.toFixed(1)}%` }, xAxis: { type: 'category', data: d.map((p) => p.code) }, yAxis: { type: 'value', max: 100 },
              series: cats.map((c) => ({ name: c, type: 'bar', stack: 'a', data: d.map((p) => p.asset_class.find((a: any) => a.name === c)?.weight ?? 0) })) }} />
            <Chart height={190} option={{ tooltip: { valueFormatter: (v: number) => `${v?.toFixed(1)}%` }, xAxis: { type: 'category', data: secs, axisLabel: { rotate: 30 } }, yAxis: { type: 'value' },
              series: d.map((p) => ({ name: p.code, type: 'bar', data: secs.map((s) => p.sector.find((a: any) => a.name === s)?.weight ?? 0) })) }} />
          </div></div>);
      }}</Q>
    </Card>
  );
}
