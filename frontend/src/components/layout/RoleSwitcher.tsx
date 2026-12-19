import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { ROLES } from '../../stores/roles';

/** Role picker for the user menu: full role names, grouped, current role marked. */
export function RoleSwitcher({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const [open, setOpen] = useState(false);
  const cur = ROLES.find((r) => r.code === value) ?? ROLES[0];
  const groups = [['Workspace roles', ROLES.filter((r) => r.category === 'fabric')], ['FinIn roles', ROLES.filter((r) => r.category === 'finin')]] as const;
  return (
    <div className="px-1 py-1.5">
      <span className="px-1 text-[11px] font-medium uppercase tracking-wide text-ti-brushed">View as role</span>
      <button type="button" aria-haspopup="listbox" aria-expanded={open} aria-label="View as role" onClick={() => setOpen(!open)}
        className="mt-1.5 flex w-full items-center justify-between gap-2 rounded-btn border border-[#2A2D34]/15 bg-[#F4F3EF] px-3 py-2 text-left text-[13px] font-medium transition-colors hover:border-[#2A2D34]/30">
        <span className="min-w-0 whitespace-normal leading-snug">{cur.name}</span>
        <ChevronDown size={15} className={`shrink-0 text-ti-brushed transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul role="listbox" aria-label="Roles" className="mt-1.5 max-h-64 overflow-y-auto rounded-btn border border-[#2A2D34]/10 bg-white p-1 shadow-inner">
          {groups.map(([label, list]) => (
            <li key={label} role="presentation">
              <div className="px-2 pb-0.5 pt-2 text-[10.5px] font-semibold uppercase tracking-wide text-ti-brushed">{label}</div>
              <ul role="presentation">{list.map((r) => (
                <li key={r.code} role="option" aria-selected={r.code === value}>
                  <button type="button" onClick={() => { setOpen(false); if (r.code !== value) onChange(r.code); }}
                    className={`flex w-full items-center gap-2 rounded-btn px-2 py-1.5 text-left text-[13px] hover:bg-hover ${r.code === value ? 'bg-[#F4F3EF] font-medium' : ''}`}>
                    <span className="min-w-0 flex-1 whitespace-normal leading-snug">{r.name}</span>
                    <Check size={14} className={r.code === value ? 'shrink-0 text-gold' : 'invisible shrink-0'} />
                  </button>
                </li>))}</ul>
            </li>))}
        </ul>
      )}
    </div>
  );
}
