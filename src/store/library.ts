/**
 * Library store — notebooks, pages, folders living in memory and persisted to
 * IndexedDB (fast, structured-clone friendly). Every page carries a monotonic
 * revision + updatedAt so the sync engine can do last-writer-wins per row.
 */
import { create } from 'zustand';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import { nanoid } from 'nanoid';
import type { Folder, ID, Library, Notebook, Page, PdfFile } from '../types';

const LIBRARY_KEY = 'bestnotes.library.v1';
const PDFS_KEY = 'bestnotes.pdfs.v1';

/** Binary attachments (PDFs, audio, covers) live in IndexedDB keyed by id. */
export const pdfBlobs = {
  async get(id: string): Promise<ArrayBuffer | undefined> {
    return idbGet<ArrayBuffer>(`pdf:${id}`);
  },
  async put(id: string, data: ArrayBuffer | Uint8Array): Promise<void> {
    const buf = data instanceof Uint8Array ? data.slice().buffer : data;
    await idbSet(`pdf:${id}`, buf);
  },
  async delete(id: string): Promise<void> {
    await idbSet(`pdf:${id}`, undefined);
  },
};

const emptyLibrary = (): Library => ({ notebooks: {}, pages: {}, folders: {}, pdfs: {} });

export interface LibraryActions {
  hydrate: () => Promise<void>;
  persist: () => Promise<void>;

  createNotebook: (init?: Partial<Notebook> & { pages?: number }) => Notebook;
  updateNotebook: (id: ID, patch: Partial<Notebook>) => void;
  deleteNotebook: (id: ID) => void;
  duplicateNotebook: (id: ID) => Notebook | null;
  openNotebook: (id: ID) => void;
  toggleFavorite: (id: ID) => void;
  addPage: (notebookId: ID, afterPageId?: ID) => Page | null;
  deletePage: (notebookId: ID, pageId: ID) => void;
  duplicatePage: (notebookId: ID, pageId: ID) => void;
  updatePage: (page: Page) => void;
  movePage: (notebookId: ID, from: number, to: number) => void;
  createFolder: (name: string, parentId?: ID | null) => Folder;
  renameFolder: (id: ID, name: string) => void;
  deleteFolder: (id: ID) => void;
  addPdf: (pdf: PdfFile) => void;
  /** Merge rows coming from another device/server (LWW by updatedAt). */
  applyRemote: (payload: Partial<Library>) => number;
}

export type LibraryState = Library & LibraryActions;

export const newId = () => nanoid(12);

export const createPage = (init: Partial<Page> = {}): Page => {
  const now = Date.now();
  return {
    id: newId(),
    kind: 'note',
    paper: 'ruled',
    background: 'white',
    orientation: 'portrait',
    strokes: [],
    texts: [],
    images: [],
    stickers: [],
    createdAt: now,
    updatedAt: now,
    ...init,
  };
};

const pickName = (n: number) => (n === 1 ? 'Cuaderno nuevo' : `Cuaderno nuevo ${n}`);

export const useLibrary = create<LibraryState>((set, get) => {
  const save = () => {
    const { notebooks, pages, folders, pdfs } = get();
    void idbSet(LIBRARY_KEY, { notebooks, pages, folders, pdfs });
  };

  return {
    ...emptyLibrary(),

    hydrate: async () => {
      const saved = await idbGet<Library>(LIBRARY_KEY);
      if (saved) set({ ...saved });
    },

    persist: async () => {
      save();
    },

    createNotebook: (init) => {
      const now = Date.now();
      const pageCount = init?.pages ?? 1;
      const pages: Page[] = Array.from({ length: pageCount }, (_, i) =>
        createPage({
          createdAt: now + i,
          updatedAt: now + i,
        }),
      );
      const nb: Notebook = {
        id: newId(),
        title: init?.title ?? pickName(Object.keys(get().notebooks).length + 1),
        cover: init?.cover ?? { type: 'solid', color: '#F2C94C' },
        favorite: false,
        folderId: init?.folderId ?? null,
        createdAt: now,
        updatedAt: now,
        lastOpenedAt: now,
        pageIds: pages.map((p) => p.id),
      };
      set((s) => ({
        notebooks: { ...s.notebooks, [nb.id]: nb },
        pages: { ...s.pages, ...Object.fromEntries(pages.map((p) => [p.id, p])) },
      }));
      save();
      return nb;
    },

    updateNotebook: (id, patch) => {
      const nb = get().notebooks[id];
      if (!nb) return;
      set((s) => ({ notebooks: { ...s.notebooks, [id]: { ...nb, ...patch, updatedAt: Date.now() } } }));
      save();
    },

    deleteNotebook: (id) => {
      const nb = get().notebooks[id];
      if (!nb) return;
      const pages = { ...get().pages };
      nb.pageIds.forEach((pid) => delete pages[pid]);
      const notebooks = { ...get().notebooks };
      delete notebooks[id];
      set({ notebooks, pages });
      save();
    },

    duplicateNotebook: (id) => {
      const nb = get().notebooks[id];
      if (!nb) return null;
      const now = Date.now();
      const copies: Page[] = nb.pageIds
        .map((pid) => get().pages[pid])
        .filter(Boolean)
        .map((p) => ({ ...p, id: newId(), createdAt: now, updatedAt: now }));
      const copy: Notebook = {
        ...nb,
        id: newId(),
        title: `${nb.title} copia`,
        createdAt: now,
        updatedAt: now,
        pageIds: copies.map((p) => p.id),
      };
      set((s) => ({
        notebooks: { ...s.notebooks, [copy.id]: copy },
        pages: { ...s.pages, ...Object.fromEntries(copies.map((p) => [p.id, p])) },
      }));
      save();
      return copy;
    },

    openNotebook: (id) => {
      const nb = get().notebooks[id];
      if (!nb) return;
      set((s) => ({ notebooks: { ...s.notebooks, [id]: { ...nb, lastOpenedAt: Date.now() } } }));
      save();
    },

    toggleFavorite: (id) => {
      const nb = get().notebooks[id];
      if (!nb) return;
      set((s) => ({ notebooks: { ...s.notebooks, [id]: { ...nb, favorite: !nb.favorite } } }));
      save();
    },

    addPage: (notebookId, afterPageId) => {
      const nb = get().notebooks[notebookId];
      if (!nb) return null;
      const page = createPage({ paper: 'ruled' });
      const idx = afterPageId ? nb.pageIds.indexOf(afterPageId) : nb.pageIds.length - 1;
      const pageIds = nb.pageIds.slice();
      pageIds.splice(idx + 1, 0, page.id);
      set((s) => ({
        pages: { ...s.pages, [page.id]: page },
        notebooks: { ...s.notebooks, [notebookId]: { ...nb, pageIds, updatedAt: Date.now() } },
      }));
      save();
      return page;
    },

    deletePage: (notebookId, pageId) => {
      const nb = get().notebooks[notebookId];
      if (!nb) return;
      const pageIds = nb.pageIds.filter((p) => p !== pageId);
      let pages = { ...get().pages };
      delete pages[pageId];
      // A notebook always keeps at least one page.
      if (pageIds.length === 0) {
        const fresh = createPage();
        pageIds.push(fresh.id);
        pages = { ...pages, [fresh.id]: fresh };
      }
      set({ pages, notebooks: { ...get().notebooks, [notebookId]: { ...nb, pageIds, updatedAt: Date.now() } } });
      save();
    },

    duplicatePage: (notebookId, pageId) => {
      const nb = get().notebooks[notebookId];
      const page = get().pages[pageId];
      if (!nb || !page) return;
      const copy = createPage({ ...page, id: newId(), strokes: [...page.strokes], texts: [...page.texts] });
      const idx = nb.pageIds.indexOf(pageId);
      const pageIds = nb.pageIds.slice();
      pageIds.splice(idx + 1, 0, copy.id);
      set((s) => ({
        pages: { ...s.pages, [copy.id]: copy },
        notebooks: { ...s.notebooks, [notebookId]: { ...nb, pageIds, updatedAt: Date.now() } },
      }));
      save();
    },

    updatePage: (page) => {
      set((s) => ({ pages: { ...s.pages, [page.id]: { ...page, updatedAt: Date.now() } } }));
      save();
    },

    movePage: (notebookId, from, to) => {
      const nb = get().notebooks[notebookId];
      if (!nb) return;
      const pageIds = nb.pageIds.slice();
      const [moved] = pageIds.splice(from, 1);
      pageIds.splice(to, 0, moved);
      set((s) => ({ notebooks: { ...s.notebooks, [notebookId]: { ...nb, pageIds } } }));
      save();
    },

    createFolder: (name, parentId = null) => {
      const folder: Folder = { id: nanoid(10), name, parentId, createdAt: Date.now(), updatedAt: Date.now() };
      set((s) => ({ folders: { ...s.folders, [folder.id]: folder } }));
      save();
      return folder;
    },

    renameFolder: (id, name) => {
      const f = get().folders[id];
      if (!f) return;
      set((s) => ({ folders: { ...s.folders, [id]: { ...f, name, updatedAt: Date.now() } } }));
      save();
    },

    deleteFolder: (id) => {
      const folders = { ...get().folders };
      const collect = (fid: string): string[] => [fid, ...Object.values(folders).filter((f) => f.parentId === fid).flatMap((f) => collect(f.id))];
      const ids = collect(id);
      ids.forEach((i) => delete folders[i]);
      const notebooks = { ...get().notebooks };
      Object.values(notebooks).forEach((nb) => {
        if (nb.folderId && ids.includes(nb.folderId)) notebooks[nb.id] = { ...nb, folderId: null };
      });
      set({ folders, notebooks });
      save();
    },

    addPdf: (pdf) => {
      set((s) => ({ pdfs: { ...s.pdfs, [pdf.id]: pdf } }));
      save();
    },

    applyRemote: (payload) => {
      let changed = 0;
      const merge = <T extends { updatedAt: number }>(local: Record<string, T>, remote: Record<string, T> | undefined) => {
        const next = { ...local };
        for (const [id, row] of Object.entries(remote ?? {})) {
          const existing = next[id];
          if (!existing || row.updatedAt >= existing.updatedAt) {
            next[id] = row;
            changed++;
          }
        }
        return next;
      };
      const s = get();
      const notebooks = merge(s.notebooks, payload.notebooks);
      const pages = merge(s.pages, payload.pages);
      const folders = merge(s.folders, payload.folders);
      const pdfs = merge(s.pdfs, payload.pdfs);
      set({ notebooks, pages, folders, pdfs });
      save();
      return changed;
    },
  };
});

/** Helpers used by views */
export const sortedNotebooks = (notebooks: Record<ID, Notebook>) =>
  Object.values(notebooks).sort((a, b) => {
    if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
    return b.lastOpenedAt - a.lastOpenedAt;
  });

export const exportLibrary = async (): Promise<{ library: Library; blobs: Record<string, string> }> => {
  const { notebooks, pages, folders, pdfs } = useLibrary.getState();
  const blobs: Record<string, string> = {};
  for (const id of Object.keys(pdfs)) {
    const data = await pdfBlobs.get(id);
    if (data) blobs[id] = arrayBufferToBase64(data);
  }
  return { library: { notebooks, pages, folders, pdfs }, blobs };
};

export const arrayBufferToBase64 = (buf: ArrayBuffer) => {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
};

export const base64ToArrayBuffer = (b64: string) => {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
};
