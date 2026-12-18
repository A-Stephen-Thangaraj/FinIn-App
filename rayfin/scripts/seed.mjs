import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSXModule from 'xlsx';
import { RayfinClient, suppliedToken } from '@microsoft/rayfin-client';
import { dataService } from '@microsoft/rayfin-data';

const XLSX = XLSXModule.default || XLSXModule;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

// Load .env.local
const envPath = path.join(rootDir, '.env.local');
const env = {};
for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}

const client = RayfinClient.create({
  baseUrl: env.VITE_RAYFIN_API_URL,
  publishableKey: env.VITE_RAYFIN_PUBLISHABLE_KEY,
  auth: suppliedToken(),
  services: { data: dataService() },
});

function toIsoDate(v) {
  if (!v) return new Date().toISOString();
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'number') {
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    return d.toISOString();
  }
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

function num(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function optNum(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

async function seedEntity(name, rows) {
  const repo = client.data[name];
  const existing = await repo.findMany({ first: 1 }).catch((e) => {
    console.error(`Error checking ${name}:`, e.message);
    return [];
  });
  if (existing && existing.length > 0) {
    console.log(`⏭️  ${name}: already has data, skipping`);
    return;
  }
  console.log(`📥 Seeding ${name} (${rows.length} rows)...`);
  let ok = 0;
  const batchSize = 10;
  for (let i = 0; i < rows.length; i += batchSize) {
    const chunk = rows.slice(i, i + batchSize);
    await Promise.all(
      chunk.map(async (row) => {
        try {
          await repo.create({ id: crypto.randomUUID(), ...row });
          ok++;
        } catch (err) {
          if (ok === 0) console.error(`  ❌ Sample error in ${name}:`, err.message);
        }
      }),
    );
  }
  console.log(`✅ ${name}: inserted ${ok}/${rows.length}`);
}

const ALL_MODULES = [
  'dashboard', 'insights', 'portfolios', 'performance', 'benchmarks', 'securities',
  'scenarios', 'glossary', 'finin-ai', 'reports', 'settings',
  'risk', 'cash', 'esg', 'trading', 'clients', 'advisors',
  'billing', 'catalog', 'quality', 'access', 'audit', 'export',
];
const CORE = [
  'dashboard', 'insights', 'portfolios', 'performance', 'benchmarks',
  'securities', 'scenarios', 'glossary', 'finin-ai', 'reports', 'settings',
];
const DEFAULT_ROLES = [
  { code: 'Admin', name: 'Fabric Workspace Admin', category: 'fabric', scope: 'workspace', modules: ALL_MODULES },
  { code: 'Member', name: 'Fabric Workspace Member', category: 'fabric', scope: 'workspace', modules: [...CORE, 'risk', 'cash', 'esg', 'trading', 'export'] },
  { code: 'Contributor', name: 'Fabric Workspace Contributor', category: 'fabric', scope: 'workspace', modules: [...CORE, 'risk', 'cash', 'esg', 'export'] },
  { code: 'Viewer', name: 'Fabric Workspace Viewer', category: 'fabric', scope: 'workspace', modules: CORE },
  { code: 'ADMIN', name: 'Administrator', category: 'finin', scope: 'firm-wide', modules: ALL_MODULES },
  { code: 'EXEC', name: 'Executive', category: 'finin', scope: 'firm-wide', modules: [...CORE, 'risk', 'cash', 'esg', 'trading', 'clients', 'advisors', 'billing', 'export'] },
  { code: 'PM', name: 'Portfolio Manager', category: 'finin', scope: 'portfolio', modules: [...CORE, 'risk', 'cash', 'esg', 'trading', 'export'] },
  { code: 'RISK', name: 'Risk Officer', category: 'finin', scope: 'firm-wide', modules: [...CORE, 'risk', 'cash', 'esg', 'trading', 'export'] },
  { code: 'ANALYST', name: 'Investment Analyst', category: 'finin', scope: 'firm-wide', modules: [...CORE, 'risk', 'cash', 'esg', 'export'] },
  { code: 'TRADER', name: 'Trader', category: 'finin', scope: 'firm-wide', modules: [...CORE, 'trading'] },
  { code: 'ADVISOR', name: 'Client Advisor', category: 'finin', scope: 'portfolio', modules: [...CORE, 'clients', 'advisors'] },
  { code: 'CLIENT_SVC', name: 'Client Service', category: 'finin', scope: 'book', modules: [...CORE, 'clients', 'advisors'] },
  { code: 'BILLING', name: 'Billing Specialist', category: 'finin', scope: 'firm-wide', modules: [...CORE, 'billing', 'export'] },
  { code: 'STEWARD', name: 'Data Steward', category: 'finin', scope: 'firm-wide', modules: [...CORE, 'catalog', 'quality', 'export'] },
  { code: 'ENG', name: 'Data Engineer', category: 'finin', scope: 'firm-wide', modules: [...CORE, 'catalog', 'quality'] },
];

async function main() {
  const wb = XLSX.readFile(path.join(rootDir, 'data', 'FinIn_Warehouse_All_Tables.xlsx'));
  const sheet = (name) => XLSX.utils.sheet_to_json(wb.Sheets[name] || {});

  await seedEntity(
    'app_model_roles',
    DEFAULT_ROLES.map((r) => ({
      code: r.code,
      name: r.name,
      category: r.category,
      scope: r.scope,
      modulesJson: JSON.stringify(r.modules),
      isDefault: true,
    })),
  );

  await seedEntity(
    'app__UserRole',
    sheet('UserRole').map((r) => ({
      userId: num(r.UserId),
      userPrincipalName: String(r.UserPrincipalName ?? ''),
      displayName: String(r.DisplayName ?? ''),
      roleCode: String(r.RoleCode ?? ''),
      roleName: String(r.RoleName ?? ''),
      traderCode: r.TraderCode ? String(r.TraderCode) : null,
      isActive: Boolean(r.IsActive ?? true),
    })),
  );

  await seedEntity(
    'ims__DimPortfolio',
    sheet('DimPortfolio').map((r) => ({
      portfolioKey: num(r.PortfolioKey),
      portfolioCode: String(r.PortfolioCode ?? ''),
      longName: String(r.LongName ?? r.ShortName ?? ''),
      portfolioType: String(r.PortfolioType ?? 'Client'),
      strategyName: r.StrategyCode ? String(r.StrategyCode) : null,
      benchmarkName: r.PrimaryBenchmarkCode ? String(r.PrimaryBenchmarkCode) : null,
      isActive: Boolean(r.IsActive ?? true),
    })),
  );

  // Seed FactAUM (latest 12 months / up to 300 rows for fast seeding)
  const aumRows = sheet('FactAUM');
  await seedEntity(
    'ims__FactAUM',
    aumRows.slice(-300).map((r) => ({
      portfolioCode: String(r.Portfolio_Code ?? ''),
      effectiveDate: toIsoDate(r.Effective_Date),
      totalAum: num(r.Total_Aum),
      securityAum: num(r.Security_Aum),
      cashAum: num(r.Cash_Aum),
      flowsIn: num(r.Flows_In),
      flowsOut: num(r.Flows_Out),
      fees: num(r.Fees),
    })),
  );

  await seedEntity(
    'ims__FactAUM_Performance',
    sheet('FactAUM_Performance').map((r) => ({
      portfolioKey: num(r.Portfolio_Key),
      netMtd: optNum(r.Net_Mtd),
      netQtd: optNum(r.Net_Qtd),
      netYtd: optNum(r.Net_Ytd),
      net1Month: optNum(r.Net_1_Month),
      net12Month: optNum(r.Net_12_Month),
    })),
  );

  await seedEntity(
    'ims__FactPosition',
    sheet('FactPosition').slice(-250).map((r) => ({
      portfolioKey: num(r.PortfolioKey),
      securityKey: num(r.SecurityKey),
      asOfDate: toIsoDate(r.AsOfDate),
      quantity: num(r.Quantity),
      marketValue: num(r.MarketValue),
      bookValue: num(r.BookValue),
    })),
  );

  await seedEntity(
    'ims__FactCash_Balances',
    sheet('FactCash_Balances').slice(-200).map((r) => ({
      portfolioKey: num(r.Portfolio_Key),
      asOfDate: toIsoDate(r.As_Of_Date),
      cashAccountType: String(r.Cash_Account_Type ?? 'Operating'),
      closingBalance: num(r.Closing_Balance),
      availableCashBalance: num(r.Available_Cash_Balance),
    })),
  );

  await seedEntity(
    'ims__FactBilling_Invoice',
    sheet('FactBilling_Invoice').slice(-200).map((r) => ({
      portfolioCode: String(r.Portfolio_Code ?? ''),
      invoiceNumber: String(r.Invoice_Number ?? ''),
      invoiceDate: toIsoDate(r.Invoice_Date),
      feeComponent: String(r.Fee_Component ?? ''),
      feePerComponent: num(r.Fee_Per_Component),
      invoiceAmount: num(r.Invoice_Amount),
      invoiceStatus: String(r.Invoice_Status ?? 'Paid'),
    })),
  );

  client.dispose();
  console.log('🎉 Fabric SQL seeding complete!');
}

main().catch((e) => {
  console.error('Seed failed:', e);
  process.exit(1);
});
