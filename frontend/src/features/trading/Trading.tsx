import { useState } from 'react';
import { motion } from 'framer-motion';
import { X, Download } from 'lucide-react';
import { useApi, download } from '../../services/api';
import { Badge, Card, PageHeader, Q, Tabs } from '../../components/common/ui';
import { DataTable } from '../../components/common/DataTable';
import { Bars } from '../../components/charts/Chart';
import { money, num, date } from '../../services/format';
import { useAuth } from '../../stores/auth';

const STATUSES = ['All', 'Open', 'Working', 'Partially Filled', 'Filled', 'Cancelled', 'Rejected'];

export default function Trading() {
  const [tab, setTab] = useState('Orders'); const [status, setStatus] = useState('All'); const [sel, setSel] = useState<number | null>(null);
  const canExport = useAuth((s) => s.user?.modules.includes('export'));
  const orders = useApi<any>(`/orders${status !== 'All' ? `?status=${encodeURIComponent(status)}` : ''}`);
  const trades = useApi<any>('/trades');
  return (
    <div>
      <PageHeader title="Trading & Orders" sub="Monitoring and analytics only: no live trading or broker connectivity." actions={canExport && <button className="btn-secondary" onClick={() => download('orders', 'csv')}><Download size={14} />CSV</button>} />
      <Tabs tabs={['Orders', 'Trades', 'Brokers & costs']} value={tab} onChange={setTab} />
      {sel && <OrderTimeline id={sel} onClose={() => setSel(null)} />}
      {tab === 'Orders' && <Q q={orders}>{(d) => (<>
        <div className="mb-3 flex flex-wrap gap-2">{STATUSES.map((s) => { const n = s === 'All' ? null : d.summary.find((x: any) => x.status === s)?.n;
          return <button key={s} onClick={() => setStatus(s)} className={status === s ? 'btn-primary py-1.5' : 'btn-secondary py-1.5'}>{s}{n != null && <span className="num opacity-70">{n}</span>}</button>; })}</div>
        <Card><DataTable rows={d.items} pageSize={20} onRow={(r) => setSel(r.Order_Key)} cols={[
          { key: 'Order_Id', label: 'Order' }, { key: 'Trade_Date', label: 'Trade date', render: (r: any) => date(r.Trade_Date) }, { key: 'Transaction_Type', label: 'Side' }, { key: 'Order_Type', label: 'Type' },
          { key: 'Order_Status', label: 'Status', render: (r: any) => <Badge v={r.Order_Status} /> }, { key: 'Ordered_Quantity', label: 'Ordered', num: true, render: (r: any) => num(r.Ordered_Quantity) },
          { key: 'Executed_Quantity', label: 'Executed', num: true, render: (r: any) => num(r.Executed_Quantity) }, { key: 'Average_Execution_Price', label: 'Avg px', num: true, render: (r: any) => num(r.Average_Execution_Price, 2) },
          { key: 'Net_Amount', label: 'Net', num: true, render: (r: any) => money(r.Net_Amount, false) }, { key: 'Commission_Amount', label: 'Comm.', num: true, render: (r: any) => money(r.Commission_Amount, false) },
          { key: 'broker', label: 'Broker' }, { key: 'Trader_Code', label: 'Trader' }, { key: 'Settlement_Date', label: 'Settles', render: (r: any) => date(r.Settlement_Date) }]} /></Card></>)}</Q>}
      {tab === 'Trades' && <Q q={trades}>{(d) => (<div className="grid gap-4 xl:grid-cols-4">
        <Card title="Settlement status" sub="Current allocation versions only">{d.allocation_status.map((s: any) => <div key={s.status} className="flex justify-between py-1.5 text-[13px]"><Badge v={s.status} /><span className="num">{num(s.n)} · {money(s.amount)}</span></div>)}</Card>
        <Card className="xl:col-span-3"><DataTable rows={d.items} pageSize={20} cols={[{ key: 'Trade_Id', label: 'Trade' }, { key: 'Trade_Date', label: 'Date', render: (r: any) => date(r.Trade_Date) }, { key: 'security', label: 'Security' },
          { key: 'Transaction_Type', label: 'Side' }, { key: 'Trade_Status', label: 'Status', render: (r: any) => <Badge v={r.Trade_Status} /> }, { key: 'Quantity', label: 'Qty', num: true, render: (r: any) => num(r.Quantity) },
          { key: 'Execution_Price', label: 'Px', num: true, render: (r: any) => num(r.Execution_Price, 2) }, { key: 'Net_Amount', label: 'Net', num: true, render: (r: any) => money(r.Net_Amount, false) },
          { key: 'Commission_Amount', label: 'Comm.', num: true, render: (r: any) => money(r.Commission_Amount, false) }, { key: 'Exchange', label: 'Venue' }, { key: 'broker', label: 'Broker' }]} /></Card></div>)}</Q>}
      {tab === 'Brokers & costs' && <Q q={orders}>{(d) => (<div className="grid gap-4 xl:grid-cols-2">
        <Card title="Gross traded by broker"><Bars data={d.brokers.map((b: any) => ({ name: b.broker, value: b.gross }))} height={320} /></Card>
        <Card title="Commissions by broker"><Bars data={d.brokers.map((b: any) => ({ name: b.broker, value: b.commission }))} height={320} valueFmt={(v) => money(v)} /></Card>
        <Card title="Broker activity" className="xl:col-span-2"><DataTable search={false} rows={d.brokers} cols={[{ key: 'broker', label: 'Broker' }, { key: 'trades', label: 'Trades', num: true, render: (r: any) => num(r.trades) },
          { key: 'gross', label: 'Gross', num: true, render: (r: any) => money(r.gross) }, { key: 'commission', label: 'Commission', num: true, render: (r: any) => money(r.commission, false) },
          { key: 'bps', label: 'Comm. (bp)', num: true, render: (r: any) => num(r.gross ? (r.commission / r.gross) * 10000 : null, 2) }]} /></Card></div>)}</Q>}
    </div>
  );
}

function OrderTimeline({ id, onClose }: { id: number; onClose: () => void }) {
  const q = useApi<any>(`/orders/${id}`);
  return <Card className="mb-4" title={`Order lifecycle · ${id}`} action={<button aria-label="Close" onClick={onClose}><X size={16} /></button>}>
    <Q q={q}>{(d) => (<div className="space-y-4">
      <ol className="flex flex-wrap items-start gap-0">{d.timeline.map((t: any, i: number) => (
        <motion.li key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} className="flex items-start">
          <div className="flex flex-col items-center px-3"><span className={`h-3 w-3 rounded-full border-2 ${t.step === 'Cancelled' ? 'border-neg' : 'border-gold'} bg-graphite`} />
            <span className="mt-1.5 text-[12.5px]">{t.step}</span><span className="num text-[11px] text-ti-brushed">{t.ts?.slice(0, 16)}</span></div>
          {i < d.timeline.length - 1 && <span className="mt-1.5 h-px w-10 bg-ti-gun" />}</motion.li>))}</ol>
      <div className="flex flex-wrap gap-6 text-[12.5px]"><span>Status <Badge v={d.order.Order_Status} /></span><span>Reason {d.order.Order_Reason_Code ?? '—'}</span>
        {d.order.Reject_Reason_Code && <span className="text-neg">Reject: {d.order.Reject_Reason_Code}</span>}{d.order.Cancel_Reason_Code && <span>Cancel: {d.order.Cancel_Reason_Code}</span>}</div>
      <DataTable search={false} rows={d.allocations} cols={[{ key: 'Account_Code', label: 'Account' }, { key: 'Portfolio_Key', label: 'Portfolio' }, { key: 'Allocation_Status', label: 'Status', render: (r: any) => <Badge v={r.Allocation_Status} /> },
        { key: 'Target_Quantity', label: 'Target', num: true, render: (r: any) => num(r.Target_Quantity) }, { key: 'Executed_Quantity', label: 'Executed', num: true, render: (r: any) => num(r.Executed_Quantity) },
        { key: 'Net_Settle_Amount', label: 'Net settle', num: true, render: (r: any) => money(r.Net_Settle_Amount, false) }]} />
    </div>)}</Q></Card>;
}
