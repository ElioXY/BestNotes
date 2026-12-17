import { useEffect, useState } from 'react';
import { Check, Pipette, Plus, X } from 'lucide-react';
import { Modal } from './Modal';
import { useUI } from '../store/ui';
import {
  HIGHLIGHTER_PALETTES,
  PEN_PALETTES,
  checkInk,
  colorName,
  normalizeHex,
} from './colorPalette';
import styles from './ColorPaletteSheet.module.css';

export function ColorPaletteSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const settings = useUI((s) => s.settings);
  const setSettings = useUI((s) => s.setSettings);
  const toast = useUI((s) => s.toast);

  const isHighlighter = settings.tool === 'highlighter';
  const kind = isHighlighter ? 'highlighter' : 'pen';
  const toolLabel = isHighlighter ? 'marcador' : 'bolígrafo';
  const rawActive = isHighlighter ? settings.highlighterColor : settings.penColor;
  const activeColor = normalizeHex(rawActive) ?? rawActive.toUpperCase();
  const width = isHighlighter ? settings.highlighterWidth : settings.penWidth;
  const palettes = isHighlighter ? HIGHLIGHTER_PALETTES : PEN_PALETTES;
  const savedColors = Array.from(
    new Set(
      (settings.customColors?.[kind] ?? [])
        .map((c) => normalizeHex(c))
        .filter((c): c is string => c !== null),
    ),
  );
  const presetColors = Array.from(
    new Set(palettes.flatMap((group) => group.colors.map((c) => normalizeHex(c))).filter((c): c is string => c !== null)),
  );
  const inPresets = presetColors.includes(activeColor);
  const alreadySaved = savedColors.includes(activeColor);
  const canSave = !inPresets && !alreadySaved;

  const [hexDraft, setHexDraft] = useState(activeColor);

  useEffect(() => {
    if (!open) return;
    const current = kind === 'highlighter' ? settings.highlighterColor : settings.penColor;
    setHexDraft(normalizeHex(current) ?? current.toUpperCase());
    // Only reset the draft when the sheet opens or the tool changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, kind]);

  const applyColor = (raw: string): string | null => {
    const hex = normalizeHex(raw);
    if (!hex) return null;
    if (isHighlighter) setSettings({ highlighterColor: hex });
    else setSettings({ penColor: hex });
    return hex;
  };

  const choose = (raw: string) => {
    const hex = applyColor(raw);
    if (hex) setHexDraft(hex);
  };

  const onHexChange = (value: string) => {
    const next = value.toUpperCase().slice(0, 7);
    setHexDraft(next);
    applyColor(next);
  };

  const commitHex = () => {
    const hex = normalizeHex(hexDraft);
    if (hex) choose(hex);
    else setHexDraft(activeColor);
  };

  const saveColor = () => {
    if (!canSave) return;
    setSettings({
      customColors: { ...settings.customColors, [kind]: [...savedColors, activeColor] },
    });
    toast('Color guardado en tu paleta', 'success');
  };

  const removeColor = (hex: string) => {
    setSettings({
      customColors: { ...settings.customColors, [kind]: savedColors.filter((c) => c !== hex) },
    });
  };

  const previewThickness = isHighlighter
    ? Math.max(10, Math.min(20, width * 0.85))
    : Math.max(2, Math.min(10, width * 1.8));

  const swatch = (hex: string, label: string, keyPrefix = '') => {
    const active = hex === activeColor;
    return (
      <button
        key={`${keyPrefix}${hex}`}
        type="button"
        className={`${styles.swatchBtn} ${active ? styles.swatchActive : ''}`}
        onClick={() => choose(hex)}
        aria-label={label}
        aria-pressed={active}
        title={label.replace(/^Color (guardado )?/, '')}
      >
        <span className={styles.dot} style={{ background: hex }} />
        {active && (
          <Check size={15} strokeWidth={3} className={styles.check} style={{ color: checkInk(hex) }} aria-hidden="true" />
        )}
      </button>
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      titleNode={
        <div className={styles.head}>
          <div className={styles.headText}>
            <span className={styles.title}>Paleta de colores</span>
            <span className={styles.subtitle}>Elige el color del {toolLabel}</span>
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
          {isHighlighter ? (
            <p className={styles.previewText} style={{ color: '#241C14' }}>
              <span className={styles.highlightMark} style={{ background: activeColor }}>
                Apuntes importantes
              </span>
            </p>
          ) : (
            <p className={styles.previewText} style={{ color: activeColor }}>
              Mis apuntes
            </p>
          )}
          <svg className={styles.previewStroke} viewBox="0 0 300 26" preserveAspectRatio="none" aria-hidden="true">
            <path
              d="M4 14 C 22 4, 38 24, 58 13 S 96 5, 116 15 S 154 23, 174 12 S 214 5, 234 15 S 276 22, 296 10"
              fill="none"
              stroke={activeColor}
              strokeWidth={previewThickness}
              strokeLinecap="round"
              opacity={isHighlighter ? 0.62 : 1}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
      </div>

      <div className={styles.sectionLabel}>Color a tu gusto</div>
      <div className={styles.pickerRow}>
        <label className={styles.pickerTile} title="Abrir selector de color">
          <span className={styles.pickerInner}>
            <Pipette size={16} aria-hidden="true" />
            Elegir
          </span>
          <input
            type="color"
            className={styles.pickerInput}
            value={activeColor}
            onChange={(e) => choose(e.target.value)}
            aria-label="Selector de color"
          />
        </label>
        <div className={styles.hexWrap}>
          <input
            className={styles.hexInput}
            value={hexDraft}
            onChange={(e) => onHexChange(e.target.value)}
            onBlur={commitHex}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitHex();
                e.currentTarget.blur();
              }
            }}
            placeholder="#RRGGBB"
            maxLength={7}
            spellCheck={false}
            autoComplete="off"
            aria-label="Código hexadecimal"
          />
        </div>
        <button
          type="button"
          className={styles.saveBtn}
          onClick={saveColor}
          disabled={!canSave}
          aria-label={alreadySaved ? 'Color guardado en tu paleta' : 'Guardar color en mi paleta'}
          title={
            canSave
              ? 'Añadir a mi paleta'
              : alreadySaved
                ? 'Ya está en tu paleta'
                : 'Este color ya está en la paleta'
          }
        >
          {alreadySaved ? <Check size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
          <span>{alreadySaved ? 'Guardado' : 'Guardar'}</span>
        </button>
      </div>

      <div className={styles.sectionLabel}>Mis colores</div>
      {savedColors.length === 0 ? (
        <p className={styles.emptyHint}>Elige un color y pulsa Guardar para tenerlo siempre a mano.</p>
      ) : (
        <div className={styles.customGrid}>
          {savedColors.map((hex) => (
            <div key={hex} className={styles.customItem}>
              {swatch(hex, `Color guardado ${hex}`)}
              <button
                type="button"
                className={styles.removeBtn}
                onClick={() => removeColor(hex)}
                aria-label={`Quitar color ${hex}`}
                title="Quitar de mi paleta"
              >
                <X size={12} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}

      {palettes.map((group) => (
        <section key={group.name}>
          <div className={styles.sectionLabel}>{group.name}</div>
          <div className={styles.grid}>
            {group.colors.map((c) => {
              const hex = normalizeHex(c) ?? c;
              return swatch(hex, `Color ${colorName(hex)}`);
            })}
          </div>
        </section>
      ))}
    </Modal>
  );
}
