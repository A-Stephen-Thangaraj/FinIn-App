import ReactECharts from 'echarts-for-react';
import { chartPalette, color, font } from '../../styles/tokens';

const axis = { axisLine: { lineStyle: { color: color.gunmetal } }, axisLabel: { color: color.satin, fontFamily: font.body, fontSize: 11 },
  splitLine: { lineStyle: { color: 'rgba(42,45,52,0.08)' } } };

export const base = {
  color: chartPalette, backgroundColor: 'transparent', textStyle: { fontFamily: font.body, color: color.satin },
  animationDuration: 650, grid: { left: 8, right: 12, top: 28, bottom: 8, containLabel: true },
  tooltip: { trigger: 'axis', backgroundColor: '#FFFFFF', borderColor: color.gunmetal, textStyle: { color: color.platinum, fontSize: 12 } },
  legend: { textStyle: { color: color.satin, fontSize: 11 }, top: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 4 },
};

export function Chart({ option, height = 280, onEvents }: { option: any; height?: number; onEvents?: Record<string, (p: any) => void> }) {
  const merged = {
    ...base, ...option,
    xAxis: option.xAxis && (Array.isArray(option.xAxis) ? option.xAxis.map((a: any) => ({ ...axis, ...a })) : { ...axis, ...option.xAxis }),
    yAxis: option.yAxis && (Array.isArray(option.yAxis) ? option.yAxis.map((a: any) => ({ ...axis, ...a })) : { ...axis, ...option.yAxis }),
    tooltip: { ...base.tooltip, ...option.tooltip }, legend: option.legend === false ? undefined : { ...base.legend, ...option.legend },
  };
  return <ReactECharts option={merged} style={{ height }} onEvents={onEvents} notMerge lazyUpdate opts={{ renderer: 'canvas' }} />;
}

export const goldArea = { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(217,220,225,0.28)' }, { offset: 1, color: 'rgba(217,220,225,0)' }] };
export const compact = (v: number) => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(v);

export function Donut({ data, height = 260 }: { data: { name: string; value: number }[]; height?: number }) {
  return <Chart height={height} option={{
    tooltip: { trigger: 'item', valueFormatter: (v: number) => '$' + compact(v) }, legend: { orient: 'vertical', right: 0, top: 'middle' },
    series: [{ type: 'pie', radius: ['55%', '78%'], center: ['35%', '50%'], itemStyle: { borderColor: color.graphite, borderWidth: 2 }, label: { show: false }, data }],
  }} />;
}

export function Bars({ data, height = 260, valueFmt = compact, signed = false }: { data: { name: string; value: number | null }[]; height?: number; valueFmt?: (v: number) => string; signed?: boolean }) {
  return <Chart height={height} option={{
    legend: false, tooltip: { valueFormatter: (v: number) => (v == null ? 'N/A' : valueFmt(v)) },
    xAxis: { type: 'value', axisLabel: { formatter: valueFmt } }, yAxis: { type: 'category', data: data.map((d) => d.name).reverse(), axisLabel: { width: 130, overflow: 'truncate' } },
    series: [{ type: 'bar', barMaxWidth: 14, data: data.map((d) => ({ value: d.value, itemStyle: { color: signed ? ((d.value ?? 0) >= 0 ? color.positive : color.negative) : color.gold, borderRadius: 3 } })).reverse() }],
  }} />;
}
