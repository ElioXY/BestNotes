/** AI chat sessions — persisted in IndexedDB so conversations survive relaunches. */
import { create } from 'zustand';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import { nanoid } from 'nanoid';

export interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  ts: number;
  error?: boolean;
  attachments?: { notebookId?: string; title?: string; chars: number }[];
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMsg[];
  createdAt: number;
  updatedAt: number;
  /** Optional note context. */
  notebookId?: string;
  pdfId?: string;
}

const CHAT_KEY = 'bestnotes.chats.v1';

interface ChatState {
  sessions: ChatSession[];
  activeId: string | null;
  hydrate: () => Promise<void>;
  newSession: (init?: Partial<ChatSession>) => ChatSession;
  select: (id: string | null) => void;
  send: (sessionId: string, msg: Omit<ChatMsg, 'id' | 'ts'>) => void;
  update: (sessionId: string, patch: (s: ChatSession) => ChatSession) => void;
  remove: (id: string) => void;
}

export const useChat = create<ChatState>((set, get) => {
  const save = () => void idbSet(CHAT_KEY, get().sessions);
  return {
    sessions: [],
    activeId: null,
    hydrate: async () => {
      const saved = await idbGet<ChatSession[]>(CHAT_KEY);
      if (saved) set({ sessions: saved, activeId: saved[0]?.id ?? null });
    },
    newSession: (init) => {
      const session: ChatSession = {
        id: nanoid(10),
        title: 'Nueva conversación',
        messages: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
        ...init,
      };
      set((s) => ({ sessions: [session, ...s.sessions], activeId: session.id }));
      save();
      return session;
    },
    select: (id) => set({ activeId: id }),
    send: (sessionId, msg) => {
      set((s) => ({
        sessions: s.sessions.map((sess) =>
          sess.id === sessionId
            ? {
                ...sess,
                messages: [...sess.messages, { ...msg, id: nanoid(8), ts: Date.now() }],
                updatedAt: Date.now(),
                title:
                  sess.messages.length === 0 && msg.role === 'user' && sess.title === 'Nueva conversación'
                    ? msg.content.slice(0, 42)
                    : sess.title,
              }
            : sess,
        ),
      }));
      save();
    },
    update: (sessionId, patch) => {
      set((s) => ({ sessions: s.sessions.map((sess) => (sess.id === sessionId ? patch(sess) : sess)) }));
      save();
    },
    remove: (id) => {
      set((s) => ({ sessions: s.sessions.filter((sess) => sess.id !== id), activeId: s.activeId === id ? null : s.activeId }));
      save();
    },
  };
});
