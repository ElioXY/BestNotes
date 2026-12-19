import { useEffect, useRef, useState } from 'react';
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { Logo } from '../components/Logo';
import type { CoverStyle, Folder, Library, Notebook, Page, TextItem } from '../types';
import {
  DEFAULT_SYNC_SERVER,
  SyncApiError,
  bytesToBase64String,
  base64ToBytes,
  fetchBlob,
  logoutSession,
  pullChanges,
  pushChanges,
  putBlob,
} from './api';
import AuthScreen from './AuthScreen';
import type { SyncController, SyncResultSummary, ToastItem, ToastTone } from './controller';
import Dashboard from './Dashboard';
import {
  buildPushPayload,
  clearCache,
  clearSession,
  countPushPayload,
  emptyLibrary,
  loadCache,
  loadPreferences,
  loadSession,
  loadTheme,
  mergeRemote,
  mergeTombstones,
  pendingChanges,
  reconcilePushPayload,
  sanitizeLibrary,
  saveCache,
  savePreferences,
  saveSession,
  saveTheme,
  stampAfter,
  uid,
  type ActivityEntry,
  type ActivityKind,
  type CacheSnapshot,
  type Session,
  type ThemeChoice,
} from './library';

type Phase = 'auth' | 'connecting' | 'app';

interface SyncOptions {
  manual?: boolean;
  sessionEvent?: 'login' | 'register' | 'restore';
}

function hasCacheContent(cache: CacheSnapshot | null): boolean {
  if (!cache) return false;
  const lib = cache.library;
  return (
    cache.lastSyncedAt > 0 ||
    Object.keys(lib.notebooks).length > 0 ||
    Object.keys(lib.pages).length > 0 ||
    Object.keys(lib.folders).length > 0 ||
    Object.keys(lib.pdfs).length > 0
  );
}

function applyTheme(theme: ThemeChoice): void {
  document.documentElement.dataset.theme = theme;
  const meta = document.getElementById('theme-color');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#14110D' : '#F4ECDD');
}

function LoadingScreen({ label }: { label: string }) {
  return (
    <div className="loading-page" role="status" aria-live="polite">
      <div className="loading-card">
        <Logo size={54} />
        <p className="loading-tag">BestNotes Sync</p>
        <h1>{label}</h1>
        <p>El servidor puede tardar unos segundos en despertar. En cuanto responda, tus apuntes estarán aquí.</p>
        <span className="loading-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      </div>
    </div>
  );
}

export default function App() {
  const [boot] = useState(() => {
    const stored = loadSession();
    const prefs = loadPreferences();
    const cache = stored ? loadCache(stored.serverUrl, stored.email) : null;
    return { stored, prefs, cache };
  });

  const [theme, setTheme] = useState<ThemeChoice>(() => loadTheme());
  const [phase, setPhase] = useState<Phase>(() => {
    if (!boot.stored) return 'auth';
    return hasCacheContent(boot.cache) ? 'app' : 'connecting';
  });
  const [session, setSession] = useState<Session | null>(() => boot.stored);

  const sessionRef = useRef<Session | null>(boot.stored);
  const libraryRef = useRef<Library>(boot.cache?.library ?? emptyLibrary());
  const [library, setLibrary] = useState<Library>(libraryRef.current);
  const activityRef = useRef<ActivityEntry[]>(boot.cache?.activity ?? []);
  const [activity, setActivity] = useState<ActivityEntry[]>(activityRef.current);
  const lastSyncedAtRef = useRef<number>(boot.cache?.lastSyncedAt ?? 0);
  const [lastSyncedAt, setLastSyncedAt] = useState<number>(lastSyncedAtRef.current);

  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<SyncResultSummary | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [authEmail, setAuthEmail] = useState(() => boot.stored?.email ?? boot.prefs.email);
  const [authServer, setAuthServer] = useState(
    () => boot.stored?.serverUrl ?? (boot.prefs.serverUrl || DEFAULT_SYNC_SERVER),
  );
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authServerOpen, setAuthServerOpen] = useState(false);

  const syncingRef = useRef(false);
  const syncRequestedRef = useRef(false);
  const mutationSeqRef = useRef(0);
  const backupBusyRef = useRef(false);
  const storageWarnedRef = useRef(false);
  const persistTimerRef = useRef<number | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const toastSeqRef = useRef(0);
  const doSyncRef = useRef<(options?: SyncOptions) => Promise<void>>(async () => {});

  // -------------------------------------------------------------------------
  // Local cache and toasts
  // -------------------------------------------------------------------------

  const persistNow = () => {
    if (persistTimerRef.current) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    const currentSession = sessionRef.current;
    if (!currentSession) return;
    const ok = saveCache(currentSession.serverUrl, currentSession.email, {
      library: libraryRef.current,
      lastSyncedAt: lastSyncedAtRef.current,
      activity: activityRef.current,
    });
    if (!ok && !storageWarnedRef.current) {
      storageWarnedRef.current = true;
      setToasts((prev) => [
        ...prev.slice(-2),
        {
          id: ++toastSeqRef.current,
          tone: 'info',
          message: 'El navegador no tiene espacio para guardar la copia local. Los cambios siguen en memoria y se enviarán al servidor.',
        },
      ]);
    }
  };

  const schedulePersist = () => {
    if (persistTimerRef.current) return;
    persistTimerRef.current = window.setTimeout(() => {
      persistTimerRef.current = null;
      persistNow();
    }, 300);
  };

  const notify = (message: string, tone: ToastTone = 'info') => {
    const id = ++toastSeqRef.current;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(
      () => setToasts((prev) => prev.filter((toast) => toast.id !== id)),
      tone === 'error' ? 6500 : 4300,
    );
  };

  const dismissToast = (id: number) => setToasts((prev) => prev.filter((toast) => toast.id !== id));

  const addActivity = (kind: ActivityKind, text: string) => {
    const entry: ActivityEntry = { id: uid(), at: Date.now(), kind, text };
    const next = [entry, ...activityRef.current].slice(0, 40);
    activityRef.current = next;
    setActivity(next);
    schedulePersist();
  };

  const applyLibraryState = (next: Library) => {
    libraryRef.current = next;
    setLibrary(next);
    schedulePersist();
  };

  const commitLibrary = (next: Library) => {
    mutationSeqRef.current += 1;
    applyLibraryState(next);
  };

  // -------------------------------------------------------------------------
  // Sync engine
  // -------------------------------------------------------------------------

  const expireSession = (message: string) => {
    persistNow();
    const current = sessionRef.current;
    if (current) clearSession();
    sessionRef.current = null;
    setSession(null);
    setSyncing(false);
    syncingRef.current = false;
    setAuthNotice(message);
    setAuthServerOpen(false);
    setPhase('auth');
  };

  const syncNowInternal = async (options: SyncOptions = {}) => {
    const s = sessionRef.current;
    if (!s) return;
    if (syncingRef.current) {
      if (options.manual) syncRequestedRef.current = true;
      return;
    }
    syncingRef.current = true;
    setSyncing(true);
    setSyncError(null);
    const startSeq = mutationSeqRef.current;
    const since = lastSyncedAtRef.current;

    try {
      const pull = await pullChanges(s.serverUrl, s.token, since);
      if (sessionRef.current !== s) return;

      const localAtMerge = libraryRef.current;
      const merged = mergeRemote(localAtMerge, pull);
      const rawPending = buildPushPayload(localAtMerge, since);
      const payload = reconcilePushPayload(rawPending.payload, merged.library);
      const sent = countPushPayload(payload);

      let received = merged.received;
      applyLibraryState(merged.library);

      let serverTime = Number(pull.serverTime) || Date.now();
      let hadConflicts = false;

      if (sent > 0) {
        const pushRes = await pushChanges(s.serverUrl, s.token, payload);
        if (sessionRef.current !== s) return;
        serverTime = Math.max(serverTime, Number(pushRes.serverTime) || 0);
        hadConflicts = Object.values(pushRes.conflicts ?? {}).some(
          (ids) => Array.isArray(ids) && ids.length > 0,
        );
      }

      if (hadConflicts) {
        const again = await pullChanges(s.serverUrl, s.token, since);
        if (sessionRef.current !== s) return;
        const remerged = mergeRemote(libraryRef.current, again);
        received += remerged.received;
        serverTime = Math.max(serverTime, Number(again.serverTime) || 0);
        applyLibraryState(remerged.library);
      }

      let finalSince = serverTime;
      if (mutationSeqRef.current !== startSeq) {
        // Local edits landed while the request was in flight. Keep the old cursor and sync again.
        finalSince = since;
        scheduleSync(400);
      }
      lastSyncedAtRef.current = finalSince;
      setLastSyncedAt(finalSince);
      setLastResult({ received, sent });
      setSyncError(null);
      persistNow();

      if (options.sessionEvent) {
        const total = Object.keys(libraryRef.current.notebooks).length;
        const prefix =
          options.sessionEvent === 'register'
            ? 'Cuenta creada'
            : options.sessionEvent === 'login'
              ? 'Sesión iniciada'
              : 'Sesión recuperada';
        addActivity(
          'sync',
          `${prefix}. Biblioteca conectada con ${total} ${total === 1 ? 'cuaderno' : 'cuadernos'}.`,
        );
      } else if (options.manual) {
        if (received === 0 && sent === 0) addActivity('sync', 'Sincronización manual: todo estaba al día.');
        else addActivity('sync', `Sincronización manual: ${received} recibidos, ${sent} enviados.`);
      } else if (received > 0 || sent > 0) {
        addActivity('sync', `Sincronización automática: ${received} recibidos, ${sent} enviados.`);
      }

      if (options.manual) {
        notify(
          received === 0 && sent === 0
            ? 'Todo estaba al día.'
            : `Sincronizado · ${received} ${received === 1 ? 'recibido' : 'recibidos'}, ${sent} ${sent === 1 ? 'enviado' : 'enviados'}.`,
          'ok',
        );
      }
    } catch (error) {
      if (error instanceof SyncApiError && error.status === 401) {
        if (options.manual) notify('Tu sesión caducó. Vuelve a entrar.', 'error');
        expireSession('Tu sesión caducó. Vuelve a entrar con tu correo y contraseña.');
        return;
      }
      const message = error instanceof Error ? error.message : 'No se pudo sincronizar.';
      setSyncError(message);
      if (options.manual) notify(message, 'error');
    } finally {
      syncingRef.current = false;
      setSyncing(false);
      if (syncRequestedRef.current) {
        syncRequestedRef.current = false;
        window.setTimeout(() => void doSyncRef.current({}), 0);
      }
    }
  };

  doSyncRef.current = syncNowInternal;

  const scheduleSync = (delay = 900) => {
    if (!sessionRef.current) return;
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void doSyncRef.current({});
    }, delay);
  };

  // -------------------------------------------------------------------------
  // Entering the dashboard and session events
  // -------------------------------------------------------------------------

  const enterApp = async (nextSession: Session, mode: 'login' | 'register' | 'restore') => {
    saveSession(nextSession);
    const cache = loadCache(nextSession.serverUrl, nextSession.email);
    sessionRef.current = nextSession;
    setSession(nextSession);
    setAuthEmail(nextSession.email);
    setAuthServer(nextSession.serverUrl);
    savePreferences({ email: nextSession.email, serverUrl: nextSession.serverUrl });
    setAuthNotice(null);
    setAuthServerOpen(false);

    libraryRef.current = cache?.library ?? emptyLibrary();
    setLibrary(libraryRef.current);
    activityRef.current = cache?.activity ?? [];
    setActivity(activityRef.current);
    lastSyncedAtRef.current = cache?.lastSyncedAt ?? 0;
    setLastSyncedAt(lastSyncedAtRef.current);
    setLastResult(null);
    setSyncError(null);

    const cached = hasCacheContent(cache);
    setPhase(cached ? 'app' : 'connecting');
    await doSyncRef.current({ sessionEvent: mode });
    if (sessionRef.current === nextSession) setPhase('app');
  };

  const handleAuthenticated = (nextSession: Session, mode: 'login' | 'register') => {
    void enterApp(nextSession, mode);
  };

  // -------------------------------------------------------------------------
  // Local mutations (native-compatible rows)
  // -------------------------------------------------------------------------

  const createNotebook = (input: { title: string; cover: CoverStyle; folderId: string | null }): Notebook => {
    const current = libraryRef.current;
    const now = stampAfter(lastSyncedAtRef.current);
    const pageId = uid();
    const notebookId = uid();
    const folderId = input.folderId && current.folders[input.folderId] ? input.folderId : null;
    const page: Page = {
      id: pageId,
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
    };
    const notebook: Notebook = {
      id: notebookId,
      title: input.title.trim() || 'Cuaderno nuevo',
      cover: input.cover,
      favorite: false,
      folderId,
      createdAt: now,
      updatedAt: now,
      lastOpenedAt: now,
      pageIds: [pageId],
    };
    commitLibrary({
      ...current,
      notebooks: { ...current.notebooks, [notebookId]: notebook },
      pages: { ...current.pages, [pageId]: page },
    });
    addActivity('notebook', `Cuaderno «${notebook.title}» creado.`);
    scheduleSync();
    return notebook;
  };

  const updateNotebook = (
    id: string,
    patch: Partial<Pick<Notebook, 'title' | 'cover' | 'favorite' | 'folderId'>>,
  ) => {
    const current = libraryRef.current;
    const previous = current.notebooks[id];
    if (!previous) return;
    const now = stampAfter(lastSyncedAtRef.current, Number(previous.updatedAt) || 0);
    const next: Notebook = { ...previous, ...patch, updatedAt: now };
    if (patch.folderId !== undefined && patch.folderId !== null && !current.folders[patch.folderId]) {
      next.folderId = null;
    }
    commitLibrary({ ...current, notebooks: { ...current.notebooks, [id]: next } });

    if (patch.title !== undefined && patch.title !== previous.title) {
      addActivity('notebook', `Cuaderno renombrado a «${next.title}».`);
    } else if (patch.folderId !== undefined && patch.folderId !== previous.folderId) {
      const folderName = next.folderId ? current.folders[next.folderId]?.name : undefined;
      addActivity('notebook', folderName ? `«${next.title}» movido a «${folderName}».` : `«${next.title}» movido a «Sin carpeta».`);
    }
    scheduleSync();
  };

  const deleteNotebook = (id: string) => {
    const current = libraryRef.current;
    const notebook = current.notebooks[id];
    if (!notebook) return;
    const pageIds = Array.isArray(notebook.pageIds) ? notebook.pageIds : [];
    // The tombstone must be newer than the rows it removes, even if another
    // device edited them with a clock that runs ahead.
    const newest = Math.max(
      Number(notebook.updatedAt) || 0,
      ...pageIds.map((pageId) => Number(current.pages[pageId]?.updatedAt) || 0),
    );
    const now = stampAfter(lastSyncedAtRef.current, newest);
    const notebooks = { ...current.notebooks };
    delete notebooks[id];
    const pages = { ...current.pages };
    const deletedPages = { ...(current.deleted?.pages ?? {}) };
    for (const pageId of pageIds) {
      if (pages[pageId]) {
        delete pages[pageId];
        deletedPages[pageId] = now;
      }
    }
    const deleted = mergeTombstones(current.deleted, {});
    deleted.notebooks = { ...(deleted.notebooks ?? {}), [id]: now };
    if (Object.keys(deletedPages).length) deleted.pages = deletedPages;
    commitLibrary({ ...current, notebooks, pages, deleted });
    addActivity('notebook', `Cuaderno «${notebook.title}» eliminado.`);
    scheduleSync();
  };

  const addPage = (notebookId: string): Page | null => {
    const current = libraryRef.current;
    const notebook = current.notebooks[notebookId];
    if (!notebook) return null;
    const now = stampAfter(lastSyncedAtRef.current, Number(notebook.updatedAt) || 0);
    const page: Page = {
      id: uid(),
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
    };
    const updatedNotebook: Notebook = {
      ...notebook,
      pageIds: [...(Array.isArray(notebook.pageIds) ? notebook.pageIds : []), page.id],
      updatedAt: now,
    };
    commitLibrary({
      ...current,
      notebooks: { ...current.notebooks, [notebookId]: updatedNotebook },
      pages: { ...current.pages, [page.id]: page },
    });
    addActivity('page', `Página añadida a «${notebook.title}».`);
    scheduleSync();
    return page;
  };

  const updatePageText = (pageId: string, text: string) => {
    const current = libraryRef.current;
    const previous = current.pages[pageId];
    if (!previous) return;
    const previousTexts = Array.isArray(previous.texts) ? previous.texts : [];
    if (previousTexts.length > 1 || previous.kind === 'pdf' || previous.pencilData) return;

    const oldText = previousTexts[0]?.text ?? '';
    if (oldText === text) return;

    const now = stampAfter(lastSyncedAtRef.current, Number(previous.updatedAt) || 0);
    let nextTexts: TextItem[] = [];
    if (text.length > 0) {
      const existing = previousTexts[0];
      nextTexts = [
        existing
          ? { ...existing, text }
          : {
              id: uid(),
              x: 130,
              y: 170,
              width: 980,
              text,
              fontSize: 46,
              color: '#241C14',
              font: 'system',
            },
      ];
    }
    const nextPage: Page = { ...previous, texts: nextTexts, updatedAt: now };
    commitLibrary({ ...current, pages: { ...current.pages, [pageId]: nextPage } });
    scheduleSync(1200);
  };

  const deletePage = (notebookId: string, pageId: string) => {
    const current = libraryRef.current;
    const notebook = current.notebooks[notebookId];
    const page = current.pages[pageId];
    if (!notebook || !page) return;
    const pageIds = Array.isArray(notebook.pageIds) ? notebook.pageIds : [];
    if (pageIds.length <= 1) return;
    const now = stampAfter(
      lastSyncedAtRef.current,
      Math.max(Number(page.updatedAt) || 0, Number(notebook.updatedAt) || 0),
    );
    const pages = { ...current.pages };
    delete pages[pageId];
    const updatedNotebook: Notebook = {
      ...notebook,
      pageIds: pageIds.filter((id) => id !== pageId),
      updatedAt: now,
    };
    const deleted = mergeTombstones(current.deleted, {});
    deleted.pages = { ...(deleted.pages ?? {}), [pageId]: now };
    commitLibrary({
      ...current,
      pages,
      notebooks: { ...current.notebooks, [notebookId]: updatedNotebook },
      deleted,
    });
    addActivity('page', `Página eliminada de «${notebook.title}».`);
    scheduleSync();
  };

  const createFolder = (name: string) => {
    const current = libraryRef.current;
    const now = stampAfter(lastSyncedAtRef.current);
    const folder: Folder = {
      id: uid(),
      name: name.trim() || 'Carpeta',
      parentId: null,
      createdAt: now,
      updatedAt: now,
    };
    commitLibrary({ ...current, folders: { ...current.folders, [folder.id]: folder } });
    addActivity('folder', `Carpeta «${folder.name}» creada.`);
    scheduleSync();
  };

  const renameFolder = (id: string, name: string) => {
    const current = libraryRef.current;
    const previous = current.folders[id];
    if (!previous) return;
    const now = stampAfter(lastSyncedAtRef.current, Number(previous.updatedAt) || 0);
    const next: Folder = { ...previous, name: name.trim() || previous.name, updatedAt: now };
    commitLibrary({ ...current, folders: { ...current.folders, [id]: next } });
    addActivity('folder', `Carpeta renombrada a «${next.name}».`);
    scheduleSync();
  };

  const deleteFolder = (id: string) => {
    const current = libraryRef.current;
    const folder = current.folders[id];
    if (!folder) return;
    const inside = Object.values(current.notebooks).filter((notebook) => notebook.folderId === id);
    const newest = Math.max(
      Number(folder.updatedAt) || 0,
      ...inside.map((notebook) => Number(notebook.updatedAt) || 0),
    );
    const now = stampAfter(lastSyncedAtRef.current, newest);
    const folders = { ...current.folders };
    delete folders[id];
    const notebooks = { ...current.notebooks };
    for (const notebook of inside) {
      notebooks[notebook.id] = { ...notebook, folderId: null, updatedAt: now };
    }
    const deleted = mergeTombstones(current.deleted, {});
    deleted.folders = { ...(deleted.folders ?? {}), [id]: now };
    commitLibrary({ ...current, folders, notebooks, deleted });
    addActivity('folder', `Carpeta «${folder.name}» eliminada.`);
    scheduleSync();
  };

  // -------------------------------------------------------------------------
  // Backups
  // -------------------------------------------------------------------------

  const exportBackup = async () => {
    const s = sessionRef.current;
    if (!s || backupBusyRef.current) return;
    backupBusyRef.current = true;
    setBackupBusy(true);
    try {
      const current = libraryRef.current;
      const blobs: Record<string, string> = {};
      let skipped = 0;
      let totalBytes = 0;
      for (const pdf of Object.values(current.pdfs)) {
        try {
          const blob = await fetchBlob(s.serverUrl, s.token, pdf.id);
          const bytes = new Uint8Array(await blob.arrayBuffer());
          if (totalBytes + bytes.byteLength > 60 * 1024 * 1024) {
            skipped++;
            continue;
          }
          blobs[pdf.id] = bytesToBase64String(bytes);
          totalBytes += bytes.byteLength;
        } catch {
          skipped++;
        }
      }
      const payload = { version: 1, exportedAt: Date.now(), library: current, blobs };
      const file = new Blob([JSON.stringify(payload)], { type: 'application/json' });
      const url = URL.createObjectURL(file);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `BestNotes-${new Date().toISOString().slice(0, 10)}.bestnotes`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 3000);

      const count = Object.keys(current.notebooks).length;
      addActivity(
        'export',
        `Copia exportada con ${count} ${count === 1 ? 'cuaderno' : 'cuadernos'}${skipped > 0 ? ` · ${skipped} PDF no incluidos` : ''}.`,
      );
      notify(
        skipped > 0
          ? `Copia exportada. ${skipped === 1 ? 'Un PDF no se pudo incluir' : `${skipped} PDF no se pudieron incluir`}.`
          : 'Copia exportada como archivo .bestnotes.',
        skipped > 0 ? 'info' : 'ok',
      );
    } catch (error) {
      notify(error instanceof Error ? error.message : 'No se pudo exportar la copia.', 'error');
    } finally {
      backupBusyRef.current = false;
      setBackupBusy(false);
    }
  };

  const importBackup = async (file: File) => {
    const s = sessionRef.current;
    if (!s || backupBusyRef.current) return;
    if (file.size > 120 * 1024 * 1024) {
      notify('El archivo es demasiado grande para importarlo desde el navegador.', 'error');
      return;
    }
    backupBusyRef.current = true;
    setBackupBusy(true);
    try {
      let parsed: unknown;
      try {
        parsed = JSON.parse(await file.text());
      } catch {
        notify('El archivo no contiene una copia válida de BestNotes.', 'error');
        return;
      }
      if (!parsed || typeof parsed !== 'object') {
        notify('El archivo no contiene una copia válida de BestNotes.', 'error');
        return;
      }
      const raw = parsed as Record<string, unknown>;
      const librarySource = raw.library ?? parsed;
      const imported = sanitizeLibrary(librarySource);
      const rawBlobs = raw.blobs && typeof raw.blobs === 'object' ? (raw.blobs as Record<string, unknown>) : {};
      const hasRows =
        Object.keys(imported.notebooks).length > 0 ||
        Object.keys(imported.pages).length > 0 ||
        Object.keys(imported.folders).length > 0 ||
        Object.keys(imported.pdfs).length > 0;
      if (!hasRows && !Object.keys(rawBlobs).length) {
        notify('El archivo no contiene una copia válida de BestNotes.', 'error');
        return;
      }

      const current = libraryRef.current;
      const now = stampAfter(lastSyncedAtRef.current);
      const next: Library = {
        notebooks: { ...current.notebooks },
        pages: { ...current.pages },
        folders: { ...current.folders },
        pdfs: { ...current.pdfs },
        deleted: mergeTombstones(current.deleted, {}),
      };
      let importedCount = 0;

      for (const kind of ['notebooks', 'pages', 'folders', 'pdfs'] as const) {
        const incoming = imported[kind] as unknown as Record<string, Record<string, unknown>>;
        const target = next[kind] as unknown as Record<string, Record<string, unknown>>;
        for (const [id, row] of Object.entries(incoming)) {
          if (!row || typeof row !== 'object') continue;
          const rowAt = Number(row.updatedAt) || 0;
          const tombstone = current.deleted?.[kind]?.[id] ?? 0;
          if (tombstone > 0 && tombstone >= rowAt) continue;
          const existing = target[id];
          if (existing && (Number(existing.updatedAt) || 0) >= rowAt) continue;
          target[id] = { ...row, id, updatedAt: now };
          importedCount++;
        }
      }

      let blobsUploaded = 0;
      let blobsFailed = 0;
      for (const [id, value] of Object.entries(rawBlobs)) {
        if (typeof value !== 'string' || !value) continue;
        if (!next.pdfs[id]) continue;
        try {
          await putBlob(s.serverUrl, s.token, id, base64ToBytes(value));
          blobsUploaded++;
        } catch (error) {
          if (error instanceof SyncApiError && error.status === 401) {
            expireSession('Tu sesión caducó. Vuelve a entrar con tu correo y contraseña.');
            return;
          }
          blobsFailed++;
        }
      }

      if (importedCount > 0) commitLibrary(next);
      const parts: string[] = [];
      if (importedCount > 0) parts.push(`${importedCount} ${importedCount === 1 ? 'elemento nuevo' : 'elementos nuevos'}`);
      if (blobsUploaded > 0) parts.push(`${blobsUploaded} ${blobsUploaded === 1 ? 'PDF' : 'PDF'}`);
      if (blobsFailed > 0) parts.push(`${blobsFailed} PDF con error`);

      if (importedCount === 0 && blobsUploaded === 0) {
        notify(
          blobsFailed > 0
            ? 'No se pudo subir ningún PDF de la copia. Revisa la conexión.'
            : 'La copia no tenía elementos nuevos que importar.',
          blobsFailed > 0 ? 'error' : 'info',
        );
        return;
      }

      addActivity('import', `Copia importada: ${parts.join(' · ')}.`);
      notify(`Copia importada: ${parts.join(' · ')}. Se está enviando a tu nube.`, blobsFailed > 0 ? 'info' : 'ok');
      if (importedCount > 0) scheduleSync(200);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'No se pudo importar la copia.', 'error');
    } finally {
      backupBusyRef.current = false;
      setBackupBusy(false);
    }
  };

  // -------------------------------------------------------------------------
  // Session controls
  // -------------------------------------------------------------------------

  const resetSessionState = () => {
    clearSession();
    sessionRef.current = null;
    setSession(null);
    libraryRef.current = emptyLibrary();
    setLibrary(emptyLibrary());
    activityRef.current = [];
    setActivity([]);
    lastSyncedAtRef.current = 0;
    setLastSyncedAt(0);
    setLastResult(null);
    setSyncError(null);
    setSyncing(false);
  };

  const logout = async () => {
    const s = sessionRef.current;
    if (!s) return;
    await logoutSession(s.serverUrl, s.token);
    clearCache(s.serverUrl, s.email);
    resetSessionState();
    setAuthNotice(null);
    setAuthServerOpen(false);
    setPhase('auth');
  };

  const switchServer = async () => {
    const s = sessionRef.current;
    if (!s) return;
    await logoutSession(s.serverUrl, s.token);
    clearCache(s.serverUrl, s.email);
    resetSessionState();
    setAuthEmail(s.email);
    setAuthServer(s.serverUrl);
    savePreferences({ email: s.email, serverUrl: s.serverUrl });
    setAuthNotice('Escribe la URL del nuevo servidor y vuelve a entrar con tu cuenta.');
    setAuthServerOpen(true);
    setPhase('auth');
  };

  // -------------------------------------------------------------------------
  // Lifecycle: theme, initial sync, auto-sync, persistence
  // -------------------------------------------------------------------------

  useEffect(() => {
    applyTheme(theme);
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') persistNow();
    };
    window.addEventListener('pagehide', persistNow);
    document.addEventListener('visibilitychange', onHide);

    if (boot.stored) {
      if (hasCacheContent(boot.cache)) {
        void doSyncRef.current({});
      } else {
        void doSyncRef.current({ sessionEvent: 'restore' }).finally(() => {
          if (sessionRef.current === boot.stored) setPhase('app');
        });
      }
    }

    return () => {
      window.removeEventListener('pagehide', persistNow);
      document.removeEventListener('visibilitychange', onHide);
      if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
      persistNow();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase !== 'app' || !session) return;
    const tick = () => {
      if (document.visibilityState === 'visible' && sessionRef.current) void doSyncRef.current({});
    };
    const timer = window.setInterval(tick, 30_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', tick);
    };
  }, [phase, session]);

  const pending = pendingChanges(library, lastSyncedAt);

  const controller: SyncController | null = session
    ? {
        session,
        library,
        activity,
        lastSyncedAt,
        pending,
        syncing,
        syncError,
        lastResult,
        backupBusy,
        syncNow: (manual = false) => doSyncRef.current({ manual }),
        notify,
        createNotebook,
        updateNotebook,
        deleteNotebook,
        addPage,
        updatePageText,
        deletePage,
        createFolder,
        renameFolder,
        deleteFolder,
        importBackup,
        exportBackup,
        logout,
        switchServer,
      }
    : null;

  return (
    <>
      {phase === 'connecting' && session ? (
        <LoadingScreen label="Sincronizando tus apuntes…" />
      ) : phase === 'app' && controller ? (
        <Dashboard
          controller={controller}
          theme={theme}
          onToggleTheme={() => setTheme((value) => (value === 'dark' ? 'light' : 'dark'))}
        />
      ) : (
        <AuthScreen
          initialEmail={authEmail}
          initialServer={authServer}
          notice={authNotice}
          forceServerOpen={authServerOpen}
          theme={theme}
          onToggleTheme={() => setTheme((value) => (value === 'dark' ? 'light' : 'dark'))}
          onAuthenticated={handleAuthenticated}
        />
      )}

      <div className="toast-stack" aria-live="polite" aria-atomic="false">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast toast-${toast.tone}`} role={toast.tone === 'error' ? 'alert' : 'status'}>
            <span className="toast-icon" aria-hidden="true">
              {toast.tone === 'ok' ? <CircleCheck size={17} /> : toast.tone === 'error' ? <CircleAlert size={17} /> : <Info size={17} />}
            </span>
            <span className="toast-text">{toast.message}</span>
            <button type="button" className="toast-close" onClick={() => dismissToast(toast.id)} aria-label="Cerrar aviso">
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
