import type { CoverStyle, Library, Notebook, Page } from '../types';
import type { ActivityEntry, Session } from './library';

export interface SyncResultSummary {
  received: number;
  sent: number;
}

export type ToastTone = 'ok' | 'error' | 'info';

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

/** Actions and state shared by the dashboard views. Implemented in App.tsx. */
export interface SyncController {
  session: Session;
  library: Library;
  activity: ActivityEntry[];
  lastSyncedAt: number;
  pending: number;
  syncing: boolean;
  syncError: string | null;
  lastResult: SyncResultSummary | null;
  backupBusy: boolean;

  syncNow: (manual?: boolean) => Promise<void>;
  notify: (message: string, tone?: ToastTone) => void;
  createNotebook: (input: { title: string; cover: CoverStyle; folderId: string | null }) => Notebook;
  updateNotebook: (id: string, patch: Partial<Pick<Notebook, 'title' | 'cover' | 'favorite' | 'folderId'>>) => void;
  deleteNotebook: (id: string) => void;
  addPage: (notebookId: string) => Page | null;
  updatePageText: (pageId: string, text: string) => void;
  deletePage: (notebookId: string, pageId: string) => void;
  createFolder: (name: string) => void;
  renameFolder: (id: string, name: string) => void;
  deleteFolder: (id: string) => void;
  importBackup: (file: File) => Promise<void>;
  exportBackup: () => Promise<void>;
  logout: () => Promise<void>;
  switchServer: () => Promise<void>;
}
