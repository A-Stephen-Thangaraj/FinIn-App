// Role definitions mirrored from rayfin/data/roles.ts (the Fabric ModelRole seed) so the UI can switch roles offline.
export type RoleDef = { code: string; name: string; category: 'fabric' | 'finin'; scope: string; modules: string[] };
const ALL_MODULES = [
  'dashboard', 'insights', 'portfolios', 'performance', 'benchmarks', 'securities',
  'scenarios', 'glossary', 'finin-ai', 'reports', 'settings',
  'risk', 'cash', 'esg', 'trading', 'clients', 'advisors',
  'billing', 'catalog', 'quality', 'access', 'audit', 'export',
];

const CORE_MODULES = [
  'dashboard', 'insights', 'portfolios', 'performance', 'benchmarks',
  'securities', 'scenarios', 'glossary', 'finin-ai', 'reports', 'settings',
];

export const ROLES: RoleDef[] = [
  // Standard Fabric Workspace Roles
  { code: 'Admin', name: 'Fabric Workspace Admin', category: 'fabric', scope: 'workspace', modules: [...ALL_MODULES] },
  { code: 'Member', name: 'Fabric Workspace Member', category: 'fabric', scope: 'workspace', modules: [...CORE_MODULES, 'risk', 'cash', 'esg', 'trading', 'export'] },
  { code: 'Contributor', name: 'Fabric Workspace Contributor', category: 'fabric', scope: 'workspace', modules: [...CORE_MODULES, 'risk', 'cash', 'esg', 'export'] },
  { code: 'Viewer', name: 'Fabric Workspace Viewer', category: 'fabric', scope: 'workspace', modules: [...CORE_MODULES] },

  // FinIn Application Roles
  { code: 'ADMIN', name: 'Administrator', category: 'finin', scope: 'firm-wide', modules: [...ALL_MODULES] },
  { code: 'EXEC', name: 'Executive', category: 'finin', scope: 'firm-wide', modules: [...CORE_MODULES, 'risk', 'cash', 'esg', 'trading', 'clients', 'advisors', 'billing', 'export'] },
  { code: 'PM', name: 'Portfolio Manager', category: 'finin', scope: 'portfolio', modules: [...CORE_MODULES, 'risk', 'cash', 'esg', 'trading', 'export'] },
  { code: 'RISK', name: 'Risk Officer', category: 'finin', scope: 'firm-wide', modules: [...CORE_MODULES, 'risk', 'cash', 'esg', 'trading', 'export'] },
  { code: 'ANALYST', name: 'Investment Analyst', category: 'finin', scope: 'firm-wide', modules: [...CORE_MODULES, 'risk', 'cash', 'esg', 'export'] },
  { code: 'TRADER', name: 'Trader', category: 'finin', scope: 'firm-wide', modules: [...CORE_MODULES, 'trading'] },
  { code: 'ADVISOR', name: 'Client Advisor', category: 'finin', scope: 'portfolio', modules: [...CORE_MODULES, 'clients', 'advisors'] },
  { code: 'CLIENT_SVC', name: 'Client Service', category: 'finin', scope: 'book', modules: [...CORE_MODULES, 'clients', 'advisors'] },
  { code: 'BILLING', name: 'Billing Specialist', category: 'finin', scope: 'firm-wide', modules: [...CORE_MODULES, 'billing', 'export'] },
  { code: 'STEWARD', name: 'Data Steward', category: 'finin', scope: 'firm-wide', modules: [...CORE_MODULES, 'catalog', 'quality', 'export'] },
  { code: 'ENG', name: 'Data Engineer', category: 'finin', scope: 'firm-wide', modules: [...CORE_MODULES, 'catalog', 'quality'] },
];

/** Which exported data set (frontend/public/snapshot/<set>.json) a role reads. Firm-wide roles share one. */
export const dataSetFor = (code: string) => (['TRADER', 'PM', 'ADVISOR', 'CLIENT_SVC'].includes(code) ? code : 'ADMIN');
