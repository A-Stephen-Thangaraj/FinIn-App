import { Fragment } from 'react';
import { useState } from 'react';
import { useApi } from '../../services/api';
import { Badge, Card, PageHeader, Q, Tabs } from '../../components/common/ui';
import { DataTable } from '../../components/common/DataTable';
import { useAuth } from '../../stores/auth';
import { Check } from 'lucide-react';
import { flatNav } from '../../components/layout/nav';

function MatrixRow({ label, allowed, roles }: { label: string; allowed: string[]; roles: string[] }) {
  return (
    <tr className="border-t border-ti-gun"><td className="px-3 py-1.5">{label}</td>{roles.map((x) => <td key={x} className="text-center">{allowed.includes(x) && <Check size={14} className="mx-auto text-gold" />}</td>)}</tr>
  );
}

export function Access() {
  const users = useApi<any[]>('/admin/users'); const roles = useApi<any>('/admin/roles');
  return (
    <div>
      <PageHeader title="Access Management" sub="Workbook identities (app.UserRole) and the role permission matrix" />
      <Card title="Permission matrix" className="mb-4"><Q q={roles}>{(r) => (
        <div className="overflow-x-auto"><table className="w-full text-[12.5px]"><thead><tr className="bg-ti-dark"><th className="px-3 py-2 text-left font-medium">Module</th>{r.roles.map((x: string) => <th key={x} className="px-2 py-2 font-medium text-ti-light">{x}</th>)}</tr></thead>
          <tbody>
            {/* Sidebar pages only; API-only keys (insights, performance) are not modules. */}
            {flatNav.map((n) => <MatrixRow key={n.m} label={n.label} allowed={r.matrix[n.m] ?? []} roles={r.roles} />)}
            <tr className="border-t border-ti-gun"><td colSpan={r.roles.length + 1} className="px-3 pb-1 pt-3 font-medium text-ti-satin">Actions</td></tr>
            <MatrixRow label="Data export" allowed={r.matrix.export ?? []} roles={r.roles} />
          </tbody></table></div>)}</Q></Card>
      <Card title="Users"><Q q={users}>{(d) => <DataTable rows={d} cols={[{ key: 'DisplayName', label: 'Name' }, { key: 'UserPrincipalName', label: 'Email' }, { key: 'RoleCode', label: 'Role' },
        { key: 'portfolio_scopes', label: 'Portfolio scopes', num: true }, { key: 'advisor_maps', label: 'Advisor maps', num: true }, { key: 'book_scopes', label: 'Book scopes', num: true },
        { key: 'IsActive', label: 'Status', render: (r: any) => <Badge v={r.IsActive ? 'Active' : 'Inactive'} /> }, { key: 'NextAccessReviewDate', label: 'Next review' }]} />}</Q></Card>
    </div>
  );
}

export function Audit() {
  const q = useApi<any>('/admin/audit-logs'); const [tab, setTab] = useState('Application');
  return (
    <div>
      <PageHeader title="Audit Logs" sub="Application events (logins, denials, exports, sensitive reads) and the warehouse access audit" />
      <Tabs tabs={['Application', 'Warehouse (app.AccessAudit)']} value={tab} onChange={setTab} />
      <Card><Q q={q}>{(d) => tab === 'Application'
        ? <DataTable rows={d.application} pageSize={20} cols={[{ key: 'ts', label: 'Time (UTC)' }, { key: 'user_email', label: 'User' }, { key: 'event', label: 'Event' }, { key: 'resource', label: 'Resource' }, { key: 'outcome', label: 'Outcome', render: (r: any) => <Badge v={r.outcome} /> }, { key: 'detail', label: 'Detail' }]} />
        : <DataTable rows={d.warehouse} pageSize={20} cols={Object.keys(d.warehouse[0] ?? {}).slice(0, 10).map((k) => ({ key: k, label: k }))} />}</Q></Card>
    </div>
  );
}

export function Settings() {
  const user = useAuth((s) => s.user);
  return (
    <div>
      <PageHeader title="Settings" />
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Profile"><dl className="grid grid-cols-2 gap-y-2 text-[13px]">{[['Name', user?.name], ['Email', user?.email], ['Role', user?.role_name], ['Modules', user?.modules.length]].map(([k, v]) => <Fragment key={String(k)}><dt className="text-ti-brushed">{k}</dt><dd>{v}</dd></Fragment>)}</dl></Card>
        <Card title="Display"><p className="text-[13px] text-ti-light">Reporting currency: USD (the only currency present in warehouse balances). Theme: dark. Reduced motion follows your operating-system setting.</p></Card>
      </div>
    </div>
  );
}
