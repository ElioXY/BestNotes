import { useEffect } from 'react';
import { useLibrary } from './store/library';
import { useUI } from './store/ui';
import { LibraryView } from './views/LibraryView';
import { NotebookView } from './views/NotebookView';
import { PdfReaderView } from './views/PdfReaderView';
import { Toasts } from './components/Toasts';
import { startAutoSync } from './sync/engine';

export function App() {
  const route = useUI((s) => s.route);
  const ready = useUI((s) => s.ready);
  const hydrateUI = useUI((s) => s.hydrate);
  const hydrateLibrary = useLibrary((s) => s.hydrate);

  useEffect(() => {
    void (async () => {
      await hydrateUI();
      await hydrateLibrary();
    })();
  }, [hydrateUI, hydrateLibrary]);

  useEffect(() => {
    if (!ready) return;
    const stop = startAutoSync();
    return stop;
  }, [ready]);

  if (!ready) return <div className="boot" />;

  return (
    <>
      {route.name === 'library' && <LibraryView />}
      {route.name === 'notebook' && <NotebookView key={route.notebookId} notebookId={route.notebookId} />}
      {route.name === 'pdfReader' && <PdfReaderView key={route.pdfId} pdfId={route.pdfId} />}
      <Toasts />
    </>
  );
}
