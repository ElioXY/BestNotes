import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { GripHorizontal, MoreHorizontal, X } from 'lucide-react';
import {
  clampRuler,
  rulerAngleDegrees,
  rulerContains,
  rulerPxPerUnit,
  snapRulerAngle,
  type RulerGuide,
} from '../ink/ruler';
import type { RulerUnit } from '../types';
import { haptic } from '../native/shell';
import styles from './RulerOverlay.module.css';

interface Props {
  ruler: RulerGuide;
  pageW: number;
  pageH: number;
  onChange: (ruler: RulerGuide) => void;
  onHide?: () => void;
}

type TouchPoint = { x: number; y: number };

type Gesture =
  | { mode: 'move'; origin: RulerGuide; start: TouchPoint }
  | {
      mode: 'transform';
      origin: RulerGuide;
      startMid: TouchPoint;
      startAngle: number;
    };

/**
 * A clear, GoodNotes-style ruler over the page. The body passes pen strokes to
 * the canvas so ink snaps to its edge. On touch, drag the body with one finger
 * to move it, twist with two fingers to rotate it, or double-tap for options.
 */
export function RulerOverlay({ ruler, pageW, pageH, onChange, onHide }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const rulerRef = useRef(ruler);
  rulerRef.current = ruler;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onHideRef = useRef(onHide);
  onHideRef.current = onHide;

  const [menuOpen, setMenuOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);
  const [popPos, setPopPos] = useState<{ left: number; top: number; width: number } | null>(null);

  const emit = (next: RulerGuide) => {
    rulerRef.current = next;
    onChangeRef.current(next);
  };

  const unit: RulerUnit = ruler.unit ?? 'cm';

  const ticks = useMemo(() => {
    const pad = 20;
    const usable = ruler.length - pad * 2;
    const pxPerUnit = rulerPxPerUnit(unit);
    const subdivisions = unit === 'cm' ? 10 : 8;
    const step = pxPerUnit / subdivisions;
    const count = Math.floor(usable / step + 1e-6);
    const lines = [];
    for (let i = 0; i <= count; i++) {
      const isMajor = i % subdivisions === 0;
      const isHalf = !isMajor && i % (subdivisions / 2) === 0;
      const x = pad + i * step;
      lines.push(
        <line
          key={`t${i}`}
          x1={x}
          x2={x}
          y1={0}
          y2={isMajor ? 34 : isHalf ? 22 : 12}
          className={isMajor ? styles.tickMajor : isHalf ? styles.tickHalf : styles.tickMinor}
        />,
      );
    }
    const labels = [];
    const total = Math.floor(usable / pxPerUnit + 1e-6);
    for (let m = 0; m <= total; m++) {
      const x = pad + m * pxPerUnit;
      labels.push(
        <text key={`n${m}`} x={x} y={ruler.thickness - 18} textAnchor="middle" className={styles.tickLabel}>
          {m}
        </text>,
      );
    }
    return { lines, labels, unitLabel: unit === 'cm' ? 'cm' : 'in' };
  }, [ruler.length, ruler.thickness, unit]);

  // Touch gestures anywhere on the ruler body are captured before the canvas
  // starts a stroke. Pen and mouse events pass through untouched.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const touches = new Map<number, TouchPoint>();
    let gesture: Gesture | null = null;
    let tap: { t: number; x: number; y: number } | null = null;

    const pagePointFromClient = (clientX: number, clientY: number) => {
      const rect = root.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * pageW,
        y: ((clientY - rect.top) / rect.height) * pageH,
        rect,
      };
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      const target = e.target as Element | null;
      if (target?.closest?.('[data-ruler-ui]')) return;
      const rect = root.getBoundingClientRect();
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) return;
      const { x, y } = pagePointFromClient(e.clientX, e.clientY);
      const current = rulerRef.current;
      if (!rulerContains(current, { x, y }, 24)) return;

      e.preventDefault();
      e.stopPropagation();

      const now = performance.now();
      const multiTouch = touches.size > 0;
      if (!multiTouch && tap && now - tap.t < 340 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 24) {
        tap = null;
        touches.clear();
        gesture = null;
        setMenuOpen(true);
        haptic('light');
        return;
      }
      tap = multiTouch ? null : { t: now, x: e.clientX, y: e.clientY };

      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 1) {
        gesture = { mode: 'move', origin: current, start: { x: e.clientX, y: e.clientY } };
      } else {
        const pts = [...touches.values()].slice(0, 2);
        gesture = {
          mode: 'transform',
          origin: current,
          startMid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
          startAngle: Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x),
        };
      }
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' || !touches.has(e.pointerId)) return;
      e.preventDefault();
      e.stopPropagation();
      if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 8) tap = null;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!gesture) return;
      const frame = pagePointFromClient(e.clientX, e.clientY);
      const sx = pageW / frame.rect.width;
      const sy = pageH / frame.rect.height;
      if (gesture.mode === 'move' && touches.size === 1) {
        const p = [...touches.values()][0];
        emit(
          clampRuler(
            {
              ...gesture.origin,
              x: gesture.origin.x + (p.x - gesture.start.x) * sx,
              y: gesture.origin.y + (p.y - gesture.start.y) * sy,
            },
            pageW,
            pageH,
          ),
        );
        return;
      }
      if (touches.size >= 2) {
        const pts = [...touches.values()].slice(0, 2);
        const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        const angleNow = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
        if (gesture.mode === 'move') {
          gesture = {
            mode: 'transform',
            origin: rulerRef.current,
            startMid: mid,
            startAngle: angleNow,
          };
          return;
        }
        const rawAngle = gesture.origin.angle + (angleNow - gesture.startAngle);
        emit(
          clampRuler(
            {
              ...gesture.origin,
              x: gesture.origin.x + (mid.x - gesture.startMid.x) * sx,
              y: gesture.origin.y + (mid.y - gesture.startMid.y) * sy,
              angle: snapRulerAngle(rawAngle),
            },
            pageW,
            pageH,
          ),
        );
      }
    };

    const onUp = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' || !touches.has(e.pointerId)) return;
      e.stopPropagation();
      touches.delete(e.pointerId);
      if (touches.size === 0) {
        gesture = null;
      } else if (touches.size === 1) {
        const p = [...touches.values()][0];
        gesture = { mode: 'move', origin: rulerRef.current, start: { x: p.x, y: p.y } };
      }
    };

    window.addEventListener('pointerdown', onDown, { capture: true, passive: false });
    window.addEventListener('pointermove', onMove, { capture: true, passive: false });
    window.addEventListener('pointerup', onUp, { capture: true, passive: false });
    window.addEventListener('pointercancel', onUp, { capture: true, passive: false });
    return () => {
      window.removeEventListener('pointerdown', onDown, { capture: true });
      window.removeEventListener('pointermove', onMove, { capture: true });
      window.removeEventListener('pointerup', onUp, { capture: true });
      window.removeEventListener('pointercancel', onUp, { capture: true });
    };
  }, [pageW, pageH]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const updatePopoverPosition = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const pageRect = root.getBoundingClientRect();
    const current = rulerRef.current;
    const cx = pageRect.left + (current.x / pageW) * pageRect.width;
    const cy = pageRect.top + (current.y / pageH) * pageRect.height;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(268, vw - 24);
    const height = popRef.current?.offsetHeight ?? 300;
    const left = Math.min(Math.max(cx - width / 2, 12), Math.max(12, vw - width - 12));
    let top = cy + 30;
    if (top + height > vh - 12) top = cy - height - 30;
    top = Math.min(Math.max(top, 64), Math.max(64, vh - height - 12));
    setPopPos({ left, top, width });
  }, [pageW, pageH]);

  useLayoutEffect(() => {
    if (!menuOpen) return;
    updatePopoverPosition();
  }, [menuOpen, updatePopoverPosition, ruler.x, ruler.y, ruler.angle, unit]);

  useEffect(() => {
    if (!menuOpen) return;
    const onScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && popRef.current?.contains(target)) return;
      setMenuOpen(false);
    };
    const onResize = () => updatePopoverPosition();
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [menuOpen, updatePopoverPosition]);

  const startGripMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    const frame = rootRef.current?.getBoundingClientRect();
    if (!frame) return;
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    haptic('light');
    const scaleX = pageW / frame.width;
    const scaleY = pageH / frame.height;
    const origin = rulerRef.current;
    const startX = e.clientX;
    const startY = e.clientY;
    let last: RulerGuide = origin;
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      ev.preventDefault();
      last = clampRuler(
        {
          ...origin,
          x: origin.x + (ev.clientX - startX) * scaleX,
          y: origin.y + (ev.clientY - startY) * scaleY,
        },
        pageW,
        pageH,
      );
      emit(last);
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', end, true);
      window.removeEventListener('pointercancel', end, true);
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
  };

  const onGripKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 64 : 24;
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = delta[e.key];
    if (!move) return;
    e.preventDefault();
    emit(clampRuler({ ...ruler, x: ruler.x + move[0], y: ruler.y + move[1] }, pageW, pageH));
  };

  const setAngleDeg = (deg: number) => {
    const normalized = ((deg % 180) + 180) % 180;
    emit(clampRuler({ ...ruler, angle: (normalized * Math.PI) / 180 }, pageW, pageH));
    haptic('light');
  };

  const setUnit = (nextUnit: RulerUnit) => {
    emit({ ...ruler, unit: nextUnit });
    haptic('light');
  };

  const setPosition = (fraction: number) => {
    emit(clampRuler({ ...ruler, x: pageW / 2, y: pageH * fraction }, pageW, pageH));
    haptic('light');
  };

  const angleDeg = rulerAngleDegrees(ruler);
  const left = `${(ruler.x / pageW) * 100}%`;
  const top = `${(ruler.y / pageH) * 100}%`;
  const width = `${(ruler.length / pageW) * 100}%`;
  const height = `${(ruler.thickness / pageH) * 100}%`;

  return (
    <div ref={rootRef} className={styles.root} role="group" aria-label="Regla">
      {menuOpen &&
        createPortal(
        <div
          ref={popRef}
          className={styles.popover}
          data-ruler-ui="true"
          role="dialog"
          aria-label="Opciones de la regla"
          style={
            popPos
              ? { left: popPos.left, top: popPos.top, width: popPos.width }
              : { left: 0, top: 0, width: 'min(268px, calc(100vw - 24px))', visibility: 'hidden' }
          }
        >
          <div className={styles.popHead}>
            <span>Regla</span>
            <button type="button" className={styles.popClose} onClick={() => setMenuOpen(false)} aria-label="Cerrar opciones">
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          <div className={styles.popRow}>
            <span>Ángulo</span>
            <strong>{Math.round(angleDeg)}°</strong>
          </div>
          <input
            className={styles.angleSlider}
            type="range"
            min={0}
            max={179}
            step={1}
            value={Math.round(angleDeg) % 180}
            onChange={(e) => setAngleDeg(Number(e.target.value))}
            aria-label="Ángulo de la regla"
          />
          <div className={styles.chips}>
            {[0, 45, 90, 135].map((deg) => (
              <button
                key={deg}
                type="button"
                className={`${styles.chip} ${Math.round(angleDeg) % 180 === deg ? styles.chipActive : ''}`}
                onClick={() => setAngleDeg(deg)}
              >
                {deg}°
              </button>
            ))}
          </div>

          <div className={styles.popRow}>
            <span>Posición</span>
          </div>
          <div className={styles.chips}>
            <button type="button" className={styles.chip} onClick={() => setPosition(0.26)}>
              Arriba
            </button>
            <button type="button" className={styles.chip} onClick={() => setPosition(0.5)}>
              Centro
            </button>
            <button type="button" className={styles.chip} onClick={() => setPosition(0.74)}>
              Abajo
            </button>
          </div>

          <div className={styles.popRow}>
            <span>Unidades</span>
            <div className={styles.segmented}>
              <button
                type="button"
                className={unit === 'cm' ? styles.segActive : ''}
                onClick={() => setUnit('cm')}
                aria-pressed={unit === 'cm'}
              >
                cm
              </button>
              <button
                type="button"
                className={unit === 'in' ? styles.segActive : ''}
                onClick={() => setUnit('in')}
                aria-pressed={unit === 'in'}
              >
                in
              </button>
            </div>
          </div>

          {onHide && (
            <button type="button" className={styles.hideBtn} onClick={() => onHideRef.current?.()}>
              Ocultar regla
            </button>
          )}
        </div>,
        document.body,
      )}

      <div
        className={styles.ruler}
        style={{ left, top, width, height, transform: `translate(-50%, -50%) rotate(${ruler.angle}rad)` }}
      >
        <div className={styles.shell}>
          <div className={styles.face}>
            <svg className={styles.ticks} viewBox={`0 0 ${ruler.length} ${ruler.thickness}`} aria-hidden="true">
              {ticks.lines}
              {ticks.labels}
              <text
                x={ruler.length - 20}
                y={ruler.thickness - 42}
                textAnchor="end"
                className={styles.unitLabel}
              >
                {ticks.unitLabel}
              </text>
            </svg>
          </div>
          <button
            type="button"
            className={styles.menuBtn}
            data-ruler-ui="true"
            aria-label="Opciones de la regla"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            title="Opciones de la regla"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <MoreHorizontal size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.grip}
            aria-label="Mover regla"
            title="Arrastra para mover la regla (con un dedo sobre ella también se mueve)"
            onPointerDown={startGripMove}
            onKeyDown={onGripKey}
            onDoubleClick={() => setMenuOpen(true)}
          >
            <GripHorizontal size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
