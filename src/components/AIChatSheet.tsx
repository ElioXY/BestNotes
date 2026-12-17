import { useEffect, useRef, useState } from 'react';
import { ArrowUp, BookOpen, Copy, FileText, HelpCircle, KeyRound, Languages, ListChecks, Loader2, Plus, Sparkles, Square, Trash2, X } from 'lucide-react';
import { Modal } from './Modal';
import { Markdown } from './Markdown';
import { chat, defaultSystemPrompt, type ChatMessage } from '../ai/client';
import { useChat } from '../store/chat';
import { useLibrary } from '../store/library';
import { useUI } from '../store/ui';
import { extractPdfText } from '../pdf/pdfjs';
import { SettingsSheet } from './SettingsSheet';
import styles from './AIChatSheet.module.css';

interface Props {
  open: boolean;
  onClose: () => void;
  notebookId?: string;
  pdfId?: string;
  pageText?: string;
  mode?: 'chat' | 'pdfInsights';
}

const QUICK_PROMPTS = [
  { icon: <FileText size={14} aria-hidden="true" />, label: 'Resume estas notas', prompt: 'Resume de forma clara y estructurada el contenido de mis notas.' },
  { icon: <ListChecks size={14} aria-hidden="true" />, label: 'Organiza en viñetas', prompt: 'Organiza el contenido en una lista de viñetas con títulos y puntos clave.' },
  { icon: <HelpCircle size={14} aria-hidden="true" />, label: 'Crea preguntas de estudio', prompt: 'Genera 10 preguntas de estudio con sus respuestas breves a partir del contenido.' },
  { icon: <Languages size={14} aria-hidden="true" />, label: 'Traduce al inglés', prompt: 'Traduce el contenido al inglés manteniendo el formato.' },
];

export function AIChatSheet({ open, onClose, notebookId, pdfId, pageText, mode = 'chat' }: Props) {
  const settings = useUI((s) => s.settings);
  const ai = settings.ai;
  const chatStore = useChat();
  const notebooks = useLibrary((s) => s.notebooks);
  const pages = useLibrary((s) => s.pages);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [streamText, setStreamText] = useState('');
  const [attachNotes, setAttachNotes] = useState(true);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) void chatStore.hydrate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const session = chatStore.sessions.find((s) => s.id === chatStore.activeId) ?? null;

  useEffect(() => {
    if (open && !session && chatStore.sessions.length > 0) chatStore.select(chatStore.sessions[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, chatStore.sessions.length]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [session?.messages.length, streamText, open]);

  const contextText = (): string => {
    const parts: string[] = [];
    if (notebookId && notebooks[notebookId]) {
      const nb = notebooks[notebookId];
      const needed = nb.pageIds.slice(0, 40);
      const body = needed
        .map((pid, i) => {
          const p = pages[pid];
          if (!p) return '';
          const strokes = p.strokes.length;
          const texts = p.texts.map((t) => t.text).join('\n');
          const typed = p.typed ?? '';
          if (!texts && !typed) return '';
          return `--- Página ${i + 1} ---\n${typed}\n${texts}`.trim();
        })
        .filter(Boolean)
        .join('\n\n');
      if (body) parts.push(`Notas del cuaderno «${nb.title}»:\n${body}`);
      else parts.push(`Notas del cuaderno «${nb.title}» (${needed.length} páginas, ${needed.reduce((a, pid) => a + (pages[pid]?.strokes.length ?? 0), 0)} trazos dibujados).`);
    }
    if (pdfId) {
      void extractPdfText(pdfId).then((pagesText) => {
        // Prefetched for the next turn.
        void pagesText;
      });
    }
    if (pageText) parts.push(`Texto de la página actual:\n${pageText.slice(0, 12000)}`);
    return parts.join('\n\n');
  };

  const send = async (text: string) => {
    if (!text.trim() || streaming) return;
    if (!ai.apiKey && ai.provider !== 'custom') {
      setShowSettings(true);
      return;
    }
    let sid = session?.id;
    if (!sid) sid = chatStore.newSession({ notebookId, pdfId }).id;
    const current = useChat.getState().sessions.find((s) => s.id === sid)!;
    chatStore.send(sid, { role: 'user', content: text.trim() });
    setInput('');
    setStreaming(true);
    setStreamText('');

    const system = ai.systemPrompt?.trim() || defaultSystemPrompt(ai.language);
    const ctx = attachNotes ? contextText() : '';
    const messages: ChatMessage[] = [
      { role: 'system', content: ctx ? `${system}\n\n${ctx}` : system },
      ...current.messages.slice(-16).map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: text.trim() },
    ];

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      let acc = '';
      const result = await chat(
        { ai, messages, signal: controller.signal, maxTokens: mode === 'pdfInsights' ? 2000 : 1500 },
        (delta) => {
          acc += delta;
          setStreamText(acc);
        },
      );
      chatStore.send(sid, { role: 'assistant', content: result || acc });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error desconocido';
      chatStore.send(sid, { role: 'assistant', content: (controller.signal.aborted ? '⏹ Detenido.\n\n' : '⚠️ ') + message, error: true });
    } finally {
      setStreaming(false);
      setStreamText('');
      abortRef.current = null;
    }
  };

  const needsKey = !ai.apiKey && ai.provider !== 'custom';

  return (
    <>
      <Modal open={open} onClose={onClose} fullHeight variant="sheet" title="IA">
        <div className={styles.head}>
          <div className={styles.headTitle}>
            <Sparkles size={18} />
            <span>BestNotes IA</span>
          </div>
          <button
            className={styles.iconBtn}
            onClick={() => {
              chatStore.newSession({ notebookId, pdfId });
            }}
            aria-label="Nueva conversación"
          >
            <Plus size={20} />
          </button>
          <button className={styles.iconBtn} onClick={() => setShowSettings(true)} aria-label="Ajustes de IA">
            <KeyRound size={18} />
          </button>
          <button className={styles.iconBtn} onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        {needsKey && !session?.messages.length ? (
          <div className={styles.onboarding}>
            <div className={styles.onboardingIcon}>
              <Sparkles size={30} />
            </div>
            <h3>Chatea con tus notas</h3>
            <p className="muted">
              Usa tu propia API key (OpenAI, Claude, Gemini, OpenRouter u Ollama). Se guarda solo en este dispositivo.
            </p>
            <button className={styles.primary} onClick={() => setShowSettings(true)}>
              Añadir API key
            </button>
          </div>
        ) : (
          <div ref={listRef} className={styles.messages}>
            {!session?.messages.length && (
              <div className={styles.empty}>
                <p className="muted" style={{ textAlign: 'center', margin: '10px 0 16px' }}>
                  Pregunta lo que quieras sobre tus apuntes o pide ayuda para escribir.
                </p>
              </div>
            )}
            {session?.messages.map((m) => (
              <div key={m.id} className={`${styles.msg} ${m.role === 'user' ? styles.user : styles.assistant}`}>
                {m.role === 'assistant' && (
                  <span className={styles.copyBtn} onClick={() => void navigator.clipboard?.writeText(m.content)} aria-label="Copiar">
                    <Copy size={14} />
                  </span>
                )}
                {m.role === 'assistant' ? <Markdown text={m.content} /> : m.content}
              </div>
            ))}
            {streaming && (
              <div className={`${styles.msg} ${styles.assistant}`}>
                {streamText ? <Markdown text={streamText} /> : (
                  <span className={styles.typing}>
                    <Loader2 size={16} className={styles.spin} /> Pensando…
                  </span>
                )}
              </div>
            )}
            {!session?.messages.length && (
              <div className={styles.quick}>
                {QUICK_PROMPTS.map((q) => (
                  <button key={q.label} className={styles.quickChip} onClick={() => void send(q.prompt)}>
                    <span className={styles.quickIcon}>{q.icon}</span> {q.label}
                  </button>
                ))}
                {notebookId && (
                  <button
                    className={styles.quickChip}
                    onClick={() => setAttachNotes(!attachNotes)}
                    style={{ borderColor: attachNotes ? 'var(--accent)' : undefined }}
                  >
                    <BookOpen size={14} /> {attachNotes ? 'Contexto de notas ON' : 'Contexto de notas OFF'}
                  </button>
                )}
              </div>
            )}
            {session && session.messages.length > 0 && (
              <button className={styles.clear} onClick={() => chatStore.remove(session.id)}>
                <Trash2 size={14} /> Borrar conversación
              </button>
            )}
          </div>
        )}

        <div className={styles.composer}>
          <textarea
            className={styles.input}
            placeholder="Pregunta o pide ayuda…"
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send(input);
              }
            }}
          />
          {streaming ? (
            <button className={styles.send} onClick={() => abortRef.current?.abort()} aria-label="Detener">
              <Square size={15} fill="currentColor" />
            </button>
          ) : (
            <button className={styles.send} disabled={!input.trim()} onClick={() => void send(input)} aria-label="Enviar">
              <ArrowUp size={18} />
            </button>
          )}
        </div>
      </Modal>
      <SettingsSheet open={showSettings} onClose={() => setShowSettings(false)} section="ai" />
    </>
  );
}
