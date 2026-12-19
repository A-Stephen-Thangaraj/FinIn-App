import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Copy, Check, Send, ThumbsDown, ThumbsUp, Sparkles, BarChart3, LineChart, Shield, Waves, PieChart, Trophy } from 'lucide-react';
import { Conversation, Message } from './types';
import { SUGGESTIONS } from './suggestions';
import { useChat } from './store';
import { Orb } from './Orb';
import { Visual } from './Visual';

const icons = [BarChart3, LineChart, Trophy, Shield, Waves, PieChart];

function Bubble({ m, onAsk }: { m: Message; onAsk?: (q: string) => void }) {
  const [copied, setCopied] = useState(false); const [vote, setVote] = useState<0 | 1 | -1>(0);
  const user = m.role === 'user';
  // copy the text and the figures behind each visual (tab-separated, pastes into a spreadsheet)
  const copyText = () => [m.text, ...(m.visuals ?? []).map((v) => [v.title, ['', ...v.series.map((s) => s.name)].join('\t'),
    ...v.labels.map((l, i) => [l, ...v.series.map((s) => s.data[i] ?? '')].join('\t'))].join('\n'))].filter(Boolean).join('\n\n');
  return (
    <motion.div data-msg initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className={`flex gap-3 ${user ? 'justify-end' : ''}`}>
      {!user && <span className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full border border-[#2A2D34]/50 bg-[#FFFFFF]"><Sparkles size={14} className="text-[#2A2D34]" /></span>}
      <div className={`min-w-0 max-w-[85%] space-y-3 rounded-2xl px-4 py-3 ${m.visuals?.length ? 'w-full max-w-3xl' : ''} ${user ? 'bg-[#E6E4DD]' : 'bg-[#FFFFFF] border border-[#D6D3CA]'}`}>
        {m.visuals?.map((v, i) => <Visual key={i} b={v} />)}
        {!!m.text && <p role={m.error ? 'alert' : undefined} className={`whitespace-pre-wrap break-words leading-relaxed ${m.error ? 'text-[#A23B32]' : 'text-[#2A2D34]'}`}>{m.text}</p>}
        {!!m.sources?.length && <div className="flex flex-wrap gap-1.5">{m.sources.map((s) => <span key={s} className="badge border border-[#D6D3CA] text-[#3A3E47]">{s}</span>)}</div>}
        {m.sql && (
          <details className="text-[12px] text-[#6E737E]">
            <summary className="cursor-pointer select-none">How this was calculated</summary>
            <pre className="mt-1 overflow-x-auto whitespace-pre-wrap rounded-md border border-[#E4E1D8] bg-[#F7F5EF] p-2 text-[11.5px] text-[#3A3E47]">{m.sql}</pre>
          </details>)}
        {!!m.followUps?.length && onAsk && (
          <div className="flex flex-wrap gap-1.5 pt-1" aria-label="Suggested follow-up questions">
            {m.followUps.map((f) => <button key={f} onClick={() => onAsk(f)} className="rounded-full border border-[#D6D3CA] px-3 py-1 text-[12px] text-[#3A3E47] transition-colors hover:border-[#8A8F99] hover:text-[#2A2D34]">{f}</button>)}
          </div>)}
        {!user && !m.error && (
          <div className="flex gap-1 pt-1 text-[#6E737E]">
            <button aria-label="Copy response" className="rounded p-1 hover:text-[#2A2D34]" onClick={() => { navigator.clipboard.writeText(copyText()); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>{copied ? <Check size={14} /> : <Copy size={14} />}</button>
            <button aria-label="Helpful" aria-pressed={vote === 1} className={`rounded p-1 hover:text-[#2A2D34] ${vote === 1 ? 'text-[#2A2D34]' : ''}`} onClick={() => setVote(vote === 1 ? 0 : 1)}><ThumbsUp size={14} /></button>
            <button aria-label="Not helpful" aria-pressed={vote === -1} className={`rounded p-1 hover:text-[#2A2D34] ${vote === -1 ? 'text-[#2A2D34]' : ''}`} onClick={() => setVote(vote === -1 ? 0 : -1)}><ThumbsDown size={14} /></button>
          </div>)}
      </div>
    </motion.div>
  );
}

export function ChatPanel({ convo, compact }: { convo: Conversation; compact?: boolean }) {
  const [text, setText] = useState('');
  const { pending, send: ask } = useChat();
  const typing = pending.includes(convo.id);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { // a tall answer is read from its top, not its end
    const last = convo.messages.at(-1);
    // (the typing dots linger while animating out, so find the message itself)
    const answer = !typing && last?.role === 'assistant' && [...(end.current?.parentElement?.querySelectorAll('[data-msg]') ?? [])].at(-1);
    if (answer) answer.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else end.current?.scrollIntoView({ behavior: 'smooth' }); }, [convo.messages, typing]);
  const send = () => {
    if (!text.trim() || typing) return;
    setText(''); ask(convo.id, text.trim());
  };
  return (
    <div className="flex h-full min-h-0 flex-col bg-[#ECEBE6]">
      <div className="flex-1 space-y-4 overflow-y-auto p-4 md:p-6">
        {!convo.messages.length ? (
          <div className="mx-auto flex max-w-2xl flex-col items-center pt-6 text-center">
            <Orb size={compact ? 96 : 150} />
            {compact ? <h2 className="mt-6 font-head text-[19px] font-semibold text-[#2A2D34]">What would you like to explore today?</h2> : <h1 className="mt-6 font-head text-[26px] font-semibold text-[#2A2D34]">What would you like to explore today?</h1>}
            <p className="mt-2 text-[#3A3E47]">Your intelligent workspace for portfolio analytics, financial insights, and investment data.</p>
            <div className={`mt-6 grid w-full gap-2.5 ${compact ? '' : 'sm:grid-cols-2'}`}>
              {SUGGESTIONS.map((s, i) => { const I = icons[i]; return (
                <button key={s} onClick={() => setText(s)} className="group flex items-center gap-3 rounded-xl border border-[#D6D3CA] bg-[#FFFFFF] p-3 text-left text-[13px] text-[#3A3E47] transition-colors duration-150 hover:border-[#8A8F99] hover:text-[#2A2D34]">
                  <I size={16} className="shrink-0 text-[#6E737E] group-hover:text-[#2A2D34]" />{s}</button>); })}
            </div>
          </div>
        ) : convo.messages.map((m, i) => <Bubble key={m.id} m={m} onAsk={i === convo.messages.length - 1 && !typing ? (q) => ask(convo.id, q) : undefined} />)}
        <AnimatePresence>{typing && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex gap-1.5 pl-10" aria-label="FinIn AI is thinking">
            {[0, 1, 2].map((i) => <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-[#2A2D34]" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1, delay: i * 0.15 }} />)}
          </motion.div>)}</AnimatePresence>
        <div ref={end} />
      </div>
      <div className="border-t border-[#D6D3CA] p-3 md:p-4">
        <div className="flex items-end gap-2 rounded-xl border border-[#D6D3CA] bg-[#F4F3EF] p-2 transition-colors focus-within:border-[#2A2D34]">
          <textarea aria-label="Message FinIn AI" rows={1} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask about portfolios, performance or risk…"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            className="max-h-40 min-h-[38px] flex-1 resize-none bg-transparent px-2 py-2 text-[#2A2D34] outline-none placeholder:text-[#6E737E]" />
          <button aria-label="Send message" onClick={() => send()} disabled={!text.trim() || typing} className="grid h-9 w-9 place-items-center rounded-lg bg-[#2A2D34] text-[#F4F3EF] transition-colors hover:bg-[#1C1E20] disabled:opacity-40"><Send size={16} /></button>
        </div>
        <p className="mt-2 text-center text-[11px] text-[#6E737E]">Answers are computed from the same warehouse snapshot as the pages (rule-based, not a free-form AI) · check important figures</p>
      </div>
    </div>
  );
}
