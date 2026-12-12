import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApi } from '../../services/api';
import { Badge, Card, PageHeader, Q, Stat } from '../../components/common/ui';
import { DataTable } from '../../components/common/DataTable';
import { Bars, Chart, compact } from '../../components/charts/Chart';
import { money, num, pct, tone, date } from '../../services/format';

export default function Clients() {
  const q = useApi<any>('/clients'); const nav = useNavigate();
  return (
    <div>
      <PageHeader title="Clients & Accounts" sub="Restricted to your client book. Sensitive reads are audit-logged." />
      <Card><Q q={q}>{(d) => <DataTable rows={d.items} pageSize={20} onRow={(r) => nav(`/clients/${r.id}`)} cols={[
        { key: 'code', label: 'Client ID' }, { key: 'name', label: 'Client' }, { key: 'household', label: 'Household' }, { key: 'segment', label: 'Segment' },
        { key: 'objective', label: 'Objective' }, { key: 'horizon', label: 'Horizon' }, { key: 'risk_tolerance', label: 'Risk tolerance' },
        { key: 'account_list', label: 'Accounts', render: (r: any) => <span className="flex flex-wrap gap-x-2">{r.account_list?.split(',').map((x: string) => { const [key, code] = x.split(':'); return <Link key={key} className="num text-gold hover:underline" to={`/accounts/${key}`} onClick={(e) => e.stopPropagation()}>{code}</Link>; }) ?? 'N/A'}</span> }, { key: 'aum', label: 'AUM', num: true, render: (r: any) => money(r.aum) }]} />}</Q></Card>
    </div>
  );
}

export function ClientDetail() {
  const { id } = useParams(); const q = useApi<any>(`/clients/${id}`);
  const nav = useNavigate();
  return <Q q={q}>{(d) => (
    <div>
      <PageHeader title={d.client.Name} sub={`${d.client.ClientId} · ${d.client.Description ?? ''}`} />
      <div className="grid gap-4 xl:grid-cols-2">
        {d.contacts.map((c: any, i: number) => (
          <Card key={i} className={i === d.contacts.length - 1 && d.contacts.length % 2 ? 'xl:col-span-2' : ''} title={`${c.First_Name ?? ''} ${c.Last_Name ?? ''}`} sub={c.Business_Title}>
            <div className={`grid grid-cols-2 gap-3 md:grid-cols-3 ${i === d.contacts.length - 1 && d.contacts.length % 2 ? 'xl:grid-cols-6' : ''}`}>
              <Stat label="Objective" value={<span className="text-[13px]">{c.Investment_Objective ?? 'N/A'}</span>} /><Stat label="Horizon" value={<span className="text-[13px]">{c.Investment_Horizon ?? 'N/A'}</span>} />
              <Stat label="Risk tolerance" value={<span className="text-[13px]">{c.Risk_Tolerance_Type ?? 'N/A'}</span>} /><Stat label="Risk score" value={num(c.Risk_Score, 0)} />
              <Stat label="Segment" value={<span className="text-[13px]">{c.Client_Segment ?? 'N/A'}</span>} /><Stat label="Since" value={<span className="text-[13px]">{date(c.Relationship_Start)}</span>} />
            </div>
          </Card>))}
        <Card title="Accounts & portfolios" className="xl:col-span-2"><DataTable search={false} rows={d.accounts} onRow={(r) => nav(`/accounts/${r.AccountKey}`)} cols={[{ key: 'Code', label: 'Account', render: (r: any) => <Link className="text-gold hover:underline" to={`/accounts/${r.AccountKey}`} onClick={(e) => e.stopPropagation()}>{r.Code}</Link> }, { key: 'Name', label: 'Name' }, { key: 'plan', label: 'Plan' },
          { key: 'PortfolioCode', label: 'Portfolio', render: (r: any) => (r.PortfolioKey ? <Link className="text-gold" to={`/portfolios/${r.PortfolioKey}`} onClick={(e) => e.stopPropagation()}>{r.PortfolioCode}</Link> : 'N/A') },
          { key: 'ytd', label: 'YTD', num: true, render: (r: any) => <span className={tone(r.ytd)}>{pct(r.ytd)}</span> }, { key: 'IsActive', label: 'Status', render: (r: any) => <Badge v={r.IsActive ? 'Active' : 'Inactive'} /> }]} /></Card>
      </div>
    </div>)}</Q>;
}

export function AccountDetail() {
  const { id } = useParams(); const q = useApi<any>(`/accounts/${id}`);
  const text = (v: any) => <span className="text-[13px]">{v ?? 'N/A'}</span>;
  const ret = (key: string, label: string) => ({ key, label, num: true, render: (r: any) => <span className={tone(r[key])}>{pct(r[key])}</span> });
  return <Q q={q}>{({ account: a, portfolios }) => (
    <div>
      <PageHeader title={a.Name} sub={<>{a.Code} · <Link className="text-gold hover:underline" to={`/clients/${a.ClientKey}`}>{a.client}</Link></>} />
      <div className="grid gap-4">
        <Card title="Account details">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <Stat label="Plan" value={text(a.plan)} /><Stat label="Tax status" value={text(a.IsTaxable ? 'Taxable' : 'Tax-exempt')} />
            <Stat label="Status" value={<Badge v={a.IsActive ? 'Active' : 'Inactive'} />} /><Stat label="Inception" value={text(date(a.InceptionDate))} />
            <Stat label="Account ID" value={text(a.AccountId)} /><Stat label="External account no." value={text(a.ExternalSystemAccountNumber)} />
          </div>
        </Card>
        <Card title="Portfolios"><DataTable search={false} rows={portfolios} cols={[
          { key: 'PortfolioCode', label: 'Portfolio', render: (r: any) => <Link className="text-gold hover:underline" to={`/portfolios/${r.PortfolioKey}`}>{r.PortfolioCode}</Link> },
          { key: 'name', label: 'Name' }, ret('mtd', 'MTD'), ret('ytd', 'YTD'), ret('year', '12M')]} /></Card>
      </div>
    </div>)}</Q>;
}

export function Advisors() {
  const q = useApi<any>('/advisors');
  return (
    <div>
      <PageHeader title="Advisors" sub={<>Book of business as of <span className="num">{date(q.data?.as_of)}</span> · changes are over the trailing 12 months</>} />
      <Q q={q}>{(d) => {
        const total = d.items.reduce((t: number, a: any) => t + (a.aum ?? 0), 0);
        const flows = d.items.reduce((t: number, a: any) => t + (a.flows_12m ?? 0), 0);
        const books = d.items.reduce((t: number, a: any) => t + a.portfolios, 0);
        const rows = d.items.map((a: any, i: number) => ({ ...a, rank: i + 1, share: total ? ((a.aum ?? 0) / total) * 100 : null, avg: a.portfolios ? a.aum / a.portfolios : null }));
        const signed = (v: number | null, text: string) => <span className={tone(v)}>{text}</span>;
        const byDate = new Map<string, number>();
        d.history.forEach((h: any) => byDate.set(h.date.slice(0, 10), (byDate.get(h.date.slice(0, 10)) ?? 0) + h.aum));
        const trend = [...byDate];
        return (<div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Total AUM" value={money(total)} sub={`${d.items.length} advisors`} />
            <Stat label="Net flows (12M)" value={money(flows)} tone={tone(flows)} />
            <Stat label="Average AUM per advisor" value={money(d.items.length ? total / d.items.length : null)} />
            <Stat label="Portfolios managed" value={num(books, 0)} sub={books ? `${money(total / books)} average size` : undefined} />
          </div>
          <div className="grid gap-4 xl:grid-cols-3">
            <Card title="Total AUM trend" className="min-w-0 xl:col-span-2">
              <Chart height={300} option={{ legend: false, tooltip: { valueFormatter: (v: number) => money(v) }, xAxis: { type: 'time' }, yAxis: { type: 'value', scale: true, axisLabel: { formatter: compact } },
                series: [{ name: 'AUM', type: 'line', symbol: 'none', areaStyle: { opacity: 0.12 }, lineStyle: { width: 2 }, data: trend }] }} />
            </Card>
            <Card title="Net flows (12M)" className="min-w-0">
              <Bars signed height={300} valueFmt={(v) => `${v < 0 ? '-' : ''}$${compact(Math.abs(v))}`} data={d.items.map((a: any) => ({ name: a.name, value: a.flows_12m }))} />
            </Card>
          </div>
          <Card title="Advisor league table" sub="Ranked by AUM">
            <DataTable search={false} rows={rows} cols={[
              { key: 'rank', label: '#', num: true }, { key: 'name', label: 'Advisor' }, { key: 'code', label: 'ID' }, { key: 'portfolios', label: 'Portfolios', num: true },
              { key: 'aum', label: 'AUM', num: true, render: (r: any) => money(r.aum) }, { key: 'share', label: 'Share of AUM', num: true, render: (r: any) => pct(r.share, 1, false) },
              { key: 'avg', label: 'Avg portfolio', num: true, render: (r: any) => money(r.avg) },
              { key: 'change_12m', label: 'AUM change', num: true, render: (r: any) => signed(r.change_12m, pct(r.change_12m)) },
              { key: 'flows_12m', label: 'Net flows', num: true, render: (r: any) => signed(r.flows_12m, money(r.flows_12m)) },
              { key: 'hire_date', label: 'Hired', render: (r: any) => date(r.hire_date) }]} />
          </Card>
        </div>);
      }}</Q>
    </div>
  );
}
