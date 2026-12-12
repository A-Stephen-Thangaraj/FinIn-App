import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Star, GitCompare, Download } from 'lucide-react';
import { useApi, post, download } from '../../services/api';
import { Badge, Card, PageHeader, Q, Select, Tabs } from '../../components/common/ui';
import { useSearchParams } from 'react-router-dom';
import Performance from '../performance/Performance';
import { DataTable } from '../../components/common/DataTable';
import { money, num, pct, tone, date } from '../../services/format';
import { useAuth } from '../../stores/auth';
import { Compare } from './Compare';

export default function Portfolios() {
  const nav = useNavigate(); const qc = useQueryClient();
  const canExport = useAuth((s) => s.user?.modules.includes('export'));
  const [f, setF] = useState({ strategy: '', group: '', status: '' }); const [watch, setWatch] = useState(false);
  const [pick, setPick] = useState<number[]>([]); const [cmp, setCmp] = useState(false);
  const [sp, setSp] = useSearchParams(); const tab = sp.get('tab') === 'performance' ? 'Performance' : 'Portfolios';
  const filters = useApi<any>('/dashboard/filters');
  const q = useApi<any>(`/portfolios?${new URLSearchParams(Object.entries(f).filter(([, v]) => v))}`);
  const toggle = async (id: number) => { await post(`/portfolios/${id}/watch`, {}); qc.invalidateQueries({ queryKey: [q.isFetched ? `/portfolios?${new URLSearchParams(Object.entries(f).filter(([, v]) => v))}` : ''] }); qc.invalidateQueries(); };
  const cols = [
    { key: 'pick', label: '', render: (r: any) => <input type="checkbox" aria-label={`Select ${r.code} for comparison`} checked={pick.includes(r.id)} onClick={(e) => e.stopPropagation()}
      onChange={() => setPick(pick.includes(r.id) ? pick.filter((x) => x !== r.id) : [...pick, r.id].slice(-4))} className="accent-[#D9DCE1]" /> },
    { key: 'watched', label: '', render: (r: any) => <button aria-label="Toggle watchlist" onClick={(e) => { e.stopPropagation(); toggle(r.id); }}><Star size={14} className={r.watched ? 'fill-gold text-gold' : 'text-ti-brushed'} /></button> },
    { key: 'name', label: 'Portfolio' }, { key: 'code', label: 'Code' }, { key: 'strategy_name', label: 'Strategy' }, { key: 'grp', label: 'Group' },
    { key: 'benchmark_name', label: 'Benchmark' },
    { key: 'aum', label: 'AUM', num: true, render: (r: any) => money(r.aum) },
    { key: 'ytd', label: 'YTD', num: true, render: (r: any) => <span className={tone(r.ytd)}>{pct(r.ytd)}</span> },
    { key: 'relative', label: 'vs BM (1M)', num: true, render: (r: any) => <span className={tone(r.relative)}>{pct(r.relative)}</span> },
    { key: 'cash_pct', label: 'Cash', num: true, render: (r: any) => pct(r.cash_pct, 1, false) },
    { key: 'holdings', label: 'Holdings', num: true, render: (r: any) => num(r.holdings) },
    { key: 'status', label: 'Status', render: (r: any) => <Badge v={r.status} /> },
  ];
  return (
    <div>
      <PageHeader title="Portfolio Manager" sub={<>Authorised portfolios · AUM as of <span className="num">{date(q.data?.as_of)}</span></>}
        actions={tab === 'Portfolios' && <>
          {filters.data && (<><Select label="Strategy" value={f.strategy} onChange={(v) => setF({ ...f, strategy: v })} options={filters.data.strategies} />
            <Select label="Group" value={f.group} onChange={(v) => setF({ ...f, group: v })} options={filters.data.groups} />
            <Select label="Status" value={f.status} onChange={(v) => setF({ ...f, status: v })} options={[{ code: 'Active', name: 'Active' }, { code: 'Inactive', name: 'Inactive' }]} /></>)}
          <button className={watch ? 'btn-primary self-end' : 'btn-secondary self-end'} onClick={() => setWatch(!watch)}><Star size={14} />Watchlist</button>
          <button className="btn-outline self-end" disabled={pick.length < 2} onClick={() => setCmp(true)}><GitCompare size={14} />Compare ({pick.length})</button>
          {canExport && <button className="btn-secondary self-end" onClick={() => download('portfolios', 'xlsx')}><Download size={14} />Excel</button>}
        </>} />
      <Tabs tabs={['Portfolios', 'Performance']} value={tab} onChange={(t) => setSp(t === 'Performance' ? { tab: 'performance' } : {})} />
      {tab === 'Performance' ? <Performance embedded /> : <>
      {cmp && <Compare ids={pick} onClose={() => setCmp(false)} />}
      <Card><Q q={q}>{(d) => <DataTable rows={d.items.filter((r: any) => !watch || r.watched)} cols={cols} onRow={(r) => nav(`/portfolios/${r.id}`)} selected={(r) => pick.includes(r.id)} />}</Q></Card>
      </>}
    </div>
  );
}
