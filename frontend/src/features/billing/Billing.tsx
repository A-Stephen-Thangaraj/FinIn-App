import { Download } from 'lucide-react';
import { useApi, download } from '../../services/api';
import { Badge, Card, PageHeader, Q, Stat } from '../../components/common/ui';
import { DataTable } from '../../components/common/DataTable';
import { Chart, Donut, Bars, compact } from '../../components/charts/Chart';
import { money, date } from '../../services/format';
import { color } from '../../styles/tokens';

export default function Billing() {
  const q = useApi<any>('/billing');
  return (
    <div>
      <PageHeader title="Billing & Revenue" sub="FactBilling_Invoice · one row per invoice; multi-tier invoices list their components (TIER1 + TIER2)"
        actions={<><button className="btn-secondary" onClick={() => download('billing', 'csv')}><Download size={14} />CSV</button><button className="btn-secondary" onClick={() => download('billing', 'xlsx')}><Download size={14} />Excel</button></>} />
      <Q q={q}>{(d) => { const tot = (k: string) => d.monthly.reduce((a: number, m: any) => a + (m[k] ?? 0), 0); return (
        <div className="grid gap-4 xl:grid-cols-3">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:col-span-3">
            <Stat label="Total invoiced" value={money(tot('amount'))} /><Stat label="Taxes" value={money(tot('taxes'))} /><Stat label="Discounts" value={money(tot('discounts'))} /><Stat label="Adjustments" value={money(tot('adjustments'))} />
          </div>
          <Card title="Monthly fee revenue" className="xl:col-span-2"><Chart option={{ tooltip: { valueFormatter: (v: number) => money(v) }, xAxis: { type: 'category', data: d.monthly.map((m: any) => m.month) }, yAxis: { type: 'value', axisLabel: { formatter: compact } },
            series: [{ name: 'Invoiced', type: 'bar', data: d.monthly.map((m: any) => m.amount), itemStyle: { color: color.gold, borderRadius: [3, 3, 0, 0] } }] }} /></Card>
          <Card title="Invoice status">{d.status.map((s: any) => <div key={s.name} className="flex justify-between py-2 text-[13px]"><Badge v={s.name} /><span className="num">{s.n} · {money(s.value)}</span></div>)}
            <div className="mt-2"><Donut data={d.by_component} height={180} /></div></Card>
          <Card title="Revenue by billing profile"><Bars data={d.by_profile} valueFmt={(v) => money(v)} /></Card>
          <Card title="Top portfolios by fees" className="xl:col-span-2"><Bars data={d.by_portfolio.slice(0, 12).map((p: any) => ({ name: p.code, value: p.amount }))} valueFmt={(v) => money(v)} /></Card>
          <Card title="Invoices" className="xl:col-span-3"><DataTable rows={d.invoices} pageSize={15} cols={[{ key: 'Invoice_Number', label: 'Invoice' }, { key: 'Invoice_Date', label: 'Date', render: (r: any) => date(r.Invoice_Date) },
            { key: 'Portfolio_Code', label: 'Portfolio' }, { key: 'Billing_Group_Name', label: 'Billing group' }, { key: 'Billing_Profile_Name', label: 'Profile' }, { key: 'Fee_Component', label: 'Component' },
            { key: 'Market_Value', label: 'Billable MV', num: true, render: (r: any) => money(r.Market_Value) }, { key: 'Discount_Amount', label: 'Discount', num: true, render: (r: any) => money(r.Discount_Amount, false) },
            { key: 'Taxes', label: 'Tax', num: true, render: (r: any) => money(r.Taxes, false) }, { key: 'Invoice_Amount', label: 'Amount', num: true, render: (r: any) => money(r.Invoice_Amount, false) },
            { key: 'Invoice_Status', label: 'Status', render: (r: any) => <Badge v={r.Invoice_Status} /> }]} /></Card>
          <Card title="Billing profiles" sub="DimBilling_Profile fee schedules" className="xl:col-span-3"><DataTable rows={d.profiles} cols={[{ key: 'Profile_Name', label: 'Profile' }, { key: 'Fee_Component_Code', label: 'Component' }, { key: 'Fee_Component_Description', label: 'Description' },
            { key: 'Fee_Component_Rate', label: 'Rate', num: true }, { key: 'Fee_Component_Upper_Bound', label: 'Upper bound', num: true, render: (r: any) => money(r.Fee_Component_Upper_Bound) }, { key: 'Billing_Frequency_Code', label: 'Freq.' }]} /></Card>
        </div>); }}</Q>
    </div>
  );
}
