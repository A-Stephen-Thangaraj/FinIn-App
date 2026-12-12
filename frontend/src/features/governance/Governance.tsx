import { useState } from 'react';
import { useApi } from '../../services/api';
import { Badge, Card, PageHeader, Q, Stat, Tabs } from '../../components/common/ui';
import { DataTable } from '../../components/common/DataTable';
import { Chart } from '../../components/charts/Chart';
import { WarehouseTree } from './WarehouseTree';
import { num, date } from '../../services/format';
import { color } from '../../styles/tokens';

export function Catalog() {
  const q = useApi<any>('/governance/catalog'); const [sel, setSel] = useState<any>(null);
  return (
    <div>
      <PageHeader title="Data Catalog" sub="AssetCatalog metadata joined to import results and sync control" />
      <Q q={q}>{(d) => (<div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2"><DataTable rows={d.assets} pageSize={15} onRow={setSel} selected={(r) => r === sel} cols={[
          { key: 'AssetName', label: 'Table' }, { key: 'SchemaName', label: 'Schema' }, { key: 'AssetDomain', label: 'Domain' }, { key: 'owner', label: 'Owner' }, { key: 'expert', label: 'Expert' },
          { key: 'SensitivityLevel', label: 'Sensitivity', render: (r: any) => <Badge v={r.SensitivityLevel} /> }, { key: 'actual_rows', label: 'Rows', num: true, render: (r: any) => num(r.actual_rows) },
          { key: 'LastSyncTime', label: 'Last sync', render: (r: any) => date(r.LastSyncTime) }]} /></Card>
        <Card title={sel ? `${sel.SchemaName}.${sel.AssetName}` : 'Select a table'} sub={sel?.Description}>
          {sel && <DataTable search={false} pageSize={12} rows={sel.columns} cols={[{ key: 'ColumnName', label: 'Column' }, { key: 'DataType', label: 'Type' }, { key: 'Is_CDE', label: 'CDE' }, { key: 'ColumnDescription', label: 'Description' }]} />}
        </Card>
        <Card title="Sensitive data classification" className="xl:col-span-3"><DataTable rows={d.classification} cols={[{ key: 'TableName', label: 'Table' }, { key: 'ColumnName', label: 'Column' }, { key: 'PatternFollowed', label: 'Classification' }]} /></Card>
      </div>)}</Q>
    </div>
  );
}

export function Quality() {
  const q = useApi<any>('/governance/quality'); const errs = useApi<any[]>('/governance/errors'); const [tab, setTab] = useState('Import validation');
  return (
    <div>
      <PageHeader title="Data Quality" sub="Import validation, relationship checks and pipeline history" />
      <Tabs tabs={['Import validation', 'Checks', 'Row-count audit', 'Pipeline errors']} value={tab} onChange={setTab} />
      <Q q={q}>{(d) => (<>
        {tab === 'Import validation' && (<div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Tables imported" value={d.tables.length} /><Stat label="Rows imported" value={num(d.tables.reduce((a: number, t: any) => a + t.actual_rows, 0))} />
            <Stat label="Count mismatches" value={d.tables.filter((t: any) => t.status !== 'OK').length} /><Stat label="Exact duplicate rows" value={num(d.tables.reduce((a: number, t: any) => a + t.duplicate_rows, 0))} />
          </div>
          <Card><DataTable rows={d.tables} pageSize={20} cols={[{ key: 'table_name', label: 'SQLite table' }, { key: 'sheet', label: 'Sheet' }, { key: 'grp', label: 'Group' },
            { key: 'actual_rows', label: 'Rows', num: true, render: (r: any) => `${num(r.actual_rows)} / ${num(r.expected_rows)}` }, { key: 'actual_cols', label: 'Cols', num: true, render: (r: any) => `${r.actual_cols} / ${r.expected_cols}` },
            { key: 'null_cells', label: 'Null cells', num: true, render: (r: any) => num(r.null_cells) }, { key: 'duplicate_rows', label: 'Dups', num: true }, { key: 'status', label: 'Status', render: (r: any) => <Badge v={r.status} /> }]} /></Card></div>)}
        {tab === 'Checks' && <Card><DataTable search={false} rows={d.checks} cols={[{ key: 'check', label: 'Check' }, { key: 'failures', label: 'Failures', num: true }, { key: 's', label: 'Result', render: (r: any) => <Badge v={r.failures ? 'MISMATCH' : 'OK'} /> }]} /></Card>}
        {tab === 'Row-count audit' && <Card><DataTable rows={d.row_count_audit} cols={[{ key: 'SchemaName', label: 'Schema' }, { key: 'TableName', label: 'Table' }, { key: 'PrevRowCount', label: 'Previous', num: true }, { key: 'CurRowCount', label: 'Current', num: true },
          { key: 'PercentageChange', label: 'Change %', num: true, render: (r: any) => num(r.PercentageChange, 2) }, { key: 'LastSyncTime', label: 'Synced', render: (r: any) => date(r.LastSyncTime) }]} /></Card>}
      </>)}</Q>
      {tab === 'Pipeline errors' && <Q q={errs}>{(e) => (<div className="space-y-4">
        <Card title="Errors per day"><Chart height={200} option={{ legend: false, xAxis: { type: 'category', data: Object.keys(group(e)) }, yAxis: { type: 'value' }, series: [{ type: 'bar', data: Object.values(group(e)), itemStyle: { color: color.darkTitanium } }] }} /></Card>
        <Card><DataTable rows={e} cols={[{ key: 'ErrorDateTime', label: 'Time' }, { key: 'LogLevel', label: 'Level' }, { key: 'ProcedureName', label: 'Procedure' }, { key: 'ErrorMessage', label: 'Message' }, { key: 'PipelineId', label: 'Pipeline' }]} /></Card></div>)}</Q>}
    </div>
  );
}
const group = (e: any[]) => e.reduce((a: any, r: any) => { const k = r.ErrorDateTime?.slice(0, 10); a[k] = (a[k] ?? 0) + 1; return a; }, {});

export function Glossary() {
  const q = useApi<any[]>('/governance/glossary'); const rel = useApi<any>('/governance/relationships'); const [term, setTerm] = useState('');
  return (
    <div>
      <PageHeader title="Business Glossary" sub="Definitions linked to the data assets they describe" />
      <input className="input mb-4 w-full max-w-md" placeholder="Search terms and definitions…" value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Search glossary" />
      <Q q={q}>{(d) => (<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {d.filter((t) => `${t.BusinessTerm} ${t.Definition}`.toLowerCase().includes(term.toLowerCase())).map((t) => (
          <Card key={t.GlossaryID} title={t.BusinessTerm} sub={t.DomainName}>
            <p className="text-[13px] text-ti-light">{t.Definition}</p>
            {t.RelatedTerm && <p className="mt-2 text-[12px] text-ti-brushed">{t.RelationshipType}: {t.RelatedTerm}</p>}
            <div className="mt-2 flex flex-wrap gap-1">{t.assets.map((a: string) => <span key={a} className="badge border border-ti-gun text-ti-light">{a}</span>)}</div>
          </Card>))}</div>)}</Q>
      <Card title="Data warehouse explorer" sub="Pick a business term on the left to see where it lives, or browse the whole warehouse. Click a table for its joins and terms." className="mt-4">
        <Q q={rel}>{(r) => <WarehouseTree r={r} defs={q.data ?? []} />}</Q>
      </Card>
    </div>
  );
}

