import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, Search, Sparkles, X, Maximize2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ChatPanel } from './ChatPanel';
import { useChat } from './store';
import { useUi } from '../../stores/auth';

export default function FinInAIPage() {
  const { convos, active, select, newConvo } = useChat();
  const [q, setQ] = useState('');
  const convo = convos.find((c) => c.id === active)!;
  return (
    <div className="-m-4 flex h-[calc(100vh-64px)] md:-m-6 lg:-m-8">
      <aside className="hidden w-72 shrink-0 flex-col border-r border-[#D6D3CA] bg-[#F4F3EF] md:flex">
        <div className="flex items-center gap-2 p-4"><Sparkles className="text-[#2A2D34]" size={18} /><span className="font-head font-semibold">FinIn AI</span></div>
        <div className="px-3"><button onClick={newConvo} className="btn-primary w-full justify-center"><Plus size={15} />New conversation</button>
          <div className="relative mt-3"><Search size={14} className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-[#6E737E]" />
            <input className="input w-full py-1.5 pl-8" placeholder="Search conversations" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search conversations" /></div></div>
        <nav className="mt-3 flex-1 overflow-y-auto px-2" aria-label="Conversation history">
          {convos.filter((c) => c.title.toLowerCase().includes(q.toLowerCase())).map((c) => (
            <button key={c.id} onClick={() => select(c.id)} className={`mb-0.5 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] ${c.id === active ? 'bg-[#2A2D34]/[0.08] text-[#2A2D34]' : 'text-[#3A3E47] hover:bg-[#E2E0D8]'}`}>
              <span className="flex-1 truncate">{c.title}</span></button>))}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between border-b border-[#D6D3CA] bg-[#ECEBE6] px-4 py-2.5 md:hidden"><span className="font-head font-semibold">FinIn AI</span></div>
        <ChatPanel convo={convo} />
      </div>
    </div>
  );
}

export function ChatDrawer() {
  const { chatOpen, setChat } = useUi();
  const { convos, active } = useChat();
  const convo = convos.find((c) => c.id === active)!;
  return (
    <AnimatePresence>{chatOpen && (<>
      <motion.div className="fixed inset-0 z-40 bg-black/60" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setChat(false)} />
      <motion.aside role="dialog" aria-label="FinIn AI" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ duration: 0.22, ease: 'easeOut' }}
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-[#D6D3CA] bg-[#ECEBE6]">
        <div className="flex items-center gap-2 border-b border-[#D6D3CA] bg-[#F4F3EF] px-4 py-3"><Sparkles className="text-[#2A2D34]" size={17} /><span className="font-head font-semibold">FinIn AI</span>
          <span className="flex-1" /><Link to="/finin-ai" onClick={() => setChat(false)} aria-label="Open full screen" className="p-1 text-[#6E737E] hover:text-[#2A2D34]"><Maximize2 size={16} /></Link>
          <button aria-label="Close" onClick={() => setChat(false)} className="p-1 text-[#6E737E] hover:text-[#2A2D34]"><X size={17} /></button></div>
        <div className="min-h-0 flex-1"><ChatPanel convo={convo} compact /></div>
      </motion.aside></>)}</AnimatePresence>
  );
}
