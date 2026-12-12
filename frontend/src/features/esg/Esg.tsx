import { useApi } from '../../services/api';
import { Card, PageHeader, Q } from '../../components/common/ui';
import { DataTable } from '../../components/common/DataTable';
import { Chart, Donut, compact } from '../../components/charts/Chart';
import { money, num, pct } from '../../services/format';
import { color } from '../../styles/tokens';

const kind = (t: number | null) => (t == null ? 'Missing' : t === 1 ? 'Reported' : 'Estimated');

export default function Esg() {
  const q = useApi<any>('/esg');
  return (
    <div>
      <PageHeader title="ESG & Sustainability" sub="Emissions from FactCarbon_Emission; ESG scores from RptPortfolioSummary." />
      <Q q={q}>{(d) => (<div className="grid gap-4 xl:grid-cols-2">
        <p className="text-[12px] text-ti-brushed xl:col-span-2">{d.note}</p>
        <Card title="Sector emissions (tCO₂e)" sub="Latest record per company"><Chart height={320} option={{ tooltip: { valueFormatter: (v: number) => compact(v) }, xAxis: { type: 'category', data: d.sector_emissions.map((s: any) => s.name), axisLabel: { rotate: 30 } }, yAxis: { type: 'value', axisLabel: { formatter: compact } },
          series: [['scope1', 'Scope 1', color.gold], ['scope2', 'Scope 2', color.lightTitanium], ['scope3', 'Scope 3', color.brushed]].map(([k, n, c]) => ({ name: n, type: 'bar', stack: 's', data: d.sector_emissions.map((s: any) => s[k]), itemStyle: { color: c } })) }} /></Card>
        <Card title="Holdings by ESG score band"><Donut data={d.esg_groups} height={320} /></Card>
        <Card title="Portfolio ESG exposure & coverage" className="xl:col-span-2"><DataTable rows={d.portfolios} cols={[{ key: 'code', label: 'Portfolio' }, { key: 'mv', label: 'MV', num: true, render: (r: any) => money(r.mv) },
          { key: 'esg', label: 'ESG score (MV-wtd, calculated)', num: true, render: (r: any) => num(r.esg, 1) }, { key: 'coverage', label: 'Coverage', num: true, render: (r: any) => pct(r.coverage, 1, false) }]} /></Card>
        <Card title="Carbon exposure by company" className="xl:col-span-2"><DataTable rows={d.emissions} cols={[{ key: 'name', label: 'Company' }, { key: 'sector', label: 'Sector' },
          { key: 'scope1', label: 'Scope 1', num: true, render: (r: any) => num(r.scope1) }, { key: 's1_type', label: 'S1 type', render: (r: any) => kind(r.s1_type) },
          { key: 'scope2', label: 'Scope 2', num: true, render: (r: any) => num(r.scope2) }, { key: 's2_type', label: 'S2 type', render: (r: any) => kind(r.s2_type) },
          { key: 'scope3', label: 'Scope 3', num: true, render: (r: any) => num(r.scope3) }, { key: 's3_type', label: 'S3 type', render: (r: any) => kind(r.s3_type) },
          { key: 'intensity', label: 'S1+2 / sales', num: true, render: (r: any) => num(r.intensity, 1) }]} /></Card>
      </div>)}</Q>
    </div>
  );
}
