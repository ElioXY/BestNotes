/**
 * Local-first state for the BestNotes Sync web client.
 *
 * The browser keeps a cache per account, merges server rows with last-write-wins
 * (exactly like the apps and the KMP shared module) and records tombstones for
 * deletions so they travel to every device.
 */
import type { Folder, Library, Notebook, Page, PdfFile, TombstoneKind, Tombstones } from '../types';
import type { PullResponse, PushPayload } from './api';

export const KINDS: TombstoneKind[] = ['notebooks', 'pages', 'folders', 'pdfs'];

export interface Session {
  serverUrl: string;
  email: string;
  token: string;
  deviceId: string;
  deviceName: string;
}

export interface Preferences {
  email: string;
  serverUrl: string;
}

export type ActivityKind = 'sync' | 'notebook' | 'page' | 'folder' | 'import' | 'export' | 'account' | 'connection';

export interface ActivityEntry {
  id: string;
  at: number;
  kind: ActivityKind;
  text: string;
}

export interface CacheSnapshot {
  library: Library;
  lastSyncedAt: number;
  activity: ActivityEntry[];
}

const SESSION_KEY = 'bestnotes.sync.web.session.v1';
const DEVICE_KEY = 'bestnotes.sync.web.device.v1';
const PREFS_KEY = 'bestnotes.sync.web.prefs.v1';
const THEME_KEY = 'bestnotes.sync.theme.v1';
const cacheKey = (serverUrl: string, email: string) =>
  `bestnotes.sync.web.cache.v2:${serverUrl.trim().toLowerCase()}|${email.trim().toLowerCase()}`;

/** Old Railway deployment that was replaced by the public server; saved sessions are dropped. */
const LEGACY_SERVER_RE = /^https?:\/\/bestnotes-sync-production\.up\.railway\.app\/?$/i;
export function isLegacyServer(url: string): boolean {
  return LEGACY_SERVER_RE.test(url.trim());
}

export function uid(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    /* fall through */
  }
  return `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function emptyLibrary(): Library {
  return { notebooks: {}, pages: {}, folders: {}, pdfs: {}, deleted: {} };
}

function asRecord<T>(value: unknown): Record<string, T> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, T>) : {};
}

/** Takes whatever came from a server, cache or backup and returns well-shaped collections. */
export function sanitizeLibrary(raw: unknown): Library {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const nested = source.library && typeof source.library === 'object' ? (source.library as Record<string, unknown>) : source;
  const notebooks = asRecord<Notebook>(nested.notebooks);
  const pages = asRecord<Page>(nested.pages);
  const folders = asRecord<Folder>(nested.folders);
  const pdfs = asRecord<PdfFile>(nested.pdfs);

  const deleted: Tombstones = {};
  const rawDeleted = asRecord<unknown>(nested.deleted);
  for (const kind of KINDS) {
    const rows = asRecord<unknown>(rawDeleted[kind]);
    const out: Record<string, number> = {};
    for (const [id, value] of Object.entries(rows)) {
      const ts = Number(value);
      if (Number.isFinite(ts) && ts > 0) out[id] = ts;
    }
    if (Object.keys(out).length) deleted[kind] = out;
  }

  return { notebooks, pages, folders, pdfs, deleted };
}

// ---------------------------------------------------------------------------
// Session, device, preferences and theme
// ---------------------------------------------------------------------------

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Session>;
    if (
      !parsed ||
      typeof parsed.serverUrl !== 'string' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.token !== 'string' ||
      !parsed.token
    ) {
      return null;
    }
    if (isLegacyServer(parsed.serverUrl)) {
      clearSession();
      return null;
    }
    return {
      serverUrl: parsed.serverUrl,
      email: parsed.email,
      token: parsed.token,
      deviceId: typeof parsed.deviceId === 'string' ? parsed.deviceId : uid(),
      deviceName: typeof parsed.deviceName === 'string' ? parsed.deviceName : 'Este navegador',
    };
  } catch {
    return null;
  }
}

export function saveSession(session: Session): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    /* storage blocked: the session lives in memory only */
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

export function loadPreferences(): Preferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { email: '', serverUrl: '' };
    const parsed = JSON.parse(raw) as Partial<Preferences>;
    const serverUrl = typeof parsed.serverUrl === 'string' ? parsed.serverUrl : '';
    return {
      email: typeof parsed.email === 'string' ? parsed.email : '',
      serverUrl: isLegacyServer(serverUrl) ? '' : serverUrl,
    };
  } catch {
    return { email: '', serverUrl: '' };
  }
}

export function savePreferences(prefs: Preferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}

function detectBrowserName(userAgent: string): string {
  if (/Edg\//i.test(userAgent)) return 'Edge';
  if (/OPR\//i.test(userAgent)) return 'Opera';
  if (/Firefox\//i.test(userAgent)) return 'Firefox';
  if (/Chrome\//i.test(userAgent)) return 'Chrome';
  if (/Safari\//i.test(userAgent)) return 'Safari';
  return 'Navegador';
}

function detectOsName(userAgent: string): string {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'iOS';
  if (/Android/i.test(userAgent)) return 'Android';
  if (/Windows/i.test(userAgent)) return 'Windows';
  if (/Mac OS X|Macintosh/i.test(userAgent)) return 'macOS';
  if (/Linux/i.test(userAgent)) return 'Linux';
  return 'tu dispositivo';
}

export function getOrCreateDevice(): { deviceId: string; deviceName: string } {
  const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const detectedName = `${detectBrowserName(userAgent)} en ${detectOsName(userAgent)}`;
  try {
    const raw = localStorage.getItem(DEVICE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { id?: string; name?: string };
      if (parsed && typeof parsed.id === 'string' && parsed.id) {
        return { deviceId: parsed.id, deviceName: typeof parsed.name === 'string' && parsed.name ? parsed.name : detectedName };
      }
    }
  } catch {
    /* ignore */
  }
  const device = { id: uid(), name: detectedName };
  try {
    localStorage.setItem(DEVICE_KEY, JSON.stringify(device));
  } catch {
    /* ignore */
  }
  return { deviceId: device.id, deviceName: device.name };
}

export type ThemeChoice = 'light' | 'dark';

export function loadTheme(): ThemeChoice {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    /* ignore */
  }
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
  return 'light';
}

export function saveTheme(theme: ThemeChoice): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------------------
// Cache
// ---------------------------------------------------------------------------

export function loadCache(serverUrl: string, email: string): CacheSnapshot | null {
  try {
    const raw = localStorage.getItem(cacheKey(serverUrl, email));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const library = sanitizeLibrary(parsed.library ?? parsed);
    const lastSyncedAt = Number(parsed.lastSyncedAt);
    const activityRaw = Array.isArray(parsed.activity) ? parsed.activity : [];
    const activity: ActivityEntry[] = [];
    for (const item of activityRaw) {
      if (!item || typeof item !== 'object') continue;
      const entry = item as Partial<ActivityEntry>;
      if (typeof entry.id === 'string' && typeof entry.text === 'string' && Number.isFinite(Number(entry.at))) {
        activity.push({
          id: entry.id,
          at: Number(entry.at),
          kind: (entry.kind as ActivityKind) ?? 'sync',
          text: entry.text,
        });
      }
    }
    return {
      library,
      lastSyncedAt: Number.isFinite(lastSyncedAt) && lastSyncedAt > 0 ? lastSyncedAt : 0,
      activity: activity.slice(0, 40),
    };
  } catch {
    return null;
  }
}

export function saveCache(serverUrl: string, email: string, snapshot: CacheSnapshot): boolean {
  try {
    localStorage.setItem(
      cacheKey(serverUrl, email),
      JSON.stringify({
        library: snapshot.library,
        lastSyncedAt: snapshot.lastSyncedAt,
        activity: snapshot.activity.slice(0, 40),
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export function clearCache(serverUrl: string, email: string): void {
  try {
    localStorage.removeItem(cacheKey(serverUrl, email));
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------------------
// Merge (last-write-wins) and diffing
// ---------------------------------------------------------------------------

function rowsFromPull(remote: PullResponse, kind: TombstoneKind): Record<string, unknown> {
  const fromKinds = remote.kinds && typeof remote.kinds === 'object' ? remote.kinds[kind] : undefined;
  const flat = (remote as unknown as Record<string, unknown>)[kind];
  const out: Record<string, unknown> = {};
  if (fromKinds && typeof fromKinds === 'object') Object.assign(out, fromKinds);
  if (flat && typeof flat === 'object' && !Array.isArray(flat)) Object.assign(out, flat);
  return out;
}

function rowUpdatedAt(row: unknown): number {
  if (!row || typeof row !== 'object') return 0;
  const value = Number((row as { updatedAt?: unknown }).updatedAt);
  return Number.isFinite(value) ? value : 0;
}

/**
 * Merges remote rows and tombstones into the local library using LWW by
 * `updatedAt`. Rows killed by a tombstone are removed unless a newer local edit
 * exists. Returns how many visible changes arrived.
 */
export function mergeRemote(local: Library, remote: PullResponse): { library: Library; received: number } {
  let received = 0;

  const deleted: Tombstones = {};
  for (const kind of KINDS) deleted[kind] = { ...(local.deleted?.[kind] ?? {}) };

  const remoteDeleted = remote.deleted && typeof remote.deleted === 'object' ? remote.deleted : {};
  for (const kind of KINDS) {
    const entries = asRecord<unknown>(remoteDeleted[kind]);
    for (const [id, value] of Object.entries(entries)) {
      const ts = Number(value);
      if (!Number.isFinite(ts) || ts <= 0) continue;
      const current = deleted[kind]?.[id] ?? 0;
      if (ts > current) deleted[kind]![id] = ts;
    }
  }

  const next: Library = {
    notebooks: { ...local.notebooks },
    pages: { ...local.pages },
    folders: { ...local.folders },
    pdfs: { ...local.pdfs },
    deleted,
  };

  for (const kind of KINDS) {
    const rows = next[kind] as Record<string, { updatedAt?: number }>;
    const tombstones = deleted[kind] ?? {};
    for (const id of Object.keys(rows)) {
      if ((tombstones[id] ?? 0) >= rowUpdatedAt(rows[id])) {
        delete rows[id];
        received++;
      }
    }

    const incoming = rowsFromPull(remote, kind);
    for (const [id, rawRow] of Object.entries(incoming)) {
      if (!rawRow || typeof rawRow !== 'object' || Array.isArray(rawRow)) continue;
      const row = rawRow as Record<string, unknown>;
      const incomingAt = rowUpdatedAt(row);
      const tombstoneAt = tombstones[id] ?? 0;

      if (incomingAt > 0 && tombstoneAt > incomingAt) continue;

      const existing = rows[id];
      if (existing && incomingAt <= rowUpdatedAt(existing)) continue;

      // A newer row than an old tombstone revives the id cleanly.
      if (tombstoneAt > 0 && incomingAt > tombstoneAt) delete tombstones[id];

      (rows as Record<string, unknown>)[id] = { ...row, id: typeof row.id === 'string' ? row.id : id };
      received++;
    }
  }

  return { library: next, received };
}

/** Changes newer than `since`, ready for POST /api/push. */
export function buildPushPayload(library: Library, since: number): { payload: PushPayload; count: number } {
  const payload: PushPayload = { notebooks: {}, pages: {}, folders: {}, pdfs: {}, deleted: {} };
  let count = 0;

  for (const kind of KINDS) {
    const rows = library[kind] as Record<string, { updatedAt?: number }>;
    for (const [id, row] of Object.entries(rows)) {
      if (rowUpdatedAt(row) > since) {
        (payload[kind] as Record<string, unknown>)[id] = row;
        count++;
      }
    }
    const tombstones = library.deleted?.[kind] ?? {};
    for (const [id, ts] of Object.entries(tombstones)) {
      if (ts > since && ts > rowUpdatedAt(rows[id])) {
        if (!payload.deleted[kind]) payload.deleted[kind] = {};
        payload.deleted[kind]![id] = ts;
        count++;
      }
    }
  }

  return { payload, count };
}

/** Keeps only pending rows and tombstones that are still valid after merging remote data. */
export function reconcilePushPayload(payload: PushPayload, merged: Library): PushPayload {
  const out: PushPayload = { notebooks: {}, pages: {}, folders: {}, pdfs: {}, deleted: {} };
  for (const kind of KINDS) {
    const rows = merged[kind] as Record<string, { updatedAt?: number }>;
    for (const [id, row] of Object.entries(payload[kind] as Record<string, { updatedAt?: number }>)) {
      const survivor = rows[id];
      if (survivor && rowUpdatedAt(survivor) === rowUpdatedAt(row)) {
        (out[kind] as Record<string, unknown>)[id] = survivor;
      }
    }
    for (const [id, ts] of Object.entries(payload.deleted[kind] ?? {})) {
      const mergedTs = merged.deleted?.[kind]?.[id] ?? 0;
      if (mergedTs === ts && ts > rowUpdatedAt(rows[id])) {
        if (!out.deleted[kind]) out.deleted[kind] = {};
        out.deleted[kind]![id] = ts;
      }
    }
  }
  return out;
}

export function countPushPayload(payload: PushPayload): number {
  let count = 0;
  for (const kind of KINDS) count += Object.keys(payload[kind]).length;
  for (const kind of KINDS) count += Object.keys(payload.deleted[kind] ?? {}).length;
  return count;
}

/** Number of local changes that still need to reach the server. */
export function pendingChanges(library: Library, since: number): number {
  let count = 0;
  for (const kind of KINDS) {
    const rows = library[kind] as Record<string, { updatedAt?: number }>;
    for (const row of Object.values(rows)) {
      if (rowUpdatedAt(row) > since) count++;
    }
    const tombstones = library.deleted?.[kind] ?? {};
    for (const [id, ts] of Object.entries(tombstones)) {
      if (ts > since && ts > rowUpdatedAt(rows[id])) count++;
    }
  }
  return count;
}

/** Timestamp for a local edit. Keeping it above the last server time avoids clock-skew gaps. */
export function stampAfter(since: number, previousUpdatedAt = 0): number {
  return Math.max(Date.now(), since + 1, previousUpdatedAt + 1);
}

export function mergeTombstones(a: Tombstones | undefined, b: Tombstones | undefined): Tombstones {
  const out: Tombstones = {};
  for (const kind of KINDS) {
    const rows = { ...(a?.[kind] ?? {}) };
    for (const [id, ts] of Object.entries(b?.[kind] ?? {})) {
      if (ts > (rows[id] ?? 0)) rows[id] = ts;
    }
    if (Object.keys(rows).length) out[kind] = rows;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------

const relativeFormatter = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
const shortDate = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' });
const longDate = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

export function formatRelative(timestamp: number, now = Date.now()): string {
  if (!timestamp || !Number.isFinite(timestamp)) return 'nunca';
  const diff = timestamp - now;
  const abs = Math.abs(diff);
  if (abs < 45_000) return 'ahora mismo';
  if (abs < 3_600_000) return relativeFormatter.format(Math.round(diff / 60_000), 'minute');
  if (abs < 86_400_000) return relativeFormatter.format(Math.round(diff / 3_600_000), 'hour');
  if (abs < 7 * 86_400_000) return relativeFormatter.format(Math.round(diff / 86_400_000), 'day');
  const date = new Date(timestamp);
  return date.getFullYear() === new Date(now).getFullYear() ? shortDate.format(date) : longDate.format(date);
}

export function formatDate(timestamp: number): string {
  if (!timestamp) return '—';
  const date = new Date(timestamp);
  return date.getFullYear() === new Date().getFullYear() ? shortDate.format(date) : longDate.format(date);
}

export function formatDateTime(timestamp: number): string {
  if (!timestamp) return '—';
  return new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(timestamp));
}

export function formatBytes(bytes: number): string {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return '0\u00a0kB';
  if (value < 1024) return `${value}\u00a0B`;
  const units = ['kB', 'MB', 'GB'];
  let size = value / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit++;
  }
  const formatted = new Intl.NumberFormat('es-ES', { maximumFractionDigits: size >= 10 ? 0 : 1 }).format(size);
  return `${formatted}\u00a0${units[unit]}`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('es-ES').format(value);
}

export function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function accountName(email: string): string {
  const local = email.split('@')[0] ?? '';
  const clean = local.replace(/[._-]+/g, ' ').trim();
  if (!clean) return 'estudiante';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function greeting(now = new Date()): string {
  const hour = now.getHours();
  if (hour < 6) return 'Buenas noches';
  if (hour < 13) return 'Buenos días';
  if (hour < 20) return 'Buenas tardes';
  return 'Buenas noches';
}
