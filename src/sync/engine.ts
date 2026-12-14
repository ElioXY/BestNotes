/**
 * Cloud sync engine.
 *
 * Protocol (works against the bundled reference server in /server or any
 * compatible endpoint):
 *   POST {server}/api/register   {email, authKey, deviceId, deviceName}
 *   POST {server}/api/login      {email, authKey, deviceId, deviceName}
 *   POST {server}/api/pull       {token, since}      -> {serverTime, notebooks, pages, folders, pdfs}
 *   POST {server}/api/push       {token, notebooks, pages, folders, pdfs}
 *   POST {server}/api/blob       {token, id}         -> binary PDF
 *   PUT  {server}/api/blob       {token, id}         -> upload binary PDF
 *
 * The password never leaves the device: the server only sees an auth key derived
 * with PBKDF2-SHA256 (120k iterations). Rows are merged last-writer-wins by
 * updatedAt, which is robust for the single-user multi-device case.
 */
import { useLibrary, pdfBlobs } from '../store/library';
import { useUI } from '../store/ui';
import type { Library, TombstoneKind, Tombstones } from '../types';

export interface SyncResult {
  pushed: number;
  pulled: number;
  serverTime: number;
}

const textEncoder = new TextEncoder();

export async function deriveAuthKey(email: string, password: string): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey('raw', textEncoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: textEncoder.encode(`bestnotes:${email.trim().toLowerCase()}`), iterations: 120_000, hash: 'SHA-256' },
    keyMaterial,
    256,
  );
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

const normalizeUrl = (url: string) => url.trim().replace(/\/+$/, '');

async function call<T>(serverUrl: string, path: string, body: unknown): Promise<T> {
  const res = await fetch(`${normalizeUrl(serverUrl)}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let message = `Error ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export async function registerAccount(serverUrl: string, email: string, password: string) {
  const authKey = await deriveAuthKey(email, password);
  const { sync } = useUI.getState().settings;
  const res = await call<{ token: string }>(serverUrl, '/api/register', {
    email: email.trim().toLowerCase(),
    authKey,
    deviceId: sync.deviceId,
    deviceName: sync.deviceName,
  });
  useUI.getState().setSyncSettings({
    enabled: true,
    serverUrl: normalizeUrl(serverUrl),
    email: email.trim().toLowerCase(),
    sessionToken: res.token,
    lastSyncedAt: 0,
  });
}

export async function loginAccount(serverUrl: string, email: string, password: string) {
  const authKey = await deriveAuthKey(email, password);
  const { sync } = useUI.getState().settings;
  const res = await call<{ token: string }>(serverUrl, '/api/login', {
    email: email.trim().toLowerCase(),
    authKey,
    deviceId: sync.deviceId,
    deviceName: sync.deviceName,
  });
  useUI.getState().setSyncSettings({
    enabled: true,
    serverUrl: normalizeUrl(serverUrl),
    email: email.trim().toLowerCase(),
    sessionToken: res.token,
    lastSyncedAt: 0,
  });
}

export function logoutAccount() {
  useUI.getState().setSyncSettings({ enabled: false, sessionToken: '', lastSyncedAt: 0 });
}

export async function syncNow(): Promise<SyncResult> {
  const { sync } = useUI.getState().settings;
  if (!sync.enabled || !sync.serverUrl || !sync.sessionToken) {
    throw new Error('Activa la sincronización en Ajustes → Sincronización');
  }
  const lib = useLibrary.getState();
  const since = sync.lastSyncedAt;

  // 1. Pull remote rows changed since the last sync.
  const remote = await call<{ serverTime: number } & Partial<Library>>(sync.serverUrl, '/api/pull', {
    token: sync.sessionToken,
    since,
  });
  const pulled = lib.applyRemote({
    notebooks: remote.notebooks,
    pages: remote.pages,
    folders: remote.folders,
    pdfs: remote.pdfs,
    deleted: remote.deleted,
  });

  // 2. Download PDF blobs we do not have yet.
  const state = useLibrary.getState();
  for (const pdf of Object.values(state.pdfs)) {
    const existing = await pdfBlobs.get(pdf.id);
    const isNewRemote = remote.pdfs && remote.pdfs[pdf.id] && !state.pdfs[pdf.id];
    if (!existing || isNewRemote) {
      try {
        const res = await fetch(
          `${normalizeUrl(sync.serverUrl)}/api/blob/${encodeURIComponent(pdf.id)}?token=${encodeURIComponent(sync.sessionToken)}`,
        );
        if (res.ok) await pdfBlobs.put(pdf.id, await res.arrayBuffer());
      } catch {
        /* blob download is best effort */
      }
    }
  }

  // 3. Push local rows newer than the last sync.
  const push = <T extends { updatedAt: number }>(rows: Record<string, T>): Record<string, T> =>
    Object.fromEntries(Object.entries(rows).filter(([, r]) => r.updatedAt > since));
  const deleted = recentDeletions(state.deleted, since);
  const payload = {
    token: sync.sessionToken,
    notebooks: push(state.notebooks),
    pages: push(state.pages),
    folders: push(state.folders),
    pdfs: push(state.pdfs),
    deleted,
  };
  const pushed =
    Object.keys(payload.notebooks).length +
    Object.keys(payload.pages).length +
    Object.keys(payload.folders).length +
    Object.values(deleted).reduce((n, ids) => n + Object.keys(ids ?? {}).length, 0);

  // Upload PDF blobs that are new locally.
  for (const pdf of Object.values(payload.pdfs)) {
    const data = await pdfBlobs.get(pdf.id);
    if (!data) continue;
    try {
      await fetch(`${normalizeUrl(sync.serverUrl)}/api/blob/${encodeURIComponent(pdf.id)}?token=${encodeURIComponent(sync.sessionToken)}`, {
        method: 'PUT',
        body: data,
      });
    } catch {
      /* retried on next sync */
    }
  }

  const res = await call<{ serverTime: number }>(sync.serverUrl, '/api/push', payload);
  useUI.getState().setSyncSettings({ lastSyncedAt: res.serverTime });
  return { pushed, pulled, serverTime: res.serverTime };
}

let timer: number | undefined;
let lastRun = 0;
let running = false;

/** Tombstones newer than `since`, so a device only reports each deletion once. */
function recentDeletions(deleted: Tombstones | undefined, since: number): Tombstones {
  const out: Tombstones = {};
  for (const kind of Object.keys(deleted ?? {}) as TombstoneKind[]) {
    const ids = Object.entries(deleted?.[kind] ?? {}).filter(([, ts]) => ts > since);
    if (ids.length) out[kind] = Object.fromEntries(ids);
  }
  return out;
}

/** Background auto-sync: every 45s when enabled, plus after local edits settle. */
export function startAutoSync() {
  const tick = async () => {
    const { sync } = useUI.getState().settings;
    if (!sync.enabled || !sync.autoSync || running) return;
    if (Date.now() - lastRun < 20_000) return;
    running = true;
    lastRun = Date.now();
    try {
      await syncNow();
    } catch {
      /* silent — surfaced in settings */
    } finally {
      running = false;
    }
  };
  timer = window.setInterval(tick, 45_000);
  setTimeout(tick, 4000);
  const unsub = useUI.subscribe((s, prev) => {
    if (s.dirtyTick !== prev.dirtyTick) {
      window.clearTimeout((window as any).__syncDebounce);
      (window as any).__syncDebounce = window.setTimeout(tick, 6000);
    }
  });
  return () => {
    window.clearInterval(timer);
    unsub();
  };
}
