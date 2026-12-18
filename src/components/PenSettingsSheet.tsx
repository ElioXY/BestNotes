import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Brush, Feather, PenLine, X } from 'lucide-react';
import { Modal } from './Modal';
import { useUI } from '../store/ui';
import { drawStroke } from '../ink/geometry';
import type { InkStroke, PenStyle, StrokeLineStyle } from '../types';
import styles from './PenSettingsSheet.module.css';

interface Props {
  open: boolean;
  onClose: () => void;
  onOpenPalette: () => void;
}

const PEN_STYLES: { id: PenStyle; label: string; hint: string; icon: ReactNode }[] = [
  { id: 'fountain', label: 'Pluma', hint: 'Sensible a la presión', icon: <Feather size={19} aria-hidden="true" /> },
  { id: 'ballpoint', label: 'Bolígrafo', hint: 'Trazo uniforme', icon: <PenLine size={19} aria-hidden="true" /> },
  { id: 'brush', label: 'Pincel', hint: 'Trazo expresivo', icon: <Brush size={19} aria-hidden="true" /> },
];

const WIDTH_PRESETS = [1.2, 2.4, 4, 6, 8.5];

const LINE_STYLES: { id: StrokeLineStyle; label: string }[] = [
  { id: 'solid', label: 'Sólido' },
  { id: 'dashed', label: 'Guiones' },
  { id: 'dotted', label: 'Puntos' },
];

const fmt = (value: number) => value.toFixed(1).replace('.', ',');

export function PenSettingsSheet({ open, onClose, onOpenPalette }: Props) {
  const settings = useUI((s) => s.settings);
  const setSettings = useUI((s) => s.setSettings);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const widthPct = `${((settings.penWidth - 0.8) / (10 - 0.8)) * 100}%`;

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = 640;
    canvas.height = 140;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 320, 70);
    const points: { x: number; y: number; p: number }[] = [];
    const pressures: number[] = [];
    for (let i = 0; i <= 72; i++) {
      const t = i / 72;
      const x = 18 + t * 284;
      const y = 36 + Math.sin(t * Math.PI * 2.2 - 0.4) * 10;
      const p = 0.18 + 0.82 * (0.5 + 0.5 * Math.sin(t * Math.PI * 3.4 - 0.9));
      points.push({ x, y, p });
      pressures.push(p);
    }
    const stroke: InkStroke = {
      id: 'preview',
      tool: 'pen',
      color: settings.penColor,
      width: Math.max(1.4, settings.penWidth * 1.35),
      opacity: 1,
      points,
      pressures,
      penStyle: settings.penStyle,
      pressureSensitivity: settings.penPressure,
      lineStyle: settings.penLineStyle,
    };
    drawStroke(ctx, stroke, 1);
  }, [open, settings.penColor, settings.penWidth, settings.penStyle, settings.penPressure, settings.penLineStyle]);

  const ballpoint = settings.penStyle === 'ballpoint';

  return (
    <Modal
      open={open}
      onClose={onClose}
      fullHeight
      titleNode={
        <div className={styles.head}>
          <div className={styles.headText}>
            <span className={styles.title}>Bolígrafo</span>
            <span className={styles.subtitle}>Punta, grosor, presión y trazo</span>
          </div>
          <button className={styles.close} onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>
      }
      footer={
        <button className={styles.doneBtn} onClick={onClose}>
          Listo
        </button>
      }
    >
      <div className={styles.preview}>
        <div className={styles.previewPaper}>
          <span className={styles.previewSample} style={{ color: settings.penColor }}>
            Mis apuntes
          </span>
          <canvas ref={canvasRef} className={styles.previewCanvas} aria-label="Vista previa del trazo" />
        </div>
      </div>

      <div className={styles.sectionLabel}>Punta</div>
      <div className={styles.styleGrid} role="group" aria-label="Tipo de punta">
        {PEN_STYLES.map((option) => {
          const active = settings.penStyle === option.id;
          return (
            <button
              key={option.id}
              type="button"
              className={`${styles.styleCard} ${active ? styles.styleCardActive : ''}`}
              onClick={() => setSettings({ penStyle: option.id })}
              aria-pressed={active}
            >
              <span className={styles.styleIcon}>{option.icon}</span>
              <span className={styles.styleName}>{option.label}</span>
              <span className={styles.styleHint}>{option.hint}</span>
            </button>
          );
        })}
      </div>

      <div className={styles.sectionLabel}>Grosor</div>
      <div className={styles.widthRow}>
        <div className={styles.widthPresets} role="group" aria-label="Grosores rápidos">
          {WIDTH_PRESETS.map((w) => {
            const active = Math.abs(settings.penWidth - w) < 0.05;
            const dot = Math.max(4, Math.min(22, w * 2.3));
            return (
              <button
                key={w}
                type="button"
                className={`${styles.widthPreset} ${active ? styles.widthPresetActive : ''}`}
                onClick={() => setSettings({ penWidth: w })}
                aria-label={`Grosor ${fmt(w)}`}
                aria-pressed={active}
                title={`Grosor ${fmt(w)}`}
              >
                <span
                  className={styles.widthDot}
                  style={{ width: dot, height: dot, background: settings.penColor }}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
        <span className={styles.widthValue}>{fmt(settings.penWidth)}</span>
      </div>
      <div className={styles.sliderRow}>
        <input
          className={styles.slider}
          type="range"
          min={0.8}
          max={10}
          step={0.1}
          value={settings.penWidth}
          onChange={(e) => setSettings({ penWidth: Number(e.target.value) })}
          aria-label="Grosor del bolígrafo"
          style={{ '--pct': widthPct } as CSSProperties}
        />
      </div>

      <div className={styles.sectionLabel}>Color</div>
      <div className={styles.colorRow}>
        <span className={styles.colorSwatch} style={{ background: settings.penColor }} aria-hidden="true" />
        <div className={styles.colorText}>
          <span className={styles.colorLabel}>Color de tinta</span>
          <span className={styles.colorHex}>{settings.penColor.toUpperCase()}</span>
        </div>
        <button
          type="button"
          className={styles.colorBtn}
          onClick={() => {
            onClose();
            onOpenPalette();
          }}
        >
          Cambiar
        </button>
      </div>

      <div className={styles.sectionLabel}>Comportamiento</div>
      <div className={`${styles.controlRow} ${ballpoint ? styles.controlDisabled : ''}`}>
        <div className={styles.controlHead}>
          <span>Presión</span>
          <strong>{ballpoint ? '—' : `${Math.round(settings.penPressure * 100)} %`}</strong>
        </div>
        <input
          className={styles.slider}
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={settings.penPressure}
          disabled={ballpoint}
          onChange={(e) => setSettings({ penPressure: Number(e.target.value) })}
          aria-label="Sensibilidad a la presión"
          style={{ '--pct': `${settings.penPressure * 100}%` } as CSSProperties}
        />
        <p className={styles.hint}>
          {ballpoint
            ? 'El bolígrafo dibuja con grosor uniforme.'
            : 'Con más presión el trazo engorda. Baja el valor para una línea más regular.'}
        </p>
      </div>

      <div className={styles.controlRow}>
        <div className={styles.controlHead}>
          <span>Estabilización</span>
          <strong>{Math.round(settings.penStabilization * 100)} %</strong>
        </div>
        <input
          className={styles.slider}
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={settings.penStabilization}
          onChange={(e) => setSettings({ penStabilization: Number(e.target.value) })}
          aria-label="Estabilización del trazo"
          style={{ '--pct': `${settings.penStabilization * 100}%` } as CSSProperties}
        />
        <p className={styles.hint}>Suaviza las vibraciones de la mano al escribir.</p>
      </div>

      <div className={styles.sectionLabel}>Trazo</div>
      <div className={styles.lineStyles} role="group" aria-label="Estilo de trazo">
        {LINE_STYLES.map((option) => {
          const active = settings.penLineStyle === option.id;
          return (
            <button
              key={option.id}
              type="button"
              className={`${styles.lineBtn} ${active ? styles.lineBtnActive : ''}`}
              onClick={() => setSettings({ penLineStyle: option.id })}
              aria-pressed={active}
            >
              <svg viewBox="0 0 54 8" className={styles.lineSample} aria-hidden="true">
                <line
                  x1={2}
                  y1={4}
                  x2={52}
                  y2={4}
                  stroke="currentColor"
                  strokeWidth={2.4}
                  strokeLinecap={option.id === 'dotted' ? 'round' : 'butt'}
                  strokeDasharray={option.id === 'dashed' ? '9 6' : option.id === 'dotted' ? '0.01 7' : undefined}
                />
              </svg>
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}
