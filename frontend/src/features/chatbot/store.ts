import { create } from 'zustand';
import { post } from '../../services/api';
import { useAuth } from '../../stores/auth';
import { Block, Conversation, Message } from './types';

const blank = (): Conversation => ({ id: crypto.randomUUID(), title: 'New conversation', messages: [] });

/** Earlier turns sent with a question. A failed question and its error are left out. */
const history = (messages: Message[]) => messages
  .filter((m, i) => !m.error && !messages[i + 1]?.error)
  .slice(-20)
  // name what was charted so follow-ups such as "the second one" make sense
  .map(({ role, text, visuals }) => ({ role, text: [text, ...(visuals ?? []).map((v) => `[Shown ${v.kind} "${v.title}": ${v.labels.join(', ')}]`)]
    .filter(Boolean).join('\n').slice(0, 20000) }));

type S = {
  convos: Conversation[]; active: string; pending: string[];
  select: (id: string) => void; newConvo: () => void; send: (id: string, text: string) => Promise<void>;
};

const fresh = () => { const c = blank(); return { convos: [c], active: c.id, pending: [] as string[] }; };

// kept in memory only; the server stores no conversations
export const useChat = create<S>((set, get) => ({
  ...fresh(),
  select: (active) => set({ active }),
  newConvo: () => set((s) => { const c = blank(); return { convos: [c, ...s.convos], active: c.id }; }),
  send: async (id, text) => {
    const convo = get().convos.find((c) => c.id === id);
    if (!convo || get().pending.includes(id)) return;
    const add = (m: Omit<Message, 'id'>) => set((s) => ({ convos: s.convos.map((c) => (c.id === id
      ? { ...c, title: c.messages.length ? c.title : text.slice(0, 40), messages: [...c.messages, { ...m, id: crypto.randomUUID() }] }
      : c)) }));
    add({ role: 'user', text });
    set((s) => ({ pending: [...s.pending, id] }));
    try {
      const r = await post<{ text: string; visuals: Block[]; sources: string[]; follow_ups?: string[]; sql?: string }>('/ai/chat', { message: text, history: history(convo.messages) });
      add({ role: 'assistant', text: r.text, visuals: r.visuals, sources: r.sources, followUps: r.follow_ups, sql: r.sql });
    } catch (e) {
      add({ role: 'assistant', error: true, text: e instanceof Error && e.message ? e.message : 'FinIn AI is unavailable. Try again.' });
    } finally {
      set((s) => ({ pending: s.pending.filter((p) => p !== id) }));
    }
  },
}));

// another user signing in must never see, or send, the previous user's conversations
useAuth.subscribe((s, prev) => { if (s.user?.id !== prev.user?.id) useChat.setState(fresh()); });
