#!/usr/bin/env node
/**
 * End-to-end sync test.
 *
 * Drives a running BestNotes server over real HTTP with the same requests the
 * app makes (src/sync/engine.ts): register, login on a second device, push,
 * pull, blob upload/download, conflict handling and auth errors.
 *
 * Usage:
 *   node server/tests/e2e-sync.mjs
 *   BESTNOTES_SYNC_URL=http://127.0.0.1:8080 node server/tests/e2e-sync.mjs
 */

const BASE = (process.env.BESTNOTES_SYNC_URL ?? 'http://127.0.0.1:8080').replace(/\/+$/, '');
const EMAIL = `e2e-${Date.now()}@bestnotes.test`;
const PASSWORD = 'correct horse battery staple';

let failures = 0;
function check(name, ok, detail = '') {
  if (ok) {
    console.log(`  ok   ${name}`);
  } else {
    failures++;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

/** Same derivation as deriveAuthKey() in src/sync/engine.ts. */
async function deriveAuthKey(email, password) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: new TextEncoder().encode(`bestnotes:${email.trim().toLowerCase()}`), iterations: 120_000, hash: 'SHA-256' },
    material,
    256,
  );
  return Buffer.from(new Uint8Array(bits)).toString('base64');
}

async function post(path, body, token) {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}

async function main() {
  console.log(`BestNotes sync E2E → ${BASE}`);

  // 1. Health
  const health = await fetch(`${BASE}/api/health`);
  check('GET /api/health = 200', health.status === 200);
  check('health body {ok:true}', (await health.json()).ok === true);

  const authKey = await deriveAuthKey(EMAIL, PASSWORD);
  check('authKey derived (44 chars base64)', authKey.length === 44);

  // 2. Device A registers
  const reg = await post('/api/register', {
    email: EMAIL,
    authKey,
    deviceId: 'device-a',
    deviceName: 'Pixel de prueba',
  });
  const tokenA = reg.data?.token;
  check('POST /api/register = 200', reg.status === 200, `status ${reg.status} ${JSON.stringify(reg.data)}`);
  check('register returns token', typeof tokenA === 'string' && tokenA.length === 64);

  // 3. Device A pushes a library row set (same flat shape as the app)
  const now = Date.now();
  const pdfId = 'pdfE2E0001';
  const pageId = 'pgE2E00001';
  const notebookId = 'nbE2E00001';
  const pdfBytes = new TextEncoder().encode(
    '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
      '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
  );
  const notebook = {
    id: notebookId,
    title: 'Cuaderno E2E',
    cover: { type: 'solid', color: '#F2C94C' },
    favorite: false,
    folderId: null,
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    pageIds: [pageId],
  };
  const page = {
    id: pageId,
    kind: 'pdf',
    paper: 'blank',
    background: 'white',
    orientation: 'portrait',
    strokes: [{ id: 'st1', tool: 'pen', color: '#1C1C1E', width: 2, opacity: 1, points: [{ x: 1, y: 2, p: 0.5 }] }],
    texts: [],
    images: [],
    stickers: [],
    pdfId,
    pdfPage: 0,
    createdAt: now,
    updatedAt: now,
  };
  const pdfRow = { id: pdfId, name: 'apuntes.pdf', size: pdfBytes.length, pageCount: 1, updatedAt: now };

  const pushA = await post(
    '/api/push',
    {
      token: tokenA,
      notebooks: { [notebookId]: notebook },
      pages: { [pageId]: page },
      folders: {},
      pdfs: { [pdfId]: pdfRow },
    },
    tokenA,
  );
  check('POST /api/push = 200', pushA.status === 200, `status ${pushA.status} ${JSON.stringify(pushA.data)}`);
  check('push returns serverTime', typeof pushA.data?.serverTime === 'number');
  check(
    'push reports no conflicts',
    !pushA.data?.conflicts || Object.keys(pushA.data.conflicts).length === 0,
    JSON.stringify(pushA.data?.conflicts),
  );

  // 4. Device A pulls its own data back
  const pullA = await post('/api/pull', { token: tokenA, since: 0 }, tokenA);
  check('POST /api/pull = 200', pullA.status === 200);
  check('pull returns the notebook', pullA.data?.notebooks?.[notebookId]?.title === 'Cuaderno E2E');
  check('pull returns the page with pdfId', pullA.data?.pages?.[pageId]?.pdfId === pdfId);
  check('pull returns the pdf row', pullA.data?.pdfs?.[pdfId]?.name === 'apuntes.pdf');
  check('pull keeps stroke points', pullA.data?.pages?.[pageId]?.strokes?.[0]?.points?.[0]?.p === 0.5);
  check('pull returns kinds view too', pullA.data?.kinds?.notebooks?.[notebookId] !== undefined);

  // 5. Blob upload/download with the app's URL shape (path id + ?token=)
  const putBlob = await fetch(`${BASE}/api/blob/${pdfId}?token=${encodeURIComponent(tokenA)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: pdfBytes,
  });
  const putBody = await putBlob.json().catch(() => null);
  check('PUT /api/blob/:id = 200', putBlob.status === 200, `status ${putBlob.status}`);
  check('blob upload reports size', putBody?.size === pdfBytes.length, JSON.stringify(putBody));

  const getBlob = await fetch(`${BASE}/api/blob/${pdfId}?token=${encodeURIComponent(tokenA)}`);
  const downloaded = new Uint8Array(await getBlob.arrayBuffer());
  check('GET /api/blob/:id = 200', getBlob.status === 200);
  check('blob bytes match', Buffer.compare(Buffer.from(downloaded), Buffer.from(pdfBytes)) === 0);
  check('blob is served as octet-stream', getBlob.headers.get('content-type')?.includes('octet-stream'));

  // 6. Device B logs in with the same account and pulls everything
  const login = await post('/api/login', { email: EMAIL, authKey, deviceId: 'device-b', deviceName: 'iPad de prueba' });
  const tokenB = login.data?.token;
  check('POST /api/login = 200', login.status === 200, `status ${login.status}`);
  check('login returns a different token', typeof tokenB === 'string' && tokenB !== tokenA);

  const pullB = await post('/api/pull', { token: tokenB, since: 0 }, tokenB);
  check('device B receives the notebook', pullB.data?.notebooks?.[notebookId]?.title === 'Cuaderno E2E');
  check('device B receives the pdf row', pullB.data?.pdfs?.[pdfId]?.name === 'apuntes.pdf');

  const blobB = await fetch(`${BASE}/api/blob/${pdfId}?token=${encodeURIComponent(tokenB)}`);
  const bytesB = new Uint8Array(await blobB.arrayBuffer());
  check('device B downloads the same PDF', blobB.status === 200 && Buffer.compare(Buffer.from(bytesB), Buffer.from(pdfBytes)) === 0);

  // 7. Last-write-wins: an older edit from B must not overwrite A's row
  const stale = { ...notebook, title: 'Título viejo', updatedAt: now - 60_000 };
  const pushStale = await post('/api/push', { token: tokenB, notebooks: { [notebookId]: stale } }, tokenB);
  check('stale push is accepted with a conflict', pushStale.data?.conflicts?.notebooks?.includes(notebookId), JSON.stringify(pushStale.data));
  const pullAfter = await post('/api/pull', { token: tokenB, since: 0 }, tokenB);
  check('stale push did not overwrite', pullAfter.data?.notebooks?.[notebookId]?.title === 'Cuaderno E2E');

  // 8. Incremental pull: a newer edit only appears after its timestamp
  const newer = { ...notebook, title: 'Capítulo 2', updatedAt: Date.now() + 5 };
  await post('/api/push', { token: tokenA, notebooks: { [notebookId]: newer } }, tokenA);
  const incremental = await post('/api/pull', { token: tokenB, since: now + 1 }, tokenB);
  check('incremental pull returns only the change', incremental.data?.notebooks?.[notebookId]?.title === 'Capítulo 2');

  // 9. Deletion tombstones (kinds style) remove the row and stay visible
  const delTs = Date.now() + 10;
  const deletePush = await post(
    '/api/push',
    { token: tokenA, kinds: {}, deleted: { notebooks: { [notebookId]: delTs } } },
    tokenA,
  );
  check('push tombstone = 200', deletePush.status === 200);
  const afterDelete = await post('/api/pull', { token: tokenB, since: 0 }, tokenB);
  check('deleted row is gone', afterDelete.data?.notebooks?.[notebookId] === undefined);
  check('tombstone is reported', afterDelete.data?.deleted?.notebooks?.[notebookId] === delTs, JSON.stringify(afterDelete.data?.deleted));

  // A device that was offline pushes its old copy: it must not come back.
  const resurrect = await post(
    '/api/push',
    { token: tokenB, notebooks: { [notebookId]: { ...notebook, title: 'Zombi', updatedAt: delTs - 5 } } },
    tokenB,
  );
  check('stale row cannot resurrect', resurrect.data?.conflicts?.notebooks?.includes(notebookId), JSON.stringify(resurrect.data));
  const stillDeleted = await post('/api/pull', { token: tokenB, since: 0 }, tokenB);
  check('notebook stays deleted', stillDeleted.data?.notebooks?.[notebookId] === undefined);

  // 9b. An old tombstone from an offline device must not delete a newer edit.
  const keepId = 'nbKeep00001';
  const keepTs = delTs + 5_000;
  await post(
    '/api/push',
    { token: tokenA, notebooks: { [keepId]: { ...notebook, id: keepId, title: 'Edición nueva', updatedAt: keepTs } } },
    tokenA,
  );
  await post('/api/push', { token: tokenB, kinds: {}, deleted: { notebooks: { [keepId]: keepTs - 1_000 } } }, tokenB);
  const keepPull = await post('/api/pull', { token: tokenA, since: 0 }, tokenA);
  check('stale tombstone keeps the newer row', keepPull.data?.notebooks?.[keepId]?.title === 'Edición nueva');
  check('stale tombstone is not recorded', keepPull.data?.deleted?.notebooks?.[keepId] === undefined);
  await post('/api/push', { token: tokenB, kinds: {}, deleted: { notebooks: { [keepId]: keepTs + 1_000 } } }, tokenB);
  const gonePull = await post('/api/pull', { token: tokenA, since: 0 }, tokenA);
  check('newer tombstone removes the row', gonePull.data?.notebooks?.[keepId] === undefined);
  check('newer tombstone is reported', gonePull.data?.deleted?.notebooks?.[keepId] === keepTs + 1_000);

  // 10. Auth errors
  const noTokenPull = await post('/api/pull', { since: 0 });
  check('pull without token = 401', noTokenPull.status === 401);
  const badBlob = await fetch(`${BASE}/api/blob/${pdfId}?token=nope`);
  check('blob with bad token = 401', badBlob.status === 401);
  const badLogin = await post('/api/login', { email: EMAIL, authKey: 'A'.repeat(44) });
  check('login with wrong key = 401', badLogin.status === 401);

  // Summary
  if (failures > 0) {
    console.log(`\n${failures} check(s) failed`);
    process.exit(1);
  }
  console.log('\nAll sync checks passed');
}

main().catch((err) => {
  console.error('E2E crashed:', err);
  process.exit(1);
});
