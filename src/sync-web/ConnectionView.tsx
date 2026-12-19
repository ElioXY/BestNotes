import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  CircleAlert,
  Copy,
  Download,
  LoaderCircle,
  LogOut,
  Mail,
  RefreshCw,
  Server,
  Settings,
  ShieldCheck,
  Smartphone,
  Upload,
} from 'lucide-react';
import { checkHealth, serverHost } from './api';
import type { SyncController } from './controller';
import { formatRelative } from './library';
import { ConfirmDialog, copyToClipboard, useNow } from './ui';

interface ConnectionViewProps {
  controller: SyncController;
}

interface Probe {
  status: 'checking' | 'ok' | 'error';
  ms?: number;
  message?: string;
}

export default function ConnectionView({ controller }: ConnectionViewProps) {
  const { session, lastSyncedAt, pending } = controller;
  const now = useNow();
  const [probe, setProbe] = useState<Probe>({ status: 'checking' });
  const [copied, setCopied] = useState<'server' | 'email' | null>(null);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [action, setAction] = useState<'export' | 'import' | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const copyTimer = useRef<number | null>(null);

  const probeServer = async () => {
    setProbe({ status: 'checking' });
    try {
      const ms = await checkHealth(session.serverUrl);
      setProbe({ status: 'ok', ms });
    } catch (error) {
      setProbe({
        status: 'error',
        message: error instanceof Error ? error.message : 'No se pudo conectar con el servidor.',
      });
    }
  };

  useEffect(() => {
    void probeServer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.serverUrl]);

  useEffect(
    () => () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  const copy = async (field: 'server' | 'email', value: string) => {
    const ok = await copyToClipboard(value);
    if (!ok) {
      controller.notify('No se pudo copiar. Selecciona el texto y cópialo a mano.', 'error');
      return;
    }
    setCopied(field);
    if (copyTimer.current) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(null), 2000);
  };

  const runExport = async () => {
    if (action || controller.backupBusy) return;
    setAction('export');
    try {
      await controller.exportBackup();
    } finally {
      setAction(null);
    }
  };

  const runImport = async (file: File) => {
    if (action || controller.backupBusy) return;
    setAction('import');
    try {
      await controller.importBackup(file);
    } finally {
      setAction(null);
    }
  };

  const busy = action !== null || controller.backupBusy;
  const host = serverHost(session.serverUrl);
  const probeLabel = probe.status === 'checking' ? 'Comprobando…' : probe.status === 'ok' ? 'En línea' : 'Sin respuesta';

  return (
    <div className="view view-connection">
      <header className="view-head">
        <div>
          <h1>Conexión</h1>
          <p className="view-sub">Tu servidor, este navegador y tus otros dispositivos.</p>
        </div>
      </header>

      <section className="connection-card server-card" aria-labelledby="server-title">
        <div className="server-card-top">
          <span className={`connection-status is-${probe.status}`} role="status">
            {probe.status === 'checking' ? (
              <LoaderCircle size={15} className="spin" aria-hidden="true" />
            ) : probe.status === 'ok' ? (
              <Check size={15} aria-hidden="true" />
            ) : (
              <CircleAlert size={15} aria-hidden="true" />
            )}
            {probeLabel}
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => void probeServer()}
            disabled={probe.status === 'checking'}
          >
            <RefreshCw size={15} className={probe.status === 'checking' ? 'spin' : ''} aria-hidden="true" />
            Probar conexión
          </button>
        </div>

        <h2 id="server-title" className="server-host-name">
          {host}
        </h2>
        <p className="server-url">{session.serverUrl}</p>
        <p className="server-probe-copy">
          {probe.status === 'checking'
            ? 'Hablando con el servidor… si está dormido puede tardar unos segundos.'
            : probe.status === 'ok'
              ? `El servidor respondió en ${probe.ms} ms. Todo listo para sincronizar.`
              : `No responde: ${probe.message ?? 'error de conexión.'}`}
        </p>

        {probe.status === 'error' ? (
          <div className="notice notice-warn" role="status">
            <CircleAlert size={17} aria-hidden="true" />
            <span>
              Revisa que la URL sea la misma que usas en la app. Si tu servidor está en Railway, el plan gratuito puede
              tardar unos segundos en despertar o pausarse. También puedes desplegar <code>server/</code> de nuevo y
              entrar con la URL nueva.
            </span>
          </div>
        ) : null}

        <dl className="connection-facts">
          <div>
            <dt>Sesión iniciada</dt>
            <dd>{session.email}</dd>
          </div>
          <div>
            <dt>Este dispositivo</dt>
            <dd>{session.deviceName}</dd>
          </div>
          <div>
            <dt>Última sincronización</dt>
            <dd>{lastSyncedAt ? formatRelative(lastSyncedAt, now) : 'Aún sin sincronizar'}</dd>
          </div>
        </dl>
      </section>

      <div className="connection-grid">
        <section className="connection-card guide-wide" aria-labelledby="devices-title">
          <header className="section-head section-head-tight">
            <div>
              <h2 id="devices-title">Conecta tus otros dispositivos</h2>
              <p>Tu cuenta ya funciona en este navegador. Para sumar el móvil o la tablet:</p>
            </div>
          </header>
          <ol className="guide-steps guide-steps-wide">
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
                <Server size={16} />
              </span>
              <span>Escribe la URL de abajo, tu correo y tu contraseña.</span>
            </li>
          </ol>

          <div className="copy-grid">
            <div className="copy-row">
              <span className="copy-label">
                <Server size={15} aria-hidden="true" /> Servidor
              </span>
              <code className="copy-value">{session.serverUrl}</code>
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => void copy('server', session.serverUrl)}
              >
                {copied === 'server' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                {copied === 'server' ? 'Copiada' : 'Copiar URL'}
              </button>
            </div>
            <div className="copy-row">
              <span className="copy-label">
                <Mail size={15} aria-hidden="true" /> Correo
              </span>
              <code className="copy-value">{session.email}</code>
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => void copy('email', session.email)}
              >
                {copied === 'email' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                {copied === 'email' ? 'Copiado' : 'Copiar correo'}
              </button>
            </div>
          </div>

          <div className="guide-foot">
            <p className="muted-note">
              <ShieldCheck size={15} aria-hidden="true" />
              En la app escribe tu contraseña de siempre. La clave se calcula allí; aquí solo compartimos servidor y
              correo.
            </p>
            <a
              className="btn btn-ghost btn-small"
              href="https://github.com/ElioXY/BestNotes/releases/latest"
              target="_blank"
              rel="noreferrer"
            >
              <Download size={15} aria-hidden="true" /> Descargar BestNotes
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
        </section>

        <section className="connection-card backup-card" aria-labelledby="backup-title">
          <h2 id="backup-title">Copias de seguridad</h2>
          <p>
            Exporta tu biblioteca a un archivo <code>.bestnotes</code> o importa la copia de otra app para subirla a tu
            cuenta.
          </p>
          <div className="backup-actions">
            <button type="button" className="btn btn-primary" onClick={() => void runExport()} disabled={busy}>
              {action === 'export' ? (
                <span className="spinner spinner-light" aria-hidden="true" />
              ) : (
                <Download size={16} aria-hidden="true" />
              )}
              {action === 'export' ? 'Preparando copia…' : 'Exportar copia'}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy}
            >
              {action === 'import' ? (
                <span className="spinner" aria-hidden="true" />
              ) : (
                <Upload size={16} aria-hidden="true" />
              )}
              {action === 'import' ? 'Importando…' : 'Importar copia'}
            </button>
            <input
              ref={fileInputRef}
              className="visually-hidden-input"
              type="file"
              accept=".bestnotes,.json,application/json"
              tabIndex={-1}
              aria-label="Elegir archivo de copia de seguridad"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void runImport(file);
              }}
            />
          </div>
          <p className="field-hint">
            Importar mezcla por última edición y sube a la nube lo que falte. Los PDF incluidos en la copia también se
            envían al servidor.
          </p>
        </section>

        <section className="connection-card session-card" aria-labelledby="session-title">
          <h2 id="session-title">Sesión en este navegador</h2>
          {pending > 0 ? (
            <div className="notice notice-warn" role="status">
              <CircleAlert size={17} aria-hidden="true" />
              <span>
                Tienes {pending === 1 ? '1 cambio' : `${pending} cambios`} sin subir. Sincroniza antes de salir para no
                perderlos.
              </span>
            </div>
          ) : null}
          <p>
            Al cerrar sesión se borra la copia local de este navegador. Tus apuntes siguen a salvo en el servidor y en
            tus apps.
          </p>
          <div className="session-actions">
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setSwitchOpen(true)}>
              <Server size={15} aria-hidden="true" /> Cambiar de servidor
            </button>
            <button type="button" className="btn btn-danger-ghost btn-small" onClick={() => setLogoutOpen(true)}>
              <LogOut size={15} aria-hidden="true" /> Cerrar sesión
            </button>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={logoutOpen}
        title="¿Cerrar sesión en este navegador?"
        message={
          pending > 0 ? (
            <p>
              Tienes {pending === 1 ? '1 cambio' : `${pending} cambios`} sin subir. Si cierras sesión ahora, esos cambios
              se borrarán de este navegador. Sincroniza primero si los necesitas.
            </p>
          ) : (
            <p>Se borrará la copia local de este navegador. Tus apuntes siguen en el servidor y en tus apps.</p>
          )
        }
        confirmLabel="Cerrar sesión"
        onClose={() => setLogoutOpen(false)}
        onConfirm={() => {
          setLogoutOpen(false);
          void controller.logout();
        }}
      />
      <ConfirmDialog
        open={switchOpen}
        title="¿Cambiar de servidor?"
        message={
          <p>
            {pending > 0
              ? `Tienes ${pending === 1 ? '1 cambio' : `${pending} cambios`} sin subir y se perderán si sales ahora. `
              : ''}
            Se cerrará la sesión actual y volverás a la pantalla de acceso para escribir la URL del nuevo servidor.
          </p>
        }
        confirmLabel="Cambiar de servidor"
        tone="default"
        onClose={() => setSwitchOpen(false)}
        onConfirm={() => {
          setSwitchOpen(false);
          void controller.switchServer();
        }}
      />
    </div>
  );
}
