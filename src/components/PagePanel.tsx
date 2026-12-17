import { useEffect, useRef, useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { useLibrary } from '../store/library';
import { renderPageThumbnail } from '../ink/paper';
import { renderPdfPage } from '../pdf/pdfjs';
import styles from './PagePanel.module.css';

interface Props {
  notebookId: string;
  pageIds: string[];
  currentIndex: number;
  open: boolean;
  onClose: () => void;
  onSelect: (index: number) => void;
}

export function PagePanel({ notebookId, pageIds, currentIndex, open, onClose, onSelect }: Props) {
  const notebooks = useLibrary((s) => s.notebooks);
  const pages = useLibrary((s) => s.pages);
  const addPage = useLibrary((s) => s.addPage);
  const dupPage = useLibrary((s) => s.duplicatePage);
  const delPage = useLibrary((s) => s.deletePage);
  const nb = notebooks[notebookId];
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) {
      setSelected(new Set());
      setConfirmDelete(false);
    }
  }, [open]);

  const ids = pageIds ?? nb?.pageIds ?? [];
  const pageList = ids.map((id) => pages[id]).filter(Boolean);
  if (!open || pageList.length === 0) return null;

  const toggle = (i: number) => {
    const next = new Set(selected);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    setSelected(next);
  };

  return (
    <div className={styles.backdrop} onClick={onClose} data-modal-open="true">
      <div className={styles.panel} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <span className={styles.headerTitle}>{nb?.title ?? 'Páginas'}</span>
          <button className={styles.close} onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>
        <div className={styles.list}>
          {pageList.map((page, i) => (
            <PageThumb key={page.id} page={page} index={i} active={i === currentIndex} selected={selected.has(i)} onClick={() => (selected.size ? toggle(i) : (onSelect(i), onClose()))} onLongPress={() => toggle(i)} />
          ))}
        </div>
        <div className={styles.actions}>
          {selected.size > 1 ? (
            <>
              <button className={styles.done} onClick={() => setSelected(new Set())}>
                <Check size={16} /> Listo
              </button>
              <button
                className={styles.delete}
                onClick={() => {
                  if (!confirmDelete) return setConfirmDelete(true);
                  [...selected].sort((a, b) => b - a).forEach((i) => delPage(notebookId, pageList[i].id));
                  setSelected(new Set());
                  setConfirmDelete(false);
                }}
              >
                <Trash2 size={16} /> {confirmDelete ? 'Confirmar' : `Eliminar ${selected.size}`}
              </button>
            </>
          ) : (
            <>
              <button
                className={styles.add}
                onClick={() => {
                  const atIndex = currentIndex + 1;
                  const anchor = pageList[currentIndex]?.id;
                  addPage(notebookId, anchor);
                  onSelect(atIndex);
                  onClose();
                }}
              >
                <Plus size={16} /> Añadir página
              </button>
              {pageList[currentIndex] && (
                <button
                  className={styles.delete}
                  onClick={() => {
                    if (!confirmDelete) return setConfirmDelete(true);
                    delPage(notebookId, pageList[currentIndex].id);
                    setConfirmDelete(false);
                    onSelect(Math.max(0, currentIndex - 1));
                  }}
                >
                  <Trash2 size={16} /> {confirmDelete ? 'Confirmar' : ''}
                </button>
              )}
              {pageList[currentIndex] && (
                <button className={styles.dup} onClick={() => dupPage(notebookId, pageList[currentIndex].id)}>
                  Duplicar
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function PageThumb({
  page,
  index,
  active,
  selected,
  onClick,
  onLongPress,
}: {
  page: any;
  index: number;
  active: boolean;
  selected: boolean;
  onClick: () => void;
  onLongPress: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pressTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (page.kind === 'pdf' && page.pdfId != null) {
      renderPdfPage(page.pdfId, page.pdfPage ?? 0, page.rotation ?? 0, 140)
        .then(({ canvas: src }) => {
          canvas.width = 140;
          canvas.height = Math.round((140 * src.height) / src.width);
          canvas.getContext('2d')!.drawImage(src, 0, 0, canvas.width, canvas.height);
        })
        .catch(() => {
          canvas.width = 140;
          canvas.height = 198;
        });
    } else {
      renderPageThumbnail(canvas, page.paper, page.background, page.strokes, 140);
    }
  }, [page, page.strokes, page.pdfPage, page.rotation]);

  return (
    <button
      className={`${styles.thumb} ${active ? styles.active : ''} ${selected ? styles.selected : ''}`}
      aria-label={`Página ${index + 1}`}
      aria-current={active ? 'page' : undefined}
      onPointerDown={() => {
        pressTimer.current = window.setTimeout(onLongPress, 450);
      }}
      onPointerUp={() => window.clearTimeout(pressTimer.current)}
      onPointerLeave={() => window.clearTimeout(pressTimer.current)}
      onClick={() => {
        window.clearTimeout(pressTimer.current);
        onClick();
      }}
    >
      <canvas ref={ref} />
      <span className={styles.num}>{index + 1}</span>
      {selected && (
        <span className={styles.check}>
          <Check size={12} />
        </span>
      )}
    </button>
  );
}
