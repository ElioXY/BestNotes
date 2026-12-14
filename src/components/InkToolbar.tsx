import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { GripVertical, Mic, Redo2, SlidersHorizontal, Sparkles, Undo2 } from 'lucide-react';
import { HIGHLIGHTERS, PALETTE, type Tool, type ToolbarToolId } from '../types';
import { TOOL_META } from './toolbarTools';
import styles from './InkToolbar.module.css';

interface Props {
  tool: Tool;
  color: string;
  penWidth: number;
  highlighterColor: string;
  highlighterWidth: number;
  enableLasso: boolean;
  enableTape: boolean;
  tools: ToolbarToolId[];
  x: number | null;
  y: number | null;
  onTool: (tool: Tool) => void;
  onColor: (color: string) => void;
  onPenWidth: (w: number) => void;
  onHighlighterColor: (c: string) => void;
  onHighlighterWidth: (w: number) => void;
  onInsertImage: () => void;
  onInsertSticker: () => void;
  onCameraScan: () => void;
  selectionCount: number;
  onDeleteSelection: () => void;
  onMove: (x: number, y: number) => void;
  onCustomize: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  recording: boolean;
  onRecord: () => void;
  onAskAI: () => void;
  pdfOpacity: number | null;
  onPdfOpacity: (value: number) => void;
}

const COLORS = [...PALETTE, '#FFD60A', '#64D2FF', '#BF5AF2', '#30D158'];

type Point = { x: number; y: number };

export function InkToolbar(props: Props) {
  const {
    tool,
    color,
    penWidth,
    highlighterColor,
    highlighterWidth,
    enableLasso,
    enableTape,
    tools,
    onTool,
    onColor,
    onPenWidth,
    onHighlighterColor,
    onHighlighterWidth,
  } = props;

  const isPen = tool === 'pen';
  const isEraser = tool === 'eraser';
  const isHighlighter = tool === 'highlighter';

  const barRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<Point | null>(
    props.x != null && props.y != null ? { x: props.x, y: props.y } : null,
  );
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    setPos(props.x != null && props.y != null ? { x: props.x, y: props.y } : null);
  }, [props.x, props.y]);

  const clampPoint = (point: Point): Point => {
    const el = barRef.current;
    if (!el) return point;
    const rect = el.getBoundingClientRect();
    const pad = 8;
    return {
      x: Math.min(Math.max(pad, point.x), Math.max(pad, window.innerWidth - rect.width - pad)),
      y: Math.min(Math.max(pad, point.y), Math.max(pad, window.innerHeight - rect.height - pad)),
    };
  };

  useEffect(() => {
    const onResize = () => setPos((p) => (p ? clampPoint(p) : p));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  });

  const startDrag = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const el = barRef.current;
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = el.getBoundingClientRect();
    const origin = { x: rect.left, y: rect.top };
    let last: Point = clampPoint(origin);
    setPos(last);
    setDragging(true);
    const startX = e.clientX;
    const startY = e.clientY;

    const move = (ev: PointerEvent) => {
      last = clampPoint({ x: origin.x + ev.clientX - startX, y: origin.y + ev.clientY - startY });
      setPos(last);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setDragging(false);
      props.onMove(last.x, last.y);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const visibleTools = tools.filter((id) => (id === 'lasso' ? enableLasso : id === 'tape' ? enableTape : true));

  const renderTool = (id: ToolbarToolId) => {
    const meta = TOOL_META[id];
    if (id === 'image') {
      return (
        <button key={id} className={styles.tool} onClick={props.onInsertImage} aria-label={meta.label}>
          {meta.icon}
        </button>
      );
    }
    if (id === 'sticker') {
      return (
        <button key={id} className={styles.tool} onClick={props.onInsertSticker} aria-label={meta.label}>
          {meta.icon}
        </button>
      );
    }
    if (id === 'camera') {
      return (
        <button key={id} className={styles.tool} onClick={props.onCameraScan} aria-label={meta.label}>
          {meta.icon}
        </button>
      );
    }
    return (
      <button
        key={id}
        className={`${styles.tool} ${tool === id ? styles.toolActive : ''}`}
        onClick={() => onTool(id as Tool)}
        aria-label={meta.label}
        aria-pressed={tool === id}
      >
        {meta.icon}
      </button>
    );
  };

  return (
    <div
      ref={barRef}
      className={`${styles.toolbar} ${pos ? styles.floating : styles.docked} ${dragging ? styles.dragging : ''}`}
      style={pos ? { left: pos.x, top: pos.y } : undefined}
    >
      <div className={styles.panel}>
      {props.selectionCount > 0 && (
        <div className={styles.selectionBar}>
          <span>{props.selectionCount} elementos</span>
          <button className={styles.deleteSel} onClick={props.onDeleteSelection}>
            Eliminar
          </button>
        </div>
      )}

      {(isPen || isHighlighter || isEraser) && (
        <div className={styles.strip} key={isHighlighter ? 'highlighter' : 'pen'}>
          {(isHighlighter ? HIGHLIGHTERS : COLORS).map((c) => (
            <button
              key={c}
              className={`${styles.dot} ${!isHighlighter && color === c && !isEraser ? styles.dotActive : ''} ${
                isHighlighter && highlighterColor === c ? styles.dotActive : ''
              }`}
              style={{ background: c, border: c === '#FFFFFF' ? '0.5px solid rgba(0,0,0,0.2)' : undefined }}
              onClick={() => (isHighlighter ? onHighlighterColor(c) : onColor(c))}
              aria-label={`Color ${c}`}
            />
          ))}
          {props.pdfOpacity != null && (
            <label className={styles.pdfOpacity} title="Opacidad del PDF">
              <span>PDF</span>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.1}
                value={props.pdfOpacity}
                onChange={(e) => props.onPdfOpacity(Number(e.target.value))}
                aria-label="Opacidad del PDF"
              />
            </label>
          )}
          {(isHighlighter || isPen) && (
            <div className={styles.sliderWrap}>
              <input
                className={styles.slider}
                type="range"
                min={isHighlighter ? 8 : 0.8}
                max={isHighlighter ? 40 : 10}
                step={isHighlighter ? 1 : 0.1}
                value={isHighlighter ? highlighterWidth : penWidth}
                onChange={(e) =>
                  isHighlighter ? onHighlighterWidth(Number(e.target.value)) : onPenWidth(Number(e.target.value))
                }
                aria-label="Grosor"
              />
              <span className={styles.sizePreview}>
                <span
                  style={{
                    width: isHighlighter ? highlighterWidth / 2 : Math.max(3, penWidth * 2),
                    height: isHighlighter ? 10 : Math.max(3, penWidth * 2),
                    background: isHighlighter ? highlighterColor : color,
                    borderRadius: 999,
                  }}
                />
              </span>
            </div>
          )}
        </div>
      )}

      <div className={styles.tools}>
        <button
          className={`${styles.grip} no-press`}
          onPointerDown={startDrag}
          aria-label="Mover barra de herramientas"
          title="Arrastra para mover"
        >
          <GripVertical size={16} />
        </button>
        <div className={styles.history}>
          <button
            className={styles.action}
            onClick={props.onUndo}
            disabled={!props.canUndo}
            aria-label="Deshacer"
            title="Deshacer"
          >
            <Undo2 size={17} />
          </button>
          <button
            className={styles.action}
            onClick={props.onRedo}
            disabled={!props.canRedo}
            aria-label="Rehacer"
            title="Rehacer"
          >
            <Redo2 size={17} />
          </button>
        </div>
        <div className={styles.toolScroll}>
          {visibleTools.map(renderTool)}
        </div>
        <button
          className={`${styles.action} ${props.recording ? styles.actionRecording : ''}`}
          onClick={props.onRecord}
          aria-label={props.recording ? 'Detener nota de voz' : 'Nota de voz'}
          title="Nota de voz"
        >
          <Mic size={17} />
        </button>
        <button className={styles.action} onClick={props.onAskAI} aria-label="Preguntar a la IA" title="Preguntar a la IA">
          <Sparkles size={17} />
        </button>
        <button className={styles.customize} onClick={props.onCustomize} aria-label="Personalizar barra" title="Personalizar barra">
          <SlidersHorizontal size={17} />
        </button>
      </div>
      </div>
    </div>
  );
}
