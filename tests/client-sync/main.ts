/**
 * Real-client sync test.
 *
 * Uses the app's own stores and sync engine (registerAccount, loginAccount,
 * syncNow, applyRemote, pdfBlobs) against a running server. Run three times
 * with a shared state file to simulate two devices:
 *
 *   node tests/client-sync/dist/main.mjs seed  /tmp/bestnotes-state.json
 *   node tests/client-sync/dist/main.mjs pull  /tmp/bestnotes-state.json
 *   node tests/client-sync/dist/main.mjs check /tmp/bestnotes-state.json
 */
import './env';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { useUI } from '../../src/store/ui';
import { pdfBlobs, useLibrary } from '../../src/store/library';
import { loginAccount, registerAccount, syncNow } from '../../src/sync/engine';

const mode = (process.argv[2] ?? 'seed') as 'seed' | 'pull' | 'check';
const statePath = process.argv[3] ?? '/tmp/bestnotes-client-state.json';
const SERVER = (process.env.BESTNOTES_SYNC_URL ?? 'http://127.0.0.1:8080').replace(/\/+$/, '');
const PASSWORD = 'correct horse battery staple';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) console.log(`  ok   ${name}`);
  else {
    failures++;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const sha = (data: ArrayBuffer) => createHash('sha256').update(Buffer.from(data)).digest('hex');

const PDF = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 300]>>endobj
trailer<</Root 1 0 R>>
%%EOF
`;

interface State {
  email: string;
  notebookId: string;
  pageId: string;
  pdfId: string;
  pdfSha: string;
  notebook: unknown;
  page: unknown;
}

async function main() {
  console.log(`Real client sync (${mode}) → ${SERVER}`);

  await useUI.getState().hydrate();
  const library = useLibrary.getState();

  if (mode === 'seed') {
    const email = `client-${Date.now()}@bestnotes.test`;
    await registerAccount(SERVER, email, PASSWORD);
    check('account created and device registered', useUI.getState().settings.sync.enabled);

    const notebook = library.createNotebook({ title: 'Cuaderno del cliente' });
    const page = library.addPage(notebook.id)!;
    const pdfId = `pdf${Date.now().toString(36)}`;
    const bytes = new TextEncoder().encode(PDF);
    await pdfBlobs.put(pdfId, bytes.buffer as ArrayBuffer);
    library.addPdf({ id: pdfId, name: 'cliente.pdf', size: bytes.length, pageCount: 1, updatedAt: Date.now() });
    library.updatePage({
      ...page,
      kind: 'pdf',
      pdfId,
      pdfPage: 0,
      strokes: [
        { id: 's1', tool: 'pen', color: '#1C1C1E', width: 2.4, opacity: 1, points: [{ x: 10, y: 20, p: 0.6 }], pressures: [0.6] },
      ],
    });

    const res = await syncNow();
    check('first sync pushed rows', res.pushed > 0, JSON.stringify(res));
    check('pdf row is in the push set', Object.keys(useLibrary.getState().pdfs).includes(pdfId));

    const state: State = {
      email,
      notebookId: notebook.id,
      pageId: page.id,
      pdfId,
      pdfSha: sha(bytes.buffer as ArrayBuffer),
      notebook: useLibrary.getState().notebooks[notebook.id],
      page: useLibrary.getState().pages[page.id],
    };
    writeFileSync(statePath, JSON.stringify(state, null, 2));
    console.log(`  state written to ${statePath}`);
  } else {
    const state = JSON.parse(readFileSync(statePath, 'utf8')) as State;
    check('state file read', !!state.notebookId);

    await loginAccount(SERVER, state.email, PASSWORD);
    check('second device logged in', useUI.getState().settings.sync.enabled);

    if (mode === 'verify-gone') {
      // Simulate a device that still has the old copy from before the delete.
      useLibrary.getState().applyRemote({
        notebooks: { [state.notebookId]: state.notebook as never },
        pages: { [state.pageId]: state.page as never },
      });
      check('stale copy is present before syncing', !!useLibrary.getState().notebooks[state.notebookId]);

      const res = await syncNow();
      check('sync ran', res.pulled > 0, JSON.stringify(res));
      check('deleted notebook removed locally', useLibrary.getState().notebooks[state.notebookId] === undefined);
      check('its page removed locally', useLibrary.getState().pages[state.pageId] === undefined);
      const blob = await pdfBlobs.get(state.pdfId);
      check('pdf blob still downloadable', !!blob && sha(blob) === state.pdfSha);
    } else {
      const res = await syncNow();
      check('second device pulled rows', res.pulled > 0, JSON.stringify(res));

      const lib = useLibrary.getState();
      check('notebook arrived', lib.notebooks[state.notebookId]?.title !== undefined);
      check('page arrived with its PDF', lib.pages[state.pageId]?.pdfId === state.pdfId);
      check('stroke pressure survived', lib.pages[state.pageId]?.strokes?.[0]?.pressures?.[0] === 0.6);
      check('pdf metadata arrived', lib.pdfs[state.pdfId]?.name === 'cliente.pdf');

      const blob = await pdfBlobs.get(state.pdfId);
      check('pdf blob downloaded', !!blob);
      check('pdf bytes are identical', !!blob && sha(blob) === state.pdfSha);

      if (mode === 'pull') {
        // Device B edits the notebook and pushes the change back.
        useLibrary.getState().updateNotebook(state.notebookId, { title: 'Editado en el iPad' });
        const push = await syncNow();
        check('second device pushed its edit', push.pushed > 0, JSON.stringify(push));
      } else if (mode === 'delete') {
        useLibrary.getState().deleteNotebook(state.notebookId);
        check('notebook deleted locally', useLibrary.getState().notebooks[state.notebookId] === undefined);
        const push = await syncNow();
        check('deletion pushed as a tombstone', push.pushed > 0, JSON.stringify(push));
      } else {
        check(
          'first device sees the other device edit',
          useLibrary.getState().notebooks[state.notebookId]?.title === 'Editado en el iPad',
          useLibrary.getState().notebooks[state.notebookId]?.title,
        );
      }
    }
  }

  if (failures > 0) {
    console.log(`\n${failures} check(s) failed`);
    process.exit(1);
  }
  console.log('\nReal client checks passed');
}

main().catch((err) => {
  console.error('Client harness crashed:', err);
  process.exit(1);
});
