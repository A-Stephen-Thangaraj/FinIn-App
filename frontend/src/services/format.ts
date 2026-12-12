const na = 'N/A';
export const money = (v?: number | null, compact = true) =>
  v == null || Number.isNaN(v) ? na : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: compact ? 'compact' : 'standard', maximumFractionDigits: compact ? 2 : 0 }).format(v);
export const num = (v?: number | null, d = 0) => (v == null ? na : new Intl.NumberFormat('en-US', { maximumFractionDigits: d, minimumFractionDigits: d }).format(v));
export const pct = (v?: number | null, d = 2, sign = true) => (v == null ? na : `${sign && v > 0 ? '+' : ''}${v.toFixed(d)}%`);
export const date = (v?: string | null) => (v ? new Date(v.replace(' ', 'T')).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : na);
export const tone = (v?: number | null) => (v == null ? 'text-ti-brushed' : v > 0 ? 'text-pos' : v < 0 ? 'text-neg' : 'text-ti-satin');
export const fmtBy = (f: string, v: any) => (f === 'currency' ? money(v) : f === 'pct' ? pct(v) : f === 'int' ? num(v) : String(v ?? na));
