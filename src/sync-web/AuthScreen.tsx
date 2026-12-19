import { useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleAlert,
  CloudCheck,
  Eye,
  EyeOff,
  Layers,
  LoaderCircle,
  Monitor,
  Moon,
  RefreshCw,
  Server,
  ShieldCheck,
  Sun,
  Tablet,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import {
  DEFAULT_SYNC_SERVER,
  SyncApiError,
  checkHealth,
  loginAccount,
  normalizeServerUrl,
  registerAccount,
  serverHost,
} from './api';
import { getOrCreateDevice, savePreferences, type Session, type ThemeChoice } from './library';

export interface AuthScreenProps {
  initialEmail: string;
  initialServer: string;
  notice?: string | null;
  forceServerOpen?: boolean;
  theme: ThemeChoice;
  onToggleTheme: () => void;
  onAuthenticated: (session: Session, mode: 'login' | 'register') => void;
}

type Mode = 'login' | 'register';
type FieldName = 'email' | 'password' | 'server';

interface FieldErrors {
  email?: string;
  password?: string;
  server?: string;
}

interface ProbeState {
  status: 'idle' | 'checking' | 'ok' | 'error';
  message?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function DeskScene() {
  return (
    <div className="desk-scene" aria-hidden="true">
      <div className="desk-sheet">
        <svg viewBox="0 0 340 236" className="desk-sheet-art">
          <g stroke="#C9D6E8" strokeWidth="1.4">
            {[58, 92, 126, 160, 194, 228].map((y) => (
              <line key={y} x1="18" y1={y} x2="322" y2={y} />
            ))}
          </g>
          <line x1="42" y1="20" x2="42" y2="232" stroke="#E7B5A1" strokeWidth="1.8" />
          <text x="58" y="48" fontFamily="Caveat, cursive" fontSize="34" fontWeight="700" fill="#241C14">
            La célula
          </text>
          <rect x="57" y="70" width="118" height="20" rx="10" fill="#F7D488" opacity="0.78" />
          <path
            d="M60 84 C 78 78, 92 90, 110 83 C 128 76, 142 88, 166 82"
            fill="none"
            stroke="#241C14"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <path
            d="M60 120 C 82 112, 96 128, 120 118 C 140 110, 158 124, 180 116"
            fill="none"
            stroke="#2F5DA8"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M60 146 C 86 140, 100 152, 124 144 C 142 138, 156 148, 172 144"
            fill="none"
            stroke="#2F5DA8"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="250" cy="152" r="42" fill="none" stroke="#2F5DA8" strokeWidth="3" />
          <circle cx="250" cy="152" r="17" fill="#DCE7F7" stroke="#2F5DA8" strokeWidth="2.4" />
          <path
            d="M214 88 C 226 110, 240 122, 262 132"
            fill="none"
            stroke="#B45309"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M255 126 L 264 133 L 253 139"
            fill="none"
            stroke="#B45309"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M70 182 C 92 176, 104 188, 128 180 C 146 174, 154 182, 164 180"
            fill="none"
            stroke="#241C14"
            strokeWidth="3"
            strokeLinecap="round"
            opacity="0.72"
          />
          <rect x="186" y="170" width="82" height="18" rx="9" fill="#F7D488" opacity="0.68" />
        </svg>
        <span className="desk-tape" />
      </div>

      <div className="desk-book">
        <div className="bn-cover desk-book-cover" style={{ backgroundColor: '#2F5DA8' }}>
          <span className="bn-cover-spine" />
          <span className="bn-cover-sheen" />
          <span className="bn-cover-label">
            <span>Biología</span>
          </span>
        </div>
        <span className="desk-ribbon" />
      </div>

      <div className="desk-phone">
        <span className="phone-speaker" />
        <div className="phone-screen">
          <div className="phone-status">
            <CloudCheck size={13} aria-hidden="true" />
            <span>Al día</span>
          </div>
          <div className="phone-row">
            <span className="phone-cover" style={{ backgroundColor: '#2F5DA8' }} />
            <span>Biología</span>
            <Check size={12} aria-hidden="true" />
          </div>
          <div className="phone-row">
            <span className="phone-cover" style={{ backgroundColor: '#C2700F' }} />
            <span>Cálculo</span>
            <Check size={12} aria-hidden="true" />
          </div>
          <div className="phone-row">
            <span className="phone-cover" style={{ backgroundColor: '#3E6B52' }} />
            <span>Inglés</span>
            <Check size={12} aria-hidden="true" />
          </div>
          <div className="phone-foot">Sincronizado hace 2 s</div>
        </div>
      </div>

      <svg className="desk-trail" viewBox="0 0 120 90" aria-hidden="true">
        <path
          d="M6 74 C 34 22, 72 18, 108 42"
          fill="none"
          stroke="#B45309"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeDasharray="1 7"
        />
        <path
          d="M99 31 L110 43 L96 49"
          fill="none"
          stroke="#B45309"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <span className="desk-chip desk-chip-tablet">
        <Tablet size={14} aria-hidden="true" /> Tablet
        <span className="status-dot" />
      </span>
      <span className="desk-chip desk-chip-laptop">
        <Monitor size={14} aria-hidden="true" /> Portátil
        <span className="status-dot" />
      </span>
      <span className="desk-note">ya está en el portátil</span>
    </div>
  );
}

export default function AuthScreen({
  initialEmail,
  initialServer,
  notice,
  forceServerOpen = false,
  theme,
  onToggleTheme,
  onAuthenticated,
}: AuthScreenProps) {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [server, setServer] = useState(initialServer || DEFAULT_SYNC_SERVER);
  const [serverOpen, setServerOpen] = useState(forceServerOpen);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [probe, setProbe] = useState<ProbeState>({ status: 'idle' });

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const serverRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  const host = useMemo(() => serverHost(normalizeServerUrl(server) || server), [server]);
  const busyLabel = mode === 'login' ? 'Entrando…' : 'Creando cuenta…';

  const switchMode = (next: Mode) => {
    if (next === mode || busy) return;
    setMode(next);
    setErrors({});
    setFormError(null);
  };

  const focusFirstError = (nextErrors: FieldErrors) => {
    if (nextErrors.email) emailRef.current?.focus();
    else if (nextErrors.password) passwordRef.current?.focus();
    else if (nextErrors.server) {
      setServerOpen(true);
      window.setTimeout(() => serverRef.current?.focus(), 0);
    }
  };

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    const cleanEmail = email.trim();
    if (!cleanEmail) next.email = 'Escribe tu correo electrónico.';
    else if (!EMAIL_RE.test(cleanEmail)) next.email = 'Escribe un correo válido, como nombre@correo.com.';
    if (!password) next.password = 'Escribe tu contraseña.';
    else if (mode === 'register' && password.length < 6) next.password = 'Usa al menos 6 caracteres.';
    if (!normalizeServerUrl(server)) next.server = 'Escribe una URL válida, como https://sync.ejemplo.com.';
    return next;
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setFormError(null);
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      focusFirstError(nextErrors);
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanServer = normalizeServerUrl(server);
    setBusy(true);
    try {
      const device = getOrCreateDevice();
      const result =
        mode === 'login'
          ? await loginAccount(cleanServer, cleanEmail, password, device)
          : await registerAccount(cleanServer, cleanEmail, password, device);
      const session: Session = {
        serverUrl: cleanServer,
        email: cleanEmail,
        token: result.token,
        deviceId: device.deviceId,
        deviceName: device.deviceName,
      };
      savePreferences({ email: cleanEmail, serverUrl: cleanServer });
      onAuthenticated(session, mode);
    } catch (error) {
      const message =
        error instanceof SyncApiError
          ? error.message
          : 'No se pudo completar la conexión. Revisa los datos e inténtalo otra vez.';
      setFormError(message);
      window.setTimeout(() => errorRef.current?.focus(), 0);
    } finally {
      setBusy(false);
    }
  };

  const probeServer = async () => {
    const clean = normalizeServerUrl(server);
    if (!clean) {
      setErrors((prev) => ({ ...prev, server: 'Escribe una URL válida, como https://sync.ejemplo.com.' }));
      serverRef.current?.focus();
      return;
    }
    setErrors((prev) => ({ ...prev, server: undefined }));
    setProbe({ status: 'checking' });
    try {
      const ms = await checkHealth(clean);
      setProbe({ status: 'ok', message: `Conexión correcta · ${ms} ms` });
    } catch (error) {
      setProbe({
        status: 'error',
        message: error instanceof SyncApiError ? error.message : 'No se pudo conectar con el servidor.',
      });
    }
  };

  return (
    <div className="auth-page">
      <a className="skip-link" href="#acceso">
        Saltar al formulario de acceso
      </a>

      <header className="topbar">
        <a className="brand" href="./" aria-label="BestNotes, abrir la app">
          <Logo size={34} />
          <span className="brand-name">BestNotes</span>
          <span className="brand-tag">Sync</span>
        </a>
        <div className="topbar-actions">
          <a className="top-link" href="./">
            Abrir la app <ArrowUpRight size={15} aria-hidden="true" />
          </a>
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
            title={theme === 'dark' ? 'Tema claro' : 'Tema oscuro'}
          >
            {theme === 'dark' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
          </button>
        </div>
      </header>

      <main className="auth-main" id="acceso">
        <section className="hero-copy" aria-labelledby="hero-title">
          <p className="hand-line">sin cables ni correos a ti mismo</p>
          <h1 id="hero-title">
            Empieza en el móvil.
            <br />
            Repasa en el <span className="marker">portátil</span>.
          </h1>
          <p className="hero-lead">
            BestNotes Sync reúne tus cuadernos, tu tinta y tus PDF en un solo lugar. Entra desde cualquier navegador y
            sigue donde lo dejaste en tus apps de Android o iPhone.
          </p>

          <ul className="feature-ledger">
            <li>
              <span className="feature-icon feature-icon-blue" aria-hidden="true">
                <RefreshCw size={17} />
              </span>
              <div>
                <strong>Se mezcla solo</strong>
                <span>Cada cambio se envía al momento y gana la última edición, sin pisar tus apuntes.</span>
              </div>
            </li>
            <li>
              <span className="feature-icon feature-icon-amber" aria-hidden="true">
                <ShieldCheck size={17} />
              </span>
              <div>
                <strong>Tu contraseña no viaja</strong>
                <span>Se convierte en una clave aquí mismo, con PBKDF2-SHA256. El servidor nunca ve la contraseña.</span>
              </div>
            </li>
            <li>
              <span className="feature-icon feature-icon-green" aria-hidden="true">
                <Layers size={17} />
              </span>
              <div>
                <strong>Todo tu cuaderno</strong>
                <span>Cuadernos, tinta, textos, carpetas y PDF viajan juntos entre tus dispositivos.</span>
              </div>
            </li>
          </ul>

          <DeskScene />
        </section>

        <section className="auth-panel" aria-labelledby="auth-title">
          <div className="auth-switch" role="group" aria-label="Tipo de acceso">
            <button
              type="button"
              className={mode === 'login' ? 'is-active' : ''}
              aria-pressed={mode === 'login'}
              onClick={() => switchMode('login')}
              disabled={busy}
            >
              Entrar
            </button>
            <button
              type="button"
              className={mode === 'register' ? 'is-active' : ''}
              aria-pressed={mode === 'register'}
              onClick={() => switchMode('register')}
              disabled={busy}
            >
              Crear cuenta
            </button>
          </div>

          <div className="auth-head">
            <h2 id="auth-title">{mode === 'login' ? 'Qué bien verte.' : 'Empieza tu biblioteca.'}</h2>
            <p>
              {mode === 'login'
                ? 'Entra con la misma cuenta que usas en tus apps.'
                : 'Crea una cuenta nueva y úsala también en Android o iPhone.'}
            </p>
          </div>

          {notice ? (
            <div className="notice notice-info" role="status">
              <CircleAlert size={17} aria-hidden="true" />
              <span>{notice}</span>
            </div>
          ) : null}

          <form className="auth-form" onSubmit={submit} noValidate>
            {formError ? (
              <div className="notice notice-error" role="alert" tabIndex={-1} ref={errorRef}>
                <CircleAlert size={17} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            ) : null}

            <div className="field">
              <label htmlFor="auth-email">Correo electrónico</label>
              <input
                id="auth-email"
                ref={emailRef}
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                spellCheck={false}
                autoCapitalize="none"
                placeholder="tu@correo.com"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                }}
                aria-invalid={errors.email ? true : undefined}
                aria-describedby={errors.email ? 'auth-email-error' : undefined}
                disabled={busy}
              />
              {errors.email ? (
                <p className="field-error" id="auth-email-error">
                  {errors.email}
                </p>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor="auth-password">Contraseña</label>
              <div className="input-with-action">
                <input
                  id="auth-password"
                  ref={passwordRef}
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder={mode === 'register' ? 'Mínimo 6 caracteres' : 'Tu contraseña'}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                  }}
                  aria-invalid={errors.password ? true : undefined}
                  aria-describedby={errors.password ? 'auth-password-error' : mode === 'register' ? 'auth-password-hint' : undefined}
                  disabled={busy}
                />
                <button
                  type="button"
                  className="input-action"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  aria-pressed={showPassword}
                  disabled={busy}
                >
                  {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </div>
              {errors.password ? (
                <p className="field-error" id="auth-password-error">
                  {errors.password}
                </p>
              ) : null}
              {mode === 'register' && !errors.password ? (
                <p className="field-hint" id="auth-password-hint">
                  Si el correo ya existe, se actualiza la contraseña y se cierran las sesiones abiertas en otros
                  dispositivos.
                </p>
              ) : null}
            </div>

            <details
              className="server-details"
              open={serverOpen}
              onToggle={(event) => setServerOpen((event.currentTarget as HTMLDetailsElement).open)}
            >
              <summary>
                <Server size={15} aria-hidden="true" />
                <span>
                  Servidor <span className="server-host">{host}</span>
                </span>
              </summary>
              <div className="server-body">
                <div className="field">
                  <label htmlFor="auth-server">URL del servidor</label>
                  <input
                    id="auth-server"
                    ref={serverRef}
                    name="server"
                    type="url"
                    inputMode="url"
                    autoComplete="url"
                    spellCheck={false}
                    autoCapitalize="none"
                    placeholder="https://sync.ejemplo.com"
                    value={server}
                    onChange={(event) => {
                      setServer(event.target.value);
                      setProbe({ status: 'idle' });
                      if (errors.server) setErrors((prev) => ({ ...prev, server: undefined }));
                    }}
                    aria-invalid={errors.server ? true : undefined}
                    aria-describedby={errors.server ? 'auth-server-error' : 'auth-server-hint'}
                    disabled={busy}
                  />
                  {errors.server ? (
                    <p className="field-error" id="auth-server-error">
                      {errors.server}
                    </p>
                  ) : null}
                  <p className="field-hint" id="auth-server-hint">
                    Usa la misma URL que pusiste en Ajustes → Sincronización. Déjala como está para el servidor de
                    BestNotes.
                  </p>
                  <div className="probe-row">
                    <button
                      type="button"
                      className="btn btn-ghost btn-small"
                      onClick={probeServer}
                      disabled={probe.status === 'checking' || busy}
                    >
                      {probe.status === 'checking' ? <LoaderCircle size={15} className="spin" aria-hidden="true" /> : null}
                      {probe.status === 'checking' ? 'Comprobando…' : 'Probar conexión'}
                    </button>
                    <span className={`probe-status probe-${probe.status}`} role="status">
                      {probe.status === 'ok' ? (
                        <>
                          <Check size={14} aria-hidden="true" /> {probe.message}
                        </>
                      ) : probe.status === 'error' ? (
                        probe.message
                      ) : null}
                    </span>
                  </div>
                </div>
              </div>
            </details>

            <button type="submit" className="btn btn-primary btn-submit" disabled={busy}>
              {busy ? <span className="spinner spinner-light" aria-hidden="true" /> : null}
              {busy ? busyLabel : mode === 'login' ? 'Entrar y sincronizar' : 'Crear cuenta y sincronizar'}
              {!busy ? <ArrowRight size={18} aria-hidden="true" /> : null}
            </button>
          </form>

          <p className="auth-privacy">
            <ShieldCheck size={15} aria-hidden="true" />
            <span>
              Tu contraseña nunca se envía. La clave se deriva en este dispositivo con PBKDF2 y el servidor solo guarda
              un hash.
            </span>
          </p>
          <p className="auth-alt">
            ¿Aún no tienes la app?{' '}
            <a href="https://github.com/ElioXY/BestNotes/releases/latest" target="_blank" rel="noreferrer">
              Descarga BestNotes para Android o iOS
            </a>
          </p>
        </section>
      </main>

      <footer className="auth-footer">
        <span>BestNotes Sync</span>
        <span>La app sigue funcionando sin conexión. La nube es opcional.</span>
      </footer>
    </div>
  );
}
