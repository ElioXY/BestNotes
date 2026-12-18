import type { CSSProperties, ReactNode } from 'react';
import { Brush, Feather, Mic, Palette, PenLine, Redo2, SlidersHorizontal, Sparkles, Undo2 } from 'lucide-react';
import type { PenStyle, Tool, ToolbarToolId } from '../types';
import { TOOL_META } from './toolbarTools';
import { HIGHLIGHTER_COLORS, INK_COLOR, PEN_COLORS, colorName, normalizeHex } from './colorPalette';
import styles from './InkToolbar.module.css';

interface Props {
  tool: Tool;
  rulerOn: boolean;
  onToggleRuler: () => void;
  color: string;
  penWidth: number;
  penStyle: PenStyle;
  onOpenPenSettings: () => void;
  highlighterColor: string;
  highlighterWidth: number;
  enableLasso: boolean;
  enableTape: boolean;
  tools: ToolbarToolId[];
  customPenColors: string[];
  customHighlighterColors: string[];
  /** Embedded in one side of the split view: docked at the top of its pane. */
  embedded?: boolean;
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
  onCustomize: () => void;
  onOpenPalette: () => void;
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

const clampPct = (value: number) => `${Math.max(0, Math.min(100, value))}%`;

const PEN_STYLE_META: Record<PenStyle, { label: string; icon: ReactNode }> = {
  fountain: { label: 'Pluma', icon: <Feather size={15} aria-hidden="true" /> },
  ballpoint: { label: 'Bolígrafo', icon: <PenLine size={15} aria-hidden="true" /> },
  brush: { label: 'Pincel', icon: <Brush size={15} aria-hidden="true" /> },
};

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
  const isHighlighter = tool === 'highlighter';

  const visibleTools = tools.filter((id) => (id === 'lasso' ? enableLasso : id === 'tape' ? enableTape : true));

  const renderTool = (id: ToolbarToolId) => {
    const meta = TOOL_META[id];
    if (id === 'image') {
      return (
        <button key={id} className={styles.tool} onClick={props.onInsertImage} aria-label={meta.label} title={meta.label}>
          {meta.icon}
        </button>
      );
    }
    if (id === 'sticker') {
      return (
        <button key={id} className={styles.tool} onClick={props.onInsertSticker} aria-label={meta.label} title={meta.label}>
          {meta.icon}
        </button>
      );
    }
    if (id === 'camera') {
      return (
        <button key={id} className={styles.tool} onClick={props.onCameraScan} aria-label={meta.label} title={meta.label}>
          {meta.icon}
        </button>
      );
    }
    if (id === 'ruler') {
      return (
        <button
          key={id}
          type="button"
          className={`${styles.tool} ${props.rulerOn ? styles.toolActive : ''}`}
          onClick={props.onToggleRuler}
          aria-label={props.rulerOn ? 'Ocultar regla' : 'Mostrar regla'}
          aria-pressed={props.rulerOn}
          title={props.rulerOn ? 'Ocultar regla' : 'Mostrar regla'}
        >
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
        title={meta.label}
      >
        {meta.icon}
      </button>
    );
  };

  const widthMin = isHighlighter ? 8 : 0.8;
  const widthMax = isHighlighter ? 40 : 10;
  const widthValue = isHighlighter ? highlighterWidth : penWidth;
  const widthPct = clampPct(((widthValue - widthMin) / (widthMax - widthMin)) * 100);
  const previewSize = isHighlighter
    ? Math.max(5, Math.min(20, highlighterWidth / 2))
    : Math.max(4, Math.min(20, penWidth * 2.2));
  const basePalette = isHighlighter ? HIGHLIGHTER_COLORS : PEN_COLORS;
  const customColors = (isHighlighter ? props.customHighlighterColors : props.customPenColors)
    .map((c) => normalizeHex(c))
    .filter((c): c is string => c !== null);
  const baseKeys = new Set(basePalette.map((c) => c.toLowerCase()));
  const palette = [
    ...customColors.filter(
      (c, i) =>
        !baseKeys.has(c.toLowerCase()) && customColors.findIndex((x) => x.toLowerCase() === c.toLowerCase()) === i,
    ),
    ...basePalette,
  ];
  const activeColor = isHighlighter ? highlighterColor : color;
  const hasOptions = isPen || isHighlighter;

  return (
    <div className={`${styles.toolbar} ${props.embedded ? styles.inPane : ''}`}>
      <div className={styles.panel}>
        {props.selectionCount > 0 && (
          <div className={styles.selectionBar}>
            <span>{props.selectionCount} elementos</span>
            <button className={styles.deleteSel} onClick={props.onDeleteSelection}>
              Eliminar
            </button>
          </div>
        )}

        <div className={styles.tools}>
          <div className={styles.history}>
            <button
              className={styles.action}
              onClick={props.onUndo}
              disabled={!props.canUndo}
              aria-label="Deshacer"
              title="Deshacer"
            >
              <Undo2 />
            </button>
            <button
              className={styles.action}
              onClick={props.onRedo}
              disabled={!props.canRedo}
              aria-label="Rehacer"
              title="Rehacer"
            >
              <Redo2 />
            </button>
          </div>
          <span className={styles.divider} aria-hidden="true" />
          <div className={styles.toolScroll}>{visibleTools.map(renderTool)}</div>
          <span className={styles.divider} aria-hidden="true" />
          <div className={styles.extras}>
            <button
              className={`${styles.action} ${props.recording ? styles.actionRecording : ''}`}
              onClick={props.onRecord}
              aria-label={props.recording ? 'Detener grabación de clase' : 'Grabar clase'}
              title={props.recording ? 'Detener grabación de clase' : 'Grabar clase'}
            >
              <Mic />
            </button>
            <button
              className={styles.action}
              onClick={props.onAskAI}
              aria-label="Preguntar a la IA"
              title="Preguntar a la IA"
            >
              <Sparkles />
            </button>
            <button
              className={styles.customize}
              onClick={props.onCustomize}
              aria-label="Personalizar barra"
              title="Personalizar barra"
            >
              <SlidersHorizontal />
            </button>
          </div>
        </div>

        {hasOptions && (
          <div className={styles.context} key={isHighlighter ? 'highlighter' : 'pen'}>
            <div
              className={styles.palette}
              role="group"
              aria-label={isHighlighter ? 'Colores del subrayador' : 'Colores del bolígrafo'}
            >
              {palette.map((c) => {
                const active =
                  activeColor.toLowerCase() === c.toLowerCase() ||
                  (!isHighlighter && c === INK_COLOR && color.toLowerCase() === '#1c1c1e');
                return (
                  <button
                    key={c}
                    type="button"
                    className={`${styles.colorBtn} ${active ? styles.colorBtnActive : ''}`}
                    onClick={() => (isHighlighter ? onHighlighterColor(c) : onColor(c))}
                    aria-label={`Color ${colorName(c)}`}
                    aria-pressed={active}
                    title={colorName(c)}
                  >
                    <span className={styles.swatch} style={{ background: c }} />
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className={styles.paletteTrigger}
              onClick={props.onOpenPalette}
              aria-label="Abrir paleta de colores"
              title="Paleta de colores"
            >
              <span>
                <Palette aria-hidden="true" />
              </span>
            </button>

            <div className={styles.widthControl}>
              <span className={styles.widthLabel} aria-hidden="true">
                Grosor
              </span>
              <span className={styles.sizePreview} aria-hidden="true">
                <span
                  style={{
                    width: previewSize,
                    height: previewSize,
                    background: isHighlighter ? highlighterColor : color,
                  }}
                />
              </span>
              <input
                className={styles.slider}
                type="range"
                min={widthMin}
                max={widthMax}
                step={isHighlighter ? 1 : 0.1}
                value={widthValue}
                onChange={(e) =>
                  isHighlighter ? onHighlighterWidth(Number(e.target.value)) : onPenWidth(Number(e.target.value))
                }
                aria-label="Grosor"
                style={{ '--pct': widthPct } as CSSProperties}
              />
            </div>

            {isPen && (
              <button
                type="button"
                className={styles.penOptionsBtn}
                onClick={props.onOpenPenSettings}
                aria-label={`Ajustes del bolígrafo: ${PEN_STYLE_META[props.penStyle].label}`}
                title="Ajustes del bolígrafo"
              >
                {PEN_STYLE_META[props.penStyle].icon}
                <span className={styles.penOptionsLabel}>{PEN_STYLE_META[props.penStyle].label}</span>
              </button>
            )}

            {props.pdfOpacity != null && (
              <label className={styles.pdfOpacity} title="Opacidad del PDF">
                <span>PDF</span>
                <input
                  className={styles.pdfSlider}
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.1}
                  value={props.pdfOpacity}
                  onChange={(e) => props.onPdfOpacity(Number(e.target.value))}
                  aria-label="Opacidad del PDF"
                  style={{ '--pct': clampPct(((props.pdfOpacity - 0.1) / 0.9) * 100) } as CSSProperties}
                />
              </label>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
