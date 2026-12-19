import { ReactNode, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, Info, Inbox, Wallet, Coins, Gauge, Percent, CalendarDays, Users, Database, Target, BarChart3, TrendingUpDown, TrendingUp, Landmark, FlaskConical, ArrowDownToLine, ArrowUpFromLine, Hourglass, CircleCheck, Unlock, Banknote, Receipt, ScrollText, BadgePercent, Tag, Activity, Timer, MoveHorizontal, Leaf, PieChart, Ruler, Building2, type LucideIcon } from 'lucide-react';

export function Card({ title, action, children, className = '', sub }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; sub?: ReactNode }) {
  return (
    <section className={`card p-4 transition-colors duration-150 hover:border-gold-antique/40 ${className}`}>
      {(title || action) && (
        <header className="mb-3 flex items-start justify-between gap-3">
          <div><h3 className="text-[15px] font-semibold text-ti-plat">{title}</h3>{sub && <p className="mt-0.5 text-[12px] text-ti-brushed">{sub}</p>}</div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-[28px] font-semibold tracking-tight">{title}</h1>{sub && <p className="mt-1 text-[13px] text-ti-satin">{sub}</p>}</div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Tip({ text, children, align = 'center' }: { text: string; children?: ReactNode; align?: 'center' | 'end' }) {
  const [open, setOpen] = useState(false);
  const end = align === 'end';
  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}>
      {children ?? <button aria-label="Metric definition" className="text-ti-brushed hover:text-gold"><Info size={13} /></button>}
      <AnimatePresence>
        {open && (
          <motion.span role="tooltip" initial={{ opacity: 0, y: 4, x: end ? 0 : '-50%' }} animate={{ opacity: 1, y: 0, x: end ? 0 : '-50%' }} exit={{ opacity: 0 }} transition={{ duration: 0.13 }}
            className={`absolute top-full z-50 mt-2 w-64 ${end ? 'right-0' : 'left-1/2'} rounded-btn border border-ti-gun bg-ti-dark p-2.5 text-[12px] font-normal leading-relaxed text-ti-plat shadow-lg [overflow-wrap:anywhere]`}>
            {text.replace(/([._])/g, '$1​')}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

const sev: Record<string, string> = {
  High: 'bg-neg/10 text-neg', Medium: 'bg-warn/10 text-warn', Low: 'bg-info/10 text-info',
  Filled: 'bg-pos/10 text-pos', Paid: 'bg-pos/10 text-pos', Active: 'bg-pos/10 text-pos', OK: 'bg-pos/10 text-pos', Allowed: 'bg-pos/10 text-pos',
  Rejected: 'bg-neg/10 text-neg', Cancelled: 'bg-ti-gun/60 text-ti-satin', Denied: 'bg-neg/10 text-neg', MISMATCH: 'bg-neg/10 text-neg', Inactive: 'bg-ti-gun/60 text-ti-satin',
  Open: 'bg-info/10 text-info', Working: 'bg-info/10 text-info', 'Partially Filled': 'bg-warn/10 text-warn', Issued: 'bg-warn/10 text-warn',
};
export const Badge = ({ v }: { v?: string | null }) => <span className={`badge ${sev[v ?? ''] ?? 'bg-ti-dark text-ti-light'}`}>{v ?? 'N/A'}</span>;

export function Loading({ rows = 3 }: { rows?: number }) {
  return <div className="space-y-3" aria-busy="true">{Array.from({ length: rows }).map((_, i) => <div key={i} className="skeleton h-24" />)}</div>;
}
export function ErrorState({ error }: { error: any }) {
  const denied = error?.status === 403;
  const unavailable = error?.status === 501;
  return (
    <div className="card flex items-center gap-3 p-6 text-ti-light" role="alert">
      <AlertTriangle className={denied ? 'text-warn' : 'text-neg'} />
      <div><p className="font-medium">{denied ? 'Access restricted' : unavailable ? 'Not available yet' : 'Could not load data'}</p><p className="text-[12px] text-ti-brushed">{error?.message}</p></div>
    </div>
  );
}
export const Empty = ({ text = 'No records' }: { text?: string }) => (
  <div className="flex flex-col items-center gap-2 py-10 text-ti-brushed"><Inbox size={22} /><span>{text}</span></div>
);

/** Renders loading/error states around a query. */
export function Q<T>({ q, children, rows }: { q: { data?: T; isLoading: boolean; error: any }; children: (d: T) => ReactNode; rows?: number }) {
  if (q.isLoading) return <Loading rows={rows} />;
  if (q.error) return <ErrorState error={q.error} />;
  return <>{q.data !== undefined && children(q.data)}</>;
}

export function Tabs({ tabs, value, onChange }: { tabs: string[]; value: string; onChange: (t: string) => void }) {
  return (
    <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto border-b border-ti-gun">
      {tabs.map((t) => (
        <button key={t} role="tab" aria-selected={value === t} onClick={() => onChange(t)}
          className={`relative whitespace-nowrap px-3.5 py-2.5 text-[13px] transition-colors ${value === t ? 'text-gold' : 'text-ti-satin hover:text-ti-plat'}`}>
          {t}
          {value === t && <motion.span layoutId="tab-line" className="absolute inset-x-0 -bottom-px h-0.5 bg-gold" />}
        </button>
      ))}
    </div>
  );
}

export function Select({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: { code: string; name: string }[]; label: string }) {
  return (
    <label className="flex flex-col gap-1"><span className="label">{label}</span>
      <select className="input min-w-[150px] py-1.5" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">All</option>
        {options.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}
      </select>
    </label>
  );
}

// First match wins: specific metrics before generic money/percent fallbacks.
const STAT_ICONS: [RegExp, LucideIcon][] = [
  [/p&l|profit|net movement/i, TrendingUpDown], [/^change|% change/i, Percent], [/baseline/i, Landmark], [/scenario/i, FlaskConical],
  [/cash in/i, ArrowDownToLine], [/cash out/i, ArrowUpFromLine], [/unsettled/i, Hourglass], [/settled/i, CircleCheck], [/available/i, Unlock],
  [/total cash|^cash$/i, Banknote], [/aum|market value|value/i, Landmark], [/invoic/i, Receipt], [/tax/i, ScrollText], [/discount/i, BadgePercent],
  [/currency|fx/i, Coins], [/price/i, Tag], [/beta/i, Activity], [/volatil/i, Activity], [/duration|convexity/i, Timer], [/oas|spread/i, MoveHorizontal],
  [/ytm|yield|coupon/i, Percent], [/esg/i, Leaf], [/concentration/i, PieChart], [/risk/i, Gauge], [/p\/e|range/i, Ruler],
  [/maturity|inception|since|as of|horizon|date/i, CalendarDays], [/benchmark/i, Target], [/custodian/i, Building2], [/client|segment|objective|tolerance/i, Users],
  [/mismatch|duplicate/i, AlertTriangle], [/table|rows|record/i, Database], [/return|aum-wtd/i, TrendingUp], [/cash|fee|amount/i, Wallet],
];
const statIcon = (label: string) => STAT_ICONS.find(([re]) => re.test(label))?.[1] ?? BarChart3;

/** KPI box in the Dashboard tile style: icon chip, label, optional info tip, large value, optional footnote. */
export function Stat({ label, value, tone = '', sub, hint, icon }: { label: string; value: ReactNode; tone?: string; sub?: ReactNode; hint?: string; icon?: LucideIcon }) {
  const I = icon ?? statIcon(label);
  return (
    <div className="flex flex-col gap-3 rounded-card border border-[#2A2D34]/10 bg-white p-4 shadow-[0_1px_2px_rgba(42,45,52,.04)]">
      <div className="flex items-center gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#F4F3EF] text-[#2A2D34] ring-1 ring-[#2A2D34]/10"><I size={15} /></span>
        <span className="min-w-0 flex-1 text-[12.5px] font-medium leading-tight text-ti-satin" title={label}>{label}</span>
        {hint && <Tip text={hint} align="end" />}
      </div>
      <div className={`num text-[24px] leading-none tracking-tight ${tone}`}>{value}</div>
      {sub && <div className="text-[11.5px] text-ti-brushed">{sub}</div>}
    </div>
  );
}
