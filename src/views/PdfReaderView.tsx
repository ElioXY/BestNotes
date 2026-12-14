import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Highlighter, List, PenTool, Search, Sparkles, X } from 'lucide-react';
import { loadPdfDocument, renderPdfPage, extractPdfText } from '../pdf/pdfjs';
import { useLibrary } from '../store/library';
import { useUI } from '../store/ui';
import { AIChatSheet } from '../components/AIChatSheet';
import { Markdown } from '../components/Markdown';
import { aiSummarizeNotes } from '../ai/actions';
import styles from './PdfReaderView.module.css';

export function PdfReaderView({ pdfId }: { pdfId: string }) {
  const pdfs = useLibrary((s) => s.pdfs);
  const notebooks = useLibrary((s) => s.notebooks);
  const pages = useLibrary((s) => s.pages);
  const back = useUI((s) => s.back);
  const navigate = useUI((s) => s.navigate);
  const toast = useUI((s) => s.toast);
  const settings = useUI((s) => s.settings);

  const [pageIndex, setPageIndex] = useState(0);
  const [count, setCount] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [showOutline, setShowOutline] = useState(false);
  const [outline, setOutline] = useState<{ title: string; page: number }[]>([]);
  const [textSearch, setTextSearch] = useState<{ open: boolean; query: string; results: { page: number; snippet: string }[]; busy: boolean }>({ open: false, query: '', results: [], busy: false });
  const [chatOpen, setChatOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summary, setSummary] = useState('');
  const [annotating, setAnnotating] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const pdf = pdfs[pdfId];

  useEffect(() => {
    void (async () => {
      try {
        const doc = await loadPdfDocument(pdfId);
        setCount(doc.numPages);
        const outlineDoc = await doc.getOutline();
        if (outlineDoc) {
          setOutline(outlineDoc.map((item: any) => ({ title: item.title, page: 1 })).slice(0, 60));
        }
      } catch {
        toast('No se pudo abrir el PDF', 'error');
      }
    })();
  }, [pdfId, toast]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || count === 0) return;
    let cancelled = false;
    void (async () => {
      try {
        const { canvas } = await renderPdfPage(pdfId, pageIndex, 0, Math.round(1400 * zoom));
        if (cancelled) return;
        host.innerHTML = '';
        const img = document.createElement('img');
        img.src = canvas.toDataURL('image/jpeg', 0.95);
        img.className = styles.image;
        host.appendChild(img);
      } catch {
        /* handled above */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdfId, pageIndex, zoom, count]);

  const findNotebook = () => Object.values(notebooks).find((n) => n.pageIds.some((pid) => pages[pid]?.pdfId === pdfId));

  const runSearch = async () => {
    setTextSearch((s) => ({ ...s, busy: true }));
    try {
      const texts = await extractPdfText(pdfId);
      const q = textSearch.query.toLowerCase();
      const results = texts
        .map((t, i) => ({ t, i }))
        .filter(({ t }) => t.toLowerCase().includes(q))
        .slice(0, 60)
        .map(({ t, i }) => {
          const idx = t.toLowerCase().indexOf(q);
          return { page: i, snippet: `…${t.slice(Math.max(0, idx - 50), idx + q.length + 90)}…` };
        });
      setTextSearch((s) => ({ ...s, results, busy: false }));
    } catch {
      setTextSearch((s) => ({ ...s, busy: false, results: [] }));
    }
  };

  const summarize = async () => {
    setSummaryOpen(true);
    setSummary('');
    if (!settings.ai.apiKey && settings.ai.provider !== 'custom') {
      setSummary('Añade tu API key en Ajustes → IA para generar resúmenes.');
      return;
    }
    try {
      const texts = await extractPdfText(pdfId);
      const combined = texts.join('\n\n').slice(0, 20000);
      if (!combined.trim()) {
        setSummary('Este PDF no contiene texto seleccionable (puede ser un escaneo).');
        return;
      }
      const res = await aiSummarizeNotes(settings.ai, combined);
      setSummary(res);
    } catch (err) {
      setSummary(`⚠️ ${err instanceof Error ? err.message : 'Error'}`);
    }
  };

  return (
    <div className={styles.root}>
      <header className={styles.header}>
        <button className={styles.icon} onClick={back} aria-label="Volver">
          <ChevronLeft size={24} />
        </button>
        <span className={styles.title}>{pdf?.name ?? 'PDF'}</span>
        <button className={styles.icon} onClick={() => setShowOutline(!showOutline)} aria-label="Índice">
          <List size={20} />
        </button>
        <button className={styles.icon} onClick={() => setTextSearch({ open: true, query: '', results: [], busy: false })} aria-label="Buscar texto">
          <Search size={20} />
        </button>
        <button className={styles.icon} onClick={summarize} aria-label="Resumen IA">
          <Sparkles size={20} />
        </button>
      </header>

      <div className={styles.viewer} ref={hostRef} onDoubleClick={() => setZoom(zoom > 1 ? 1 : 2)} />

      {showOutline && (
        <div className={styles.outline}>
          {outline.length ? (
            outline.map((o, i) => (
              <button key={i} className={styles.outlineRow} onClick={() => setPageIndex(Math.max(0, o.page - 1))}>
                {o.title}
              </button>
            ))
          ) : (
            <p className="muted" style={{ padding: 12, fontSize: 13 }}>
              Este documento no tiene índice.
            </p>
          )}
        </div>
      )}

      {textSearch.open && (
        <div className={styles.searchPanel}>
          <div className={styles.searchRow}>
            <input
              className={styles.searchInput}
              placeholder="Buscar en el documento"
              autoFocus
              value={textSearch.query}
              onChange={(e) => setTextSearch((s) => ({ ...s, query: e.target.value }))}
              onKeyDown={(e) => e.key === 'Enter' && runSearch()}
            />
            <button className={styles.close} onClick={() => setTextSearch({ open: false, query: '', results: [], busy: false })}>
              <X size={18} />
            </button>
          </div>
          {textSearch.results.map((r, i) => (
            <button key={i} className={styles.result} onClick={() => setPageIndex(r.page)}>
              Pág. {r.page + 1}
              <span>{r.snippet}</span>
            </button>
          ))}
        </div>
      )}

      {summaryOpen && (
        <div className={styles.summary}>
          <div className={styles.summaryHead}>
            <Sparkles size={16} /> Resumen del documento
            <button className={styles.close} onClick={() => setSummaryOpen(false)}>
              <X size={16} />
            </button>
          </div>
          <div className={styles.summaryBody}>{summary ? <Markdown text={summary} /> : 'Leyendo el documento…'}</div>
        </div>
      )}

      <div className={styles.footer}>
        <input className={styles.slider} type="range" min={1} max={count || 1} value={pageIndex + 1} onChange={(e) => setPageIndex(Number(e.target.value) - 1)} />
        <span className={styles.counter}>{pageIndex + 1} / {count}</span>
        <button className={`${styles.icon} ${annotating ? styles.active : ''}`} onClick={() => setAnnotating(!annotating)} aria-label="Anotar">
          <Highlighter size={19} />
        </button>
        <button className={styles.icon} onClick={() => setZoom(zoom > 1 ? 1 : 2.5)} aria-label="Zoom">
          <PenTool size={19} />
        </button>
        {annotating && (
          <button
            className={styles.annotateBtn}
            onClick={() => {
              const nb = findNotebook();
              if (nb) navigate({ name: 'notebook', notebookId: nb.id, pageId: nb.pageIds[0] });
            }}
          >
            Abrir en un cuaderno
          </button>
        )}
      </div>

      <AIChatSheet open={chatOpen} onClose={() => setChatOpen(false)} pdfId={pdfId} />
    </div>
  );
}
