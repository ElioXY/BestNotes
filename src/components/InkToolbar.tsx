import { Hand, Highlighter, Image as ImageIcon, LassoSelect, PenTool, Scissors, SquareDashed, Sticker, Eraser, X } from 'lucide-react';
import { HIGHLIGHTERS, PALETTE, type Tool } from '../types';
import styles from './InkToolbar.module.css';

interface Props {
  tool: Tool;
  color: string;
  penWidth: number;
  highlighterColor: string;
  highlighterWidth: number;
  enableLasso: boolean;
  enableTape: boolean;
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
  onClose: () => void;
}

const COLORS = [...PALETTE, '#FFD60A', '#64D2FF', '#BF5AF2', '#30D158'];

export function InkToolbar(props: Props) {
  const {
    tool,
    color,
    penWidth,
    highlighterColor,
    highlighterWidth,
    enableLasso,
    enableTape,
    onTool,
    onColor,
    onPenWidth,
    onHighlighterColor,
    onHighlighterWidth,
  } = props;

  const isPen = tool === 'pen';
  const isEraser = tool === 'eraser';
  const isHighlighter = tool === 'highlighter';

  return (
    <div className={styles.toolbar}>
      {props.selectionCount > 0 && (
        <div className={styles.selectionBar}>
          <span>{props.selectionCount} elementos</span>
          <button className={styles.deleteSel} onClick={props.onDeleteSelection}>
            Eliminar
          </button>
        </div>
      )}
      {(isPen || isHighlighter || isEraser) && (
        <div className={styles.strip}>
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
          {(isHighlighter || isPen) && (
            <div className={styles.sliderWrap}>
              <input
                className={styles.slider}
                type="range"
                min={isHighlighter ? 8 : 0.8}
                max={isHighlighter ? 40 : 10}
                step={isHighlighter ? 1 : 0.1}
                value={isHighlighter ? highlighterWidth : penWidth}
                onChange={(e) => (isHighlighter ? onHighlighterWidth(Number(e.target.value)) : onPenWidth(Number(e.target.value)))}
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
        <button className={`${styles.tool} ${tool === 'pen' ? styles.toolActive : ''}`} onClick={() => onTool('pen')} aria-label="Bolígrafo">
          <PenTool size={21} />
        </button>
        <button className={`${styles.tool} ${tool === 'highlighter' ? styles.toolActive : ''}`} onClick={() => onTool('highlighter')} aria-label="Subrayador">
          <Highlighter size={21} />
        </button>
        <button className={`${styles.tool} ${tool === 'eraser' ? styles.toolActive : ''}`} onClick={() => onTool('eraser')} aria-label="Borrador">
          <Eraser size={21} />
        </button>
        {enableLasso ? (
          <button className={`${styles.tool} ${tool === 'lasso' ? styles.toolActive : ''}`} onClick={() => onTool('lasso')} aria-label="Lazo">
            <LassoSelect size={21} />
          </button>
        ) : null}
        <button className={`${styles.tool} ${tool === 'select' ? styles.toolActive : ''}`} onClick={() => onTool('select')} aria-label="Seleccionar">
          <SquareDashed size={21} />
        </button>
        {enableTape ? (
          <button className={`${styles.tool} ${tool === 'tape' ? styles.toolActive : ''}`} onClick={() => onTool('tape')} aria-label="Cinta">
            <Scissors size={20} />
          </button>
        ) : null}
        <button className={`${styles.tool} ${tool === 'text' ? styles.toolActive : ''}`} onClick={() => onTool('text')} aria-label="Texto">
          <Hand size={21} />
        </button>
        <button className={styles.tool} onClick={props.onInsertImage} aria-label="Importar imagen">
          <ImageIcon size={21} />
        </button>
        <button className={styles.tool} onClick={props.onInsertSticker} aria-label="Stickers">
          <Sticker size={21} />
        </button>
        <button className={styles.tool} onClick={props.onCameraScan} aria-label="Escanear documento">
          <span style={{ fontSize: 17 }}>📷</span>
        </button>
        {props.onClose ? (
          <button className={styles.toolClose} onClick={props.onClose} aria-label="Ocultar barra">
            <X size={18} />
          </button>
        ) : null}
      </div>
    </div>
  );
}
