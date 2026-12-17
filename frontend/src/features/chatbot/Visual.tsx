import { Chart, compact } from '../../components/charts/Chart';
import { fmtBy, money, num, pct } from '../../services/format';
import { color } from '../../styles/tokens';
import { Block } from './types';

const full = (unit: Block['unit'], v: string | number | null) =>
  typeof v === 'string' ? v : unit === 'currency' ? money(v) : unit === 'percent' ? pct(v, 2, false) : num(v, v != null && !Number.isInteger(v) ? 2 : 0);
const short = (unit: Block['unit']) => (v: number) => (unit === 'currency' ? `${v < 0 ? '-' : ''}$${compact(Math.abs(v))}` : unit === 'percent' ? `${compact(v)}%` : compact(v));

/** A table column may hold a different unit from the block's, so the field name decides. */
const cell = (name: string, unit: Block['unit'], v: string | number | null) => {
  if (typeof v !== 'number') return v ?? 'N/A';
  if (/%|weight|return|net |ytd/i.test(name)) return pct(v, 2, false);
  if (/aum|value|amount|balance|mv|price/i.test(name)) return money(v);
  if (/beta|duration|convexity/i.test(name)) return num(v, 2);
  return full(unit, v);
};

function Body({ b }: { b: Block }) {
  if (b.kind === 'kpi') return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-2">
      {b.labels.map((label, i) => { const v = b.series[0].data[i]; return (
        <div key={label} className="rounded-lg bg-[#F4F3EF] p-3">
          <div className="text-[11.5px] text-[#6E737E]">{label}</div>
          <div className="num mt-1 font-head text-[20px] font-semibold text-[#2A2D34]">{b.formats ? fmtBy(b.formats[i], v) : full(b.unit, v)}</div>
        </div>); })}
    </div>);

  if (b.kind === 'table') return (
    <div className="max-h-72 overflow-auto">
      <table className="w-full text-[12.5px]">
        <thead><tr><th className="px-2 py-1.5" />{b.series.map((s) => <th key={s.name} className="whitespace-nowrap px-2 py-1.5 text-right font-medium text-[#3A3E47]">{s.name}</th>)}</tr></thead>
        <tbody>{b.labels.map((label, i) => (
          <tr key={i} className="border-t border-[#D6D3CA]"><th scope="row" className="px-2 py-1.5 text-left font-normal">{label}</th>
            {b.series.map((s) => <td key={s.name} className="num whitespace-nowrap px-2 py-1.5 text-right">{cell(s.name, b.unit, s.data[i])}</td>)}</tr>))}</tbody>
      </table>
    </div>);

  if (b.kind === 'donut') return (
    <Chart height={280} option={{
      tooltip: { trigger: 'item', valueFormatter: (v: number) => full(b.unit, v) }, legend: { type: 'scroll', top: 'bottom' },
      series: [{ type: 'pie', radius: ['42%', '62%'], center: ['50%', '45%'], label: { show: true, formatter: '{d}%', color: color.satin, fontSize: 11 },
        itemStyle: { borderColor: color.graphite, borderWidth: 2 }, data: b.labels.map((name, i) => ({ name, value: b.series[0].data[i] })) }],
    }} />);

  const single = b.series.length === 1;
  const tooltip = { valueFormatter: (v: number) => (v == null ? 'N/A' : full(b.unit, v)) };
  const value = { type: 'value', axisLabel: { formatter: short(b.unit), hideOverlap: true } };

  if (b.kind === 'stacked') return (
    <Chart height={260} option={{
      legend: {}, tooltip, yAxis: value, xAxis: { type: 'category', data: b.labels },
      series: b.series.map((s) => ({ name: s.name, type: 'bar', stack: 'total', barMaxWidth: 28, data: s.data })),
    }} />);

  if (b.kind === 'scatter') return (
    <Chart height={280} option={{
      legend: false, grid: { left: 8, right: 24, top: 28, bottom: 28, containLabel: true },
      tooltip: { trigger: 'item', formatter: (p: { name: string; value: number[] }) => `${p.name}<br/>${b.series[0].name}: ${full(b.unit, p.value[0])}<br/>${b.series[1].name}: ${full(b.unit, p.value[1])}` },
      xAxis: { ...value, scale: true, name: b.series[0].name, nameLocation: 'middle', nameGap: 28 },
      yAxis: { ...value, scale: true, name: b.series[1].name },
      series: [{ type: 'scatter', symbolSize: 11, label: { show: b.labels.length <= 15, formatter: '{b}', position: 'top', fontSize: 10 },
        data: b.labels.map((name, i) => ({ name, value: [b.series[0].data[i], b.series[1].data[i]] })) }],
    }} />);

  if (b.kind === 'line' || b.kind === 'area') return (
    <Chart height={240} option={{
      legend: single ? false : {}, tooltip, yAxis: { ...value, scale: true }, xAxis: { type: 'category', data: b.labels },
      series: b.series.map((s) => ({ ...s, type: 'line', symbolSize: 5, ...(b.kind === 'area' ? { areaStyle: { opacity: 0.18 } } : {}) })),
    }} />);

  return (
    <Chart height={Math.max(180, b.labels.length * (single ? 26 : 14 * b.series.length + 10) + 50)} option={{
      legend: single ? false : {}, tooltip, xAxis: value,
      yAxis: { type: 'category', inverse: true, data: b.labels, axisLabel: { width: 120, overflow: 'truncate' } },
      series: b.series.map((s) => ({ name: s.name, type: 'bar', barMaxWidth: 14, itemStyle: { borderRadius: 3 },
        data: single ? s.data.map((v) => ({ value: v, itemStyle: { color: typeof v === 'number' && v < 0 ? color.negative : color.gold } })) : s.data })),
    }} />);
}

export const Visual = ({ b }: { b: Block }) => (
  <figure className="min-w-0 rounded-lg border border-[#D6D3CA] p-3">
    <figcaption className="mb-2 text-[12.5px] font-medium text-[#2A2D34]">{b.title}</figcaption>
    <Body b={b} />
  </figure>
);
