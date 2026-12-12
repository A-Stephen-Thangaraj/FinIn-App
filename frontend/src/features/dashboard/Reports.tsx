import { useState } from 'react';
import { Printer, Download } from 'lucide-react';
import { useApi, download } from '../../services/api';
import { Card, PageHeader, Q, Tabs, Empty } from '../../components/common/ui';
import { DataTable } from '../../components/common/DataTable';
import { useAuth } from '../../stores/auth';

// [export name, tab label, required module, preview endpoint, list key] - same data the export endpoint writes.
const EXPORTS = [
  ['portfolios', 'Portfolio listing', 'portfolios', '/portfolios', 'items'],
  ['cash', 'Cash balances', 'cash', '/cash', 'portfolios'],
  ['orders', 'Order blotter', 'trading', '/orders', 'items'],
  ['billing', 'Invoice register', 'billing', '/billing', 'invoices'],
] as const;

const label = (k: string) => k.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
const cell = (v: any) => (v == null ? 'N/A' : typeof v === 'number' ? (Number.isInteger(v) ? v.toLocaleString() : v.toLocaleString(undefined, { maximumFractionDigits: 2 })) : String(v));

export default function Reports() {
  const mods = useAuth((s) => s.user?.modules ?? []);
  const canExport = mods.includes('export');
  const tabs = EXPORTS.filter(([, , m]) => mods.includes(m));
  const [tab, setTab] = useState<string>(tabs[0]?.[1] ?? '');
  const cur = tabs.find((t) => t[1] === tab) ?? tabs[0];
  return (
    <div>
      <PageHeader title="Reports" sub="Authorised data registers; every export is audit-logged."
        actions={cur && <>
          <button className="btn-secondary print:hidden" onClick={() => window.print()}><Printer size={14} />Print</button>
          {canExport && <><button className="btn-secondary print:hidden" onClick={() => download(cur[0], 'csv')}><Download size={14} />CSV</button>
            <button className="btn-primary print:hidden" onClick={() => download(cur[0], 'xlsx')}><Download size={14} />Excel</button></>}
        </>} />
      {cur ? <>
        <div className="print:hidden"><Tabs tabs={tabs.map((t) => t[1])} value={cur[1]} onChange={setTab} /></div>
        <Register key={cur[0]} title={cur[1]} path={cur[3]} listKey={cur[4]} />
      </> : <Empty text="No reports are available for your role." />}
    </div>
  );
}

function Register({ title, path, listKey }: { title: string; path: string; listKey: string }) {
  const q = useApi<any>(path);
  return (
    <Card title={title}>
      <Q q={q}>{(d) => {
        const rows: any[] = d[listKey] ?? [];
        const keys = Object.keys(rows[0] ?? {}).filter((k) => rows.some((r) => r[k] != null && typeof r[k] !== 'object'));
        return <DataTable rows={rows} cols={keys.map((k) => ({ key: k, label: label(k), num: typeof rows.find((r) => r[k] != null)?.[k] === 'number', render: (r: any) => cell(r[k]) }))} />;
      }}</Q>
    </Card>
  );
}
