import { useEffect, useImperativeHandle, useRef, forwardRef, type CSSProperties } from 'react';
import type { Page } from '../types';
import { InkEngine, type PagePatch, type ToolState } from '../ink/engine';

export interface InkPageHandle {
  renderToCanvas: (scale?: number) => HTMLCanvasElement;
  deleteSelection: () => void;
}

interface Props {
  page: Page;
  tool: ToolState;
  palmRejection: boolean;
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
  { page, tool, palmRejection, onCommit, onRequestText, onTapText, onSelectionChange, style },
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
  const passthrough = useRef(false);

  useImperativeHandle(ref, () => ({
    renderToCanvas: (scale = 2) => {
      const out = document.createElement('canvas');
      engineRef.current?.renderToCanvas(out, scale);
      return out;
    },
    deleteSelection: () => engineRef.current?.deleteSelection(),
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
      const scale = rect.width / (engine.page.orientation === 'landscape' ? 1754 : 1240);
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const live = liveRef.current!;
      live.width = Math.round(rect.width * dpr);
      live.height = Math.round(rect.height * dpr);
      engine.setTransform({ scale, offsetX: 0, offsetY: 0 });
      engine.repaint();
    };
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
    engine.setPage(page, 'full');
    if (engine.page.orientation !== page.orientation) {
      // orientation changed → canvas aspect changed → resize observer re-runs via style
    }
  }, [page]);

  useEffect(() => {
    engineRef.current?.setTool(tool);
  }, [tool.tool, tool.color, tool.width, tool.eraserMode]);

  const pagePoint = (e: { clientX: number; clientY: number }) => {
    const rect = liveRef.current!.getBoundingClientRect();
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
    if (!engine) return;
    const t = toolRef.current.tool;
    // Palm rejection: while a finger/pencil is drawing, ignore additional touches.
    if (e.pointerType === 'touch' && palmRef.current && (e as any).width > 40) return;
    if (e.pointerType === 'touch' && activePointer.current !== null) return;
    if (t === 'text') {
      passthrough.current = false;
      activePointer.current = null;
      const p = pagePoint(e);
      engine.pointerDown(p.x, p.y, e.pressure, e.pointerType === 'pen' ? 'pen' : 'touch');
      return;
    }
    if (activePointer.current !== null) return;
    e.preventDefault();
    activePointer.current = e.pointerId;
    kind.current = e.pointerType === 'pen' ? 'pen' : e.pointerType === 'touch' ? 'touch' : 'mouse';
    try {
      liveRef.current!.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    const p = pagePoint(e);
    const sel = engine.getSelection();
    if (t === 'select' && sel && engine.selectedStrokeIds.length && p.x >= sel.x && p.x <= sel.x + sel.w && p.y >= sel.y && p.y <= sel.y + sel.h) {
      drag.current = { kind: 'move', lastX: p.x, lastY: p.y };
      return;
    }
    if (t === 'select') {
      engine.clearSelection();
      drag.current = { kind: 'marquee' };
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

  const finish = (e: React.PointerEvent) => {
    const engine = engineRef.current;
    if (!engine || activePointer.current !== e.pointerId) return;
    activePointer.current = null;
    drag.current = null;
    engine.pointerUp();
  };

  const size = page.orientation === 'landscape' ? { w: 1754, h: 1240 } : { w: 1240, h: 1754 };

  return (
    <div
      ref={wrapRef}
      style={{
        position: 'relative',
        width: '100%',
        aspectRatio: `${size.w} / ${size.h}`,
        touchAction: tool.tool === 'text' ? 'pan-y' : 'none',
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
          touchAction: tool.tool === 'text' ? 'pan-y' : 'none',
          pointerEvents: tool.tool === 'text' ? 'none' : 'auto',
        }}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={finish}
        onPointerCancel={finish}
        onContextMenu={(e) => e.preventDefault()}
      />
      {tool.tool === 'text' && (
        <div
          style={{ position: 'absolute', inset: 0, touchAction: 'pan-y' }}
          onPointerDown={(e) => {
            const engine = engineRef.current;
            if (!engine) return;
            const p = pagePoint(e);
            engine.pointerDown(p.x, p.y, e.pressure, 'touch');
          }}
        />
      )}
    </div>
  );
});
