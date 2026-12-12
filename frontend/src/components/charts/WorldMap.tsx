import { useMemo } from 'react';
import * as echarts from 'echarts';
import { feature } from 'topojson-client';
import world from 'world-atlas/countries-110m.json';
import { Chart } from './Chart';
import type { Exposure } from '../three/Globe';

// Flat choropleth of exposure by country (Natural Earth 1:110m outlines, bundled locally).
let registered = false;
const NE_NAME: Record<string, string> = { 'United States': 'United States of America' };

function fixAntimeridian(geo: any) {
  const fixRing = (ring: number[][]) => {
    const crosses = ring.some((p, i) => i > 0 && Math.abs(p[0] - ring[i - 1][0]) > 180);
    return crosses ? ring.map(([lon, lat]) => [lon < 0 ? lon + 360 : lon, lat]) : ring;
  };
  geo.features = (geo.features ?? []).filter((f: any) => f.properties?.name !== 'Antarctica');
  for (const f of geo.features) {
    const g = f.geometry;
    if (!g) continue;
    if (g.type === 'Polygon') g.coordinates = g.coordinates.map(fixRing);
    else if (g.type === 'MultiPolygon') g.coordinates = g.coordinates.map((poly: number[][][]) => poly.map(fixRing));
  }
  return geo;
}

export default function WorldMap({ data, onSelect, height = 300 }: { data: Exposure[]; onSelect?: (e: Exposure) => void; height?: number }) {
  if (!registered) { echarts.registerMap('world', fixAntimeridian(feature(world as any, (world as any).objects.countries))); registered = true; }
  const byNE = useMemo(() => new Map(data.map((d) => [NE_NAME[d.name] ?? d.name, d])), [data]);
  const max = Math.max(...data.map((d) => d.weight ?? 0), 1);
  const option = {
    tooltip: { trigger: 'item', formatter: (p: any) => { const d = byNE.get(p.name); return d ? `<b>${d.name}</b><br/>${(d.weight ?? 0).toFixed(1)}% of AUM` : p.name; } },
    visualMap: { show: false, min: 0, max, inRange: { color: ['#D6D3CA', '#6E737E', '#2A2D34'] } },
    series: [{ type: 'map', map: 'world', roam: false, layoutCenter: ['50%', '52%'], layoutSize: '150%', selectedMode: false, showLegendSymbol: false,
      itemStyle: { areaColor: '#EEEDE8', borderColor: '#FFFFFF', borderWidth: 0.5 },
      emphasis: { label: { show: false }, itemStyle: { areaColor: '#8A8F99' } },
      data: [...byNE].map(([name, d]) => ({ name, value: d.weight ?? 0 })) }],
  };
  return <Chart height={height} option={option} onEvents={{ click: (p: any) => { const d = byNE.get(p.name); if (d) onSelect?.(d); } }} />;
}
