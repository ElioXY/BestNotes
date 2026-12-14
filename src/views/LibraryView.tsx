import { useMemo, useRef, useState, useEffect } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Download,
  FileUp,
  Folder,
  FolderPlus,
  Grid2X2,
  LayoutGrid,
  MoreHorizontal,
  Search,
  Settings as SettingsIcon,
  Sparkles,
  SquarePen,
  ZoomIn,
  X,
} from 'lucide-react';
import { useLibrary, pdfBlobs, sortedNotebooks } from '../store/library';
import { useUI } from '../store/ui';
import { Cover, coverBackground } from '../components/Cover';
import { Logo } from '../components/Logo';
import { ContextMenu } from '../components/ContextMenu';
import { SettingsSheet } from '../components/SettingsSheet';
import { AIChatSheet } from '../components/AIChatSheet';
import { NewNotebookSheet } from '../components/NewNotebookSheet';
import { importPdfAsNotebook, pickFiles } from '../pdf/import';
import { syncNow } from '../sync/engine';
import { haptic } from '../native/shell';
import type { Notebook } from '../types';
import styles from './LibraryView.module.css';

type Layout = 'grid' | 'compact' | 'list';

export function LibraryView() {
  const notebooks = useLibrary((s) => s.notebooks);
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
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [folderId, setFolderId] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; nb: Notebook | null; folder?: string | null } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Notebook | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searching) searchRef.current?.focus();
  }, [searching]);

  const list = useMemo(() => {
    let items = sortedNotebooks(notebooks);
    if (folderId) items = items.filter((n) => n.folderId === folderId);
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      items = items.filter((n) => n.title.toLowerCase().includes(q));
    }
    return items;
  }, [notebooks, folderId, query]);

  const subFolders = useMemo(() => Object.values(folders).filter((f) => f.parentId === folderId), [folders, folderId]);
  const currentFolder = folderId ? folders[folderId] : null;

  const open = (nb: Notebook) => {
    haptic('light');
    openNotebook(nb.id);
    navigate({ name: 'notebook', notebookId: nb.id, pageId: nb.pageIds[0] });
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

  const pdfCount = Object.keys(pdfs).length;
  void pdfBlobs;

  return (
    <div className={styles.root}>
      <header className={styles.header}>
        {searching ? (
          <div className={styles.searchBar}>
            <Search size={18} className={styles.searchIcon} />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar cuadernos"
              className={styles.searchInput}
              autoCapitalize="none"
            />
            <button
              className={styles.searchCancel}
              onClick={() => {
                setQuery('');
                setSearching(false);
              }}
            >
              Cancelar
            </button>
          </div>
        ) : (
          <>
            <div className={styles.titleBlock}>
              {currentFolder ? (
                <button className={styles.folderTitle} onClick={() => setFolderId(currentFolder.parentId)}>
                  <ChevronLeft size={20} style={{ marginLeft: -6 }} />
                  {currentFolder.name}
                </button>
              ) : (
                <>
                  <h1 className={styles.title}>
                    <Logo size={34} className={styles.titleLogo} />
                    Cuadernos <ChevronRight size={20} className={styles.titleChevron} />
                  </h1>
                  <span className={styles.subtitle}>
                    {list.length} {list.length === 1 ? 'cuaderno' : 'cuadernos'} · {pdfCount} PDF
                  </span>
                </>
              )}
            </div>
            <div className={styles.headerActions}>
              <button className={styles.iconBtn} aria-label="Sincronizar" onClick={runSync} disabled={syncing}>
                <Cloud size={21} className={syncing ? styles.spin : undefined} />
                {sync.enabled && <span className={styles.syncDot} />}
              </button>
              <button className={styles.iconBtn} aria-label="Buscar" onClick={() => setSearching(true)}>
                <Search size={21} />
              </button>
              <button className={styles.iconBtn} aria-label="Ajustes" onClick={() => setShowSettings(true)}>
                <SettingsIcon size={21} />
              </button>
            </div>
          </>
        )}
      </header>

      {!searching && (
        <div className={styles.searchPillWrap}>
          <button className={styles.searchPill} onClick={() => setSearching(true)}>
            <Search size={17} />
            <span>Buscar cuadernos</span>
          </button>
        </div>
      )}

      <div className={`${styles.scroll} scroll`}>
        {/* Folders + pinned documents */}
        {(subFolders.length > 0 || (!folderId && folders[Object.keys(folders)[0] ?? ''])) && (
          <section className={styles.folderRow}>
            {subFolders.map((f) => (
              <button key={f.id} className={styles.folderChip} onClick={() => setFolderId(f.id)}>
                <Folder size={18} fill="currentColor" className={styles.folderIcon} />
                <span>{f.name}</span>
              </button>
            ))}
          </section>
        )}

        {!folderId && (
          <section className={styles.docRow}>
            <div className={styles.sectionHead}>
              <h2>Mis documentos</h2>
              {pdfCount > 0 && <span className="muted">{pdfCount}</span>}
            </div>
            <div className={styles.docCards}>
              <button className={styles.docCard} onClick={importPdf}>
                <FileUp size={22} />
                <span>Importar PDF</span>
              </button>
              {Object.values(pdfs)
                .slice(-3)
                .reverse()
                .map((pdf) => {
                  const nb = Object.values(notebooks).find((n) => n.pageIds.some((pid) => useLibrary.getState().pages[pid]?.pdfId === pdf.id));
                  return (
                    <button
                      key={pdf.id}
                      className={styles.pdfCard}
                      onClick={() => nb && open(nb)}
                    >
                      <div className={styles.pdfIcon}>
                        <span>PDF</span>
                      </div>
                      <div className={styles.pdfMeta}>
                        <span className={styles.pdfName}>{pdf.name.replace(/\.pdf$/i, '')}</span>
                        <span className="muted">{pdf.pageCount} pág.</span>
                      </div>
                    </button>
                  );
                })}
            </div>
          </section>
        )}

        <section>
          <div className={styles.sectionHead}>
            <h2>{folderId ? 'Cuadernos' : 'Todos los cuadernos'}</h2>
            <div className={styles.segmented}>
              <button className={layout === 'grid' ? styles.segActive : ''} onClick={() => setLayout('grid')} aria-label="Vista grande">
                <LayoutGrid size={15} />
              </button>
              <button className={layout === 'compact' ? styles.segActive : ''} onClick={() => setLayout('compact')} aria-label="Vista compacta">
                <Grid2X2 size={15} />
              </button>
              <button className={layout === 'list' ? styles.segActive : ''} onClick={() => setLayout('list')} aria-label="Vista lista">
                <MoreHorizontal size={15} style={{ transform: 'rotate(90deg)' }} />
              </button>
            </div>
          </div>

          {list.length === 0 ? (
            <EmptyState onCreate={() => setShowNew(true)} onImport={importPdf} />
          ) : layout === 'list' ? (
            <div className={styles.list}>
              {list.map((nb) => (
                <button key={nb.id} className={styles.listRow} onClick={() => open(nb)} onContextMenu={(e) => contextOpen(e, nb)}>
                  <div className={styles.listCover} style={coverBackground(nb.cover)} />
                  <div className={styles.listMeta}>
                    {renaming?.id === nb.id ? (
                      <input
                        className={styles.renameInput}
                        value={renaming.value}
                        autoFocus
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setRenaming({ id: nb.id, value: e.target.value })}
                        onBlur={() => {
                          if (renaming.value.trim()) updateNotebook(nb.id, { title: renaming.value.trim() });
                          setRenaming(null);
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                      />
                    ) : (
                      <span className={styles.listTitle}>{nb.title}</span>
                    )}
                    <span className="muted">
                      {nb.pageIds.length} pág. · {formatDate(nb.lastOpenedAt)}
                    </span>
                  </div>
                  <MoreHorizontal
                    size={18}
                    className={styles.listMore}
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenu({ x: e.clientX, y: e.clientY, nb });
                    }}
                  />
                </button>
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
                  <button className={styles.coverBtn} onClick={() => open(nb)}>
                    <Cover cover={nb.cover} title={nb.title} />
                    {nb.favorite && <span className={styles.star}>★</span>}
                  </button>
                  <div className={styles.itemMeta}>
                    {renaming?.id === nb.id ? (
                      <input
                        className={styles.renameInput}
                        value={renaming.value}
                        autoFocus
                        onChange={(e) => setRenaming({ id: nb.id, value: e.target.value })}
                        onBlur={() => {
                          if (renaming.value.trim()) updateNotebook(nb.id, { title: renaming.value.trim() });
                          setRenaming(null);
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                      />
                    ) : (
                      <span className={styles.itemTitle}>{nb.title}</span>
                    )}
                    <span className={styles.itemSub}>
                      {formatDate(nb.lastOpenedAt)}
                      <MoreHorizontal
                        size={16}
                        className={styles.moreBtn}
                        onClick={(e) => {
                          e.stopPropagation();
                          setMenu({ x: e.clientX, y: e.clientY, nb });
                        }}
                      />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
        <div style={{ height: 120 }} />
      </div>

      {/* Floating action bar — the Goodnotes "+" pill */}
      <div className={styles.fabBar}>
        <button
          className={styles.fabSecondary}
          onClick={() => {
            const name = window.prompt('Nombre de la carpeta');
            if (name?.trim()) {
              createFolder(name.trim(), folderId);
              toast('Carpeta creada', 'success');
            }
          }}
          aria-label="Nueva carpeta"
        >
          <FolderPlus size={22} />
        </button>
        <button className={styles.fabPrimary} onClick={() => setShowNew(true)}>
          <SquarePen size={20} />
          <span>Nuevo</span>
        </button>
        <button className={styles.fabSecondary} onClick={() => setShowChat(true)} aria-label="Chat con IA">
          <Sparkles size={22} />
        </button>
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
                  icon: <span style={{ fontSize: 15, width: 17 }}>★</span>,
                  action: () => toggleFavorite(menu.nb!.id),
                },
                { label: 'Cambiar nombre', icon: <SquarePen size={17} />, action: () => setRenaming({ id: menu.nb!.id, value: menu.nb!.title }) },
                { label: 'Duplicar', icon: <Download size={17} />, action: () => duplicateNotebook(menu.nb!.id) },
                {
                  label: 'Mover a carpeta…',
                  icon: <Folder size={17} />,
                  action: () => {
                    const options = Object.values(folders);
                    const answer = window.prompt(
                      options.length
                        ? `Carpeta (número):\n${options.map((f, i) => `${i + 1}. ${f.name}`).join('\n')}\n0. Sin carpeta`
                        : 'Aún no hay carpetas. Crea una con el botón de carpeta.',
                      '0',
                    );
                    if (answer === null) return;
                    const idx = Number(answer) - 1;
                    const target = idx >= 0 && idx < options.length ? options[idx].id : null;
                    updateNotebook(menu.nb!.id, { folderId: target });
                  },
                },
                {
                  label: 'Zoom',
                  icon: <ZoomIn size={17} />,
                  action: () => {
                    open(menu.nb!);
                    setTimeout(() => document.dispatchEvent(new CustomEvent('bestnotes:zoom-page')), 350);
                  },
                },
                { label: 'Eliminar', icon: <X size={17} />, danger: true, action: () => setConfirmDelete(menu.nb) },
              ]
            : []
        }
      />

      <SettingsSheet open={showSettings} onClose={() => setShowSettings(false)} />
      <AIChatSheet open={showChat} onClose={() => setShowChat(false)} />
      <NewNotebookSheet open={showNew} onClose={() => setShowNew(false)} folderId={folderId} />

      {confirmDelete && (
        <div className={styles.confirmBackdrop} onClick={() => setConfirmDelete(null)}>
          <div className={styles.confirm} onClick={(e) => e.stopPropagation()}>
            <div className={styles.confirmTitle}>¿Eliminar “{confirmDelete.title}”?</div>
            <p className="muted" style={{ marginTop: 6, fontSize: 13 }}>
              Esta acción no se puede deshacer.
            </p>
            <div className={styles.confirmActions}>
              <button className={styles.confirmCancel} onClick={() => setConfirmDelete(null)}>
                Cancelar
              </button>
              <button
                className={styles.confirmDelete}
                onClick={() => {
                  deleteNotebook(confirmDelete.id);
                  setConfirmDelete(null);
                  toast('Cuaderno eliminado');
                }}
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  function contextOpen(e: React.MouseEvent, nb: Notebook) {
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY, nb });
  }
}

function EmptyState({ onCreate, onImport }: { onCreate: () => void; onImport: () => void }) {
  return (
    <div className={styles.empty}>
      <div className={styles.emptyArt}>
        <div className={styles.emptyBook} />
        <div className={styles.emptyBook2} />
        <div className={styles.emptyBook3} />
      </div>
      <p className={styles.emptyTitle}>Crea tu primer cuaderno</p>
      <p className="muted" style={{ fontSize: 13, textAlign: 'center', maxWidth: 280 }}>
        Escribe a mano, toma apuntes, importa PDF y organiza todo en carpetas.
      </p>
      <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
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
