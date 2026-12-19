import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Check, FolderOpen } from 'lucide-react';
import type { CoverStyle, Folder, Notebook } from '../types';
import { COVER_PRESETS, DEFAULT_COVER, NotebookCover, coverCss, coverKey } from './NotebookCover';
import { Modal } from './ui';

export interface NotebookDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  notebook?: Notebook;
  folders: Folder[];
  defaultFolderId?: string | null;
  busy?: boolean;
  onClose: () => void;
  onSubmit: (input: { title: string; cover: CoverStyle; folderId: string | null }) => void;
}

export function NotebookDialog({
  open,
  mode,
  notebook,
  folders,
  defaultFolderId = null,
  busy = false,
  onClose,
  onSubmit,
}: NotebookDialogProps) {
  const [title, setTitle] = useState('');
  const [cover, setCover] = useState<CoverStyle>(DEFAULT_COVER);
  const [folderId, setFolderId] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const folderIdInput = useId();

  useEffect(() => {
    if (!open) return;
    setTitle(notebook?.title ?? '');
    setCover(notebook?.cover ?? DEFAULT_COVER);
    setFolderId(notebook?.folderId ?? defaultFolderId ?? '');
    setError(null);
  }, [open, notebook, defaultFolderId]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => titleRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [open]);

  const sortedFolders = [...folders].sort((a, b) => a.name.localeCompare(b.name, 'es'));

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const clean = title.trim();
    if (!clean) {
      setError('Ponle un título al cuaderno.');
      titleRef.current?.focus();
      return;
    }
    onSubmit({ title: clean, cover, folderId: folderId || null });
  };

  const previewNotebook: Pick<Notebook, 'title' | 'cover'> = { title: title.trim() || 'Mi cuaderno', cover };
  const selectedKey = coverKey(cover);

  return (
    <Modal
      open={open}
      title={mode === 'create' ? 'Nuevo cuaderno' : 'Editar cuaderno'}
      description={
        mode === 'create'
          ? 'Elige un título y una portada. Se crea con una página en blanco lista para escribir.'
          : 'Cambia el título, la portada o la carpeta. Se sincroniza con tus apps.'
      }
      onClose={onClose}
      busy={busy}
    >
      <form className="dialog-form" onSubmit={submit} noValidate>
        <div className="notebook-dialog-grid">
          <div className="notebook-dialog-preview" aria-hidden="true">
            <NotebookCover notebook={previewNotebook} />
            <span className="preview-caption">Vista previa</span>
          </div>

          <div className="dialog-fields">
            <div className="field">
              <label htmlFor={titleId}>Título</label>
              <input
                id={titleId}
                ref={titleRef}
                name="title"
                type="text"
                value={title}
                maxLength={80}
                placeholder="p. ej. Biología · Tema 4"
                autoComplete="off"
                onChange={(event) => {
                  setTitle(event.target.value);
                  if (error) setError(null);
                }}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${titleId}-error` : undefined}
                disabled={busy}
              />
              {error ? (
                <p className="field-error" id={`${titleId}-error`}>
                  {error}
                </p>
              ) : null}
            </div>

            <fieldset className="cover-field">
              <legend>Portada</legend>
              <div className="cover-swatches" role="group" aria-label="Color y estampado de la portada">
                {COVER_PRESETS.map((preset) => {
                  const selected = selectedKey === coverKey(preset.cover);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`cover-swatch${selected ? ' is-selected' : ''}`}
                      style={coverCss(preset.cover)}
                      aria-label={preset.label}
                      aria-pressed={selected}
                      title={preset.label}
                      onClick={() => setCover(preset.cover)}
                      disabled={busy}
                    >
                      {selected ? <Check size={16} aria-hidden="true" /> : null}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="field">
              <label htmlFor={folderIdInput}>Carpeta</label>
              <select
                id={folderIdInput}
                name="folder"
                value={folderId}
                onChange={(event) => setFolderId(event.target.value)}
                disabled={busy}
              >
                <option value="">Sin carpeta</option>
                {sortedFolders.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folder.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <span className="spinner spinner-light" aria-hidden="true" /> : null}
            {mode === 'create' ? 'Crear cuaderno' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export interface FolderDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  folder?: Folder;
  busy?: boolean;
  onClose: () => void;
  onSubmit: (name: string) => void;
}

export function FolderDialog({ open, mode, folder, busy = false, onClose, onSubmit }: FolderDialogProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fieldId = useId();

  useEffect(() => {
    if (!open) return;
    setName(folder?.name ?? '');
    setError(null);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [open, folder]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const clean = name.trim();
    if (!clean) {
      setError('Escribe un nombre para la carpeta.');
      inputRef.current?.focus();
      return;
    }
    onSubmit(clean);
  };

  return (
    <Modal
      open={open}
      title={mode === 'create' ? 'Nueva carpeta' : 'Renombrar carpeta'}
      description={
        mode === 'create'
          ? 'Agrupa tus cuadernos por asignatura o proyecto. La carpeta viaja a todas tus apps.'
          : 'El nuevo nombre se sincroniza con tus dispositivos.'
      }
      onClose={onClose}
      busy={busy}
      size="sm"
    >
      <form className="dialog-form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor={fieldId}>Nombre de la carpeta</label>
          <input
            id={fieldId}
            ref={inputRef}
            name="folderName"
            type="text"
            value={name}
            maxLength={48}
            placeholder="p. ej. Biología"
            autoComplete="off"
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError(null);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${fieldId}-error` : undefined}
            disabled={busy}
          />
          {error ? (
            <p className="field-error" id={`${fieldId}-error`}>
              {error}
            </p>
          ) : null}
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <span className="spinner spinner-light" aria-hidden="true" /> : null}
            {mode === 'create' ? 'Crear carpeta' : 'Guardar nombre'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function FolderIconBadge() {
  return (
    <span className="folder-badge" aria-hidden="true">
      <FolderOpen size={18} />
    </span>
  );
}
