/** Saves rows as CSV, or as an HTML table with an .xls extension, which Excel opens. */
export function saveRows(name: string, cols: string[], rows: Record<string, unknown>[], fmt: 'csv' | 'xlsx') {
  const cell = (v: unknown) => (v == null ? '' : String(v));
  const stamp = new Date().toISOString().slice(0, 10);
  let blob: Blob, file: string;
  if (fmt === 'csv') {
    const esc = (v: unknown) => `"${cell(v).replace(/"/g, '""')}"`;
    blob = new Blob(['\ufeff' + [cols.map(esc).join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    file = `${name}-${stamp}.csv`;
  } else {
    const h = (v: unknown) => cell(v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    blob = new Blob([`<meta charset="utf-8"><table><tr>${cols.map((c) => `<th>${h(c)}</th>`).join('')}</tr>${rows.map((r) => `<tr>${cols.map((c) => `<td>${h(r[c])}</td>`).join('')}</tr>`).join('')}</table>`], { type: 'application/vnd.ms-excel' });
    file = `${name}-${stamp}.xls`;
  }
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: file }).click();
  URL.revokeObjectURL(url);
}
