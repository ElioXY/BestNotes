import {
  ArrowRight,
  CircleAlert,
  Clock,
  CloudCheck,
  Copy,
  Folder,
  Layers,
  MonitorSmartphone,
  NotebookPen,
  PenLine,
  Plus,
  RefreshCw,
  Server,
  Settings,
  Smartphone,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Notebook } from '../types';
import { serverHost } from './api';
import type { SyncController } from './controller';
import type { ActivityKind } from './library';
import { accountName, formatNumber, formatRelative, greeting } from './library';
import { NotebookCover } from './NotebookCover';
import { EmptyState, copyToClipboard, useNow } from './ui';
import { Check } from 'lucide-react';
import { useState } from 'react';

interface OverviewViewProps {
  controller: SyncController;
  onNewNotebook: () => void;
}

const ACTIVITY_ICON: Record<ActivityKind, LucideIcon> = {
  sync: RefreshCw,
  notebook: NotebookPen,
  page: PenLine,
  folder: Folder,
  import: Upload,
  export: Copy,
  account: CloudCheck,
  connection: Server,
};

function notebookUpdatedAt(notebook: Notebook): number {
  return Number(notebook.updatedAt ?? notebook.lastOpenedAt ?? notebook.createdAt ?? 0);
}

function pagesCount(controller: SyncController, notebook: Notebook): number {
  return (Array.isArray(notebook.pageIds) ? notebook.pageIds : []).filter((id) => Boolean(controller.library.pages[id])).length;
}

export default function OverviewView({ controller, onNewNotebook }: OverviewViewProps) {
  const { session, library, lastSyncedAt, pending, syncing, syncError, lastResult, activity } = controller;
  const now = useNow();
  const [showAllActivity, setShowAllActivity] = useState(false);
  const [copied, setCopied] = useState(false);

  const notebooks = Object.values(library.notebooks);
  const pagesCountTotal = Object.keys(library.pages).length;
  const foldersCount = Object.keys(library.folders).length;
  const pdfs = Object.values(library.pdfs);
  const pdfBytes = pdfs.reduce((sum, pdf) => sum + (Number(pdf.size) || 0), 0);

  const recent = [...notebooks]
    .sort((a, b) => {
      if (Boolean(a.favorite) !== Boolean(b.favorite)) return a.favorite ? -1 : 1;
      return notebookUpdatedAt(b) - notebookUpdatedAt(a);
    })
    .slice(0, 4);

  const isError = Boolean(syncError);
  const statusHand = syncing
    ? 'Un momento…'
    : isError
      ? 'Se ha cruzado un cable.'
      : pending > 0
        ? 'Casi todo listo.'
        : 'Todo en su sitio.';
  const statusTitle = syncing
    ? 'Sincronizando tu biblioteca…'
    : isError
      ? 'No pudimos sincronizar.'
      : pending > 0
        ? 'Hay cambios listos para subir.'
        : 'Tu biblioteca está al día.';

  const visibleActivity = showAllActivity ? activity.slice(0, 20) : activity.slice(0, 6);

  const copyServer = async () => {
    const ok = await copyToClipboard(session.serverUrl);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      controller.notify('No se pudo copiar. Selecciona la URL y cópiala a mano.', 'error');
    }
  };

  return (
    <div className="view view-overview">
      <header className="view-head">
        <div>
          <p className="view-kicker">
            {greeting()}, {accountName(session.email)}
          </p>
          <h1>Tu biblioteca</h1>
          <p className="view-sub">Cuadernos, páginas y PDF sincronizados con tus apps.</p>
        </div>
        <div className="view-actions">
          <a className="btn btn-ghost" href="#/conexion">
            <MonitorSmartphone size={17} aria-hidden="true" /> Conectar dispositivos
          </a>
          <button type="button" className="btn btn-primary" onClick={onNewNotebook}>
            <Plus size={17} aria-hidden="true" /> Nuevo cuaderno
          </button>
        </div>
      </header>

      <section className={`status-card${isError ? ' has-error' : ''}`} aria-labelledby="status-title">
        <div className="status-copy">
          <p className="status-hand">{statusHand}</p>
          <h2 id="status-title">{statusTitle}</h2>
          <p className="status-meta">
            {lastSyncedAt ? (
              <>
                Última sincronización {formatRelative(lastSyncedAt, now)} · <span className="nowrap">{serverHost(session.serverUrl)}</span>
              </>
            ) : (
              <>Aún no se ha sincronizado este navegador.</>
            )}
          </p>

          {isError ? (
            <div className="notice notice-error status-notice" role="status">
              <CircleAlert size={17} aria-hidden="true" />
              <span>{syncError}</span>
            </div>
          ) : pending > 0 && !syncing ? (
            <p className="status-pending">
              <Clock size={15} aria-hidden="true" />
              {pending === 1 ? '1 cambio local esperando' : `${pending} cambios locales esperando`} en el próximo envío.
            </p>
          ) : lastResult && (lastResult.received > 0 || lastResult.sent > 0) ? (
            <p className="status-result">
              <Sparkles size={15} aria-hidden="true" />
              Último intercambio: {lastResult.received} recibidos, {lastResult.sent} enviados.
            </p>
          ) : null}

          <div className="status-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void controller.syncNow(true)}
              disabled={syncing}
            >
              <RefreshCw size={17} className={syncing ? 'spin' : ''} aria-hidden="true" />
              {syncing ? 'Sincronizando…' : isError ? 'Reintentar sincronización' : 'Sincronizar ahora'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={onNewNotebook}>
              <NotebookPen size={17} aria-hidden="true" /> Crear cuaderno
            </button>
          </div>
        </div>

        <dl className="stats-ledger" aria-label="Resumen de tu biblioteca">
          <div>
            <dt>Cuadernos</dt>
            <dd>{formatNumber(notebooks.length)}</dd>
          </div>
          <div>
            <dt>Páginas</dt>
            <dd>{formatNumber(pagesCountTotal)}</dd>
          </div>
          <div>
            <dt>Carpetas</dt>
            <dd>{formatNumber(foldersCount)}</dd>
          </div>
          <div>
            <dt>PDF</dt>
            <dd>{formatNumber(pdfs.length)}</dd>
          </div>
          <div className="stats-foot">
            <dt>Espacio en PDF</dt>
            <dd>{pdfBytes > 0 ? formatPdfSize(pdfBytes) : '0\u00a0MB'}</dd>
          </div>
        </dl>
      </section>

      <div className="overview-grid">
        <section className="section-block recent-block" aria-labelledby="recent-title">
          <header className="section-head">
            <div>
              <h2 id="recent-title">Cuadernos recientes</h2>
              <p>Tus favoritos y los últimos que tocaste, listos para abrir.</p>
            </div>
            {notebooks.length > 0 ? (
              <a className="text-link" href="#/cuadernos">
                Ver todos <ArrowRight size={15} aria-hidden="true" />
              </a>
            ) : null}
          </header>

          {recent.length === 0 ? (
            <EmptyState
              icon={NotebookPen}
              title="Tu estantería está esperando su primer cuaderno."
              text="Crea uno aquí y sigue escribiendo en el móvil, la tablet o el portátil."
            >
              <button type="button" className="btn btn-primary" onClick={onNewNotebook}>
                <Plus size={17} aria-hidden="true" /> Crear cuaderno
              </button>
              <a className="btn btn-ghost" href="#/conexion">
                <Upload size={16} aria-hidden="true" /> Importar copia
              </a>
            </EmptyState>
          ) : (
            <div className="shelf-row">
              {recent.map((notebook) => {
                const href = `#/cuadernos/${encodeURIComponent(notebook.id)}`;
                const count = pagesCount(controller, notebook);
                return (
                  <article className="shelf-item" key={notebook.id}>
                    <a className="shelf-cover-link" href={href} aria-label={`Abrir ${notebook.title}`}>
                      <NotebookCover notebook={notebook} />
                    </a>
                    <h3>
                      <a href={href}>{notebook.title}</a>
                    </h3>
                    <p>
                      {count} {count === 1 ? 'página' : 'páginas'} · {formatRelative(notebookUpdatedAt(notebook), now)}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <div className="overview-side">
          <section className="guide-card" aria-labelledby="guide-title">
            <header className="section-head section-head-tight">
              <div>
                <h2 id="guide-title">Sigue en tus apps</h2>
                <p>Tu cuenta ya está lista aquí. Para sumar el móvil o la tablet:</p>
              </div>
            </header>
            <ol className="guide-steps">
              <li>
                <span className="step-icon" aria-hidden="true">
                  <Smartphone size={16} />
                </span>
                <span>Abre BestNotes en Android o iPhone.</span>
              </li>
              <li>
                <span className="step-icon" aria-hidden="true">
                  <Settings size={16} />
                </span>
                <span>Entra en Ajustes → Sincronización.</span>
              </li>
              <li>
                <span className="step-icon" aria-hidden="true">
                  <Layers size={16} />
                </span>
                <span>Escribe este servidor, tu correo y tu contraseña.</span>
              </li>
            </ol>
            <div className="copy-row copy-row-compact">
              <span className="copy-value">
                <Server size={14} aria-hidden="true" /> {serverHost(session.serverUrl)}
              </span>
              <button type="button" className="btn btn-ghost btn-small" onClick={() => void copyServer()}>
                {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                {copied ? 'Copiado' : 'Copiar URL'}
              </button>
            </div>
            <a className="text-link guide-link" href="#/conexion">
              Ver todos los pasos <ArrowRight size={15} aria-hidden="true" />
            </a>
          </section>

          <section className="activity-card" aria-labelledby="activity-title">
            <header className="section-head section-head-tight">
              <div>
                <h2 id="activity-title">Actividad reciente</h2>
                <p>Lo que ha pasado en este navegador.</p>
              </div>
            </header>
            {activity.length === 0 ? (
              <p className="activity-empty">
                Aquí verás cada sincronización, cuaderno nuevo o cambio hecho desde la web.
              </p>
            ) : (
              <>
                <ol className="activity-list">
                  {visibleActivity.map((entry) => {
                    const Icon = ACTIVITY_ICON[entry.kind] ?? RefreshCw;
                    return (
                      <li key={entry.id} className="activity-item">
                        <span className={`activity-icon activity-${entry.kind}`} aria-hidden="true">
                          <Icon size={15} />
                        </span>
                        <p>{entry.text}</p>
                        <time dateTime={new Date(entry.at).toISOString()} title={new Date(entry.at).toLocaleString('es-ES')}>
                          {formatRelative(entry.at, now)}
                        </time>
                      </li>
                    );
                  })}
                </ol>
                {activity.length > 6 ? (
                  <button type="button" className="btn btn-ghost btn-small activity-more" onClick={() => setShowAllActivity((v) => !v)}>
                    {showAllActivity ? 'Ver menos' : `Ver más (${Math.min(activity.length, 20) - 6})`}
                  </button>
                ) : null}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function formatPdfSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0\u00a0MB';
  const mb = bytes / (1024 * 1024);
  return `${new Intl.NumberFormat('es-ES', { maximumFractionDigits: mb >= 10 ? 0 : 1 }).format(mb)}\u00a0MB`;
}
