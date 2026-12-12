import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeftRight, Banknote, Boxes, Briefcase, Building2, Calculator, CalendarCheck, CalendarRange, Cloud, CloudFog, CloudLightning, Coins, Combine, DollarSign, Droplets, Factory, FileText, FolderTree, Gauge, HandCoins, Home, Hourglass, IdCard, Landmark, Layers3, LayoutTemplate, Leaf, LineChart, Percent, PieChart, Receipt, Scale, ShieldAlert, SlidersHorizontal, Spline, Target, Timer, TrendingDown, TrendingUp, UserCheck, Users, Vault, Wallet } from 'lucide-react';
import { Database, Table2, Layers, FileBox, Search, ZoomIn, ZoomOut, Maximize, ChevronsDown, ChevronsUp, ChevronDown, ChevronUp, X, Link2, BookOpen } from 'lucide-react';

// Warehouse -> table type -> tables explorer. Layout is plain HTML; connectors are an SVG drawn
// behind the nodes from measured node positions, so they follow every expand/collapse.

const short = (t: string) => t.replace(/^[a-z]+__/, '');
const SHOW = 5;
const TERM_ICON: Record<string, typeof BookOpen> = {
  'Account': Wallet,
  'Accrued Interest': Percent,
  'Advisor': UserCheck,
  'Allocation': PieChart,
  'Assets Under Management': Landmark,
  'Benchmark': Scale,
  'Billing Profile': Receipt,
  'Block Order': Boxes,
  'Carbon Intensity': Factory,
  'Cash Allocation': Banknote,
  'Commission': HandCoins,
  'Composite': Combine,
  'Convexity': Spline,
  'Custodian': Vault,
  'ESG Score': Leaf,
  'Endogenous Liquidity': Droplets,
  'Executing Broker': Briefcase,
  'Expense Ratio': Calculator,
  'Fee Component': Coins,
  'GICS Sector': Building2,
  'Gross Return': TrendingUp,
  'Household': Home,
  'Invoice': FileText,
  'Market Value': DollarSign,
  'Master Portfolio': FolderTree,
  'Model Portfolio': LayoutTemplate,
  'Modified Duration': Timer,
  'Net Flows': ArrowLeftRight,
  'Net Return': LineChart,
  'Option-Adjusted Spread': SlidersHorizontal,
  'Peer Group': Users,
  'Proof of ID': IdCard,
  'Risk Score': Gauge,
  'Risk Tolerance': ShieldAlert,
  'Scope 1 Emissions': Cloud,
  'Scope 2 Emissions': CloudLightning,
  'Scope 3 Emissions': CloudFog,
  'Settlement Date': CalendarCheck,
  'Share Class': Layers3,
  'Strategy': Target,
  'Threshold Period': CalendarRange,
  'Unrealized Gain/Loss': TrendingDown,
  'Yield to Maturity': Hourglass,
};

type Cat = { key: string; label: string; icon: typeof Table2; tables: string[] };

export function WarehouseTree({ r, defs = [] }: { r: any; defs?: any[] }) {
  const terms = useMemo(() => [...new Set(r.glossary_links.map((g: any) => g.term))].sort() as string[], [r]);
  const [focus, setFocus] = useState<string | null>(null); // selected business term, null = whole warehouse
  const def = focus ? defs.find((d) => d.BusinessTerm === focus) : null;
  const cats = useMemo<Cat[]>(() => {
    const src: string[] = focus ? r.glossary_links.filter((g: any) => g.term === focus).map((g: any) => g.tbl) : [...r.edges.flatMap((e: any) => [e.source, e.target]), ...r.glossary_links.map((g: any) => g.tbl)];
    const all = [...new Set<string>(src)].sort((a, b) => short(a).localeCompare(short(b)));
    const fact = all.filter((t) => /Fact|Rpt/.test(t)); const dim = all.filter((t) => /Dim/.test(t) && !fact.includes(t));
    const other = all.filter((t) => !fact.includes(t) && !dim.includes(t));
    return [{ key: 'fact', label: 'Fact & Report Tables', icon: Table2, tables: fact }, { key: 'dim', label: 'Dimension Tables', icon: Layers, tables: dim },
      { key: 'other', label: 'Other Tables', icon: FileBox, tables: other }].filter((c) => c.tables.length);
  }, [r, focus]);

  const [open, setOpen] = useState<Record<string, boolean>>({}); // "show all" per category
  const [hidden, setHidden] = useState<Record<string, boolean>>({}); // category collapsed entirely
  const [term, setTerm] = useState(''); const [zoom, setZoom] = useState(1); const [sel, setSel] = useState<string | null>(null);
  const q = term.trim().toLowerCase();

  const view = cats.map((c) => {
    const match = q ? c.tables.filter((t) => short(t).toLowerCase().includes(q)) : c.tables;
    const shown = hidden[c.key] ? [] : q || open[c.key] ? match : match.slice(0, SHOW);
    return { ...c, match, shown, more: match.length - shown.length };
  });

  // ---- connectors
  const canvas = useRef<HTMLDivElement>(null); const nodes = useRef(new Map<string, HTMLElement>());
  const [paths, setPaths] = useState<string[]>([]); const [size, setSize] = useState({ w: 0, h: 0 });
  const reg = (id: string) => (el: HTMLElement | null) => { if (el) nodes.current.set(id, el); else nodes.current.delete(id); };
  const measure = useCallback(() => {
    const c = canvas.current; if (!c) return;
    const box = (id: string) => { const el = nodes.current.get(id); if (!el) return null; let x = 0, y = 0, n: HTMLElement | null = el;
      while (n && n !== c) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent as HTMLElement | null; } return { l: x, r: x + el.offsetWidth, cy: y + el.offsetHeight / 2 }; };
    const R = 8; const out: string[] = [];
    const link = (a: { r: number; cy: number }, b: { l: number; cy: number }, midX: number) => {
      const dy = b.cy - a.cy; if (Math.abs(dy) < 1) return out.push(`M${a.r},${a.cy}H${b.l}`);
      const s = Math.sign(dy); const rr = Math.min(R, Math.abs(dy) / 2);
      out.push(`M${a.r},${a.cy}H${midX - rr}Q${midX},${a.cy} ${midX},${a.cy + s * rr}V${b.cy - s * rr}Q${midX},${b.cy} ${midX + rr},${b.cy}H${b.l}`);
    };
    const root = box('root');
    view.forEach((c) => {
      const cb = box(`cat:${c.key}`); if (!root || !cb) return;
      link(root, cb, (root.r + cb.l) / 2);
      [...c.shown.map((t) => `t:${t}`), ...(c.more > 0 || (open[c.key] && c.match.length > SHOW && !q) ? [`more:${c.key}`] : [])].forEach((id) => {
        const tb = box(id); if (tb) link(cb, tb, cb.r + 22);
      });
    });
    const key = out.join('|');
    setPaths((p) => (p.join('|') === key ? p : out));
    setSize((z) => (z.w === c.offsetWidth && z.h === c.offsetHeight ? z : { w: c.offsetWidth, h: c.offsetHeight }));
  }, [view, open, q]);
  useLayoutEffect(measure);
  useEffect(() => { const c = canvas.current; if (!c) return; const ro = new ResizeObserver(() => measure()); ro.observe(c); return () => ro.disconnect(); }, [measure]);

  // ---- toolbar
  const frame = useRef<HTMLDivElement>(null);
  const fit = () => { const f = frame.current, c = canvas.current; if (!f || !c) return; setZoom(Math.max(0.4, Math.min(1.4, Math.min((f.clientWidth - 32) / c.scrollWidth, (f.clientHeight - 32) / c.scrollHeight)))); };
  const all = (v: boolean) => { setHidden(Object.fromEntries(cats.map((c) => [c.key, !v]))); setOpen(Object.fromEntries(cats.map((c) => [c.key, v]))); };

  const tb = 'grid h-8 w-8 place-items-center rounded-lg text-ti-satin transition-colors hover:bg-[#ECEBE6] hover:text-ti-plat';
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 rounded-card border border-[#2A2D34]/10 bg-white px-3 py-2">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ti-brushed" />
          <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search tables…" aria-label="Search tables"
            className="h-8 w-full rounded-lg border border-[#2A2D34]/12 bg-[#F4F3EF] pl-8 pr-3 text-[13px] outline-none focus:border-[#2A2D34]/40" />
        </div>
        <span className="mx-1 h-5 w-px bg-[#2A2D34]/10" />
        <button className={tb} title="Zoom out" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.1).toFixed(2)))}><ZoomOut size={15} /></button>
        <span className="w-11 text-center text-[12px] tabular-nums text-ti-satin">{Math.round(zoom * 100)}%</span>
        <button className={tb} title="Zoom in" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.1).toFixed(2)))}><ZoomIn size={15} /></button>
        <button className={tb} title="Fit to screen" aria-label="Fit to screen" onClick={fit}><Maximize size={15} /></button>
        <span className="mx-1 h-5 w-px bg-[#2A2D34]/10" />
        <button className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] text-ti-satin hover:bg-[#ECEBE6] hover:text-ti-plat" onClick={() => all(true)}><ChevronsDown size={14} />Expand all</button>
        <button className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] text-ti-satin hover:bg-[#ECEBE6] hover:text-ti-plat" onClick={() => all(false)}><ChevronsUp size={14} />Collapse all</button>
      </div>

      {def && <p className="rounded-btn bg-[#ECEBE6] px-3 py-2 text-[13px]"><b>{focus}:</b> {def.Definition}</p>}
      <div className="flex min-h-[480px] gap-3">
        <ul aria-label="Business terms" className="hidden h-[560px] w-[210px] shrink-0 overflow-y-auto rounded-card border border-[#2A2D34]/10 bg-white p-1.5 md:block">
          {[null, ...terms].map((t) => (
            <li key={t ?? 'all'}><button onClick={() => { setFocus(t); setSel(null); setTerm(''); }}
              className={`flex w-full items-center gap-2 rounded-btn px-3 py-1.5 text-left text-[13px] transition-colors ${focus === t ? 'bg-[#2A2D34] text-white' : 'text-ti-satin hover:bg-[#ECEBE6]'}`}>
              {(() => { const I = t === null ? Database : TERM_ICON[t] ?? BookOpen; return <I size={14} className="shrink-0" />; })()}<span className="truncate">{t ?? 'Overall'}</span></button></li>))}
        </ul>
        <div ref={frame} className="relative flex h-[560px] min-w-0 flex-1 overflow-auto rounded-card border border-[#2A2D34]/10 bg-white"
          style={{ backgroundImage: 'radial-gradient(rgba(42,45,52,.14) 0.8px, transparent 0.8px)', backgroundSize: '18px 18px', backgroundColor: '#FFFFFF', backgroundBlendMode: 'normal' }}>
          <div className="m-auto shrink-0" style={{ width: size.w * zoom || undefined, height: size.h * zoom || undefined }}>
          <div style={{ transform: `scale(${zoom})`, transformOrigin: '0 0', width: size.w || undefined }} className="transition-transform duration-200">
            <div ref={canvas} className="relative inline-flex items-center gap-[72px] p-8">
              <svg className="pointer-events-none absolute left-0 top-0" width={size.w} height={size.h} aria-hidden>
                {paths.map((d, i) => <path key={i} d={d} fill="none" stroke="#2A2D34" strokeWidth={1.5} strokeLinecap="round" />)}
              </svg>
              <div ref={reg('root')} className="relative z-10 flex items-center gap-2.5 rounded-xl bg-[#2A2D34] px-5 py-3.5 text-white shadow-[0_8px_20px_-8px_rgba(42,45,52,.6)]">
                {(() => { const I = focus ? TERM_ICON[focus] ?? BookOpen : Database; return <I size={20} className="shrink-0" />; })()}<span className="whitespace-nowrap font-head text-[15px] font-bold">{focus ?? 'Warehouse'}</span>
              </div>
              <div className="relative z-10 flex flex-col gap-10">
                {view.map((c) => (
                  <div key={c.key} className="flex items-center gap-[56px]">
                    <button ref={reg(`cat:${c.key}`)} onClick={() => setHidden({ ...hidden, [c.key]: !hidden[c.key] })} aria-expanded={!hidden[c.key]}
                      className="flex w-[264px] shrink-0 items-center gap-3 rounded-xl border-[1.5px] border-[#2A2D34] bg-[#ECEBE6] px-4 py-3 text-left text-[#2A2D34] shadow-[0_4px_14px_-6px_rgba(42,45,52,.25)] transition hover:-translate-y-px">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white/70"><c.icon size={20} /></span>
                      <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{c.label}</span>
                        <span className="block text-[12px] text-ti-satin">{q ? `${c.match.length} of ${c.tables.length}` : c.tables.length} {c.tables.length === 1 ? 'table' : 'tables'}</span></span>
                      {hidden[c.key] ? <ChevronDown size={15} className="text-ti-brushed" /> : <ChevronUp size={15} className="text-ti-brushed" />}
                    </button>
                    <div className="flex min-h-[44px] flex-col gap-2">
                      <AnimatePresence initial={false}>
                        {c.shown.map((t) => (
                          <motion.button key={t} ref={reg(`t:${t}`)} layout="position" initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -6 }} transition={{ duration: 0.18 }}
                            onClick={() => setSel(t)} onAnimationComplete={measure}
                            className={`flex h-10 w-[250px] items-center gap-2.5 rounded-lg border px-3 text-left text-[13px] transition-colors ${sel === t ? 'border-[#2A2D34] bg-[#2A2D34] text-white' : 'border-[#2A2D34]/12 bg-[#F4F3EF] text-[#2A2D34] hover:border-[#2A2D34] hover:bg-white'}`}>
                            <c.icon size={15} className="shrink-0 opacity-80" /><span className="truncate" title={short(t)}>{short(t)}</span>
                          </motion.button>))}
                      </AnimatePresence>
                      {!q && !hidden[c.key] && c.match.length > SHOW && (
                        <button ref={reg(`more:${c.key}`)} onClick={() => setOpen({ ...open, [c.key]: !open[c.key] })}
                          className="flex h-9 w-[250px] items-center justify-center gap-1.5 rounded-lg border border-[#2A2D34]/12 bg-[#ECEBE6] text-[12.5px] font-medium text-[#2A2D34] transition-colors hover:bg-[#DCDAD0]">
                          {open[c.key] ? <><ChevronUp size={14} />Show less</> : <><ChevronDown size={14} />View all ({c.more} more)</>}
                        </button>)}
                      {q && c.match.length === 0 && <span className="text-[12px] text-ti-brushed">No matching tables</span>}
                    </div>
                  </div>))}
              </div>
            </div>
          </div>
          </div>
        </div>
        <AnimatePresence>{sel && <Details t={sel} r={r} onClose={() => setSel(null)} onPick={setSel} />}</AnimatePresence>
      </div>

      <div className="flex flex-wrap gap-4 text-[12px] text-ti-satin">
        <span className="flex items-center gap-1.5"><Database size={13} />Warehouse</span>
        <span className="flex items-center gap-1.5"><Table2 size={13} />Fact / report table: numbers that change over time</span>
        <span className="flex items-center gap-1.5"><Layers size={13} />Dimension table: describes things facts point to</span>
      </div>
    </div>
  );
}

function Details({ t, r, onClose, onPick }: { t: string; r: any; onClose: () => void; onPick: (t: string) => void }) {
  const joins = r.edges.filter((e: any) => e.source === t || e.target === t);
  const terms = [...new Set(r.glossary_links.filter((g: any) => g.tbl === t).map((g: any) => g.term))] as string[];
  const type = /Fact|Rpt/.test(t) ? 'Fact / report table' : /Dim/.test(t) ? 'Dimension table' : 'Table';
  return (
    <motion.aside initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }} transition={{ duration: 0.18 }}
      className="h-[560px] w-[300px] shrink-0 overflow-y-auto rounded-card border border-[#2A2D34]/10 bg-[#F4F3EF] p-4 shadow-[0_8px_24px_-12px_rgba(42,45,52,.3)]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0"><div className="text-[11px] text-ti-brushed">{type}</div><h3 className="break-words text-[16px] font-semibold">{short(t)}</h3>
          <div className="text-[11.5px] text-ti-brushed">{t.split('__')[0]} schema</div></div>
        <button aria-label="Close details" onClick={onClose} className="rounded-lg p-1 text-ti-brushed hover:bg-white hover:text-ti-plat"><X size={16} /></button>
      </div>
      <h4 className="mt-4 flex items-center gap-1.5 text-[12px] font-semibold text-ti-satin"><Link2 size={13} />Joins ({joins.length})</h4>
      {joins.length ? <ul className="mt-2 space-y-1.5">{joins.map((e: any, i: number) => { const o = e.source === t ? e.target : e.source; return (
        <li key={i}><button onClick={() => onPick(o)} className="w-full rounded-lg border border-[#2A2D34]/10 bg-white px-2.5 py-2 text-left hover:border-[#2A2D34]">
          <span className="block text-[13px] font-medium">{short(o)}</span>
          <span className="block text-[11.5px] text-ti-satin">on {e.column}</span>
          {e.orphans > 0 && <span className="block text-[11.5px] text-[#DC2626]">{e.orphans} unmatched rows</span>}
        </button></li>); })}</ul> : <p className="mt-1 text-[12px] text-ti-brushed">No verified joins recorded.</p>}
      <h4 className="mt-4 flex items-center gap-1.5 text-[12px] font-semibold text-ti-satin"><BookOpen size={13} />Business terms ({terms.length})</h4>
      {terms.length ? <div className="mt-2 flex flex-wrap gap-1.5">{terms.map((x) => <span key={x} className="rounded-full border border-[#2A2D34]/12 bg-white px-2 py-0.5 text-[11.5px]">{x}</span>)}</div>
        : <p className="mt-1 text-[12px] text-ti-brushed">No glossary terms mapped.</p>}
    </motion.aside>
  );
}
