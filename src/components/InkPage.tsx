import { useEffect, useImperativeHandle, useRef, forwardRef, type CSSProperties } from 'react';
import type { Page } from '../types';
import { InkEngine, type PagePatch, type ToolState } from '../ink/engine';
import type { RulerGuide } from '../ink/ruler';
import { RulerOverlay } from './RulerOverlay';

export interface InkPageHandle {
  renderToCanvas: (scale?: number) => HTMLCanvasElement;
  deleteSelection: () => void;
  /** Drop the stroke in progress (for example when a pinch zoom starts). */
  cancelInput: () => void;
}

interface Props {
  page: Page;
  tool: ToolState;
  palmRejection: boolean;
  /** Disables pointer input (for example a PDF in eye/read mode). */
  readOnly?: boolean;
  /** Visible ruler on this page; strokes drawn on its body snap to a straight line. */
  rulerGuide?: RulerGuide | null;
  onRulerChange?: (ruler: RulerGuide) => void;
  onRulerHide?: () => void;
  onCommit: (patch: PagePatch) => void;
  onRequestText: (x: number, y: number) => void;
  onTapText?: (id: string | null) => void;
  onSelectionChange?: (count: number) => void;
  style?: CSSProperties;
}

type Drag =
  | { kind: 'draw' }
  | { kind: 'move'; lastX: number; lastY: number }
  | { kind: 'marquee' };

/**
 * A page surface = paper canvas + tile ink canvas + live canvas.
 * The component owns the pointer pipeline and hands samples to the engine.
 */
export const InkPage = forwardRef<InkPageHandle, Props>(function InkPage(
  { page, tool, palmRejection, readOnly = false, rulerGuide = null, onRulerChange, onRulerHide, onCommit, onRequestText, onTapText, onSelectionChange, style },
  ref,
) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLCanvasElement>(null);
  const inkRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<InkEngine | null>(null);
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const palmRef = useRef(palmRejection);
  palmRef.current = palmRejection;
  const callbacks = useRef({ onCommit, onRequestText, onTapText, onSelectionChange });
  callbacks.current = { onCommit, onRequestText, onTapText, onSelectionChange };

  const activePointer = useRef<number | null>(null);
  const kind = useRef<'pen' | 'touch' | 'mouse'>('mouse');
  const drag = useRef<Drag | null>(null);
  const rectRef = useRef<DOMRect | null>(null);
  const pendingResize = useRef(false);
  // -Infinity: a fresh page must accept touch strokes before any pen has been seen.
  const lastPenAt = useRef(Number.NEGATIVE_INFINITY);
  const updateRef = useRef<() => void>(() => {});

  useImperativeHandle(ref, () => ({
    renderToCanvas: (scale = 2) => {
      const out = document.createElement('canvas');
      engineRef.current?.renderToCanvas(out, scale);
      return out;
    },
    deleteSelection: () => engineRef.current?.deleteSelection(),
    cancelInput: () => {
      engineRef.current?.cancel();
      const id = activePointer.current;
      if (id !== null) {
        try {
          liveRef.current?.releasePointerCapture(id);
        } catch {
          /* ignore */
        }
      }
      activePointer.current = null;
      drag.current = null;
      if (pendingResize.current) {
        pendingResize.current = false;
        updateRef.current();
      }
    },
  }));

  useEffect(() => {
    const engine = new InkEngine(paperRef.current!, inkRef.current!, liveRef.current!, page, toolRef.current);
    engineRef.current = engine;
    engine.onCommit = (patch) => callbacks.current.onCommit(patch);
    engine.onRequestText = (x, y) => callbacks.current.onRequestText(x, y);
    engine.onTapText = (id) => callbacks.current.onTapText?.(id);
    engine.onSelection = (_rect, ids) => callbacks.current.onSelectionChange?.(ids.length);
    engine.repaint();

    const wrap = wrapRef.current!;
    const update = () => {
      const rect = wrap.getBoundingClientRect();
      if (rect.width < 2) return;
      // Never resize the canvases in the middle of a stroke: it clears the live layer.
      if (activePointer.current !== null) {
        pendingResize.current = true;
        return;
      }
      rectRef.current = rect;
      const pageW = engine.page.orientation === 'landscape' ? 1754 : 1240;
      const pageH = engine.page.orientation === 'landscape' ? 1240 : 1754;
      const scale = rect.width / pageW;
      // Zoom makes the page bigger; cap the backing store so three full-page
      // canvases stay within a safe memory budget on phones and tablets.
      const deviceDpr = Math.min(window.devicePixelRatio || 1, 3);
      const maxDpr = Math.sqrt(6_000_000 / (pageW * pageH)) / scale;
      const dpr = Math.max(0.5, Math.min(deviceDpr, maxDpr));
      const live = liveRef.current!;
      const width = Math.round(rect.width * dpr);
      const height = Math.round(rect.height * dpr);
      if (live.width !== width || live.height !== height) {
        live.width = width;
        live.height = height;
      }
      engine.setTransform({ scale, offsetX: 0, offsetY: 0, dpr });
      engine.repaint();
      engine.redrawLive();
    };
    updateRef.current = update;
    update();
    const ro = new ResizeObserver(update);
    ro.observe(wrap);
    return () => {
      ro.disconnect();
      engine.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setPage(page);
  }, [page]);

  useEffect(() => {
    engineRef.current?.setTool(tool);
  }, [
    tool.tool,
    tool.color,
    tool.width,
    tool.eraserMode,
    tool.recognizeShapes,
    tool.penStyle,
    tool.pressureSensitivity,
    tool.stabilization,
    tool.lineStyle,
  ]);

  useEffect(() => {
    engineRef.current?.setRulerGuide(rulerGuide);
  }, [rulerGuide]);

  const pagePoint = (e: { clientX: number; clientY: number }) => {
    const rect = rectRef.current ?? liveRef.current!.getBoundingClientRect();
    const engine = engineRef.current!;
    const scale = rect.width / (engine.page.orientation === 'landscape' ? 1754 : 1240);
    return { x: (e.clientX - rect.left) / scale, y: (e.clientY - rect.top) / scale };
  };

  const samples = (e: React.PointerEvent) => {
    const native = e.nativeEvent;
    const list = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
    const src = list.length ? list : [native];
    return src.map((ev) => {
      const p = pagePoint(ev);
      return { x: p.x, y: p.y, pressure: (ev as PointerEvent).pressure ?? 0 };
    });
  };

  const handleDown = (e: React.PointerEvent) => {
    const engine = engineRef.current;
    if (!engine || readOnly) return;
    const t = toolRef.current.tool;
    const now = performance.now();
    if (e.pointerType === 'pen') lastPenAt.current = now;
    if (e.pointerType === 'touch' && palmRef.current) {
      const contact = e.nativeEvent.width ?? 0;
      // A wide contact is a palm. A touch right after the pen is also a palm.
      if (contact > 40) return;
      if (now - lastPenAt.current < 1500 && t !== 'lasso' && t !== 'select') return;
    }
    // The pen always wins: drop the finger stroke and start the pen stroke.
    if (e.pointerType === 'pen' && activePointer.current !== null && kind.current === 'touch') {
      engine.cancel();
      try {
        liveRef.current!.releasePointerCapture(activePointer.current);
      } catch {
        /* ignore */
      }
      activePointer.current = null;
      drag.current = null;
    }
    if (e.pointerType === 'touch' && activePointer.current !== null) return;
    if (t === 'text') {
      activePointer.current = null;
      rectRef.current = liveRef.current!.getBoundingClientRect();
      const p = pagePoint(e);
      engine.pointerDown(p.x, p.y, e.pressure, e.pointerType === 'pen' ? 'pen' : 'touch');
      return;
    }
    if (activePointer.current !== null) return;
    e.preventDefault();
    activePointer.current = e.pointerId;
    kind.current = e.pointerType === 'pen' ? 'pen' : e.pointerType === 'touch' ? 'touch' : 'mouse';
    rectRef.current = liveRef.current!.getBoundingClientRect();
    try {
      liveRef.current!.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    const p = pagePoint(e);
    const sel = engine.getSelection();
    const inSelection = !!sel && engine.selectedStrokeIds.length > 0 && p.x >= sel.x && p.x <= sel.x + sel.w && p.y >= sel.y && p.y <= sel.y + sel.h;
    if ((t === 'select' || t === 'lasso') && inSelection) {
      drag.current = { kind: 'move', lastX: p.x, lastY: p.y };
      return;
    }
    if (t === 'select') {
      engine.clearSelection();
      drag.current = { kind: 'marquee' };
    } else if (t === 'lasso') {
      engine.clearSelection();
      drag.current = { kind: 'draw' };
    } else {
      drag.current = { kind: 'draw' };
    }
    engine.pointerDown(p.x, p.y, e.pressure, kind.current);
  };

  const handleMove = (e: React.PointerEvent) => {
    const engine = engineRef.current;
    if (!engine || activePointer.current !== e.pointerId || !drag.current) return;
    e.preventDefault();
    if (drag.current.kind === 'move') {
      const p = pagePoint(e);
      const dx = p.x - drag.current.lastX;
      const dy = p.y - drag.current.lastY;
      if (Math.abs(dx) + Math.abs(dy) > 0) {
        engine.translateSelection(dx, dy);
        drag.current = { kind: 'move', lastX: p.x, lastY: p.y };
      }
      return;
    }
    for (const s of samples(e)) engine.pointerMove(s.x, s.y, s.pressure, kind.current);
  };

  const finish = (e: React.PointerEvent, canceled = false) => {
    const engine = engineRef.current;
    if (!engine || activePointer.current !== e.pointerId) return;
    const wasMove = drag.current?.kind === 'move';
    activePointer.current = null;
    drag.current = null;
    try {
      liveRef.current!.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    if (canceled && !wasMove) {
      engine.cancel();
    } else {
      engine.pointerUp();
      if (wasMove) engine.commitSelection();
    }
    if (pendingResize.current) {
      pendingResize.current = false;
      updateRef.current();
    }
  };

  const size = page.orientation === 'landscape' ? { w: 1754, h: 1240 } : { w: 1240, h: 1754 };

  return (
    <div
      ref={wrapRef}
      style={{
        position: 'relative',
        width: '100%',
        aspectRatio: `${size.w} / ${size.h}`,
        touchAction: readOnly || tool.tool === 'text' ? 'pan-y' : 'none',
        ...style,
      }}
    >
      <canvas ref={paperRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />
      <canvas ref={inkRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />
      <canvas
        ref={liveRef}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          touchAction: readOnly || tool.tool === 'text' ? 'pan-y' : 'none',
          pointerEvents: readOnly || tool.tool === 'text' ? 'none' : 'auto',
        }}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={(e) => finish(e)}
        onPointerCancel={(e) => finish(e, true)}
        onLostPointerCapture={(e) => finish(e, true)}
        onContextMenu={(e) => e.preventDefault()}
      />
      {tool.tool === 'text' && !readOnly && (
        <div
          style={{ position: 'absolute', inset: 0, touchAction: 'pan-y' }}
          onPointerDown={(e) => {
            const engine = engineRef.current;
            if (!engine) return;
            rectRef.current = liveRef.current!.getBoundingClientRect();
            const p = pagePoint(e);
            engine.pointerDown(p.x, p.y, e.pressure, 'touch');
          }}
        />
      )}
      {rulerGuide && !readOnly && onRulerChange && (
        <RulerOverlay ruler={rulerGuide} pageW={size.w} pageH={size.h} onChange={onRulerChange} onHide={onRulerHide} />
      )}
    </div>
  );
});
