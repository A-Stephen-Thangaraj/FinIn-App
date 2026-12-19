import { ReactNode, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Search } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { saveRows } from '../../services/exporter';
import { Empty } from './ui';

export type Col<T> = { key: string; label: string; render?: (r: T) => ReactNode; num?: boolean; sortValue?: (r: T) => any };

/** House table: search, sort, paginate. Numeric columns use tabular mono figures. */
export function DataTable<T extends Record<string, any>>({ rows, cols, pageSize = 15, onRow, search = true, selected, exportName }: {
  rows: T[]; cols: Col<T>[]; pageSize?: number; onRow?: (r: T) => void; search?: boolean; selected?: (r: T) => boolean; exportName?: string;
}) {
  const loc = useLocation();
  const [term, setTerm] = useState('');
  const [sort, setSort] = useState<{ k: string; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);
  const data = useMemo(() => {
    let d = term ? rows.filter((r) => Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(term.toLowerCase()))) : rows;
    if (sort) {
      const c = cols.find((c) => c.key === sort.k);
      const val = (r: T) => (c?.sortValue ? c.sortValue(r) : r[sort.k]);
      d = [...d].sort((a, b) => { const x = val(a), y = val(b); if (x == null) return 1; if (y == null) return -1; return (x > y ? 1 : x < y ? -1 : 0) * sort.dir; });
    }
    return d;
  }, [rows, term, sort, cols]);
  const pages = Math.max(1, Math.ceil(data.length / pageSize));
  const view = data.slice(page * pageSize, page * pageSize + pageSize);
  // Exports exactly what the table shows: current filter and sort, every page, the labelled columns.
  const exportView = (fmt: 'csv' | 'xlsx') => {
    const shown = cols.filter((c) => c.label.trim());
    const out = data.map((r) => Object.fromEntries(shown.map((c) => [c.label, c.sortValue ? c.sortValue(r) : r[c.key]])));
    saveRows(exportName ?? (loc.pathname.replace(/^\/|\/$/g, '').replace(/\//g, '-') || 'dashboard'), shown.map((c) => c.label), out, fmt);
  };
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      {search ? (
        <div className="relative max-w-xs flex-1">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-ti-satin" />
          <input aria-label="Filter rows" className="input w-full py-1.5 pl-8" placeholder="Filter rows…" value={term} onChange={(e) => { setTerm(e.target.value); setPage(0); }} />
        </div>
      ) : <span />}
        <div className="flex gap-1.5 print:hidden">
          <button className="btn-secondary py-1 text-[12px]" disabled={!data.length} onClick={() => exportView('csv')} aria-label="Export table as CSV"><Download size={13} />CSV</button>
          <button className="btn-secondary py-1 text-[12px]" disabled={!data.length} onClick={() => exportView('xlsx')} aria-label="Export table as Excel"><Download size={13} />Excel</button>
        </div>
      </div>
      <div className="overflow-x-auto rounded-btn border border-ti-gun">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-ti-dark text-ti-light">
            <tr>{cols.map((c) => (
              <th key={c.key} scope="col" className={`whitespace-nowrap px-3 py-2.5 font-medium ${c.num ? 'text-right' : ''}`}>
                <button aria-label={c.label ? undefined : `Sort by ${c.key}`} className="inline-flex items-center gap-1 hover:text-gold" onClick={() => setSort(sort?.k === c.key ? { k: c.key, dir: sort.dir === 1 ? -1 : 1 } : { k: c.key, dir: -1 })}>
                  {c.label}{sort?.k === c.key && (sort.dir === 1 ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                </button>
              </th>))}
            </tr>
          </thead>
          <tbody>
            {view.map((r, i) => (
              <tr key={i} onClick={() => onRow?.(r)} tabIndex={onRow ? 0 : undefined} onKeyDown={(e) => e.key === 'Enter' && onRow?.(r)}
                className={`border-t border-ti-gun transition-colors duration-150 ${selected?.(r) ? 'bg-gold/[0.07]' : 'bg-graphite'} hover:bg-ti-dark ${onRow ? 'cursor-pointer' : ''}`}>
                {cols.map((c) => <td key={c.key} className={`whitespace-nowrap px-3 py-2 ${c.num ? 'num text-right' : ''}`}>{c.render ? c.render(r) : String(r[c.key] ?? 'N/A')}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        {!view.length && <Empty />}
      </div>
      {pages > 1 && (
        <div className="mt-2 flex items-center justify-between text-[12px] text-ti-brushed">
          <span>{data.length.toLocaleString()} rows</span>
          <div className="flex items-center gap-2">
            <button className="btn-secondary py-1" disabled={page === 0} onClick={() => setPage(page - 1)}>Prev</button>
            <span className="num">{page + 1} / {pages}</span>
            <button className="btn-secondary py-1" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </div>
      )}
    </div>
  );
}
