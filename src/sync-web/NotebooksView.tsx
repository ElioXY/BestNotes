import { useMemo, useState } from 'react';
import { NotebookPen, Plus, Search, Star, Upload, X } from 'lucide-react';
import type { Folder, Notebook } from '../types';
import type { SyncController } from './controller';
import { formatRelative, normalizeSearch } from './library';
import { NotebookCover } from './NotebookCover';
import { EmptyState, useNow } from './ui';
import { navigate } from './routing';

interface NotebooksViewProps {
  controller: SyncController;
  folderIdParam?: string;
  onNewNotebook: () => void;
}

function notebookUpdatedAt(notebook: Notebook): number {
  return Number(notebook.updatedAt ?? notebook.lastOpenedAt ?? notebook.createdAt ?? 0);
}

function sortedFolders(folders: Record<string, Folder>): Folder[] {
  return Object.values(folders).sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'es'));
}

export default function NotebooksView({ controller, folderIdParam, onNewNotebook }: NotebooksViewProps) {
  const { library } = controller;
  const now = useNow();
  const [query, setQuery] = useState('');

  const folders = sortedFolders(library.folders);
  const notebooks = Object.values(library.notebooks);

  const folderKnown = folderIdParam === 'none' || (folderIdParam ? Boolean(library.folders[folderIdParam]) : false);
  const activeFolder = folderKnown ? (folderIdParam as string) : 'all';

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    let unfiled = 0;
    for (const notebook of notebooks) {
      const id = notebook.folderId;
      if (id && library.folders[id]) map[id] = (map[id] ?? 0) + 1;
      else unfiled++;
    }
    return { map, unfiled };
  }, [notebooks, library.folders]);

  const normalizedQuery = normalizeSearch(query);
  const visible = notebooks
    .filter((notebook) => {
      if (activeFolder === 'none') {
        return !notebook.folderId || !library.folders[notebook.folderId];
      }
      if (activeFolder !== 'all') return notebook.folderId === activeFolder;
      return true;
    })
    .filter((notebook) => !normalizedQuery || normalizeSearch(notebook.title ?? '').includes(normalizedQuery))
    .sort((a, b) => {
      if (Boolean(a.favorite) !== Boolean(b.favorite)) return a.favorite ? -1 : 1;
      return notebookUpdatedAt(b) - notebookUpdatedAt(a);
    });

  const setFolderFilter = (id: string) => {
    if (id === 'all') navigate({ view: 'cuadernos' });
    else navigate({ view: 'cuadernos', folderId: id });
  };

  const clearFilters = () => {
    setQuery('');
    navigate({ view: 'cuadernos' });
  };

  const hasFilters = Boolean(query.trim()) || activeFolder !== 'all';
  const total = notebooks.length;
  const filtered = hasFilters;

  return (
    <div className="view view-notebooks">
      <header className="view-head">
        <div>
          <h1>Cuadernos</h1>
          <p className="view-sub">
            {total === 0
              ? 'Aún no tienes cuadernos en esta cuenta.'
              : `${total} ${total === 1 ? 'cuaderno' : 'cuadernos'} en tu biblioteca · se sincronizan con tus apps.`}
          </p>
        </div>
        <div className="view-actions">
          <button type="button" className="btn btn-primary" onClick={onNewNotebook}>
            <Plus size={17} aria-hidden="true" /> Nuevo cuaderno
          </button>
        </div>
      </header>

      {total > 0 ? (
        <div className="filter-bar">
          <div className="search-box">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              name="buscar-cuadernos"
              aria-label="Buscar cuadernos por título"
              placeholder="Buscar por título…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
            {query ? (
              <button
                type="button"
                className="search-clear"
                aria-label="Borrar búsqueda"
                onClick={() => setQuery('')}
              >
                <X size={15} aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div className="filter-chips" role="group" aria-label="Filtrar por carpeta">
            <button
              type="button"
              className={`chip${activeFolder === 'all' ? ' is-active' : ''}`}
              aria-pressed={activeFolder === 'all'}
              onClick={() => setFolderFilter('all')}
            >
              Todos <span className="chip-count">{total}</span>
            </button>
            {folders.map((folder) => (
              <button
                key={folder.id}
                type="button"
                className={`chip${activeFolder === folder.id ? ' is-active' : ''}`}
                aria-pressed={activeFolder === folder.id}
                onClick={() => setFolderFilter(folder.id)}
              >
                {folder.name} <span className="chip-count">{counts.map[folder.id] ?? 0}</span>
              </button>
            ))}
            <button
              type="button"
              className={`chip${activeFolder === 'none' ? ' is-active' : ''}`}
              aria-pressed={activeFolder === 'none'}
              onClick={() => setFolderFilter('none')}
            >
              Sin carpeta <span className="chip-count">{counts.unfiled}</span>
            </button>
          </div>
        </div>
      ) : null}

      {total === 0 ? (
        <EmptyState
          icon={NotebookPen}
          title="Tu estantería está esperando su primer cuaderno."
          text="Crea uno aquí y sigue escribiendo en el móvil, la tablet o el portátil. También puedes importar una copia de la app."
        >
          <button type="button" className="btn btn-primary" onClick={onNewNotebook}>
            <Plus size={17} aria-hidden="true" /> Crear cuaderno
          </button>
          <a className="btn btn-ghost" href="#/conexion">
            <Upload size={16} aria-hidden="true" /> Importar copia
          </a>
        </EmptyState>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No encontramos cuadernos con ese filtro."
          text="Prueba con otro título o quita la carpeta seleccionada."
        >
          <button type="button" className="btn btn-ghost" onClick={clearFilters}>
            Quitar filtros
          </button>
        </EmptyState>
      ) : (
        <>
          {filtered ? (
            <p className="filter-summary" role="status">
              Mostrando {visible.length} de {total} {total === 1 ? 'cuaderno' : 'cuadernos'}.
            </p>
          ) : null}
          <div className="notebook-grid">
            {visible.map((notebook) => {
              const href = `#/cuadernos/${encodeURIComponent(notebook.id)}`;
              const pageCount = (Array.isArray(notebook.pageIds) ? notebook.pageIds : []).filter((id) =>
                Boolean(library.pages[id]),
              ).length;
              const folder = notebook.folderId ? library.folders[notebook.folderId] : undefined;
              const favorite = Boolean(notebook.favorite);
              return (
                <article className="nb-card" key={notebook.id}>
                  <div className="nb-card-cover">
                    <a className="nb-cover-link" href={href} aria-label={`Abrir ${notebook.title}`}>
                      <NotebookCover notebook={notebook} />
                    </a>
                    <button
                      type="button"
                      className={`nb-fav${favorite ? ' is-fav' : ''}`}
                      aria-label={favorite ? `Quitar ${notebook.title} de favoritos` : `Marcar ${notebook.title} como favorito`}
                      aria-pressed={favorite}
                      title={favorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
                      onClick={() => controller.updateNotebook(notebook.id, { favorite: !favorite })}
                    >
                      <Star size={17} fill={favorite ? 'currentColor' : 'none'} aria-hidden="true" />
                    </button>
                  </div>
                  <h2 className="nb-card-title">
                    <a href={href}>{notebook.title}</a>
                  </h2>
                  <p className="nb-card-meta">
                    <span>
                      {pageCount} {pageCount === 1 ? 'página' : 'páginas'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="nb-card-folder">{folder ? folder.name : 'Sin carpeta'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelative(notebookUpdatedAt(notebook), now)}</span>
                  </p>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
