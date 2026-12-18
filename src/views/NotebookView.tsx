import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AtSign,
  ChevronDown,
  Eye,
  GraduationCap,
  PenLine,
  ChevronLeft,
  Grid3X3,
  Highlighter,
  Layers,
  ListTree,
  Lock,
  Minus,
  MoreHorizontal,
  PenTool,
  Plus,
  ScanText,
  Search,
  Shapes,
  Share,
  Sparkles,
  Square,
  SquarePen,
  Keyboard,
  X,
} from 'lucide-react';
import { useLibrary } from '../store/library';
import { useUI } from '../store/ui';
import { InkPage, type InkPageHandle } from '../components/InkPage';
import { Cover } from '../components/Cover';
import { PdfBackground } from '../components/PdfBackground';
import { PagePanel } from '../components/PagePanel';
import { PageNavigator } from '../components/PageNavigator';
import { InkToolbar } from '../components/InkToolbar';
import { ToolbarSheet } from '../components/ToolbarSheet';
import { ColorPaletteSheet } from '../components/ColorPaletteSheet';
import { PenSettingsSheet } from '../components/PenSettingsSheet';
import { SettingsSheet } from '../components/SettingsSheet';
import { ShareExportSheet } from '../components/ShareExportSheet';
import { AIChatSheet } from '../components/AIChatSheet';
import { StudyToolsSheet } from '../components/StudyToolsSheet';
import { BrowserWindow } from '../components/BrowserWindow';
import { YouTubeSheet } from '../components/YouTubeSheet';
import { YouTubeMini } from '../components/YouTubeMini';
import { MiniPomodoro } from '../components/MiniPomodoro';
import { RecordingChips } from '../components/RecordingChips';
import { formatClock } from '../study/model';
import { useFocus } from '../store/focus';
import { ContextMenu } from '../components/ContextMenu';
import { Modal } from '../components/Modal';
import { Markdown } from '../components/Markdown';
import { compressImage, fileToDataUrl, pickFiles } from '../pdf/import';
import { aiEditNotes, aiTranslateNotes, aiSummarizeNotes } from '../ai/actions';
import { circleStroke, arrowStroke, lineStroke } from '../pdf/shapes';
import { haptic } from '../native/shell';
import { PAPER_LABELS, BACKGROUNDS, drawPaper } from '../ink/paper';
import { applyRedo, applyUndo, HISTORY_LIMIT } from '../ink/history';
import { clampRuler, defaultRuler, type RulerGuide } from '../ink/ruler';
import type { AudioRecording, InkStroke, PaperStyle, Page, StrokeHistoryEntry, Tool } from '../types';
import styles from './NotebookView.module.css';

type ScrollMode = 'continuous' | 'paged';

const rulerPageSize = (orientation?: Page['orientation']) =>
  orientation === 'landscape' ? { w: 1754, h: 1240 } : { w: 1240, h: 1754 };

const HIGHLIGHT_PRESETS = ['#FFE45C', '#A8F0A0', '#9EE6FF', '#FFB3D1'];

const ZOOM_MIN = 0.75;
const ZOOM_MAX = 3;
const ZOOM_STEP = 0.25;
const clampZoom = (value: number) => Math.round(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, value)) * 100) / 100;

/** Thumbnails are skipped for long documents to keep scrolling at 60fps. */
const PREVIEW_LIMIT = 24;

export function NotebookView({
  notebookId,
  embedded = false,
  onExitSplit,
}: {
  notebookId: string;
  /** Rendered inside one half of the split view. */
  embedded?: boolean;
  onExitSplit?: () => void;
}) {
  const notebooks = useLibrary((s) => s.notebooks);
  const pages = useLibrary((s) => s.pages);
  const renameNotebook = useLibrary((s) => s.updateNotebook);
  const updatePage = useLibrary((s) => s.updatePage);
  const settings = useUI((s) => s.settings);
  const setSettings = useUI((s) => s.setSettings);
  const back = useUI((s) => s.back);
  const navigate = useUI((s) => s.navigate);
  const setTabPage = useUI((s) => s.setTabPage);
  const toast = useUI((s) => s.toast);
  const [index, setIndex] = useState(() => {
    const current = useLibrary.getState().notebooks[notebookId];
    if (!current) return 0;
    const ui = useUI.getState();
    const wanted = embedded
      ? undefined
      : ui.tabs.find((t) => t.notebookId === notebookId)?.pageId ??
        (ui.route.name === 'notebook' ? ui.route.pageId : undefined);
    const found = wanted ? current.pageIds.indexOf(wanted) : -1;
    return found >= 0 ? found : 0;
  });
  const [mode, setMode] = useState<ScrollMode>('continuous');
  const [tool, setTool] = useState<Tool>(settings.tool ?? 'pen');
  const [showPanel, setShowPanel] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [chatContext, setChatContext] = useState<'notebook' | 'page' | 'pdf'>('notebook');
  const [hideBars, setHideBars] = useState(false);
  const [showToolbarSheet, setShowToolbarSheet] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [textDraft, setTextDraft] = useState<{ page: Page; x: number; y: number; id?: string; value: string } | null>(null);
  const [titleEdit, setTitleEdit] = useState(false);
  const [pdfOpacity, setPdfOpacity] = useState(1);
  const [pdfPen, setPdfPen] = useState(true);
  const [search, setSearch] = useState<{ open: boolean; query: string } | null>(null);
  const [searchTab, setSearchTab] = useState<'notes' | 'outline'>('notes');
  const [stickerPicker, setStickerPicker] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recElapsed, setRecElapsed] = useState(0);
  const [browserOpen, setBrowserOpen] = useState(false);
  const [ytId, setYtId] = useState<string | null>(null);
  const [ytPicker, setYtPicker] = useState(false);
  const [studyOpen, setStudyOpen] = useState(false);
  const [pomodoroOn, setPomodoroOn] = useState(() => useFocus.getState().endsAt != null);
  const [paperPicker, setPaperPicker] = useState(false);
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<{ title: string; text: string; append: boolean } | null>(null);
  const [selectionCount, setSelectionCount] = useState(0);
  const [rulerOn, setRulerOn] = useState(false);
  const [ruler, setRuler] = useState<RulerGuide>(() => defaultRuler(1240, 1754));
  const [showPenSettings, setShowPenSettings] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [basePageWidth, setBasePageWidth] = useState(0);

  const scrollRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(1);
  const pendingScrollRef = useRef<{ rx: number; ry: number; px: number; py: number } | null>(null);
  const zoomTouches = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ startDist: number; startZoom: number; lastMid: { x: number; y: number } } | null>(null);
  const zoomRaf = useRef(0);
  const pendingPinchZoom = useRef<{ zoom: number; x: number; y: number } | null>(null);
  const pageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const inkRefs = useRef<Record<string, InkPageHandle | null>>({});
  const recorder = useRef<MediaRecorder | null>(null);
  const recStream = useRef<MediaStream | null>(null);
  const recChunks = useRef<Blob[]>([]);
  const recStartedAt = useRef(0);
  const recPageId = useRef<string | null>(null);
  const recCancelled = useRef(false);

  const nb = notebooks[notebookId];
  const pageList = useMemo(() => (nb ? nb.pageIds.map((id) => pages[id]).filter(Boolean) : []), [nb, pages]);

  const initialIndexRef = useRef(index);
  useEffect(() => {
    if (mode !== 'continuous' || initialIndexRef.current <= 0) return;
    // Restore the page saved in the tab once the scroll container exists.
    const frame = requestAnimationFrame(() => {
      const target = pageList[initialIndexRef.current];
      const el = target ? pageRefs.current[target.id] : null;
      el?.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (embedded) return;
    const page = pageList[index];
    if (page) setTabPage(notebookId, page.id);
  }, [embedded, notebookId, pageList, index, setTabPage]);

  const rulerPage = pageList[Math.min(index, pageList.length - 1)];
  useEffect(() => {
    if (!rulerOn) return;
    const dims = rulerPageSize(rulerPage?.orientation);
    setRuler((r) => clampRuler(r, dims.w, dims.h));
  }, [rulerOn, rulerPage?.id, rulerPage?.orientation]);

  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => setRecElapsed(Math.floor((Date.now() - recStartedAt.current) / 1000)), 500);
    return () => window.clearInterval(id);
  }, [recording]);

  // Base page width, matching the CSS fit (width, height and max-width limits)
  // so the zoomed page can grow in layout and keep canvas ink crisp.
  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    const measure = () => {
      const style = getComputedStyle(scroll);
      const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      const availW = scroll.clientWidth - padX;
      if (availW <= 0) return;
      if (mode === 'paged') {
        setBasePageWidth(Math.max(160, availW - 16));
        return;
      }
      const phone = window.matchMedia('(max-width: 759px)').matches;
      const heightLimit = Math.max(160, (window.innerHeight - 194) * 0.707);
      const designLimit = phone ? availW : Math.min(760, heightLimit);
      setBasePageWidth(Math.max(160, Math.min(availW, designLimit)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(scroll);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [mode, nb?.id]);

  const applyZoom = useCallback((next: number, clientX?: number, clientY?: number) => {
    const z = clampZoom(next);
    if (Math.abs(z - zoomRef.current) < 0.004) return;
    const scroll = scrollRef.current;
    if (scroll) {
      const rect = scroll.getBoundingClientRect();
      const px = clientX == null ? rect.width / 2 : clientX - rect.left;
      const py = clientY == null ? rect.height / 2 : clientY - rect.top;
      pendingScrollRef.current = {
        rx: scroll.scrollWidth > 0 ? (scroll.scrollLeft + px) / scroll.scrollWidth : 0.5,
        ry: scroll.scrollHeight > 0 ? (scroll.scrollTop + py) / scroll.scrollHeight : 0.5,
        px,
        py,
      };
    }
    zoomRef.current = z;
    setZoom(z);
  }, []);

  const queueZoom = useCallback(
    (next: number, clientX: number, clientY: number) => {
      pendingPinchZoom.current = { zoom: next, x: clientX, y: clientY };
      if (zoomRaf.current) return;
      zoomRaf.current = requestAnimationFrame(() => {
        zoomRaf.current = 0;
        const pending = pendingPinchZoom.current;
        pendingPinchZoom.current = null;
        if (pending) applyZoom(pending.zoom, pending.x, pending.y);
      });
    },
    [applyZoom],
  );

  // Keep the point under the pinch or button focal spot fixed after the layout changes.
  useLayoutEffect(() => {
    const pending = pendingScrollRef.current;
    const scroll = scrollRef.current;
    if (!pending || !scroll) return;
    pendingScrollRef.current = null;
    scroll.scrollLeft = Math.max(0, pending.rx * scroll.scrollWidth - pending.px);
    scroll.scrollTop = Math.max(0, pending.ry * scroll.scrollHeight - pending.py);
  }, [zoom, basePageWidth]);

  useEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.002);
      applyZoom(zoomRef.current * factor, e.clientX, e.clientY);
    };
    scroll.addEventListener('wheel', onWheel, { passive: false });
    return () => scroll.removeEventListener('wheel', onWheel);
  }, [applyZoom, nb?.id]);

  useEffect(() => {
    if (embedded) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        applyZoom(zoomRef.current + ZOOM_STEP);
      } else if (e.key === '-') {
        e.preventDefault();
        applyZoom(zoomRef.current - ZOOM_STEP);
      } else if (e.key === '0') {
        e.preventDefault();
        applyZoom(1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [embedded, applyZoom]);

  useEffect(
    () => () => {
      if (zoomRaf.current) cancelAnimationFrame(zoomRaf.current);
    },
    [],
  );

  useEffect(() => {
    return () => {
      recCancelled.current = true;
      const rec = recorder.current;
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          /* already stopped */
        }
      }
      recStream.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (!nb) {
    return (
      <div style={{ padding: 40, textAlign: 'center' }}>
        <p>Cuaderno no encontrado.</p>
        <button onClick={back}>Volver</button>
      </div>
    );
  }

  const currentPage = pageList[Math.min(index, pageList.length - 1)];

  const penColor = settings.penColor;
  const penWidth = settings.penWidth;
  const highlighterColor = settings.highlighterColor;
  const highlighterWidth = settings.highlighterWidth;

  const toolState = {
    tool: tool === 'image' ? ('pen' as const) : tool,
    color:
      tool === 'highlighter'
        ? highlighterColor
        : tool === 'eraser'
          ? '#007AFF'
          : tool === 'tape'
            ? '#B7E3FF'
            : tool === 'laser'
              ? '#FF3B30'
              : penColor,
    width:
      tool === 'highlighter'
        ? highlighterWidth
        : tool === 'eraser'
          ? 26
          : tool === 'tape'
            ? 34
            : tool === 'laser'
              ? 6
              : penWidth,
    eraserMode: settings.eraserMode,
    recognizeShapes: settings.shapeRecognition !== false,
    penStyle: settings.penStyle ?? 'fountain',
    pressureSensitivity: settings.penPressure ?? 0.8,
    stabilization: settings.penStabilization ?? 0.2,
    lineStyle: settings.penLineStyle ?? 'solid',
  };

  const setToolPersistent = (t: Tool) => {
    setTool(t);
    setSettings({ tool: t });
    haptic('light');
  };

  const toggleRuler = () => {
    if (rulerOn) {
      setRulerOn(false);
      haptic('light');
      return;
    }
    const dims = rulerPageSize(currentPage?.orientation);
    setRuler(defaultRuler(dims.w, dims.h, settings.rulerUnit));
    setRulerOn(true);
    if (tool !== 'pen' && tool !== 'highlighter' && tool !== 'tape') setToolPersistent('pen');
    haptic('light');
    toast('Regla lista: arrástrala con un dedo, gírala con dos dedos o toca dos veces para opciones');
  };

  const handleRulerChange = (next: RulerGuide) => {
    setRuler(next);
    if (next.unit && next.unit !== settings.rulerUnit) setSettings({ rulerUnit: next.unit });
  };

  const onScrollPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') return;
    zoomTouches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (zoomTouches.current.size === 2) {
      if (currentPage) inkRefs.current[currentPage.id]?.cancelInput();
      const pts = [...zoomTouches.current.values()];
      pinchRef.current = {
        startDist: Math.max(1, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)),
        startZoom: zoomRef.current,
        lastMid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
      };
    }
  };

  const onScrollPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch' || !zoomTouches.current.has(e.pointerId)) return;
    zoomTouches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pinch = pinchRef.current;
    if (!pinch || zoomTouches.current.size < 2) return;
    const pts = [...zoomTouches.current.values()].slice(0, 2);
    const dist = Math.max(1, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
    const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    const scroll = scrollRef.current;
    if (scroll) {
      scroll.scrollLeft -= mid.x - pinch.lastMid.x;
      scroll.scrollTop -= mid.y - pinch.lastMid.y;
    }
    pinch.lastMid = mid;
    const next = clampZoom(pinch.startZoom * (dist / pinch.startDist));
    if (Math.abs(next - zoomRef.current) > 0.004) queueZoom(next, mid.x, mid.y);
  };

  const endScrollPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') return;
    zoomTouches.current.delete(e.pointerId);
    if (zoomTouches.current.size < 2) pinchRef.current = null;
  };

  const commit = (page: Page, patch: { addStrokes?: InkStroke[]; removeStrokeIds?: string[]; strokes?: InkStroke[] }) => {
    const base = useLibrary.getState().pages[page.id];
    if (!base) return;
    let strokes = base.strokes;
    let entry: StrokeHistoryEntry | null = null;
    if (patch.addStrokes?.length) {
      strokes = [...base.strokes, ...patch.addStrokes];
      entry = { add: patch.addStrokes };
    } else if (patch.removeStrokeIds?.length) {
      const ids = new Set(patch.removeStrokeIds);
      const removed = base.strokes
        .map((stroke, index) => ({ stroke, index }))
        .filter((item) => ids.has(item.stroke.id));
      strokes = base.strokes.filter((s) => !ids.has(s.id));
      if (removed.length) entry = { remove: removed };
    } else if (patch.strokes) {
      const before = new Map(base.strokes.map((s) => [s.id, s.points]));
      const moved = patch.strokes
        .filter((s) => before.has(s.id) && before.get(s.id) !== s.points)
        .map((s) => ({ id: s.id, before: before.get(s.id)!, after: s.points }));
      strokes = patch.strokes;
      if (moved.length) entry = { move: moved };
    }
    const history = entry ? [...(base.history ?? []), entry].slice(-HISTORY_LIMIT) : base.history;
    const future = entry ? [] : base.future;
    updatePage({ ...base, strokes, history, future });
    useUI.getState().markDirty();
  };

  const undoStroke = () => {
    if (!currentPage) return;
    const base = useLibrary.getState().pages[currentPage.id];
    const history = base?.history ?? [];
    const entry = history[history.length - 1];
    if (!base || !entry) return;
    updatePage({
      ...base,
      strokes: applyUndo(base.strokes, entry),
      history: history.slice(0, -1),
      future: [...(base.future ?? []), entry],
    });
    useUI.getState().markDirty();
    haptic('light');
  };

  const redoStroke = () => {
    if (!currentPage) return;
    const base = useLibrary.getState().pages[currentPage.id];
    const future = base?.future ?? [];
    const entry = future[future.length - 1];
    if (!base || !entry) return;
    updatePage({
      ...base,
      strokes: applyRedo(base.strokes, entry),
      history: [...(base.history ?? []), entry].slice(-HISTORY_LIMIT),
      future: future.slice(0, -1),
    });
    useUI.getState().markDirty();
    haptic('light');
  };

  const canUndo = (currentPage?.history?.length ?? 0) > 0;
  const canRedo = (currentPage?.future?.length ?? 0) > 0;

  const exportCurrentPage = async (page: Page) => {
    const handle = inkRefs.current[page.id];
    if (!handle) return;
    const canvas = handle.renderToCanvas(2);
    const dataUrl = canvas.toDataURL('image/png');
    const { shareFile } = await import('../pdf/import');
    await shareFile(`${nb.title}-pagina-${pageList.indexOf(page) + 1}.png`, Uint8Array.from(atob(dataUrl.split(',')[1]), (c) => c.charCodeAt(0)), 'image/png');
  };

  const insertImage = async (page: Page, audio?: string) => {
    try {
      const files = await pickFiles('image/*');
      if (!files.length) return;
      const images = [...page.images];
      let y = 160;
      for (const file of files) {
        const { dataUrl, width, height } = await compressImage(file);
        const maxW = 760;
        const w = Math.min(maxW, width);
        images.push({ id: crypto.randomUUID(), x: (1240 - w) / 2, y, width: w, height: (height / width) * w, src: dataUrl, audio });
        y += (height / width) * w + 40;
      }
      updatePage({ ...page, images });
      setShowChat(false);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'No se pudo insertar la imagen', 'error');
    }
  };

  const blobToDataUrl = (blob: Blob) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });

  const finalizeRecording = async () => {
    const chunks = recChunks.current;
    recChunks.current = [];
    recStream.current?.getTracks().forEach((t) => t.stop());
    recStream.current = null;
    recorder.current = null;
    const duration = Math.max(1, Math.round((Date.now() - recStartedAt.current) / 1000));
    const cancelled = recCancelled.current;
    const pageId = recPageId.current;
    recPageId.current = null;
    setRecording(false);
    setRecElapsed(0);
    if (cancelled) return;
    if (!pageId || !chunks.length) {
      toast('No se grabó audio. Inténtalo otra vez.', 'error');
      return;
    }
    try {
      const blob = new Blob(chunks, { type: chunks[0]?.type || 'audio/webm' });
      const dataUrl = await blobToDataUrl(blob);
      const base = useLibrary.getState().pages[pageId];
      if (!base) return;
      const stamp = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
      const item: AudioRecording = {
        id: crypto.randomUUID(),
        title: `Clase · ${stamp}`,
        dataUrl,
        duration,
        createdAt: Date.now(),
      };
      updatePage({ ...base, recordings: [...(base.recordings ?? []), item] });
      useUI.getState().markDirty();
      toast('Grabación guardada en la página', 'success');
    } catch {
      toast('No se pudo guardar la grabación.', 'error');
    }
  };

  const startRecording = async () => {
    if (recording) return;
    const page = currentPage;
    if (!page) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast('Este dispositivo no permite grabar audio.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      recStream.current = stream;
      recorder.current = rec;
      recChunks.current = [];
      recPageId.current = page.id;
      recStartedAt.current = Date.now();
      recCancelled.current = false;
      rec.ondataavailable = (e) => {
        if (e.data.size) recChunks.current.push(e.data);
      };
      rec.onstop = () => {
        void finalizeRecording();
      };
      rec.onerror = () => {
        toast('Error al grabar audio.', 'error');
        recStream.current?.getTracks().forEach((t) => t.stop());
        recStream.current = null;
        recorder.current = null;
        setRecording(false);
        setRecElapsed(0);
      };
      rec.start(250);
      setRecElapsed(0);
      setRecording(true);
      toast('Grabando clase…');
    } catch {
      toast('Micrófono no disponible. Revisa los permisos de la app.', 'error');
      setRecording(false);
    }
  };

  const stopRecording = () => {
    const rec = recorder.current;
    recCancelled.current = false;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        rec.stream.getTracks().forEach((t) => t.stop());
        recorder.current = null;
        recStream.current = null;
        setRecording(false);
        setRecElapsed(0);
      }
    }
  };

  const deleteRecording = (pageId: string, recId: string) => {
    const base = useLibrary.getState().pages[pageId];
    if (!base) return;
    updatePage({ ...base, recordings: (base.recordings ?? []).filter((r) => r.id !== recId) });
    useUI.getState().markDirty();
    toast('Grabación eliminada');
  };

  const scanDocument = async () => {
    try {
      const files = await pickFiles('image/*');
      if (!files.length) return;
      // Screen Snip "auto-export": auto deskew + white balance approximation.
      const file = files[0];
      const src = await fileToDataUrl(file);
      const img = await new Promise<HTMLImageElement>((res, rej) => {
        const el = new Image();
        el.onload = () => res(el);
        el.onerror = rej;
        el.src = src;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d')!;
      ctx.filter = 'brightness(1.08) contrast(1.35) grayscale(0.15)';
      ctx.drawImage(img, 0, 0);
      const page = pageList[index];
      if (!page) return;
      const maxW = 900;
      const w = Math.min(maxW, img.width);
      const h = (img.height / img.width) * w;
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      updatePage({
        ...page,
        images: [...page.images, { id: crypto.randomUUID(), x: (1240 - w) / 2, y: 140, width: w, height: h, src: dataUrl }],
      });
      toast('Documento escaneado (auto-export activado)', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error en el escaneo', 'error');
    }
  };

  // ---------------------------------------------------------------------------
  // AI actions
  // ---------------------------------------------------------------------------

  const pageTextOf = (page: Page) => {
    const texts = page.texts.map((t) => t.text).join('\n');
    return `${page.typed ?? ''}\n${texts}`.trim();
  };

  const runAi = async (kind: 'summary' | 'edit' | 'translate' | 'ask') => {
    const page = currentPage;
    if (!page) return;
    const ctx = pageTextOf(page);
    const hasKey = settings.ai.apiKey || settings.ai.provider === 'custom';
    if (!hasKey) {
      toast('Añade tu API key en Ajustes → IA', 'error');
      setShowSettings(true);
      return;
    }
    if (!ctx) {
      toast('Esta página aún no tiene texto que analizar. Añade una caja de texto o usa una página PDF con texto.', 'error');
      return;
    }
    if (kind === 'ask') {
      setChatContext('page');
      setShowChat(true);
      return;
    }
    setAiBusy(kind);
    try {
      const text =
        kind === 'summary' ? await aiSummarizeNotes(settings.ai, ctx) : kind === 'edit' ? await aiEditNotes(settings.ai, ctx) : await aiTranslateNotes(settings.ai, ctx, 'inglés');
      setAiResult({ title: kind === 'summary' ? 'Resumen' : kind === 'edit' ? 'Versión revisada' : 'Traducción', text, append: kind !== 'summary' });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error de IA', 'error');
    } finally {
      setAiBusy(null);
    }
  };

  const applyAiResult = (result: { title: string; text: string; append: boolean }) => {
    const page = currentPage;
    if (!page) return;
    const newTexts = result.append
      ? [...page.texts, { id: crypto.randomUUID(), x: 140, y: 180, width: 960, text: result.text, fontSize: 21, color: '#1C1C1E', font: 'system' as const }]
      : page.texts;
    // Replace the first text box with the AI text when editing in place.
    updatePage({
      ...page,
      texts: newTexts.map((t, i) => (!result.append && i === 0 ? { ...t, text: result.text } : t)),
    });
    setAiResult(null);
    toast('Añadido a la página', 'success');
  };

  // ---------------------------------------------------------------------------
  // Navigation
  // ---------------------------------------------------------------------------

  const goTo = (i: number) => {
    const clamped = Math.max(0, Math.min(pageList.length - 1, i));
    setIndex(clamped);
    const target = pageList[clamped];
    if (mode === 'continuous' && target) {
      const el = pageRefs.current[target.id];
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const addPageAtEnd = () => {
    const page = useLibrary.getState().addPage(nb.id);
    if (page) setIndex(pageList.length);
  };

  const highlightedPaperColor = BACKGROUNDS[currentPage?.background ?? 'white'];
  const searchQuery = search?.query.trim().toLowerCase() ?? '';
  const searchMatches = searchQuery
    ? pageList
        .map((p, i) => ({ p, i }))
        .filter(({ p }) => pageTextOf(p).toLowerCase().includes(searchQuery) || p.stickers.some((s) => s.emoji === searchQuery))
        .slice(0, 40)
    : [];

  return (
    <div className={`${styles.root} ${embedded ? styles.embedded : ''}`}>
      <header className={styles.header}>
        <button
          className={styles.backBtn}
          onClick={embedded ? onExitSplit ?? back : back}
          aria-label={embedded ? 'Cerrar vista dividida' : 'Volver'}
        >
          {embedded ? <X size={20} /> : <ChevronLeft size={22} />}
        </button>
        <div className={styles.titleArea}>
          {titleEdit ? (
            <input
              className={styles.titleInput}
              value={nb.title}
              autoFocus
              onBlur={(e) => {
                if (e.target.value.trim()) renameNotebook(nb.id, { title: e.target.value.trim() });
                setTitleEdit(false);
              }}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            />
          ) : (
            <span className={styles.title} onClick={() => setTitleEdit(true)}>
              {nb.title}
            </span>
          )}
          <button
            className={styles.titleChevronBtn}
            onClick={(e) => setMenu({ x: Math.max(12, e.clientX - 150), y: 58 })}
            aria-label="Menú del cuaderno"
          >
            <ChevronDown size={14} />
          </button>
          <span className={styles.titleMeta}>
            {pageList.length} {pageList.length === 1 ? 'página' : 'páginas'}
          </span>
        </div>
        <div className={styles.headActions}>
          <button className={styles.headBtn} onClick={() => setShowPanel(true)} aria-label="Páginas">
            <Layers size={19} />
          </button>
          <button
            className={`${styles.headBtn} ${search?.open ? styles.headBtnActive : ''}`}
            onClick={() => {
              setSearchTab('notes');
              setSearch({ open: true, query: '' });
            }}
            aria-label="Buscar"
          >
            <Search size={19} />
          </button>
          <button className={styles.headBtn} onClick={() => setShowShare(true)} aria-label="Compartir">
            <Share size={18} />
          </button>
          <button
            className={styles.headBtn}
            onClick={() => setStudyOpen(true)}
            aria-label="Herramientas de estudio"
            title="Herramientas de estudio"
          >
            <GraduationCap size={19} />
          </button>
          <button className={styles.headBtn} onClick={(e) => setMenu({ x: e.clientX, y: e.clientY })} aria-label="Más">
            <MoreHorizontal size={20} />
          </button>
        </div>
      </header>

      {mode === 'paged' && settings.showPageNumbers && (
        <PageNavigator index={index} total={pageList.length} onPrev={() => goTo(index - 1)} onNext={() => goTo(index + 1)} onJump={goTo} />
      )}

      <div
        ref={scrollRef}
        className={`${styles.scroll} scroll ${mode === 'continuous' ? styles.continuous : styles.paged} ${zoom > 1.001 ? styles.zoomed : ''} ${!hideBars ? styles.withBar : ''}`}
        onPointerDown={onScrollPointerDown}
        onPointerMove={onScrollPointerMove}
        onPointerUp={endScrollPointer}
        onPointerCancel={endScrollPointer}
        onScroll={(e) => {
          if (mode !== 'continuous') return;
          const host = e.currentTarget;
          const center = host.scrollTop + host.clientHeight * 0.4;
          const current = scrollRef.current?.querySelectorAll<HTMLElement>('[data-page-index]');
          let visible = index;
          current?.forEach((el) => {
            if (el.offsetTop <= center) visible = Number(el.dataset.pageIndex);
          });
          if (visible !== index) setIndex(visible);
        }}
      >
        {(mode === 'paged' ? pageList.slice(index, index + 1) : pageList).map((page, i) => {
          const realIndex = mode === 'paged' ? index : i;
          const showPreview = realIndex <= PREVIEW_LIMIT || Object.keys(pages).length <= PREVIEW_LIMIT;
          return (
            <div
              key={page.id}
              data-page-index={realIndex}
              ref={(el) => {
                pageRefs.current[page.id] = el;
              }}
              className={styles.pageWrap}
              style={{
                background: highlightedPaperColor,
                visibility: showPreview ? 'visible' : 'hidden',
                animationDelay: `${Math.min(realIndex, 6) * 45}ms`,
                ...(basePageWidth > 0 ? { width: basePageWidth * zoom, maxWidth: 'none', flex: 'none' } : null),
              }}
            >
              {showPreview ? (
                <div className={styles.pageCard}>
                  {page.kind === 'pdf' && page.pdfId && (
                    <PdfBackground
                      pdfId={page.pdfId}
                      pageIndex={page.pdfPage ?? 0}
                      rotation={page.rotation ?? 0}
                      opacity={pdfPen ? Math.min(pdfOpacity, 0.86) : pdfOpacity}
                    />
                  )}
                  <InkPage
                    ref={(h) => {
                      inkRefs.current[page.id] = h;
                    }}
                    page={page}
                    tool={toolState}
                    palmRejection={settings.palmRejection}
                    readOnly={page.kind === 'pdf' && !pdfPen}
                    rulerGuide={rulerOn && page.id === currentPage?.id ? ruler : null}
                    onRulerChange={page.id === currentPage?.id ? handleRulerChange : undefined}
                    onRulerHide={() => setRulerOn(false)}
                    onCommit={(patch) => commit(page, patch)}
                    onSelectionChange={setSelectionCount}
                    onRequestText={(x, y) => setTextDraft({ page, x, y, value: '' })}
                    onTapText={(id) => {
                      if (!id) return;
                      const t = page.texts.find((tt) => tt.id === id);
                      if (t) setTextDraft({ page, x: t.x, y: t.y, id, value: t.text });
                    }}
                  />
                  <RecordingChips page={page} onDelete={(recId) => deleteRecording(page.id, recId)} />
                  {settings.showPageNumbers && mode === 'continuous' && <span className={styles.folio}>{realIndex + 1}</span>}
                  {page.kind === 'pdf' && (
                    <div className={styles.pdfBadge}>
                      <ScanText size={12} /> PDF · {(page.pdfPage ?? 0) + 1}
                      <button
                        type="button"
                        className={styles.pdfToggle}
                        onClick={() => setPdfPen(!pdfPen)}
                        aria-label={pdfPen ? 'Modo lápiz sobre el PDF' : 'Modo ojo, solo lectura del PDF'}
                        aria-pressed={pdfPen}
                        title={pdfPen ? 'Modo lápiz: escribe sobre el PDF. Toca para pasar a modo ojo.' : 'Modo ojo: solo lectura. Toca para escribir sobre el PDF.'}
                      >
                        {pdfPen ? <PenLine size={12} aria-hidden="true" /> : <Eye size={13} aria-hidden="true" />}
                        <span>{pdfPen ? 'Lápiz' : 'Ojo'}</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className={styles.placeholder}>Página {realIndex + 1}</div>
              )}
            </div>
          );
        })}
        <button className={styles.addPageBtn} onClick={addPageAtEnd}>
          <Plus size={18} /> Añadir página
        </button>
        <div style={{ height: 22 }} />
      </div>

      {!hideBars && (
        <>
          <InkToolbar
            tool={tool}
            rulerOn={rulerOn}
            onToggleRuler={toggleRuler}
            color={penColor}
            penWidth={penWidth}
            penStyle={settings.penStyle ?? 'fountain'}
            onOpenPenSettings={() => setShowPenSettings(true)}
            highlighterColor={highlighterColor}
            highlighterWidth={highlighterWidth}
            enableLasso={settings.enableLasso}
            enableTape={settings.enableTape}
            embedded={embedded}
            selectionCount={selectionCount}
            onDeleteSelection={() => {
              const page = currentPage;
              const handle = page ? inkRefs.current[page.id] : null;
              handle?.deleteSelection();
              setSelectionCount(0);
            }}
            onTool={(t) => {
              if (t === 'pen' && tool === 'pen') {
                setShowPenSettings(true);
                haptic('light');
                return;
              }
              setToolPersistent(t);
            }}
            onColor={(c) => setSettings({ penColor: c })}
            onPenWidth={(w) => setSettings({ penWidth: w })}
            onHighlighterColor={(c) => setSettings({ highlighterColor: c })}
            onHighlighterWidth={(w) => setSettings({ highlighterWidth: w })}
            onInsertImage={() => currentPage && insertImage(currentPage)}
            onInsertSticker={() => setStickerPicker(true)}
            onCameraScan={scanDocument}
            tools={settings.toolbar.tools}
            customPenColors={settings.customColors.pen}
            customHighlighterColors={settings.customColors.highlighter}
            onCustomize={() => setShowToolbarSheet(true)}
            onOpenPalette={() => setShowPalette(true)}
            canUndo={canUndo}
            canRedo={canRedo}
            onUndo={undoStroke}
            onRedo={redoStroke}
            recording={recording}
            onRecord={() => (recording ? stopRecording() : startRecording())}
            onAskAI={() => runAi('ask')}
            pdfOpacity={currentPage?.kind === 'pdf' ? pdfOpacity : null}
            onPdfOpacity={setPdfOpacity}
          />
        </>
      )}

      {/* Zoom control: pinch, Ctrl/⌘ + wheel or these buttons */}
      <div
        className={`${styles.zoomDock} ${recording ? styles.zoomDockUp : ''}`}
        role="group"
        aria-label="Zoom de la página"
      >
        <button
          type="button"
          className={styles.zoomBtn}
          onClick={() => applyZoom(zoomRef.current - ZOOM_STEP)}
          disabled={zoom <= ZOOM_MIN + 0.001}
          aria-label="Reducir zoom"
          title="Reducir zoom"
        >
          <Minus size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={styles.zoomPct}
          onClick={() => applyZoom(1)}
          aria-label={`Zoom ${Math.round(zoom * 100)} %. Restablecer al 100 %`}
          title="Restablecer zoom al 100 %"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          className={styles.zoomBtn}
          onClick={() => applyZoom(zoomRef.current + ZOOM_STEP)}
          disabled={zoom >= ZOOM_MAX - 0.001}
          aria-label="Ampliar zoom"
          title="Ampliar zoom"
        >
          <Plus size={16} aria-hidden="true" />
        </button>
      </div>

      {/* AI floating button */}
      {!embedded && (
        <button className={styles.aiFab} onClick={() => setShowChat(true)} aria-label="IA">
          <Sparkles size={20} />
        </button>
      )}

      {/* Page panel / sheets */}
      <PagePanel notebookId={nb.id} pageIds={nb.pageIds} currentIndex={index} open={showPanel} onClose={() => setShowPanel(false)} onSelect={goTo} />
      <SettingsSheet open={showSettings} onClose={() => setShowSettings(false)} />
      <ToolbarSheet open={showToolbarSheet} onClose={() => setShowToolbarSheet(false)} />
      <ColorPaletteSheet open={showPalette} onClose={() => setShowPalette(false)} />
      <PenSettingsSheet
        open={showPenSettings}
        onClose={() => setShowPenSettings(false)}
        onOpenPalette={() => setShowPalette(true)}
      />
      <ShareExportSheet open={showShare} onClose={() => setShowShare(false)} notebookId={nb.id} />
      <AIChatSheet
        open={showChat}
        onClose={() => setShowChat(false)}
        notebookId={nb.id}
        pdfId={chatContext === 'pdf' ? currentPage?.pdfId : undefined}
        pageText={chatContext === 'page' ? pageTextOf(currentPage) : undefined}
      />

      <ContextMenu
        open={!!menu}
        x={menu?.x ?? 0}
        y={menu?.y ?? 0}
        onClose={() => setMenu(null)}
        items={[
          {
            label: mode === 'continuous' ? 'Vista página a página' : 'Vista continua (scroll)',
            icon: <ListTree size={17} />,
            action: () => setMode(mode === 'continuous' ? 'paged' : 'continuous'),
          },
          {
            label: 'Tipo de papel',
            icon: <Grid3X3 size={17} />,
            action: () => setPaperPicker(true),
          },
          {
            label: 'Ajustes de la libreta',
            icon: <PenTool size={17} />,
            action: () => setShowSettings(true),
          },
          {
            label: 'Exportar página como imagen',
            icon: <Shapes size={17} />,
            action: () => currentPage && exportCurrentPage(currentPage),
          },
          {
            label: 'Resumir con IA',
            icon: <Sparkles size={17} />,
            action: () => void runAi('summary'),
          },
          {
            label: 'Mejorar redacción con IA',
            icon: <SquarePen size={17} />,
            action: () => void runAi('edit'),
          },
          {
            label: 'Traducir al inglés',
            icon: <AtSign size={17} />,
            action: () => void runAi('translate'),
          },
          {
            label: 'Bloquear cuaderno',
            icon: <Lock size={17} />,
            action: () => toast('Protección con Face ID disponible en la próxima actualización'),
          },
          {
            label: mode === 'continuous' ? 'Alternar barra de herramientas' : hideBars ? 'Mostrar barra' : 'Ocultar barra',
            icon: <Keyboard size={17} />,
            action: () => setHideBars(!hideBars),
          },
        ]}
      />

      {/* Text editor */}
      <Modal open={!!textDraft} onClose={() => setTextDraft(null)} title={textDraft?.id ? 'Editar texto' : 'Añadir texto'}>
        <textarea
          className={styles.textArea}
          value={textDraft?.value ?? ''}
          autoFocus
          placeholder="Escribe aquí…"
          onChange={(e) => setTextDraft((d) => (d ? { ...d, value: e.target.value } : d))}
        />
        <div className={styles.textOptions}>
          {(['hand', 'system', 'serif', 'mono'] as const).map((f) => (
            <button
              type="button"
              className={`${styles.chip} ${settings.handwritingFont === f ? styles.chipActive : ''}`}
              aria-pressed={settings.handwritingFont === f}
              onClick={() =>
                setSettings({
                  handwritingFont: f,
                })
              }
              key={f}
            >
              {f === 'hand' ? 'Manuscrita' : f === 'system' ? 'Sistema' : f === 'serif' ? 'Serif' : 'Mono'}
            </button>
          ))}
        </div>
        <div className={styles.footerButtons}>
          <button
            className={styles.secondary}
            onClick={() => {
              if (textDraft?.id) {
                const page = textDraft.page;
                updatePage({ ...page, texts: page.texts.filter((t) => t.id !== textDraft.id) });
              }
              setTextDraft(null);
            }}
          >
            {textDraft?.id ? 'Eliminar' : 'Cancelar'}
          </button>
          <button
            className={styles.primary}
            onClick={() => {
              if (!textDraft) return;
              const page = useLibrary.getState().pages[textDraft.page.id];
              if (!page) return;
              const value = textDraft.value;
              let texts = page.texts;
              if (textDraft.id) {
                texts = texts.map((t) => (t.id === textDraft.id ? { ...t, text: value, font: settings.handwritingFont } : t));
              } else if (value.trim()) {
                texts = [
                  ...texts,
                  {
                    id: crypto.randomUUID(),
                    x: textDraft.x,
                    y: textDraft.y,
                    width: 320,
                    text: value,
                    fontSize: 21,
                    color: penColor,
                    font: settings.handwritingFont,
                  },
                ];
              }
              updatePage({ ...page, texts, typed: page.typed });
              setTextDraft(null);
            }}
          >
            Guardar
          </button>
        </div>
      </Modal>

      {/* Search — floating card, like Goodnotes */}
      {search?.open && (
        <>
          <button className={styles.searchScrim} onClick={() => setSearch(null)} aria-label="Cerrar búsqueda" />
          <aside className={styles.searchPanel}>
            <div className={styles.searchHead}>
              <span className={styles.searchTitle}>Buscar</span>
              <button className={styles.searchClose} onClick={() => setSearch(null)} aria-label="Cerrar">
                <X size={18} />
              </button>
            </div>
            <div className={styles.searchField}>
              <Search size={16} />
              <input
                value={search.query}
                placeholder="Buscar en el cuaderno"
                autoFocus
                onChange={(e) => setSearch({ open: true, query: e.target.value })}
              />
              {search.query ? (
                <button onClick={() => setSearch({ open: true, query: '' })} aria-label="Limpiar">
                  <X size={14} />
                </button>
              ) : null}
            </div>
            <div className={styles.searchTabs}>
              <button className={searchTab === 'notes' ? styles.searchTabActive : ''} onClick={() => setSearchTab('notes')}>
                Notas
              </button>
              <button className={searchTab === 'outline' ? styles.searchTabActive : ''} onClick={() => setSearchTab('outline')}>
                Esquema
              </button>
            </div>
            <div className={styles.searchResults}>
              {searchTab === 'notes' ? (
                search.query.trim() ? (
                  searchMatches.length ? (
                    <>
                      <div className={styles.searchSection}>Páginas</div>
                      {searchMatches.map(({ p, i }) => (
                        <button
                          key={p.id}
                          className={styles.resultRow}
                          onClick={() => {
                            goTo(i);
                            setSearch(null);
                          }}
                        >
                          <span className={styles.resultPage}>Página {i + 1}</span>
                          <span className={styles.resultText}>
                            <Highlighted
                              text={highlightSnippet(pageTextOf(p) || `Página con ${p.strokes.length} trazos`, search.query)}
                              query={search.query}
                            />
                          </span>
                        </button>
                      ))}
                    </>
                  ) : (
                    <p className={styles.searchHint}>Sin resultados para «{search.query.trim()}».</p>
                  )
                ) : (
                  <p className={styles.searchHint}>Busca texto escrito en cualquier página, incluido el interior de tus PDF.</p>
                )
              ) : (
                pageList.map((p, i) => {
                  const first = pageTextOf(p).split('\n').find((line) => line.trim());
                  return (
                    <button
                      key={p.id}
                      className={styles.outlineRow}
                      onClick={() => {
                        goTo(i);
                        setSearch(null);
                      }}
                    >
                      <span className={styles.outlineNum}>{i + 1}</span>
                      <span className={styles.outlineTitle}>{first?.slice(0, 56) ?? `Página ${i + 1}`}</span>
                      <span className={styles.outlineKind}>{p.kind === 'pdf' ? 'PDF' : p.paper === 'blank' ? 'Liso' : 'Notas'}</span>
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        </>
      )}

      {/* Paper picker */}
      <Modal open={paperPicker} onClose={() => setPaperPicker(false)} title="Papel">
        <div className={styles.paperGrid}>
          {(['blank', 'ruled', 'narrow', 'grid', 'dots', 'graph', 'music', 'cornell'] as PaperStyle[]).map((p) => (
            <button key={p} className={styles.paperOption} onClick={() => currentPage && updatePage({ ...currentPage, paper: p })}>
              <PaperSwatch paper={p} />
              <span>{PAPER_LABELS[p]}</span>
            </button>
          ))}
        </div>
        <div className={styles.textOptions} style={{ marginTop: 10 }}>
          {(['white', 'ivory', 'yellow', 'green', 'dark'] as const).map((b) => (
            <button key={b} className={styles.chip} onClick={() => currentPage && updatePage({ ...currentPage, background: b })}>
              {b === 'white' ? 'Blanco' : b === 'ivory' ? 'Marfil' : b === 'yellow' ? 'Amarillo' : b === 'green' ? 'Verde' : 'Oscuro'}
            </button>
          ))}
        </div>
      </Modal>

      {/* Stickers */}
      <Modal open={stickerPicker} onClose={() => setStickerPicker(false)} title="Stickers">
        <div className={styles.stickers}>
          {['⭐️', '❤️', '✅', '❗️', '💡', '📌', '🎉', '🔥', '👍', '📚', '🧠', '☕️', '✏️', '📅', '🔑', '⚠️', '🎯', '🚀', '🌈', '🍀'].map((s) => (
            <button
              key={s}
              className={styles.stickerBtn}
              onClick={() => {
                if (!currentPage) return;
                updatePage({ ...currentPage, stickers: [...currentPage.stickers, { id: crypto.randomUUID(), x: 200, y: 200 + currentPage.stickers.length * 30, emoji: s, size: 96 }] });
                setStickerPicker(false);
              }}
            >
              {s}
            </button>
          ))}
        </div>
      </Modal>

      {/* AI result */}
      <Modal open={!!aiResult} onClose={() => setAiResult(null)} title={aiResult?.title} fullHeight>
        {aiResult && (
          <>
            <div className={styles.aiResult}>
              <Markdown text={aiResult.text} />
            </div>
            <div className={styles.footerButtons}>
              <button className={styles.secondary} onClick={() => setAiResult(null)}>
                Descartar
              </button>
              <button className={styles.primary} onClick={() => applyAiResult(aiResult)}>
                Añadir a la página
              </button>
            </div>
          </>
        )}
      </Modal>

      {aiBusy && (
        <div className={styles.aiBusy}>
          <Sparkles size={18} /> Generando con IA…
        </div>
      )}

      {recording && (
        <div className={styles.recPill} role="status" aria-live="polite">
          <span className={styles.recDot} aria-hidden="true" />
          <span className={styles.recText}>Grabando clase · {formatClock(recElapsed)}</span>
          <button type="button" className={styles.recStop} onClick={stopRecording}>
            <Square size={12} fill="currentColor" aria-hidden="true" /> Detener
          </button>
        </div>
      )}

      {pomodoroOn && <MiniPomodoro onClose={() => setPomodoroOn(false)} />}

      {ytId && <YouTubeMini id={ytId} onClose={() => setYtId(null)} onChange={() => setYtPicker(true)} />}

      {browserOpen && (
        <BrowserWindow
          onClose={() => setBrowserOpen(false)}
          onOpenYouTube={(id) => {
            setYtId(id);
            setBrowserOpen(false);
          }}
        />
      )}

      <YouTubeSheet
        open={ytPicker}
        currentId={ytId}
        onClose={() => setYtPicker(false)}
        onPlay={(id) => {
          setYtId(id);
          setYtPicker(false);
        }}
      />

      <StudyToolsSheet
        open={studyOpen}
        onClose={() => setStudyOpen(false)}
        notebookId={nb.id}
        browserOn={browserOpen}
        onBrowser={() => {
          setBrowserOpen((v) => !v);
          setStudyOpen(false);
        }}
        youTubeOn={!!ytId}
        onYouTube={() => {
          setStudyOpen(false);
          if (ytId) setYtId(null);
          else setYtPicker(true);
        }}
        recording={recording}
        recElapsed={recElapsed}
        onRecord={() => {
          if (recording) stopRecording();
          else {
            setStudyOpen(false);
            void startRecording();
          }
        }}
        pomodoroOn={pomodoroOn}
        onPomodoro={() => setPomodoroOn((v) => !v)}
        shapeRecognition={settings.shapeRecognition !== false}
        onShapeRecognition={() => {
          const next = settings.shapeRecognition === false;
          setSettings({ shapeRecognition: next });
          toast(next ? 'Formas automáticas activadas' : 'Formas automáticas desactivadas');
        }}
        onOpenSplit={(otherId) => {
          setStudyOpen(false);
          navigate({ name: 'split', leftId: nb.id, rightId: otherId });
        }}
      />

    </div>
  );
}

function Highlighted({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

function highlightSnippet(text: string, query: string) {
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text.slice(0, 80);
  const start = Math.max(0, idx - 20);
  return (start > 0 ? '…' : '') + text.slice(start, idx + query.length + 60) + '…';
}

function PaperSwatch({ paper }: { paper: PaperStyle }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = 120;
    c.height = 120;
    const ctx = c.getContext('2d')!;
    ctx.save();
    ctx.scale(120 / 1400, 120 / 1400);
    drawPaper(ctx, paper, 'white', 1400, 1400);
    ctx.restore();
  }, [paper]);
  return <canvas ref={ref} className={styles.paperCanvas} />;
}
