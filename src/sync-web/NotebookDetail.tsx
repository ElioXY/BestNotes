import { useEffect, useId, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  FileText,
  Folder,
  Image as ImageIcon,
  Layers,
  NotebookPen,
  PenLine,
  Pencil,
  Plus,
  Sparkles,
  Star,
  Trash2,
  Type,
} from 'lucide-react';
import type { Notebook, Page } from '../types';
import { NotebookDialog } from './dialogs';
import type { SyncController } from './controller';
import { formatRelative } from './library';
import { NotebookCover } from './NotebookCover';
import { PagePreview } from './PagePreview';
import { navigate } from './routing';
import { ConfirmDialog, EmptyState, useNow } from './ui';

interface NotebookDetailProps {
  controller: SyncController;
  notebookId: string;
  pageIdParam?: string;
}

const PAPER_LABEL: Record<string, string> = {
  blank: 'folio liso',
  ruled: 'rayas',
  narrow: 'rayas finas',
  grid: 'cuadrícula',
  dots: 'puntos',
  music: 'música',
  cornell: 'Cornell',
  graph: 'malla',
};

function notebookUpdatedAt(notebook: Notebook): number {
  return Number(notebook.updatedAt ?? notebook.lastOpenedAt ?? notebook.createdAt ?? 0);
}

export default function NotebookDetail({ controller, notebookId, pageIdParam }: NotebookDetailProps) {
  const notebook = controller.library.notebooks[notebookId];
  if (!notebook) {
    return (
      <div className="view">
        <EmptyState
          icon={NotebookPen}
          title="Este cuaderno ya no está en tu biblioteca."
          text="Puede que lo hayas eliminado en otro dispositivo o que aún no se haya sincronizado."
        >
          <a className="btn btn-primary" href="#/cuadernos">
            <ArrowLeft size={16} aria-hidden="true" /> Volver a cuadernos
          </a>
        </EmptyState>
      </div>
    );
  }
  return <NotebookDetailInner controller={controller} notebook={notebook} pageIdParam={pageIdParam} />;
}

function NotebookDetailInner({
  controller,
  notebook,
  pageIdParam,
}: {
  controller: SyncController;
  notebook: Notebook;
  pageIdParam?: string;
}) {
  const { library } = controller;
  const now = useNow();
  const textareaId = useId();

  const orderedPages = useMemo(
    () =>
      (Array.isArray(notebook.pageIds) ? notebook.pageIds : [])
        .map((id) => library.pages[id])
        .filter((page): page is Page => Boolean(page)),
    [notebook.pageIds, library.pages],
  );

  const [selectedId, setSelectedId] = useState<string>(() => {
    if (pageIdParam && orderedPages.some((page) => page.id === pageIdParam)) return pageIdParam;
    return orderedPages[0]?.id ?? '';
  });
  const [editOpen, setEditOpen] = useState(false);
  const [deleteNotebookOpen, setDeleteNotebookOpen] = useState(false);
  const [pageToDelete, setPageToDelete] = useState<string | null>(null);

  useEffect(() => {
    if (pageIdParam && orderedPages.some((page) => page.id === pageIdParam) && pageIdParam !== selectedId) {
      setSelectedId(pageIdParam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageIdParam]);

  useEffect(() => {
    if (!orderedPages.some((page) => page.id === selectedId)) {
      setSelectedId(orderedPages[0]?.id ?? '');
    }
  }, [orderedPages, selectedId]);

  const selectedIndex = Math.max(
    0,
    orderedPages.findIndex((page) => page.id === selectedId),
  );
  const currentPage = orderedPages[selectedIndex] ?? orderedPages[0];
  const folder = notebook.folderId ? library.folders[notebook.folderId] : undefined;

  const selectPage = (pageId: string) => {
    setSelectedId(pageId);
    navigate({ view: 'cuadernos', notebookId: notebook.id, pageId }, true);
  };

  const addPage = () => {
    const page = controller.addPage(notebook.id);
    if (!page) return;
    setSelectedId(page.id);
    navigate({ view: 'cuadernos', notebookId: notebook.id, pageId: page.id }, true);
    controller.notify('Página añadida. Escribe lo que necesites.', 'ok');
  };

  const confirmDeletePage = () => {
    if (!pageToDelete) return;
    const index = orderedPages.findIndex((page) => page.id === pageToDelete);
    controller.deletePage(notebook.id, pageToDelete);
    setPageToDelete(null);
    const remaining = orderedPages.filter((page) => page.id !== pageToDelete);
    const next = remaining[Math.min(Math.max(index, 0), remaining.length - 1)];
    setSelectedId(next?.id ?? '');
    navigate({ view: 'cuadernos', notebookId: notebook.id, pageId: next?.id }, true);
    controller.notify('Página eliminada de todos tus dispositivos.', 'ok');
  };

  const confirmDeleteNotebook = () => {
    setDeleteNotebookOpen(false);
    controller.deleteNotebook(notebook.id);
    navigate({ view: 'cuadernos' });
    controller.notify('Cuaderno eliminado. Se quitará de tus dispositivos.', 'ok');
  };

  const strokes = currentPage && Array.isArray(currentPage.strokes) ? currentPage.strokes : [];
  const texts = currentPage && Array.isArray(currentPage.texts) ? currentPage.texts : [];
  const images = currentPage && Array.isArray(currentPage.images) ? currentPage.images : [];
  const stickers = currentPage && Array.isArray(currentPage.stickers) ? currentPage.stickers : [];
  const editable = Boolean(
    currentPage &&
      currentPage.kind !== 'pdf' &&
      !currentPage.pencilData &&
      strokes.length === 0 &&
      images.length === 0 &&
      stickers.length === 0 &&
      texts.length <= 1,
  );
  const currentText = texts.length === 1 ? (texts[0].text ?? '') : '';
  const wordCount = currentText.trim() ? currentText.trim().split(/\s+/).length : 0;
  const pdfName = currentPage?.pdfId ? library.pdfs[currentPage.pdfId]?.name : undefined;
  const pageIndex = selectedIndex + 1;

  const saveLabel = controller.syncing
    ? 'Sincronizando…'
    : controller.syncError
      ? 'Guardado aquí · sin conexión'
      : controller.pending > 0
        ? 'Guardado en este dispositivo'
        : 'Guardado y sincronizado';

  const pageNumberToDelete = pageToDelete ? orderedPages.findIndex((page) => page.id === pageToDelete) + 1 : 0;

  return (
    <div className="view view-detail">
      <a className="back-link" href="#/cuadernos">
        <ArrowLeft size={16} aria-hidden="true" /> Cuadernos
      </a>

      <header className="detail-head">
        <div className="detail-title-wrap">
          <div className="detail-cover">
            <NotebookCover notebook={notebook} />
          </div>
          <div className="detail-title-text">
            <h1>{notebook.title}</h1>
            <div className="detail-meta">
              <span>
                <Folder size={14} aria-hidden="true" /> {folder ? folder.name : 'Sin carpeta'}
              </span>
              <span>
                <Layers size={14} aria-hidden="true" /> {orderedPages.length}{' '}
                {orderedPages.length === 1 ? 'página' : 'páginas'}
              </span>
              <span>
                <Clock size={14} aria-hidden="true" /> Editado {formatRelative(notebookUpdatedAt(notebook), now)}
              </span>
            </div>
          </div>
        </div>
        <div className="detail-actions">
          <button
            type="button"
            className={`icon-btn star-btn${notebook.favorite ? ' is-fav' : ''}`}
            aria-label={notebook.favorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
            aria-pressed={Boolean(notebook.favorite)}
            title={notebook.favorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
            onClick={() => controller.updateNotebook(notebook.id, { favorite: !notebook.favorite })}
          >
            <Star size={18} fill={notebook.favorite ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>
          <button type="button" className="btn btn-ghost btn-small" onClick={() => setEditOpen(true)}>
            <Pencil size={15} aria-hidden="true" /> Editar
          </button>
          <button
            type="button"
            className="btn btn-danger-ghost btn-small"
            onClick={() => setDeleteNotebookOpen(true)}
          >
            <Trash2 size={15} aria-hidden="true" /> Eliminar
          </button>
        </div>
      </header>

      {orderedPages.length === 0 || !currentPage ? (
        <EmptyState
          icon={PenLine}
          title="Esta nota aún no tiene páginas."
          text="Añade la primera página para empezar a escribir desde la web."
        >
          <button type="button" className="btn btn-primary" onClick={addPage}>
            <Plus size={17} aria-hidden="true" /> Añadir página
          </button>
        </EmptyState>
      ) : (
        <div className="detail-layout">
          <aside className="page-rail" aria-label="Páginas del cuaderno">
            <p className="rail-title">Páginas</p>
            <ol className="page-rail-list">
              {orderedPages.map((page, index) => {
                const active = page.id === currentPage.id;
                return (
                  <li key={page.id}>
                    <button
                      type="button"
                      className={`page-thumb${active ? ' is-active' : ''}`}
                      aria-current={active ? 'page' : undefined}
                      aria-label={`Página ${index + 1}`}
                      onClick={() => selectPage(page.id)}
                    >
                      <span className="page-thumb-paper">
                        <PagePreview
                          page={page}
                          pdfName={page.pdfId ? library.pdfs[page.pdfId]?.name : undefined}
                          hiddenLabel
                        />
                      </span>
                      <span className="page-thumb-num">{index + 1}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <button type="button" className="add-page-btn" onClick={addPage}>
              <Plus size={16} aria-hidden="true" /> Añadir página
            </button>
          </aside>

          <section className="page-stage" aria-label={`Vista previa de la página ${pageIndex}`}>
            <div className="page-stage-head">
              <span>
                Página {pageIndex} de {orderedPages.length}
              </span>
              <span className="page-paper-tag">{PAPER_LABEL[currentPage.paper] ?? 'papel'}</span>
            </div>
            <div className="page-paper">
              <PagePreview
                page={currentPage}
                pdfName={pdfName}
                showHint={editable && !currentText.trim()}
                className="page-preview-large"
              />
            </div>
          </section>

          <aside className="page-panel" aria-label="Contenido de la página">
            {editable ? (
              <>
                <div className="panel-heading">
                  <h2>Tu nota</h2>
                  <span className={`save-state${controller.syncing ? ' is-saving' : ''}`} role="status">
                    <span className="save-dot" aria-hidden="true" /> {saveLabel}
                  </span>
                </div>
                <label className="sr-only" htmlFor={textareaId}>
                  Texto de la página {pageIndex}
                </label>
                <textarea
                  id={textareaId}
                  className="note-editor"
                  value={currentText}
                  placeholder="Empieza a escribir. Se guarda y se sincroniza solo."
                  rows={13}
                  spellCheck
                  onChange={(event) => controller.updatePageText(currentPage.id, event.target.value)}
                />
                <div className="editor-foot">
                  <p className="field-hint">Se guarda como texto de la página y aparece en tus apps.</p>
                  <span className="word-count">
                    {wordCount === 0 ? 'Página en blanco' : `${wordCount} ${wordCount === 1 ? 'palabra' : 'palabras'}`}
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="panel-heading">
                  <h2>Página de la app</h2>
                </div>
                <p className="panel-copy">
                  Esta página tiene tinta o contenido creado en BestNotes. Aquí se ve tal cual se sincroniza; para
                  modificarla, ábrela en la app.
                </p>
                <ul className="page-facts">
                  {currentPage.kind === 'pdf' ? (
                    <li>
                      <FileText size={15} aria-hidden="true" />
                      <span>
                        PDF {pdfName ? `· ${pdfName}` : ''}
                        {typeof currentPage.pdfPage === 'number' ? ` · página ${currentPage.pdfPage + 1}` : ''}
                      </span>
                    </li>
                  ) : null}
                  {strokes.length > 0 ? (
                    <li>
                      <PenLine size={15} aria-hidden="true" />
                      <span>
                        {strokes.length} {strokes.length === 1 ? 'trazo' : 'trazos'} de tinta
                      </span>
                    </li>
                  ) : null}
                  {texts.length > 0 ? (
                    <li>
                      <Type size={15} aria-hidden="true" />
                      <span>
                        {texts.length} {texts.length === 1 ? 'bloque de texto' : 'bloques de texto'}
                      </span>
                    </li>
                  ) : null}
                  {images.length > 0 ? (
                    <li>
                      <ImageIcon size={15} aria-hidden="true" />
                      <span>
                        {images.length} {images.length === 1 ? 'imagen' : 'imágenes'}
                      </span>
                    </li>
                  ) : null}
                  {stickers.length > 0 ? (
                    <li>
                      <Sparkles size={15} aria-hidden="true" />
                      <span>
                        {stickers.length} {stickers.length === 1 ? 'sticker' : 'stickers'}
                      </span>
                    </li>
                  ) : null}
                </ul>
              </>
            )}

            {orderedPages.length > 1 ? (
              <button
                type="button"
                className="text-danger-btn"
                onClick={() => setPageToDelete(currentPage.id)}
              >
                <Trash2 size={15} aria-hidden="true" /> Eliminar esta página
              </button>
            ) : (
              <p className="field-hint panel-note">Un cuaderno necesita al menos una página.</p>
            )}
          </aside>
        </div>
      )}

      <NotebookDialog
        open={editOpen}
        mode="edit"
        notebook={notebook}
        folders={Object.values(library.folders)}
        onClose={() => setEditOpen(false)}
        onSubmit={(input) => {
          controller.updateNotebook(notebook.id, input);
          setEditOpen(false);
          controller.notify('Cuaderno actualizado.', 'ok');
        }}
      />

      <ConfirmDialog
        open={deleteNotebookOpen}
        title={`¿Eliminar «${notebook.title}»?`}
        message={
          <p>
            Se borrarán el cuaderno y {orderedPages.length === 1 ? 'su página' : `sus ${orderedPages.length} páginas`} en
            todos tus dispositivos. Esta acción no se puede deshacer.
          </p>
        }
        confirmLabel="Eliminar cuaderno"
        onClose={() => setDeleteNotebookOpen(false)}
        onConfirm={confirmDeleteNotebook}
      />

      <ConfirmDialog
        open={Boolean(pageToDelete)}
        title={`¿Eliminar la página ${pageNumberToDelete}?`}
        message={
          <p>
            Se borrará esta página de «{notebook.title}» en todos tus dispositivos. Las demás páginas se quedan como
            están.
          </p>
        }
        confirmLabel="Eliminar página"
        onClose={() => setPageToDelete(null)}
        onConfirm={confirmDeletePage}
      />
    </div>
  );
}
