import { Suspense, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { ChatDrawer } from '../../features/chatbot/FinInAI';
import { flatNav } from './nav';
import { useUi } from '../../stores/auth';
import { Loading } from '../common/ui';
import { PageBoundary } from '../common/PageBoundary';

export function Shell() {
  const loc = useLocation(); const [mobile, setMobile] = useState(false); const visit = useUi((s) => s.visit);
  useEffect(() => { const n = flatNav.find((x) => x.to === loc.pathname); visit(loc.pathname, n?.label ?? loc.pathname); setMobile(false); }, [loc.pathname, visit]);
  return (
    <div className="flex h-screen overflow-hidden">
      <div className="hidden lg:flex print:hidden"><Sidebar /></div>
      <AnimatePresence>{mobile && (<>
        <motion.div className="fixed inset-0 z-40 bg-black/70 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobile(false)} />
        <motion.div className="fixed inset-y-0 left-0 z-50 lg:hidden" initial={{ x: -260 }} animate={{ x: 0 }} exit={{ x: -260 }} transition={{ duration: 0.22 }}><Sidebar mobile onNavigate={() => setMobile(false)} /></motion.div></>)}
      </AnimatePresence>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="print:hidden"><Topbar onMenu={() => setMobile(true)} /></div>
        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8">
          <motion.div key={loc.pathname} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28 }} className="mx-auto max-w-[1600px]">
            {/* Page-level Suspense: loading a page shows a spinner here instead of blanking the whole app. */}
            <PageBoundary key={loc.pathname}><Suspense fallback={<Loading />}><Outlet /></Suspense></PageBoundary></motion.div>
        </main>
      </div>
      <ChatDrawer />
    </div>
  );
}
