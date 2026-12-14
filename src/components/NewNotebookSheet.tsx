import { useState } from 'react';
import { FileUp, Settings2 } from 'lucide-react';
import { Modal } from './Modal';
import { Cover } from './Cover';
import { useLibrary } from '../store/library';
import { useUI } from '../store/ui';
import { importPdfAsNotebook, pickFiles } from '../pdf/import';
import { COVER_COLORS, type CoverStyle, type PaperStyle } from '../types';
import styles from './NewNotebookSheet.module.css';

const PAPER_TEMPLATES: { id: PaperStyle; label: string }[] = [
  { id: 'blank', label: 'Liso' },
  { id: 'ruled', label: 'Rayas' },
  { id: 'narrow', label: 'Estrecho' },
  { id: 'grid', label: 'Cuadrícula' },
  { id: 'dots', label: 'Puntos' },
  { id: 'music', label: 'Música' },
  { id: 'cornell', label: 'Cornell' },
];

const COVER_TYPES: { id: CoverStyle['type']; label: string }[] = [
  { id: 'solid', label: 'Color' },
  { id: 'gradient', label: 'Degradado' },
  { id: 'pattern', label: 'Trama' },
];

export function NewNotebookSheet({ open, onClose, folderId }: { open: boolean; onClose: () => void; folderId: string | null }) {
  const createNotebook = useLibrary((s) => s.createNotebook);
  const navigate = useUI((s) => s.navigate);
  const toast = useUI((s) => s.toast);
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
        : { type: 'pattern', color, pattern: 'lines' };

  const reset = () => {
    setTitle('Cuaderno nuevo');
    setPaper('ruled');
    setCoverType('solid');
    setCustom(false);
  };

  const create = () => {
    const nb = createNotebook({ title: title.trim() || 'Cuaderno nuevo', cover, folderId });
    // Apply the chosen paper to the first page.
    const lib = useLibrary.getState();
    const firstPage = lib.pages[nb.pageIds[0]];
    if (firstPage) lib.updatePage({ ...firstPage, paper });
    onClose();
    reset();
    navigate({ name: 'notebook', notebookId: nb.id, pageId: nb.pageIds[0] });
  };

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
          <Cover cover={cover} title={title || 'Cuaderno nuevo'} />
        </div>
        <div className={styles.previewRight}>
          <input
            className={styles.titleInput}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Título del cuaderno"
          />
          <div className={styles.chips}>{PAPER_TEMPLATES.map((p) => (
            <button key={p.id} className={`${styles.chip} ${paper === p.id ? styles.chipActive : ''}`} onClick={() => setPaper(p.id)}>
              {p.label}
            </button>
          ))}</div>
        </div>
      </div>

      <div className={styles.row}>
        <span className={styles.label}>Portada</span>
        <div className={styles.chips}>
          {COVER_TYPES.map((t) => (
            <button key={t.id} className={`${styles.chip} ${coverType === t.id ? styles.chipActive : ''}`} onClick={() => setCoverType(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.row}>
        <span className={styles.label}>Color</span>
        <div className={styles.swatches}>
          {COVER_COLORS.map((c) => (
            <button
              key={c}
              className={`${styles.swatch} ${color === c ? styles.swatchActive : ''}`}
              style={{ background: c }}
              onClick={() => setColor(c)}
            />
          ))}
          {coverType === 'gradient' &&
            COVER_COLORS.map((c) => (
              <button
                key={`b${c}`}
                className={`${styles.swatch} ${color2 === c ? styles.swatchActive : ''}`}
                style={{ background: c, opacity: 0.7 }}
                onClick={() => setColor2(c)}
              />
            ))}
          <button className={styles.swatchCustom} onClick={() => setCustom(!custom)}>
            <Settings2 size={15} />
          </button>
          {custom && (
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className={styles.colorInput} />
          )}
        </div>
      </div>

      <div className={styles.actions}>
        <button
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
          <FileUp size={16} /> Importar PDF
        </button>
        <button className={styles.primary} onClick={create}>
          Crear cuaderno
        </button>
      </div>
    </Modal>
  );
}
