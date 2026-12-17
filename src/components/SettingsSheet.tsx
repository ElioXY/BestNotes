import { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Cloud,
  Download,
  Eye,
  EyeOff,
  Hand,
  KeyRound,
  Loader2,
  LogOut,
  MonitorSmartphone,
  RefreshCw,
  Sparkles,
  Type,
  Upload,
} from 'lucide-react';
import { Modal } from './Modal';
import { useUI } from '../store/ui';
import { useLibrary, exportLibrary, base64ToArrayBuffer } from '../store/library';
import { PROVIDER_INFO, testConnection } from '../ai/client';
import { loginAccount, logoutAccount, registerAccount, syncNow } from '../sync/engine';
import { shareFile } from '../pdf/import';
import { pdfBlobs, useLibrary as libStore } from '../store/library';
import type { AIProvider, PaperStyle, PaperColor } from '../types';
import styles from './SettingsSheet.module.css';

type Section = 'root' | 'ai' | 'sync' | 'handwriting' | 'appearance';

const SECTIONS: Record<Section, string> = {
  root: 'Ajustes',
  ai: 'Inteligencia artificial',
  sync: 'Sincronización',
  handwriting: 'Escritura',
  appearance: 'Apariencia',
};

export function SettingsSheet({ open, onClose, section: initial = 'root' }: { open: boolean; onClose: () => void; section?: Section }) {
  const { settings, setSettings, setAISettings, setSyncSettings, toast } = useUI();
  const applyRemote = useLibrary((s) => s.applyRemote);
  const [section, setSection] = useState<Section>(initial);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [server, setServer] = useState(settings.sync.serverUrl);
  const [email, setEmail] = useState(settings.sync.email);
  const [password, setPassword] = useState('');
  const [accountMode, setAccountMode] = useState<'login' | 'register'>('login');
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    if (open) setSection(initial);
  }, [open, initial]);

  const ai = settings.ai;
  const provider = PROVIDER_INFO[ai.provider];

  const testAI = async () => {
    setTesting(true);
    try {
      const reply = await testConnection(ai);
      toast(`Conexión correcta · ${reply.slice(0, 24)}`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error de conexión', 'error');
    } finally {
      setTesting(false);
    }
  };

  const authenticate = async () => {
    if (!server.trim()) return toast('Introduce la URL del servidor', 'error');
    if (!email.trim() || !password) return toast('Email y contraseña obligatorios', 'error');
    setAuthBusy(true);
    try {
      if (accountMode === 'register') await registerAccount(server, email, password);
      else await loginAccount(server, email, password);
      setPassword('');
      toast(accountMode === 'register' ? 'Cuenta creada. Dispositivo vinculado.' : 'Sesión iniciada', 'success');
      setSyncing(true);
      try {
        const res = await syncNow();
        toast(`Sincronización inicial: ${res.pulled} elementos`, 'success');
      } catch {
        /* first push happens on next auto-sync */
      } finally {
        setSyncing(false);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'No se pudo autenticar', 'error');
    } finally {
      setAuthBusy(false);
    }
  };

  const exportBackup = async () => {
    try {
      const { library, blobs } = await exportLibrary();
      const payload = JSON.stringify({ version: 1, exportedAt: Date.now(), library, blobs });
      await shareFile(`BestNotes-${new Date().toISOString().slice(0, 10)}.bestnotes`, new Uint8Array(new TextEncoder().encode(payload)), 'application/json');
      toast('Copia de seguridad exportada', 'success');
    } catch {
      toast('No se pudo exportar', 'error');
    }
  };

  const importBackup = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.bestnotes,application/json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        if (!data?.library) throw new Error('Archivo no válido');
        for (const [id, b64] of Object.entries(data.blobs ?? {})) {
          await pdfBlobs.put(id, base64ToArrayBuffer(b64 as string));
        }
        applyRemote(data.library);
        toast('Copia importada', 'success');
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Error importando', 'error');
      }
    };
    input.click();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      titleNode={
        section === 'root' ? undefined : (
          <button className={styles.back} onClick={() => setSection('root')}>
            <ChevronLeft size={22} /> {SECTIONS[section]}
          </button>
        )
      }
      fullHeight
    >
      {section === 'root' && (
        <div className={styles.root}>
          <h2 className={styles.bigTitle}>Ajustes</h2>
          <Group>
            <Row icon={<Sparkles size={19} />} label="Inteligencia artificial" value={ai.apiKey ? provider.label : 'Sin API key'} onClick={() => setSection('ai')} />
            <Row
              icon={<Cloud size={19} />}
              label="Sincronización en la nube"
              value={settings.sync.enabled ? settings.sync.email : 'Desactivada'}
              onClick={() => setSection('sync')}
              dot={settings.sync.enabled}
            />
            <Row icon={<Hand size={19} />} label="Escritura" onClick={() => setSection('handwriting')} />
            <Row icon={<Eye size={19} />} label="Apariencia" onClick={() => setSection('appearance')} />
          </Group>

          <Group title="Datos">
            <Row icon={<Download size={19} />} label="Exportar copia de seguridad" onClick={exportBackup} />
            <Row icon={<Upload size={19} />} label="Restaurar copia de seguridad" onClick={importBackup} />
            <Row
              icon={<MonitorSmartphone size={19} />}
              label="Dispositivo"
              value={settings.sync.deviceName}
              onClick={() => {
                const name = window.prompt('Nombre de este dispositivo', settings.sync.deviceName);
                if (name?.trim()) setSyncSettings({ deviceName: name.trim() });
              }}
            />
          </Group>

          <p className={styles.about}>
            BestNotes 1.2.4 · Línea de diseño inspirada en Goodnotes, con las funciones de FreeNotes y asistente IA propio.
            {Object.keys(libStore.getState().pdfs).length} PDF sincronizables.
          </p>
        </div>
      )}

      {section === 'ai' && (
        <div className={styles.section}>
          <Group title="Proveedor">
            <div className={styles.providerList}>
              {(Object.keys(PROVIDER_INFO) as AIProvider[]).map((p) => (
                <button
                  key={p}
                  className={`${styles.provider} ${ai.provider === p ? styles.providerActive : ''}`}
                  onClick={() => {
                    const info = PROVIDER_INFO[p];
                    setAISettings({ provider: p, model: info.models[0] });
                  }}
                >
                  {PROVIDER_INFO[p].label}
                  {ai.provider === p && <Check size={16} />}
                </button>
              ))}
            </div>
          </Group>

          {provider.needsBaseUrl && (
            <Group title="URL base">
              <input
                className={styles.input}
                placeholder="http://192.168.1.10:11434/v1"
                value={ai.baseUrl}
                onChange={(e) => setAISettings({ baseUrl: e.target.value })}
                autoCapitalize="none"
                spellCheck={false}
              />
            </Group>
          )}

          <Group title="API key">
            <div className={styles.inputRow}>
              <KeyRound size={16} className={styles.inputIcon} />
              <input
                className={styles.inputInline}
                type={showKey ? 'text' : 'password'}
                placeholder={provider.keyHint}
                value={ai.apiKey}
                onChange={(e) => setAISettings({ apiKey: e.target.value.trim() })}
                autoCapitalize="none"
                spellCheck={false}
              />
              <button className={styles.eye} onClick={() => setShowKey(!showKey)}>
                {showKey ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            <p className={styles.hint}>
              Tu clave se guarda cifrada por el sistema operativo (Preferences / Keychain) y solo viaja al proveedor elegido.
            </p>
          </Group>

          <Group title="Modelo">
            <div className={styles.chips}>
              {provider.models.map((m) => (
                <button key={m} className={`${styles.chip} ${ai.model === m ? styles.chipActive : ''}`} onClick={() => setAISettings({ model: m })}>
                  {m}
                </button>
              ))}
            </div>
            <input
              className={styles.input}
              placeholder="Otro modelo…"
              value={ai.model}
              onChange={(e) => setAISettings({ model: e.target.value })}
              autoCapitalize="none"
              spellCheck={false}
            />
          </Group>

          <Group title="Instrucciones del sistema">
            <textarea
              className={styles.textarea}
              placeholder="Instrucciones personalizadas (opcional)"
              value={ai.systemPrompt}
              onChange={(e) => setAISettings({ systemPrompt: e.target.value })}
            />
          </Group>

          <div className={styles.chips}>
            <button className={`${styles.chip} ${ai.language === 'es' ? styles.chipActive : ''}`} onClick={() => setAISettings({ language: 'es' })}>
              Español
            </button>
            <button className={`${styles.chip} ${ai.language === 'en' ? styles.chipActive : ''}`} onClick={() => setAISettings({ language: 'en' })}>
              English
            </button>
          </div>

          <button className={styles.primaryBtn} onClick={testAI} disabled={testing}>
            {testing ? <Loader2 size={16} className={styles.spin} /> : null} Probar conexión
          </button>
        </div>
      )}

      {section === 'sync' && (
        <div className={styles.section}>
          {!settings.sync.enabled ? (
            <>
              <Group title="Servidor">
                <input
                  className={styles.input}
                  placeholder="https://sync.tu-dominio.com"
                  value={server}
                  onChange={(e) => setServer(e.target.value)}
                  autoCapitalize="none"
                  spellCheck={false}
                />
                <p className={styles.hint}>
                  Aloja el servidor incluido en el repositorio (<code>server/</code>) en Railway, Fly.io o tu propio NAS.
                </p>
              </Group>
              <Group>
                <div className={styles.segmented}>
                  <button className={accountMode === 'login' ? styles.segActive : ''} onClick={() => setAccountMode('login')}>
                    Iniciar sesión
                  </button>
                  <button className={accountMode === 'register' ? styles.segActive : ''} onClick={() => setAccountMode('register')}>
                    Crear cuenta
                  </button>
                </div>
                <input className={styles.input} placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} autoCapitalize="none" inputMode="email" />
                <input
                  className={styles.input}
                  placeholder="Contraseña (mín. 6 caracteres)"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Group>
              <p className={styles.hint}>
                Solo se envía una clave derivada con PBKDF2-SHA256; la contraseña nunca sale del dispositivo.
              </p>
              <button className={styles.primaryBtn} onClick={authenticate} disabled={authBusy || password.length < 6}>
                {authBusy ? <Loader2 size={16} className={styles.spin} /> : null}
                {accountMode === 'register' ? 'Crear cuenta y sincronizar' : 'Iniciar sesión'}
              </button>
            </>
          ) : (
            <>
              <Group title="Cuenta">
                <Row icon={<Cloud size={19} />} label={settings.sync.email} value={settings.sync.serverUrl.replace(/^https?:\/\//, '')} />
                <Row icon={<MonitorSmartphone size={19} />} label="Dispositivo" value={settings.sync.deviceName} />
              </Group>
              <Group title="Estado">
                <Row
                  icon={<RefreshCw size={19} />}
                  label={syncing ? 'Sincronizando…' : 'Sincronizar ahora'}
                  value={settings.sync.lastSyncedAt ? new Date(settings.sync.lastSyncedAt).toLocaleString('es-ES', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' }) : 'Nunca'}
                  onClick={async () => {
                    setSyncing(true);
                    try {
                      const res = await syncNow();
                      toast(`Sincronizado · ${res.pulled} descargados`, 'success');
                    } catch (err) {
                      toast(err instanceof Error ? err.message : 'Error', 'error');
                    } finally {
                      setSyncing(false);
                    }
                  }}
                />
                <Row
                  icon={<RefreshCw size={19} />}
                  label="Sincronización automática"
                  value={settings.sync.autoSync ? 'Activada' : 'Desactivada'}
                  onClick={() => setSyncSettings({ autoSync: !settings.sync.autoSync })}
                />
              </Group>
              <button
                className={styles.dangerBtn}
                onClick={() => {
                  logoutAccount();
                  toast('Sesión cerrada');
                }}
              >
                <LogOut size={16} /> Cerrar sesión
              </button>
              <p className={styles.hint}>
                Los cuadernos, PDF, trazos y carpetas se sincronizan por dispositivo con resolución de conflictos último-en-escribir.
              </p>
            </>
          )}
        </div>
      )}

      {section === 'handwriting' && (
        <div className={styles.section}>
          <Group title="Plantilla del papel">
            <div className={styles.chips}>
              {(
                [
                  ['blank', 'Liso'],
                  ['ruled', 'Rayas'],
                  ['narrow', 'Estrecho'],
                  ['grid', 'Cuadrícula'],
                  ['dots', 'Puntos'],
                  ['graph', 'Milimétrico'],
                  ['music', 'Música'],
                  ['cornell', 'Cornell'],
                ] as [PaperStyle, string][]
              ).map(([id, label]) => (
                <button key={id} className={`${styles.chip} ${settings.paper === id ? styles.chipActive : ''}`} onClick={() => setSettings({ paper: id })}>
                  {label}
                </button>
              ))}
            </div>
          </Group>
          <Group title="Color del papel">
            <div className={styles.swatches}>
              {(
                [
                  ['white', '#FFFFFF'],
                  ['ivory', '#FBF7EC'],
                  ['yellow', '#FFF8D6'],
                  ['green', '#EAF3E6'],
                  ['dark', '#1B1B1D'],
                ] as [PaperColor, string][]
              ).map(([id, hex]) => (
                <button
                  key={id}
                  className={`${styles.swatch} ${settings.paperColor === id ? styles.swatchActive : ''}`}
                  style={{ background: hex }}
                  onClick={() => setSettings({ paperColor: id })}
                />
              ))}
            </div>
          </Group>
          <Group title="Fuente de texto">
            <div className={styles.chips}>
              {(
                [
                  ['hand', 'Manuscrita'],
                  ['system', 'Sistema'],
                  ['serif', 'Serif'],
                  ['mono', 'Mono'],
                ] as const
              ).map(([id, label]) => (
                <button key={id} className={`${styles.chip} ${settings.handwritingFont === id ? styles.chipActive : ''}`} onClick={() => setSettings({ handwritingFont: id })}>
                  {label}
                </button>
              ))}
            </div>
          </Group>
          <Toggle label="Rechazo de palma" value={settings.palmRejection} onChange={(v) => setSettings({ palmRejection: v })} />
          <Toggle label="Formas automáticas (círculo, cuadrado, triángulo, estrella…)" value={settings.shapeRecognition !== false} onChange={(v) => setSettings({ shapeRecognition: v })} />
          <Toggle label="Cinta adhesiva (tape)" value={settings.enableTape} onChange={(v) => setSettings({ enableTape: v })} />
          <Toggle label="Lazo de selección" value={settings.enableLasso} onChange={(v) => setSettings({ enableLasso: v })} />
          <Toggle label="Borrador por trazo" value={settings.eraserMode === 'stroke'} onChange={(v) => setSettings({ eraserMode: v ? 'stroke' : 'pixel' })} />
        </div>
      )}

      {section === 'appearance' && (
        <div className={styles.section}>
          <Group title="Tema">
            <div className={styles.chips}>
              {(['system', 'light', 'dark'] as const).map((t) => (
                <button key={t} className={`${styles.chip} ${settings.theme === t ? styles.chipActive : ''}`} onClick={() => setSettings({ theme: t })}>
                  {t === 'system' ? 'Automático' : t === 'light' ? 'Claro' : 'Oscuro'}
                </button>
              ))}
            </div>
          </Group>
          <Toggle label="Mostrar números de página" value={settings.showPageNumbers} onChange={(v) => setSettings({ showPageNumbers: v })} />
          <Toggle label="Avance automático de página" value={settings.autoAdvance} onChange={(v) => setSettings({ autoAdvance: v })} />
          <Toggle label="Puntero láser al presentar" value={settings.laserPointer} onChange={(v) => setSettings({ laserPointer: v })} />
          <Group title="Desplazamiento">
            <div className={styles.chips}>
              <button className={`${styles.chip} ${settings.scrollDirection === 'vertical' ? styles.chipActive : ''}`} onClick={() => setSettings({ scrollDirection: 'vertical' })}>
                Vertical
              </button>
              <button className={`${styles.chip} ${settings.scrollDirection === 'horizontal' ? styles.chipActive : ''}`} onClick={() => setSettings({ scrollDirection: 'horizontal' })}>
                Horizontal
              </button>
            </div>
          </Group>
          <Group title="Importar">
            <Row icon={<Type size={19} />} label="Importar PDF a un cuaderno" onClick={() => document.querySelector<HTMLButtonElement>('[aria-label="Importar PDF"]')?.click()} />
          </Group>
        </div>
      )}
    </Modal>
  );
}

function Group({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <div className={styles.group}>
      {title && <div className={styles.groupTitle}>{title}</div>}
      <div className={styles.groupBody}>{children}</div>
    </div>
  );
}

function Row({
  icon,
  label,
  value,
  onClick,
  dot,
}: {
  icon?: React.ReactNode;
  label: string;
  value?: string;
  onClick?: () => void;
  dot?: boolean;
}) {
  return (
    <button className={styles.row} onClick={onClick}>
      {icon && <span className={styles.rowIcon}>{icon}</span>}
      <span className={styles.rowLabel}>{label}</span>
      {value && <span className={styles.rowValue}>{value}</span>}
      {dot && <span className={styles.greenDot} />}
    </button>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button className={styles.toggleRow} onClick={() => onChange(!value)}>
      <span>{label}</span>
      <span className={`${styles.switch} ${value ? styles.switchOn : ''}`}>
        <span className={styles.knob} />
      </span>
    </button>
  );
}

