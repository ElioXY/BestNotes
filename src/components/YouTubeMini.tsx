import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { GripVertical, Maximize2, Minimize2, MonitorPlay, X } from 'lucide-react';
import styles from './YouTubeMini.module.css';

/**
 * Small floating YouTube player. It never takes focus away from the page:
 * drag it by the header, minimize it or switch video at any time.
 */
export function YouTubeMini({
  id,
  onClose,
  onChange,
}: {
  id: string;
  onClose: () => void;
  onChange: () => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ dx: number; dy: number } | null>(null);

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

  return (
    <aside
      ref={boxRef}
      className={`${styles.mini} ${pos ? styles.floating : ''} ${collapsed ? styles.collapsed : ''}`}
      style={pos ? { left: pos.x, top: pos.y } : undefined}
      aria-label="Reproductor de YouTube flotante"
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
          <MonitorPlay size={13} aria-hidden="true" />
          <span>YouTube</span>
        </span>
        <div className={styles.buttons}>
          <button type="button" className={styles.iconBtn} onClick={onChange} aria-label="Cambiar vídeo" title="Cambiar vídeo">
            <MonitorPlay size={14} />
          </button>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expandir vídeo' : 'Minimizar vídeo'}
            aria-expanded={!collapsed}
            title={collapsed ? 'Expandir vídeo' : 'Minimizar vídeo'}
          >
            {collapsed ? <Maximize2 size={13} /> : <Minimize2 size={13} />}
          </button>
          <button type="button" className={styles.iconBtn} onClick={onClose} aria-label="Cerrar vídeo" title="Cerrar vídeo">
            <X size={15} />
          </button>
        </div>
      </header>
      {!collapsed && (
        <div className={styles.frameBox}>
          <iframe
            className={styles.frame}
            title="Vídeo de YouTube"
            src={`https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1`}
            allow="encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      )}
    </aside>
  );
}
