/**
 * BestNotes Sync web client — protocol for the Rust sync server in /server.
 *
 * The server protocol is shared with the Android, iOS and web apps:
 *   POST /api/register  { email, authKey, deviceId, deviceName } -> { token }
 *   POST /api/login     { email, authKey, deviceId, deviceName } -> { token }
 *   POST /api/logout    { token }                                -> { ok }
 *   POST /api/pull      { since }                                -> rows + deleted + serverTime
 *   POST /api/push      { notebooks, pages, folders, pdfs, deleted } -> { serverTime, conflicts }
 *   GET/PUT /api/blob/{id}
 */
import type { Folder, Notebook, Page, PdfFile, Tombstones } from '../types';

const PRODUCTION_SERVER = 'https://bestnotes-sync-production.up.railway.app';

/**
 * The combined Docker image serves the web and the API on the same origin, so a page
 * loaded from a public host uses its own origin as the server (this also covers custom
 * domains). The Capacitor shells (localhost / capacitor://localhost) and the Vite dev
 * server keep using the public server below.
 */
function sameOriginServer(): string {
  if (typeof window === 'undefined') return '';
  const { protocol, hostname, origin } = window.location;
  if (protocol !== 'https:' && protocol !== 'http:') return '';
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]') return '';
  if (!origin || origin === 'null') return '';
  return origin;
}

/** Default server shown on the login screen. Override with VITE_SYNC_SERVER_URL at build time. */
export const DEFAULT_SYNC_SERVER =
  (import.meta.env.VITE_SYNC_SERVER_URL ?? '').trim() || sameOriginServer() || PRODUCTION_SERVER;

export class SyncApiError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = 'SyncApiError';
    this.status = status;
  }
}

/** Accepts "sync.example.com", "https://sync.example.com/" or "http://localhost:8080". */
export function normalizeServerUrl(input: string): string {
  let value = input.trim();
  if (!value) return '';
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
  value = value.replace(/\/+$/, '');
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    if (!url.hostname) return '';
    return value;
  } catch {
    return '';
  }
}

export function serverHost(serverUrl: string): string {
  try {
    return new URL(normalizeServerUrl(serverUrl) || serverUrl).host;
  } catch {
    return serverUrl.replace(/^https?:\/\//i, '');
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64.replace(/\s+/g, ''));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function bytesToBase64String(bytes: Uint8Array): string {
  return bytesToBase64(bytes);
}

/** PBKDF2-SHA256 (120 000 iterations, 256 bits) — identical to the apps and src/sync/engine.ts. */
export async function deriveAuthKey(email: string, password: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new SyncApiError('Este navegador no permite derivar la clave. Abre la web con HTTPS.', 0);
  }
  const encoder = new TextEncoder();
  const material = await subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: encoder.encode(`bestnotes:${email.trim().toLowerCase()}`),
      iterations: 120_000,
      hash: 'SHA-256',
    },
    material,
    256,
  );
  return bytesToBase64(new Uint8Array(bits));
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  token?: string;
  rawBody?: BodyInit;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

async function request<T>(serverUrl: string, path: string, options: RequestOptions = {}): Promise<T> {
  const base = normalizeServerUrl(serverUrl);
  if (!base) throw new SyncApiError('La URL del servidor no es válida. Escribe una dirección como https://sync.ejemplo.com', 0);

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), options.timeoutMs ?? 30_000);
  const headers: Record<string, string> = { Accept: 'application/json', ...(options.headers ?? {}) };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  let body: BodyInit | undefined;
  if (options.rawBody !== undefined) body = options.rawBody;
  else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      method: options.method ?? (body !== undefined ? 'POST' : 'GET'),
      headers,
      body,
      signal: controller.signal,
    });
  } catch {
    if (controller.signal.aborted) {
      throw new SyncApiError('El servidor tardó demasiado en responder. Puede estar despertando; inténtalo otra vez.', 0);
    }
    throw new SyncApiError('No se pudo conectar con el servidor. Revisa la URL y tu conexión.', 0);
  } finally {
    window.clearTimeout(timeout);
  }

  const text = await response.text().catch(() => '');
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    let message = '';
    if (data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string') {
      message = (data as { error: string }).error;
    } else if (response.status === 404) {
      message = 'El servidor no encontró esa dirección (404). Revisa la URL.';
    } else if (response.status >= 500) {
      message = 'El servidor tuvo un problema. Inténtalo de nuevo en un momento.';
    } else {
      message = `El servidor respondió con error ${response.status}.`;
    }
    throw new SyncApiError(message, response.status);
  }

  if (data === null) throw new SyncApiError('El servidor devolvió una respuesta no válida.', response.status);
  return data as T;
}

export interface DeviceInfo {
  deviceId: string;
  deviceName: string;
}

export interface PullResponse {
  serverTime: number;
  notebooks?: Record<string, Notebook>;
  pages?: Record<string, Page>;
  folders?: Record<string, Folder>;
  pdfs?: Record<string, PdfFile>;
  deleted?: Tombstones;
  kinds?: Partial<Record<'notebooks' | 'pages' | 'folders' | 'pdfs', Record<string, unknown>>>;
}

export interface PushPayload {
  notebooks: Record<string, Notebook>;
  pages: Record<string, Page>;
  folders: Record<string, Folder>;
  pdfs: Record<string, PdfFile>;
  deleted: Tombstones;
}

export interface PushResponse {
  serverTime: number;
  conflicts?: Partial<Record<'notebooks' | 'pages' | 'folders' | 'pdfs', string[]>>;
}

export async function checkHealth(serverUrl: string): Promise<number> {
  const started = performance.now();
  const data = await request<{ ok?: boolean }>(serverUrl, '/api/health', { timeoutMs: 20_000 });
  if (data?.ok !== true) throw new SyncApiError('El servidor respondió, pero no está listo para sincronizar.', 0);
  return Math.max(1, Math.round(performance.now() - started));
}

export async function registerAccount(
  serverUrl: string,
  email: string,
  password: string,
  device: DeviceInfo,
): Promise<{ token: string }> {
  const cleanEmail = email.trim().toLowerCase();
  const authKey = await deriveAuthKey(cleanEmail, password);
  try {
    return await request<{ token: string }>(serverUrl, '/api/register', {
      body: { email: cleanEmail, authKey, deviceId: device.deviceId, deviceName: device.deviceName },
    });
  } catch (error) {
    if (error instanceof SyncApiError) {
      if (error.status === 400) throw new SyncApiError(error.message || 'Revisa el correo y la contraseña.', 400);
      if (error.status === 413) throw new SyncApiError('La petición es demasiado grande para el servidor.', 413);
    }
    throw error;
  }
}

export async function loginAccount(
  serverUrl: string,
  email: string,
  password: string,
  device: DeviceInfo,
): Promise<{ token: string }> {
  const cleanEmail = email.trim().toLowerCase();
  const authKey = await deriveAuthKey(cleanEmail, password);
  try {
    return await request<{ token: string }>(serverUrl, '/api/login', {
      body: { email: cleanEmail, authKey, deviceId: device.deviceId, deviceName: device.deviceName },
    });
  } catch (error) {
    if (error instanceof SyncApiError && error.status === 401) {
      throw new SyncApiError('Correo o contraseña incorrectos. Revisa los datos o crea la cuenta si aún no existe.', 401);
    }
    throw error;
  }
}

export async function logoutSession(serverUrl: string, token: string): Promise<void> {
  try {
    await request<{ ok?: boolean }>(serverUrl, '/api/logout', { token, body: { token }, timeoutMs: 10_000 });
  } catch {
    /* The local session is cleared even if the server is unreachable. */
  }
}

export async function pullChanges(serverUrl: string, token: string, since: number): Promise<PullResponse> {
  return request<PullResponse>(serverUrl, '/api/pull', { token, body: { token, since } });
}

export async function pushChanges(serverUrl: string, token: string, payload: PushPayload): Promise<PushResponse> {
  return request<PushResponse>(serverUrl, '/api/push', { token, body: { token, ...payload } });
}

export async function fetchBlob(serverUrl: string, token: string, id: string): Promise<Blob> {
  const base = normalizeServerUrl(serverUrl);
  if (!base) throw new SyncApiError('La URL del servidor no es válida.', 0);
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 60_000);
  let response: Response;
  try {
    response = await fetch(`${base}/api/blob/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    });
  } catch {
    throw new SyncApiError('No se pudo descargar el PDF. Revisa tu conexión.', 0);
  } finally {
    window.clearTimeout(timeout);
  }
  if (!response.ok) {
    if (response.status === 401) throw new SyncApiError('Tu sesión caducó. Vuelve a entrar.', 401);
    if (response.status === 404) throw new SyncApiError('Este PDF aún no está guardado en el servidor.', 404);
    throw new SyncApiError(`No se pudo descargar el PDF (error ${response.status}).`, response.status);
  }
  return response.blob();
}

export async function putBlob(serverUrl: string, token: string, id: string, bytes: Uint8Array): Promise<void> {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  await request<{ ok?: boolean }>(serverUrl, `/api/blob/${encodeURIComponent(id)}`, {
    method: 'PUT',
    token,
    rawBody: buffer,
    headers: { 'Content-Type': 'application/octet-stream' },
    timeoutMs: 60_000,
  });
}
