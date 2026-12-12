import { lazy, ReactNode, Suspense, useEffect } from 'react';
import { api } from './services/api';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Shell } from './components/layout/Shell';
import { useAuth } from './stores/auth';
import { ErrorState, Loading } from './components/common/ui';
import Login from './features/administration/Login';

const L = (f: () => Promise<any>, name = 'default') => lazy(() => f().then((m) => ({ default: m[name] })));
const pages: [string, string, React.LazyExoticComponent<any>][] = [
  ['/', 'dashboard', L(() => import('./features/dashboard/Dashboard'))],
  ['/portfolios', 'portfolios', L(() => import('./features/portfolios/Portfolios'))],
  ['/portfolios/:id', 'portfolios', L(() => import('./features/portfolios/PortfolioDetail'))],
  ['/benchmarks', 'benchmarks', L(() => import('./features/performance/Performance'), 'Benchmarks')],
  ['/securities', 'securities', L(() => import('./features/securities/Securities'))],
  ['/securities/:id', 'securities', L(() => import('./features/securities/Securities'), 'SecurityDetail')],
  ['/scenarios', 'scenarios', L(() => import('./features/scenarios/ScenarioLab'))],
  ['/risk', 'risk', L(() => import('./features/risk/Risk'))],
  ['/cash', 'cash', L(() => import('./features/cash/Cash'))],
  ['/trading', 'trading', L(() => import('./features/trading/Trading'))],
  ['/esg', 'esg', L(() => import('./features/esg/Esg'))],
  ['/clients', 'clients', L(() => import('./features/clients/Clients'))],
  ['/clients/:id', 'clients', L(() => import('./features/clients/Clients'), 'ClientDetail')],
  ['/accounts/:id', 'clients', L(() => import('./features/clients/Clients'), 'AccountDetail')],
  ['/advisors', 'advisors', L(() => import('./features/clients/Clients'), 'Advisors')],
  ['/billing', 'billing', L(() => import('./features/billing/Billing'))],
  ['/reports', 'reports', L(() => import('./features/dashboard/Reports'))],
  ['/finin-ai', 'finin-ai', L(() => import('./features/chatbot/FinInAI'))],
  ['/glossary', 'glossary', L(() => import('./features/governance/Governance'), 'Glossary')],
  ['/data-catalog', 'catalog', L(() => import('./features/governance/Governance'), 'Catalog')],
  ['/data-quality', 'quality', L(() => import('./features/governance/Governance'), 'Quality')],
  ['/access', 'access', L(() => import('./features/administration/Admin'), 'Access')],
  ['/audit', 'audit', L(() => import('./features/administration/Admin'), 'Audit')],
  ['/settings', 'settings', L(() => import('./features/administration/Admin'), 'Settings')],
];

const qc = new QueryClient({ defaultOptions: { queries: { retry: (n, e: any) => e?.status !== 403 && n < 1, refetchOnWindowFocus: false } } });

function Guard({ m, children }: { m: string; children: ReactNode }) {
  const mods = useAuth((s) => s.user?.modules ?? []);
  // UI convenience only: the API enforces the same rule server-side.
  return mods.includes(m) ? <>{children}</> : <ErrorState error={{ status: 403, message: 'Your role does not include this module.' }} />;
}

function Authed() {
  const access = useAuth((s) => s.access);
  // Re-read the user's permitted modules on load so a saved session picks up access changes without re-login.
  useEffect(() => { if (access) api('/auth/me').then((u) => useAuth.setState({ user: u })).catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return access ? <Shell /> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <QueryClientProvider client={qc}>
      <BrowserRouter>
        <Suspense fallback={<div className="p-8"><Loading /></div>}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route element={<Authed />}>
              {pages.map(([p, m, C]) => <Route key={p} path={p} element={<Guard m={m}><C /></Guard>} />)}
              <Route path="/performance" element={<Navigate to="/portfolios?tab=performance" replace />} />
              <Route path="/insights" element={<Navigate to="/" replace />} />
              <Route path="*" element={<ErrorState error={{ message: 'Page not found' }} />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
