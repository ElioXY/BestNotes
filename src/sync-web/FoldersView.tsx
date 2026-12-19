import { useState } from 'react';
import { ArrowRight, FolderOpen, FolderPlus, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Folder, Notebook } from '../types';
import type { SyncController } from './controller';
import { FolderDialog } from './dialogs';
import { NotebookCover } from './NotebookCover';
import { ConfirmDialog, EmptyState } from './ui';

interface FoldersViewProps {
  controller: SyncController;
}

export default function FoldersView({ controller }: FoldersViewProps) {
  const { library } = controller;
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Folder | null>(null);
  const [deleting, setDeleting] = useState<Folder | null>(null);

  const folders = Object.values(library.folders).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const notebooks = Object.values(library.notebooks);

  const notebooksIn = (folderId: string): Notebook[] =>
    notebooks
      .filter((notebook) => notebook.folderId === folderId)
      .sort((a, b) => Number(b.updatedAt ?? 0) - Number(a.updatedAt ?? 0));

  const unfiled = notebooks.filter((notebook) => !notebook.folderId || !library.folders[notebook.folderId]);

  const submitCreate = (name: string) => {
    controller.createFolder(name);
    setCreateOpen(false);
    controller.notify(`Carpeta «${name}» creada.`, 'ok');
  };

  const submitRename = (name: string) => {
    if (!editing) return;
    controller.renameFolder(editing.id, name);
    setEditing(null);
    controller.notify('Carpeta renombrada.', 'ok');
  };

  const confirmDelete = () => {
    if (!deleting) return;
    const name = deleting.name;
    controller.deleteFolder(deleting.id);
    setDeleting(null);
    controller.notify(`Carpeta «${name}» eliminada. Sus cuadernos pasan a «Sin carpeta».`, 'ok');
  };

  return (
    <div className="view view-folders">
      <header className="view-head">
        <div>
          <h1>Carpetas</h1>
          <p className="view-sub">Agrupa tus cuadernos por asignatura o proyecto. Las carpetas también viajan a tus apps.</p>
        </div>
        <div className="view-actions">
          <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
            <FolderPlus size={17} aria-hidden="true" /> Nueva carpeta
          </button>
        </div>
      </header>

      {folders.length === 0 ? (
        <EmptyState
          icon={FolderPlus}
          title="Ordena tu biblioteca por asignaturas."
          text="Crea una carpeta para Biología, Inglés o lo que necesites. También puedes crearlas desde la app y aparecerán aquí."
        >
          <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
            <Plus size={17} aria-hidden="true" /> Crear carpeta
          </button>
        </EmptyState>
      ) : (
        <div className="folder-grid">
          {folders.map((folder, index) => {
            const items = notebooksIn(folder.id);
            const stack = items.slice(0, 3);
            return (
              <article key={folder.id} className="folder-card">
                <div className={`folder-art folder-tone-${index % 3}`} aria-hidden="true">
                  {stack.length > 0 ? (
                    <div className="folder-stack">
                      {stack.map((notebook, stackIndex) => (
                        <div
                          key={notebook.id}
                          className="folder-stack-book"
                          style={{ transform: `translate(${(stackIndex - (stack.length - 1) / 2) * 22}px, ${stackIndex * -3}px) rotate(${(stackIndex - 1) * 3}deg)` }}
                        >
                          <NotebookCover notebook={notebook} />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span className="folder-ghost">
                      <FolderOpen size={34} strokeWidth={1.5} />
                    </span>
                  )}
                </div>
                <div className="folder-info">
                  <h2>{folder.name}</h2>
                  <p>
                    {items.length} {items.length === 1 ? 'cuaderno' : 'cuadernos'}
                  </p>
                  <div className="folder-actions">
                    <a className="folder-open" href={`#/cuadernos?carpeta=${encodeURIComponent(folder.id)}`}>
                      Ver cuadernos <ArrowRight size={14} aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      className="icon-btn icon-btn-small"
                      aria-label={`Renombrar ${folder.name}`}
                      title="Renombrar carpeta"
                      onClick={() => setEditing(folder)}
                    >
                      <Pencil size={15} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn-small icon-btn-danger"
                      aria-label={`Eliminar ${folder.name}`}
                      title="Eliminar carpeta"
                      onClick={() => setDeleting(folder)}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {unfiled.length > 0 ? (
        <a className="unfiled-link" href="#/cuadernos?carpeta=none">
          <span className="unfiled-icon" aria-hidden="true">
            <FolderOpen size={19} />
          </span>
          <span className="unfiled-text">
            <strong>Sin carpeta</strong>
            <span>
              {unfiled.length} {unfiled.length === 1 ? 'cuaderno suelto' : 'cuadernos sueltos'}
            </span>
          </span>
          <ArrowRight size={17} aria-hidden="true" />
        </a>
      ) : null}

      <FolderDialog
        open={createOpen}
        mode="create"
        onClose={() => setCreateOpen(false)}
        onSubmit={submitCreate}
      />
      <FolderDialog
        open={Boolean(editing)}
        mode="edit"
        folder={editing ?? undefined}
        onClose={() => setEditing(null)}
        onSubmit={submitRename}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        title={deleting ? `¿Eliminar «${deleting.name}»?` : '¿Eliminar la carpeta?'}
        message={
          <p>
            {deleting && notebooksIn(deleting.id).length > 0
              ? `Los ${notebooksIn(deleting.id).length} cuadernos que hay dentro se moverán a «Sin carpeta». `
              : ''}
            La carpeta se eliminará en todos tus dispositivos. Los cuadernos no se borran.
          </p>
        }
        confirmLabel="Eliminar carpeta"
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
