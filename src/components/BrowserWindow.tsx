import { useRef, useState, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Compass,
  ExternalLink,
  Globe,
  GripVertical,
  Maximize2,
  Minimize2,
  MonitorPlay,
  MoveDiagonal2,
  PictureInPicture2,
  RotateCw,
  Search,
  X,
} from 'lucide-react';
import { normalizeBrowserUrl, parseYouTubeId } from '../study/youtube';
import styles from './BrowserWindow.module.css';

const SUGGESTIONS = [
  { label: 'Wikipedia', url: 'https://es.wikipedia.org/wiki/Wikipedia:Portada', icon: <BookOpen size={14} /> },
  { label: 'Khan Academy', url: 'https://es.khanacademy.org/', icon: <Compass size={14} /> },
  { label: 'YouTube', url: 'https://www.youtube.com/', icon: <MonitorPlay size={14} /> },
  { label: 'Google', url: 'https://www.google.com/', icon: <Search size={14} /> },
];

const FRAME_SANDBOX =
  'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation';

/**
 * Floating in-app browser. Like the floating YouTube player, it stays over the
 * page without blocking writing: drag it, minimize it or close it at any time.
 */
export function BrowserWindow({
  onClose,
  onOpenYouTube,
}: {
  onClose: () => void;
  onOpenYouTube: (id: string) => void;
}) {
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [histIndex, setHistIndex] = useState(-1);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const boxRef = useRef<HTMLElement>(null);
  const dragRef = useRef<{ dx: number; dy: number } | null>(null);
  const resizeRef = useRef<{ x: number; y: number; w: number; h: number; left: number; top: number } | null>(null);

  const currentUrl = histIndex >= 0 ? history[histIndex] ?? '' : '';
  const ytId = currentUrl ? parseYouTubeId(currentUrl) : null;
  const frameUrl = currentUrl
    ? ytId
      ? `https://www.youtube-nocookie.com/embed/${ytId}?rel=0&modestbranding=1&playsinline=1`
      : currentUrl
    : '';

  const go = (value: string) => {
    const url = normalizeBrowserUrl(value);
    if (!url) {
      setError('Escribe una dirección válida, por ejemplo: wikipedia.org');
      return;
    }
    setError(null);
    const next = [...history.slice(0, histIndex + 1), url];
    setHistory(next);
    setHistIndex(next.length - 1);
    setInput(url);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    go(input);
  };

  const goBack = () => {
    if (histIndex <= 0) return;
    const next = histIndex - 1;
    setHistIndex(next);
    setInput(history[next] ?? '');
    setError(null);
  };

  const goForward = () => {
    if (histIndex >= history.length - 1) return;
    const next = histIndex + 1;
    setHistIndex(next);
    setInput(history[next] ?? '');
    setError(null);
  };

  const openExternal = () => {
    if (currentUrl) window.open(currentUrl, '_blank', 'noopener,noreferrer');
  };

  const startDrag = (e: ReactPointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const el = boxRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragRef.current = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };
    setPos({ x: rect.left, y: rect.top });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const moveDrag = (e: ReactPointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    const el = boxRef.current;
    if (!d || !el) return;
    const x = Math.min(Math.max(4, e.clientX - d.dx), Math.max(4, window.innerWidth - el.offsetWidth - 4));
    const y = Math.min(Math.max(4, e.clientY - d.dy), Math.max(4, window.innerHeight - el.offsetHeight - 4));
    setPos({ x, y });
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const startResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (collapsed) return;
    const el = boxRef.current;
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = el.getBoundingClientRect();
    const left = Math.min(Math.max(4, rect.left), Math.max(4, window.innerWidth - rect.width - 4));
    const top = Math.min(Math.max(4, rect.top), Math.max(4, window.innerHeight - rect.height - 4));
    setPos({ x: left, y: top });
    setSize({ w: rect.width, h: rect.height });
    resizeRef.current = { x: e.clientX, y: e.clientY, w: rect.width, h: rect.height, left, top };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const moveResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = resizeRef.current;
    if (!r) return;
    const minW = Math.min(300, Math.max(220, window.innerWidth - 8));
    const minH = Math.min(270, Math.max(200, window.innerHeight - 8));
    const maxW = Math.max(minW, window.innerWidth - r.left - 4);
    const maxH = Math.max(minH, window.innerHeight - r.top - 4);
    const w = Math.min(Math.max(minW, r.w + e.clientX - r.x), maxW);
    const h = Math.min(Math.max(minH, r.h + e.clientY - r.y), maxH);
    setSize({ w, h });
  };

  const endResize = () => {
    resizeRef.current = null;
  };

  const style: CSSProperties = {};
  if (pos) {
    style.left = pos.x;
    style.top = pos.y;
  }
  if (size && !collapsed) {
    style.width = size.w;
    style.height = size.h;
  }

  return (
    <aside
      ref={boxRef}
      className={`${styles.window} ${pos ? styles.floating : ''} ${collapsed ? styles.collapsed : ''}`}
      style={pos || size ? style : undefined}
      aria-label="Navegador flotante"
    >
      <header
        className={styles.header}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <span className={styles.grip} aria-hidden="true">
          <GripVertical size={14} />
        </span>
        <span className={styles.title}>
          <Compass size={13} aria-hidden="true" />
          <span>Navegador</span>
        </span>
        <div className={styles.headButtons}>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expandir navegador' : 'Minimizar navegador'}
            aria-expanded={!collapsed}
            title={collapsed ? 'Expandir navegador' : 'Minimizar navegador'}
          >
            {collapsed ? <Maximize2 size={13} /> : <Minimize2 size={13} />}
          </button>
          <button type="button" className={styles.iconBtn} onClick={onClose} aria-label="Cerrar navegador" title="Cerrar navegador">
            <X size={15} />
          </button>
        </div>
      </header>

      {!collapsed && (
        <div className={styles.body}>
          <form className={styles.nav} onSubmit={submit}>
            <button type="button" className={styles.navBtn} onClick={goBack} disabled={histIndex <= 0} aria-label="Atrás">
              <ArrowLeft size={16} />
            </button>
            <button
              type="button"
              className={styles.navBtn}
              onClick={goForward}
              disabled={histIndex >= history.length - 1}
              aria-label="Adelante"
            >
              <ArrowRight size={16} />
            </button>
            <button
              type="button"
              className={styles.navBtn}
              onClick={() => setReloadKey((k) => k + 1)}
              disabled={!currentUrl}
              aria-label="Recargar"
            >
              <RotateCw size={14} />
            </button>
            <div className={styles.field}>
              <Globe size={13} aria-hidden="true" />
              <input
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Dirección web"
                aria-label="Dirección web"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
            </div>
            <button type="submit" className={styles.goBtn} aria-label="Ir a la dirección">
              <ArrowRight size={15} />
            </button>
          </form>

          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}

          {currentUrl && ytId && (
            <div className={styles.ytStrip}>
              <span className={styles.ytText}>
                <MonitorPlay size={14} aria-hidden="true" /> YouTube detectado
              </span>
              <button type="button" className={styles.ytBtn} onClick={() => onOpenYouTube(ytId)}>
                <PictureInPicture2 size={13} aria-hidden="true" /> Ver flotante
              </button>
            </div>
          )}

          <div className={styles.frameWrap}>
            {currentUrl ? (
              <iframe
                key={`${currentUrl}-${reloadKey}`}
                className={styles.frame}
                title="Navegador flotante"
                src={frameUrl}
                sandbox={FRAME_SANDBOX}
                allow="encrypted-media; fullscreen; picture-in-picture"
                referrerPolicy="strict-origin-when-cross-origin"
              />
            ) : (
              <div className={styles.home}>
                <span className={styles.homeIcon} aria-hidden="true">
                  <Compass size={18} />
                </span>
                <p className={styles.homeTitle}>¿Qué quieres consultar?</p>
                <p className={styles.homeText}>Escribe una dirección o abre una web. Puedes seguir escribiendo mientras navegas.</p>
                <div className={styles.suggestions}>
                  {SUGGESTIONS.map((s) => (
                    <button key={s.label} type="button" className={styles.suggestion} onClick={() => go(s.url)}>
                      <span className={styles.suggestionIcon} aria-hidden="true">
                        {s.icon}
                      </span>
                      <span>{s.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {currentUrl && (
            <div className={styles.footer}>
              <span className={styles.footNote}>Si una web no carga, ábrela fuera.</span>
              <button type="button" className={styles.externalBtn} onClick={openExternal}>
                <ExternalLink size={12} aria-hidden="true" /> Abrir fuera
              </button>
            </div>
          )}
        </div>
      )}

      {!collapsed && (
        <div
          className={styles.resizeBar}
          role="separator"
          aria-label="Redimensionar ventana"
          title="Arrastra para cambiar el tamaño"
          onPointerDown={startResize}
          onPointerMove={moveResize}
          onPointerUp={endResize}
          onPointerCancel={endResize}
        >
          <MoveDiagonal2 size={14} aria-hidden="true" />
        </div>
      )}
    </aside>
  );
}
