import { useState } from 'react';
import { FileUp, Settings2, Sparkles } from 'lucide-react';
import { Modal } from './Modal';
import { Cover } from './Cover';
import { useLibrary } from '../store/library';
import { useUI } from '../store/ui';
import { importPdfAsNotebook, pickFiles } from '../pdf/import';
import { COVER_COLORS, type CoverStyle, type PaperStyle } from '../types';
import {
  TEMPLATES,
  getTemplate,
  templateFirstPageTexts,
  type StudentTemplate,
  type StudentTemplateId,
} from '../study/model';
import styles from './NewNotebookSheet.module.css';

const PAPER_TEMPLATES: { id: PaperStyle; label: string }[] = [
  { id: 'blank', label: 'Liso' },
  { id: 'ruled', label: 'Rayas' },
  { id: 'narrow', label: 'Estrecho' },
  { id: 'grid', label: 'Cuadrícula' },
  { id: 'dots', label: 'Puntos' },
  { id: 'graph', label: 'Milimétrico' },
  { id: 'music', label: 'Música' },
  { id: 'cornell', label: 'Cornell' },
];

const COVER_TYPES: { id: CoverStyle['type']; label: string }[] = [
  { id: 'solid', label: 'Color' },
  { id: 'gradient', label: 'Degradado' },
  { id: 'pattern', label: 'Trama' },
];

const COVER_PATTERN: CoverStyle & { type: 'pattern' } = { type: 'pattern', color: '#F2C94C', pattern: 'lines' };

export function NewNotebookSheet({ open, onClose, folderId }: { open: boolean; onClose: () => void; folderId: string | null }) {
  const createNotebook = useLibrary((s) => s.createNotebook);
  const navigate = useUI((s) => s.navigate);
  const toast = useUI((s) => s.toast);
  const [templateId, setTemplateId] = useState<StudentTemplateId>('blank');
  const [title, setTitle] = useState('Cuaderno nuevo');
  const [paper, setPaper] = useState<PaperStyle>('ruled');
  const [coverType, setCoverType] = useState<CoverStyle['type']>('solid');
  const [color, setColor] = useState(COVER_COLORS[0]);
  const [color2, setColor2] = useState(COVER_COLORS[4]);
  const [custom, setCustom] = useState(false);

  const cover: CoverStyle =
    coverType === 'solid'
      ? { type: 'solid', color }
      : coverType === 'gradient'
        ? { type: 'gradient', from: color, to: color2 }
        : { ...COVER_PATTERN, color };

  const reset = () => {
    setTemplateId('blank');
    setTitle('Cuaderno nuevo');
    setPaper('ruled');
    setCoverType('solid');
    setCustom(false);
  };

  const pickTemplate = (tpl: StudentTemplate) => {
    setTemplateId(tpl.id);
    setTitle(tpl.title);
    setPaper(tpl.paper);
    const c = tpl.cover;
    if (c.type === 'solid') {
      setCoverType('solid');
      setColor(c.color);
    } else if (c.type === 'gradient') {
      setCoverType('gradient');
      setColor(c.from);
      setColor2(c.to);
    } else if (c.type === 'pattern') {
      setCoverType('pattern');
      setColor(c.color);
    }
  };

  const create = () => {
    const tpl = getTemplate(templateId);
    const nb = createNotebook({ title: title.trim() || tpl.title, cover, folderId });
    // Apply the chosen paper and the template guide text to the first page.
    const lib = useLibrary.getState();
    const firstPage = lib.pages[nb.pageIds[0]];
    if (firstPage) {
      lib.updatePage({
        ...firstPage,
        paper,
        background: templateId === 'blank' ? firstPage.background : tpl.background,
        orientation: templateId === 'blank' ? firstPage.orientation : tpl.orientation,
        texts: templateFirstPageTexts(templateId),
      });
    }
    onClose();
    reset();
    navigate({ name: 'notebook', notebookId: nb.id, pageId: nb.pageIds[0] });
  };

  const selectedTemplate = getTemplate(templateId);

  return (
    <Modal
      open={open}
      onClose={() => {
        onClose();
        reset();
      }}
      title="Nuevo cuaderno"
      variant="center"
      className={styles.dialog}
    >
      <div className={styles.preview}>
        <div className={styles.previewCover}>
          <Cover cover={cover} title={title || selectedTemplate.title} />
        </div>
        <div className={styles.previewRight}>
          <input
            className={styles.titleInput}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Título del cuaderno"
            aria-label="Título del cuaderno"
          />
          <p className={styles.templateHint}>
            <Sparkles size={14} aria-hidden="true" />
            {templateId === 'blank' ? 'Empieza en blanco o elige una plantilla.' : selectedTemplate.tagline}
          </p>
          <div className={styles.chips} role="group" aria-label="Plantilla">
            {TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                className={`${styles.chip} ${templateId === tpl.id ? styles.chipActive : ''}`}
                aria-pressed={templateId === tpl.id}
                onClick={() => pickTemplate(tpl)}
              >
                {tpl.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className={styles.row}>
        <span className={styles.label}>Papel</span>
        <div className={styles.chips}>
          {PAPER_TEMPLATES.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`${styles.chip} ${paper === p.id ? styles.chipActive : ''}`}
              aria-pressed={paper === p.id}
              onClick={() => setPaper(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.row}>
        <span className={styles.label}>Portada</span>
        <div className={styles.chips}>
          {COVER_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`${styles.chip} ${coverType === t.id ? styles.chipActive : ''}`}
              aria-pressed={coverType === t.id}
              onClick={() => setCoverType(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.row}>
        <span className={styles.label}>{coverType === 'gradient' ? 'Color inicial' : 'Color'}</span>
        <div className={styles.swatches}>
          {COVER_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Color ${c}`}
              aria-pressed={color === c}
              className={`${styles.swatch} ${color === c ? styles.swatchActive : ''}`}
              style={{ background: c }}
              onClick={() => setColor(c)}
            />
          ))}
          <button
            type="button"
            className={styles.swatchCustom}
            onClick={() => setCustom(!custom)}
            aria-label="Color personalizado"
          >
            <Settings2 size={15} aria-hidden="true" />
          </button>
          {custom && (
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className={styles.colorInput} aria-label="Elegir color" />
          )}
        </div>
      </div>

      {coverType === 'gradient' && (
        <div className={styles.row}>
          <span className={styles.label}>Color final</span>
          <div className={styles.swatches}>
            {COVER_COLORS.map((c) => (
              <button
                key={`b${c}`}
                type="button"
                aria-label={`Color final ${c}`}
                aria-pressed={color2 === c}
                className={`${styles.swatch} ${color2 === c ? styles.swatchActive : ''}`}
                style={{ background: c }}
                onClick={() => setColor2(c)}
              />
            ))}
          </div>
        </div>
      )}

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.secondary}
          onClick={async () => {
            try {
              const files = await pickFiles('.pdf');
              if (!files.length) return;
              toast('Importando PDF…');
              await importPdfAsNotebook(files[0], { folderId });
              onClose();
              reset();
            } catch (err) {
              toast(err instanceof Error ? err.message : 'No se pudo importar', 'error');
            }
          }}
        >
          <FileUp size={16} aria-hidden="true" /> Importar PDF
        </button>
        <button type="button" className={styles.primary} onClick={create}>
          Crear cuaderno
        </button>
      </div>
    </Modal>
  );
}
