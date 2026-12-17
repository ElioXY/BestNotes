import { useMemo, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { GripHorizontal, RotateCw } from 'lucide-react';
import { clampRuler, snapRulerAngle, type RulerGuide } from '../ink/ruler';
import { haptic } from '../native/shell';
import styles from './RulerOverlay.module.css';

interface Props {
  ruler: RulerGuide;
  pageW: number;
  pageH: number;
  onChange: (ruler: RulerGuide) => void;
}

type DragState =
  | {
      mode: 'move';
      pointerId: number;
      startX: number;
      startY: number;
      origin: RulerGuide;
      scaleX: number;
      scaleY: number;
      el: HTMLElement;
    }
  | {
      mode: 'rotate';
      pointerId: number;
      origin: RulerGuide;
      offset: number;
      cx: number;
      cy: number;
      el: HTMLElement;
    };

/**
 * A literal translucent ruler laid over the page. The body ignores pointer
 * events so ink drawn "on top" goes to the canvas and snaps to the top edge;
 * only the grip and the rotate knob capture pointer events.
 */
export function RulerOverlay({ ruler, pageW, pageH, onChange }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);

  const ticks = useMemo(() => {
    const pad = 18;
    const divisions = 15;
    const usable = ruler.length - pad * 2;
    const major = usable / divisions;
    const minor = major / 4;
    const lines = [];
    for (let i = 0; i <= divisions * 4; i++) {
      const isMajor = i % 4 === 0;
      const x = pad + i * minor;
      lines.push(<line key={`t${i}`} x1={x} x2={x} y1={0} y2={isMajor ? 46 : 24} />);
    }
    const labels = [];
    for (let m = 0; m <= divisions; m++) {
      const raw = pad + m * major;
      const x = Math.max(pad + 8, Math.min(ruler.length - pad - 8, raw));
      labels.push(
        <text key={`n${m}`} x={x} y={96} textAnchor="middle">
          {m}
        </text>,
      );
    }
    return { lines, labels };
  }, [ruler.length]);

  const origin = (e: PointerEvent<HTMLButtonElement>) => {
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return { rect, scaleX: rect.width / pageW, scaleY: rect.height / pageH };
  };

  const startMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    const frame = origin(e);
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
    dragRef.current = {
      mode: 'move',
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origin: ruler,
      ...frame,
      el,
    };
  };

  const startRotate = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    const frame = origin(e);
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
    const cx = frame.rect.left + ruler.x * frame.scaleX;
    const cy = frame.rect.top + ruler.y * frame.scaleY;
    const pointerAngle = Math.atan2(e.clientY - cy, e.clientX - cx);
    dragRef.current = {
      mode: 'rotate',
      pointerId: e.pointerId,
      origin: ruler,
      offset: pointerAngle - ruler.angle,
      cx,
      cy,
      el,
    };
  };

  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    if (drag.mode === 'move') {
      const x = drag.origin.x + (e.clientX - drag.startX) / drag.scaleX;
      const y = drag.origin.y + (e.clientY - drag.startY) / drag.scaleY;
      onChange(clampRuler({ ...drag.origin, x, y }, pageW, pageH));
    } else {
      const raw = Math.atan2(e.clientY - drag.cy, e.clientX - drag.cx) - drag.offset;
      onChange(clampRuler({ ...drag.origin, angle: snapRulerAngle(raw) }, pageW, pageH));
    }
  };

  const endDrag = (e: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    try {
      drag.el.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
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
    onChange(clampRuler({ ...ruler, x: ruler.x + move[0], y: ruler.y + move[1] }, pageW, pageH));
  };

  const onRotateKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const step = (e.shiftKey ? Math.PI / 12 : Math.PI / 36) * (e.key === 'ArrowRight' ? 1 : -1);
    onChange(clampRuler({ ...ruler, angle: snapRulerAngle(ruler.angle + step) }, pageW, pageH));
  };

  const left = `${(ruler.x / pageW) * 100}%`;
  const top = `${(ruler.y / pageH) * 100}%`;
  const width = `${(ruler.length / pageW) * 100}%`;
  const height = `${(ruler.thickness / pageH) * 100}%`;

  return (
    <div ref={rootRef} className={styles.root} role="group" aria-label="Regla">
      <div className={styles.ruler} style={{ left, top, width, height, transform: `translate(-50%, -50%) rotate(${ruler.angle}rad)` }}>
        <div className={styles.shell}>
          <div className={styles.face} aria-hidden="true">
            <svg className={styles.ticks} viewBox={`0 0 ${ruler.length} ${ruler.thickness}`} preserveAspectRatio="none">
              {ticks.lines}
              {ticks.labels}
            </svg>
          </div>
          <button
            type="button"
            className={styles.grip}
            aria-label="Mover regla"
            title="Arrastra para mover la regla"
            onPointerDown={startMove}
            onPointerMove={onMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onLostPointerCapture={endDrag}
            onKeyDown={onGripKey}
          >
            <GripHorizontal size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.rotate}
            aria-label="Girar regla"
            title="Arrastra para girar la regla"
            onPointerDown={startRotate}
            onPointerMove={onMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onLostPointerCapture={endDrag}
            onKeyDown={onRotateKey}
          >
            <RotateCw size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
