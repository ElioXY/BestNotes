import { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  Cloud,
  Download,
  FileUp,
  Folder,
  FolderPlus,
  Grid2X2,
  LayoutGrid,
  List,
  MoreHorizontal,
  Search,
  Settings as SettingsIcon,
  Sparkles,
  SquarePen,
  Star,
  X,
} from 'lucide-react';
import { useLibrary, sortedNotebooks } from '../store/library';
import { useUI } from '../store/ui';
import { Cover, coverBackground } from '../components/Cover';
import { Logo } from '../components/Logo';
import { ContextMenu } from '../components/ContextMenu';
import { SettingsSheet } from '../components/SettingsSheet';
import { AIChatSheet } from '../components/AIChatSheet';
import { NewNotebookSheet } from '../components/NewNotebookSheet';
import { StudyAgenda } from '../components/StudyAgenda';
import { FocusTimer } from '../components/FocusTimer';
import { Modal } from '../components/Modal';
import { importPdfAsNotebook, pickFiles } from '../pdf/import';
import { syncNow } from '../sync/engine';
import { haptic } from '../native/shell';
import { createNotebookFromTemplate } from '../study/actions';
import { TEMPLATES, formatToday, greetingFor, type StudentTemplate } from '../study/model';
import type { Notebook } from '../types';
import styles from './LibraryView.module.css';

type Layout = 'grid' | 'compact' | 'list';

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function LibraryView() {
  const notebooks = useLibrary((s) => s.notebooks);
  const pages = useLibrary((s) => s.pages);
  const folders = useLibrary((s) => s.folders);
  const createFolder = useLibrary((s) => s.createFolder);
  const toggleFavorite = useLibrary((s) => s.toggleFavorite);
  const duplicateNotebook = useLibrary((s) => s.duplicateNotebook);
  const deleteNotebook = useLibrary((s) => s.deleteNotebook);
  const updateNotebook = useLibrary((s) => s.updateNotebook);
  const pdfs = useLibrary((s) => s.pdfs);
  const openNotebook = useLibrary((s) => s.openNotebook);

  const navigate = useUI((s) => s.navigate);
  const toast = useUI((s) => s.toast);
  const sync = useUI((s) => s.settings.sync);

  const [layout, setLayout] = useState<Layout>('grid');
  const [query, setQuery] = useState('');
  const [folderId, setFolderId] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; nb: Notebook | null } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Notebook | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [folderOpen, setFolderOpen] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [moveTarget, setMoveTarget] = useState<Notebook | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const now = Date.now();

  const list = useMemo(() => {
    let items = sortedNotebooks(notebooks);
    if (folderId) items = items.filter((n) => n.folderId === folderId);
    const q = normalize(query.trim());
    if (q) items = items.filter((n) => normalize(n.title).includes(q));
    return items;
  }, [notebooks, folderId, query]);

  const subFolders = useMemo(() => Object.values(folders).filter((f) => f.parentId === folderId), [folders, folderId]);
  const currentFolder = folderId ? folders[folderId] : null;
  const pdfCount = Object.keys(pdfs).length;
  const searching = query.trim().length > 0;

  const pdfItems = useMemo(() => {
    return Object.values(pdfs)
      .slice()
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((pdf) => ({
        pdf,
        nb: Object.values(notebooks).find((n) => n.pageIds.some((pid) => pages[pid]?.pdfId === pdf.id)) ?? null,
      }));
  }, [pdfs, notebooks, pages]);

  const open = (nb: Notebook) => {
    haptic('light');
    openNotebook(nb.id);
    navigate({ name: 'notebook', notebookId: nb.id, pageId: nb.pageIds[0] });
  };

  const quickStart = (tpl: StudentTemplate) => {
    const nb = createNotebookFromTemplate(tpl.id, { folderId });
    if (!nb) return;
    haptic('light');
    toast(`Plantilla «${tpl.name}» lista`, 'success');
    openNotebook(nb.id);
    navigate({ name: 'notebook', notebookId: nb.id, pageId: nb.pageIds[0] });
  };

  const openFolderModal = () => {
    setFolderName('');
    setFolderOpen(true);
  };

  const submitFolder = () => {
    const name = folderName.trim();
    if (!name) return;
    createFolder(name, folderId);
    setFolderOpen(false);
    setFolderName('');
    toast('Carpeta creada', 'success');
  };

  const importPdf = async () => {
    try {
      const files = await pickFiles('.pdf');
      if (!files.length) return;
      for (const file of files) {
        toast(`Procesando ${file.name}…`);
        await importPdfAsNotebook(file, { folderId });
      }
      toast('PDF importado', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'No se pudo importar el PDF', 'error');
    }
  };

  const runSync = async () => {
    if (!sync.enabled) {
      setShowSettings(true);
      return;
    }
    setSyncing(true);
    try {
      const res = await syncNow();
      toast(`Sincronizado · ${res.pulled} cambios descargados`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error de sincronización', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const contextOpen = (e: React.MouseEvent, nb: Notebook) => {
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY, nb });
  };

  const renameField = (nb: Notebook) => (
    <input
      className={styles.renameInput}
      value={renaming?.value ?? ''}
      autoFocus
      aria-label="Nuevo nombre del cuaderno"
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setRenaming({ id: nb.id, value: e.target.value })}
      onBlur={() => {
        if (renaming?.value.trim()) updateNotebook(nb.id, { title: renaming.value.trim() });
        setRenaming(null);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') setRenaming(null);
      }}
    />
  );

  return (
    <div className={styles.root}>
      <div className={styles.container}>
        <header className={styles.header}>
          <div className={styles.brand}>
            <Logo size={42} className={styles.logo} />
            <div className={styles.titleBlock}>
              {currentFolder ? (
                <button className={styles.folderTitle} onClick={() => setFolderId(currentFolder.parentId)}>
                  <ChevronLeft size={20} aria-hidden="true" />
                  {currentFolder.name}
                </button>
              ) : (
                <>
                  <h1 className={styles.title}>Cuadernos</h1>
                  <p className={styles.greeting}>
                    <span className={styles.handGreeting}>{greetingFor(now)}</span>
                    <span className={styles.date}> · {formatToday(now)}</span>
                  </p>
                </>
              )}
            </div>
          </div>
          <div className={styles.headerActions}>
            <button className={styles.iconBtn} aria-label="Sincronizar" title="Sincronizar" onClick={runSync} disabled={syncing}>
              <Cloud size={20} className={syncing ? styles.spin : undefined} aria-hidden="true" />
              {sync.enabled && <span className={styles.syncDot} />}
            </button>
            <button className={styles.iconBtn} aria-label="Chat con IA" title="Chat con IA" onClick={() => setShowChat(true)}>
              <Sparkles size={20} aria-hidden="true" />
            </button>
            <button className={styles.iconBtn} aria-label="Ajustes" title="Ajustes" onClick={() => setShowSettings(true)}>
              <SettingsIcon size={20} aria-hidden="true" />
            </button>
            <button className={styles.newBtn} onClick={() => setShowNew(true)}>
              <SquarePen size={17} aria-hidden="true" />
              <span>Nuevo cuaderno</span>
            </button>
          </div>
        </header>

        <div className={styles.searchWrap}>
          <div className={styles.searchField}>
            <Search size={18} className={styles.searchIcon} aria-hidden="true" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar cuadernos"
              className={styles.searchInput}
              aria-label="Buscar cuadernos"
              autoCapitalize="none"
            />
            {query && (
              <button className={styles.searchClear} onClick={() => setQuery('')} aria-label="Limpiar búsqueda">
                <X size={15} aria-hidden="true" />
              </button>
            )}
          </div>
          {!currentFolder && (
            <span className={styles.totals}>
              {Object.keys(notebooks).length} {Object.keys(notebooks).length === 1 ? 'cuaderno' : 'cuadernos'} · {pdfCount} PDF
            </span>
          )}
        </div>

        <div className={`${styles.scroll} scroll`}>
          <div className={styles.contentGrid}>
            {!folderId && !searching && (
              <section className={styles.quickSection} aria-labelledby="quick-title">
                <div className={styles.sectionHead}>
                  <div>
                    <h2 id="quick-title">Empieza con una plantilla</h2>
                    <p className={styles.sectionHint}>Apuntes listos para clase, exámenes y repaso.</p>
                  </div>
                </div>
                <div className={styles.templateRow}>
                  {TEMPLATES.filter((t) => t.quickStart).map((tpl) => (
                    <button key={tpl.id} type="button" className={styles.templateCard} onClick={() => quickStart(tpl)}>
                      <span className={styles.templateThumb}>
                        <span className={styles.templateCover} style={coverBackground(tpl.cover)} />
                        <span className={styles.templatePage} data-paper={tpl.paper} />
                      </span>
                      <span className={styles.templateMeta}>
                        <span className={styles.templateName}>{tpl.name}</span>
                        <span className={styles.templateDesc}>{tpl.tagline}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {!searching && (!folderId || pdfItems.length > 0) && (
              <section className={styles.docSection} aria-labelledby="docs-title">
                <div className={styles.sectionHead}>
                  <div>
                    <h2 id="docs-title">Mis documentos</h2>
                    <p className={styles.sectionHint}>PDF con tus guías, libros y prácticas.</p>
                  </div>
                </div>
                <div className={styles.docCards}>
                  <button type="button" className={styles.docCard} onClick={importPdf}>
                    <FileUp size={20} aria-hidden="true" />
                    <span>Importar PDF</span>
                  </button>
                  {pdfItems.slice(0, 3).map(({ pdf, nb }) => (
                    <button
                      key={pdf.id}
                      type="button"
                      className={styles.pdfCard}
                      onClick={() => {
                        if (nb) open(nb);
                        else toast('Abre el PDF desde su cuaderno de origen', 'info');
                      }}
                    >
                      <span className={styles.pdfIcon} aria-hidden="true">
                        PDF
                      </span>
                      <span className={styles.pdfMeta}>
                        <span className={styles.pdfName}>{pdf.name.replace(/\.pdf$/i, '')}</span>
                        <span className={styles.pdfSub}>{pdf.pageCount} pág.</span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section className={styles.booksSection} aria-labelledby="books-title">
              <div className={styles.folderRow}>
                {subFolders.map((f) => (
                  <button key={f.id} type="button" className={styles.folderChip} onClick={() => setFolderId(f.id)}>
                    <Folder size={17} fill="currentColor" className={styles.folderIcon} aria-hidden="true" />
                    <span>{f.name}</span>
                  </button>
                ))}
                {!searching && (
                  <button type="button" className={`${styles.folderChip} ${styles.folderAdd}`} onClick={openFolderModal}>
                    <FolderPlus size={17} aria-hidden="true" />
                    <span>Nueva carpeta</span>
                  </button>
                )}
              </div>

              <div className={styles.sectionHead}>
                <h2 id="books-title">
                  {folderId ? 'Cuadernos' : searching ? 'Resultados' : 'Todos los cuadernos'}
                  <span className={styles.count}>{list.length}</span>
                </h2>
                <div className={styles.segmented} role="group" aria-label="Vista de cuadernos">
                  <button className={layout === 'grid' ? styles.segActive : ''} onClick={() => setLayout('grid')} aria-label="Vista grande" aria-pressed={layout === 'grid'}>
                    <LayoutGrid size={15} aria-hidden="true" />
                  </button>
                  <button className={layout === 'compact' ? styles.segActive : ''} onClick={() => setLayout('compact')} aria-label="Vista compacta" aria-pressed={layout === 'compact'}>
                    <Grid2X2 size={15} aria-hidden="true" />
                  </button>
                  <button className={layout === 'list' ? styles.segActive : ''} onClick={() => setLayout('list')} aria-label="Vista lista" aria-pressed={layout === 'list'}>
                    <List size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>

              {list.length === 0 ? (
                searching ? (
                  <div className={styles.searchEmpty}>
                    <p>No hay cuadernos que coincidan con «{query.trim()}».</p>
                    <button className={styles.emptySecondary} onClick={() => setQuery('')}>
                      Limpiar búsqueda
                    </button>
                  </div>
                ) : (
                  <EmptyState onCreate={() => setShowNew(true)} onImport={importPdf} />
                )
              ) : layout === 'list' ? (
                <div className={styles.list}>
                  {list.map((nb) => (
                    <div key={nb.id} className={styles.listRow} onContextMenu={(e) => contextOpen(e, nb)}>
                      <button className={styles.listOpen} onClick={() => open(nb)}>
                        <span className={styles.listCover} style={coverBackground(nb.cover)} />
                        <span className={styles.listMeta}>
                          {renaming?.id === nb.id ? renameField(nb) : <span className={styles.listTitle}>{nb.title}</span>}
                          <span className={styles.listSub}>
                            {nb.pageIds.length} pág. · {formatDate(nb.lastOpenedAt)}
                          </span>
                        </span>
                      </button>
                      {nb.favorite && <Star size={15} className={styles.listStar} fill="currentColor" aria-label="Favorito" />}
                      <button
                        className={styles.rowMore}
                        aria-label={`Opciones de ${nb.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setMenu({ x: e.clientX, y: e.clientY, nb });
                        }}
                      >
                        <MoreHorizontal size={18} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className={`${styles.grid} ${layout === 'compact' ? styles.compact : ''}`}>
                  {list.map((nb, i) => (
                    <div
                      key={nb.id}
                      className={styles.gridItem}
                      style={{ animationDelay: `${Math.min(i * 35, 280)}ms` }}
                      onContextMenu={(e) => contextOpen(e, nb)}
                    >
                      <button className={styles.coverBtn} onClick={() => open(nb)} aria-label={`Abrir ${nb.title}`}>
                        <Cover cover={nb.cover} title={nb.title} />
                        {nb.favorite && (
                          <span className={styles.star} aria-label="Favorito">
                            <Star size={13} fill="currentColor" aria-hidden="true" />
                          </span>
                        )}
                      </button>
                      <div className={styles.itemMeta}>
                        {renaming?.id === nb.id ? (
                          renameField(nb)
                        ) : (
                          <span className={styles.itemTitle}>{nb.title}</span>
                        )}
                        <span className={styles.itemSub}>
                          <span>{formatDate(nb.lastOpenedAt)}</span>
                          <button
                            className={styles.moreBtn}
                            aria-label={`Opciones de ${nb.title}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setMenu({ x: e.clientX, y: e.clientY, nb });
                            }}
                          >
                            <MoreHorizontal size={16} aria-hidden="true" />
                          </button>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <aside className={styles.rail} aria-label="Estudio">
              <StudyAgenda />
              <FocusTimer />
            </aside>
          </div>
        </div>

        {list.length > 0 && !searching && (
          <div className={styles.fabBar}>
            <button className={styles.fabPrimary} onClick={() => setShowNew(true)}>
              <SquarePen size={19} aria-hidden="true" />
              <span>Nuevo</span>
            </button>
          </div>
        )}
      </div>

      <ContextMenu
        open={!!menu}
        x={menu?.x ?? 0}
        y={menu?.y ?? 0}
        onClose={() => setMenu(null)}
        items={
          menu?.nb
            ? [
                { label: 'Abrir', icon: <BookOpen size={17} />, action: () => open(menu.nb!) },
                {
                  label: menu.nb.favorite ? 'Quitar de favoritos' : 'Añadir a favoritos',
                  icon: <Star size={17} />,
                  action: () => toggleFavorite(menu.nb!.id),
                },
                { label: 'Cambiar nombre', icon: <SquarePen size={17} />, action: () => setRenaming({ id: menu.nb!.id, value: menu.nb!.title }) },
                { label: 'Duplicar', icon: <Download size={17} />, action: () => duplicateNotebook(menu.nb!.id) },
                { label: 'Mover a carpeta…', icon: <Folder size={17} />, action: () => setMoveTarget(menu.nb) },
                { label: 'Eliminar', icon: <X size={17} />, danger: true, action: () => setConfirmDelete(menu.nb) },
              ]
            : []
        }
      />

      <SettingsSheet open={showSettings} onClose={() => setShowSettings(false)} />
      <AIChatSheet open={showChat} onClose={() => setShowChat(false)} />
      <NewNotebookSheet open={showNew} onClose={() => setShowNew(false)} folderId={folderId} />

      <Modal
        open={folderOpen}
        onClose={() => {
          setFolderOpen(false);
          setFolderName('');
        }}
        title="Nueva carpeta"
        variant="center"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitFolder();
          }}
        >
          <input
            className={styles.dialogInput}
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
            placeholder="Nombre de la carpeta"
            aria-label="Nombre de la carpeta"
            autoFocus
            maxLength={60}
          />
          <div className={styles.dialogActions}>
            <button
              type="button"
              className={styles.dialogCancel}
              onClick={() => {
                setFolderOpen(false);
                setFolderName('');
              }}
            >
              Cancelar
            </button>
            <button type="submit" className={styles.dialogPrimary} disabled={!folderName.trim()}>
              Crear carpeta
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={!!moveTarget} onClose={() => setMoveTarget(null)} title="Mover a carpeta" variant="center">
        {moveTarget && (
          <div className={styles.moveList}>
            <button
              type="button"
              className={styles.moveItem}
              onClick={() => {
                updateNotebook(moveTarget.id, { folderId: null });
                setMoveTarget(null);
              }}
            >
              <span>Sin carpeta</span>
              {moveTarget.folderId === null && <Check size={16} aria-hidden="true" />}
            </button>
            {Object.values(folders).map((f) => (
              <button
                key={f.id}
                type="button"
                className={styles.moveItem}
                onClick={() => {
                  updateNotebook(moveTarget.id, { folderId: f.id });
                  setMoveTarget(null);
                }}
              >
                <span>{f.name}</span>
                {moveTarget.folderId === f.id && <Check size={16} aria-hidden="true" />}
              </button>
            ))}
            {Object.keys(folders).length === 0 && (
              <p className={styles.moveEmpty}>Aún no hay carpetas. Crea una con «Nueva carpeta».</p>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title={confirmDelete ? `¿Eliminar «${confirmDelete.title}»?` : ''}
        variant="center"
      >
        <p className={styles.confirmText}>Se borrarán el cuaderno y todas sus páginas. Esta acción no se puede deshacer.</p>
        <div className={styles.dialogActions}>
          <button type="button" className={styles.dialogCancel} onClick={() => setConfirmDelete(null)}>
            Cancelar
          </button>
          <button
            type="button"
            className={styles.dialogDanger}
            onClick={() => {
              if (!confirmDelete) return;
              deleteNotebook(confirmDelete.id);
              setConfirmDelete(null);
              toast('Cuaderno eliminado');
            }}
          >
            Eliminar
          </button>
        </div>
      </Modal>
    </div>
  );
}

function EmptyState({ onCreate, onImport }: { onCreate: () => void; onImport: () => void }) {
  return (
    <div className={styles.empty}>
      <div className={styles.emptyArt} aria-hidden="true">
        <div className={styles.emptyBook} />
        <div className={styles.emptyBook2} />
        <div className={styles.emptyBook3} />
      </div>
      <p className={styles.emptyTitle}>Tu primer cuaderno te espera</p>
      <p className={styles.emptyText}>
        Escribe a mano, importa PDF y organiza tus apuntes en carpetas.
      </p>
      <div className={styles.emptyActions}>
        <button className={styles.emptyCta} onClick={onCreate}>
          Nuevo cuaderno
        </button>
        <button className={styles.emptySecondary} onClick={onImport}>
          Importar PDF
        </button>
      </div>
    </div>
  );
}

function formatDate(ts: number) {
  const d = new Date(ts);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
}
