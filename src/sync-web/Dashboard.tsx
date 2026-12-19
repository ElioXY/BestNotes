import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  CircleAlert,
  FileText,
  FolderOpen,
  Library,
  LoaderCircle,
  Moon,
  NotebookPen,
  RefreshCw,
  Server,
  Sun,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Logo } from '../components/Logo';
import { serverHost } from './api';
import ConnectionView from './ConnectionView';
import type { SyncController } from './controller';
import { NotebookDialog } from './dialogs';
import FoldersView from './FoldersView';
import { formatRelative, type ThemeChoice } from './library';
import NotebookDetail from './NotebookDetail';
import NotebooksView from './NotebooksView';
import OverviewView from './OverviewView';
import PdfsView from './PdfsView';
import { navigate, useHashRoute, type ViewName } from './routing';
import { useNow } from './ui';

interface DashboardProps {
  controller: SyncController;
  theme: ThemeChoice;
  onToggleTheme: () => void;
}

interface NavItem {
  view: ViewName;
  label: string;
  href: string;
  icon: LucideIcon;
}

const NAV: NavItem[] = [
  { view: 'resumen', label: 'Resumen', href: '#/resumen', icon: Library },
  { view: 'cuadernos', label: 'Cuadernos', href: '#/cuadernos', icon: NotebookPen },
  { view: 'carpetas', label: 'Carpetas', href: '#/carpetas', icon: FolderOpen },
  { view: 'pdf', label: 'PDF', href: '#/pdf', icon: FileText },
  { view: 'conexion', label: 'Conexión', href: '#/conexion', icon: Server },
];

const VIEW_TITLES: Record<ViewName, string> = {
  resumen: 'Resumen',
  cuadernos: 'Cuadernos',
  carpetas: 'Carpetas',
  pdf: 'PDF',
  conexion: 'Conexión',
};

export default function Dashboard({ controller, theme, onToggleTheme }: DashboardProps) {
  const { session, library, lastSyncedAt, pending, syncing, syncError } = controller;
  const route = useHashRoute();
  const now = useNow();
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    if (route.newNotebook && route.view === 'cuadernos' && !route.notebookId) setCreateOpen(true);
  }, [route.newNotebook, route.view, route.notebookId]);

  const notebookTitle = route.notebookId ? library.notebooks[route.notebookId]?.title : undefined;
  useEffect(() => {
    const section = route.view === 'cuadernos' && route.notebookId ? (notebookTitle ?? 'Cuaderno') : VIEW_TITLES[route.view];
    document.title = `${section} · BestNotes Sync`;
  }, [route.view, route.notebookId, notebookTitle]);

  const tone = syncing ? 'busy' : syncError ? 'error' : pending > 0 ? 'pending' : 'ok';
  const statusLabel = syncing
    ? 'Sincronizando…'
    : syncError
      ? 'Sin conexión'
      : pending > 0
        ? 'Cambios pendientes'
        : 'Al día';

  const notebookCount = Object.keys(library.notebooks).length;
  const folderCount = Object.keys(library.folders).length;
  const pdfCount = Object.keys(library.pdfs).length;

  const counts: Partial<Record<ViewName, number>> = {
    cuadernos: notebookCount,
    carpetas: folderCount,
    pdf: pdfCount,
  };

  const closeCreate = () => {
    setCreateOpen(false);
    if (route.newNotebook) navigate({ view: 'cuadernos' }, true);
  };

  const openCreate = () => setCreateOpen(true);

  const isActive = (view: ViewName) => {
    if (view === 'cuadernos') return route.view === 'cuadernos';
    return route.view === view;
  };

  const avatar = (session.email.trim().charAt(0) || 'B').toUpperCase();

  let page: ReactNode;
  switch (route.view) {
    case 'cuadernos':
      page = route.notebookId ? (
        <NotebookDetail controller={controller} notebookId={route.notebookId} pageIdParam={route.pageId} />
      ) : (
        <NotebooksView controller={controller} folderIdParam={route.folderId} onNewNotebook={openCreate} />
      );
      break;
    case 'carpetas':
      page = <FoldersView controller={controller} />;
      break;
    case 'pdf':
      page = <PdfsView controller={controller} />;
      break;
    case 'conexion':
      page = <ConnectionView controller={controller} />;
      break;
    case 'resumen':
    default:
      page = <OverviewView controller={controller} onNewNotebook={openCreate} />;
      break;
  }

  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#contenido"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('contenido')?.focus();
        }}
      >
        Saltar al contenido
      </a>

      <aside className="sidebar" aria-label="Navegación principal">
        <a className="brand sidebar-brand" href="#/resumen">
          <Logo size={32} />
          <span className="brand-name">BestNotes</span>
          <span className="brand-tag">Sync</span>
        </a>

        <nav className="side-nav" aria-label="Secciones">
          <p className="nav-label">Tu espacio</p>
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.view);
            const count = counts[item.view];
            return (
              <a
                key={item.view}
                className={`nav-item${active ? ' is-active' : ''}`}
                href={item.href}
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{item.label}</span>
                {typeof count === 'number' ? <span className="nav-count">{count}</span> : null}
              </a>
            );
          })}
        </nav>

        <div className="side-spacer" />

        <section className={`side-sync side-sync-${tone}`} aria-label="Estado de sincronización">
          <div className="side-sync-top">
            <span className={`status-dot status-${tone}`} aria-hidden="true" />
            <strong>{statusLabel}</strong>
          </div>
          <p className="side-sync-time">
            {lastSyncedAt ? `Sincronizado ${formatRelative(lastSyncedAt, now)}` : 'Aún sin sincronizar'}
          </p>
          {syncError ? (
            <p className="side-sync-error" title={syncError}>
              <CircleAlert size={13} aria-hidden="true" /> {syncError}
            </p>
          ) : null}
          <button
            type="button"
            className="btn btn-primary side-sync-btn"
            onClick={() => void controller.syncNow(true)}
            disabled={syncing}
          >
            {syncing ? (
              <LoaderCircle size={16} className="spin" aria-hidden="true" />
            ) : (
              <RefreshCw size={16} aria-hidden="true" />
            )}
            {syncing ? 'Sincronizando…' : 'Sincronizar ahora'}
          </button>
        </section>

        <div className="side-account">
          <span className="avatar" aria-hidden="true">
            {avatar}
          </span>
          <div className="account-text">
            <strong title={session.email}>{session.email}</strong>
            <span title={session.serverUrl}>{serverHost(session.serverUrl)}</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
            title={theme === 'dark' ? 'Tema claro' : 'Tema oscuro'}
          >
            {theme === 'dark' ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
          </button>
          <a className="icon-btn" href="./" aria-label="Abrir la app de BestNotes" title="Abrir la app">
            <ArrowUpRight size={18} aria-hidden="true" />
          </a>
        </div>
      </aside>

      <div className="app-column">
        <header className="mobile-top">
          <a className="brand" href="#/resumen">
            <Logo size={30} />
            <span className="brand-name">BestNotes</span>
            <span className="brand-tag">Sync</span>
          </a>
          <div className="mobile-top-actions">
            <span className={`sync-pill sync-${tone}`}>
              <span className={`status-dot status-${tone}`} aria-hidden="true" />
              <span>{statusLabel}</span>
            </span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => void controller.syncNow(true)}
              disabled={syncing}
              aria-label="Sincronizar ahora"
              title="Sincronizar ahora"
            >
              <RefreshCw size={18} className={syncing ? 'spin' : ''} aria-hidden="true" />
            </button>
          </div>
        </header>

        {syncError && route.view !== 'resumen' ? (
          <div className="global-banner" role="status">
            <CircleAlert size={16} aria-hidden="true" />
            <span>{syncError}</span>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => void controller.syncNow(true)}>
              Reintentar
            </button>
          </div>
        ) : null}

        <main id="contenido" className="app-main" tabIndex={-1}>
          {page}
        </main>
      </div>

      <nav className="mobile-nav" aria-label="Secciones">
        {NAV.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.view);
          return (
            <a
              key={item.view}
              className={`mobile-nav-item${active ? ' is-active' : ''}`}
              href={item.href}
              aria-current={active ? 'page' : undefined}
            >
              <Icon size={20} aria-hidden="true" />
              <span>{item.label}</span>
            </a>
          );
        })}
      </nav>

      <NotebookDialog
        open={createOpen}
        mode="create"
        folders={Object.values(library.folders)}
        defaultFolderId={route.folderId && route.folderId !== 'none' ? route.folderId : null}
        onClose={closeCreate}
        onSubmit={(input) => {
          const notebook = controller.createNotebook(input);
          setCreateOpen(false);
          navigate({ view: 'cuadernos', notebookId: notebook.id });
          controller.notify('Cuaderno creado. Se sincronizará con tus apps.', 'ok');
        }}
      />
    </div>
  );
}
