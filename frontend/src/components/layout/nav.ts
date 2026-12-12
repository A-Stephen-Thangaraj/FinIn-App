import { LayoutDashboard, Briefcase, Scale, Search, FlaskConical, ShieldAlert, Wallet, ArrowLeftRight, Leaf,
  Users, UserCheck, Receipt, FileText, Sparkles, BookOpen, Database, ShieldCheck, KeyRound, ScrollText, Settings } from 'lucide-react';

export const NAV = [
  { group: 'Overview', items: [
    { to: '/', label: 'Executive Dashboard', icon: LayoutDashboard, m: 'dashboard' }] },
  { group: 'Investment Management', items: [
    { to: '/portfolios', label: 'Portfolio Manager', icon: Briefcase, m: 'portfolios' },
    { to: '/benchmarks', label: 'Benchmark Analysis', icon: Scale, m: 'benchmarks' },
    { to: '/securities', label: 'Security Explorer', icon: Search, m: 'securities' },
    { to: '/scenarios', label: 'Investment Scenario Lab', icon: FlaskConical, m: 'scenarios' }] },
  { group: 'Risk and Operations', items: [
    { to: '/risk', label: 'Risk Management', icon: ShieldAlert, m: 'risk' },
    { to: '/cash', label: 'Cash & Liquidity', icon: Wallet, m: 'cash' },
    { to: '/trading', label: 'Trading & Orders', icon: ArrowLeftRight, m: 'trading' },
    { to: '/esg', label: 'ESG & Sustainability', icon: Leaf, m: 'esg' }] },
  { group: 'Client and Business', items: [
    { to: '/clients', label: 'Clients & Accounts', icon: Users, m: 'clients' },
    { to: '/advisors', label: 'Advisors', icon: UserCheck, m: 'advisors' },
    { to: '/billing', label: 'Billing & Revenue', icon: Receipt, m: 'billing' },
    { to: '/reports', label: 'Reports', icon: FileText, m: 'reports' }] },
  { group: 'Intelligence', items: [
    { to: '/finin-ai', label: 'FinIn AI', icon: Sparkles, m: 'finin-ai' },
    { to: '/glossary', label: 'Business Glossary', icon: BookOpen, m: 'glossary' }] },
  { group: 'Administration', items: [
    { to: '/data-catalog', label: 'Data Catalog', icon: Database, m: 'catalog' },
    { to: '/data-quality', label: 'Data Quality', icon: ShieldCheck, m: 'quality' },
    { to: '/access', label: 'Access Management', icon: KeyRound, m: 'access' },
    { to: '/audit', label: 'Audit Logs', icon: ScrollText, m: 'audit' },
    { to: '/settings', label: 'Settings', icon: Settings, m: 'settings' }] },
];

export const flatNav = NAV.flatMap((g) => g.items);
