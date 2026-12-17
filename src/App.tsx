import { useEffect } from 'react';
import { useLibrary } from './store/library';
import { useUI } from './store/ui';
import { LibraryView } from './views/LibraryView';
import { NotebookView } from './views/NotebookView';
import { PdfReaderView } from './views/PdfReaderView';
import { SplitNotebookView } from './views/SplitNotebookView';
import { Toasts } from './components/Toasts';
import { useTasks } from './store/tasks';
import { startAutoSync } from './sync/engine';

export function App() {
  const route = useUI((s) => s.route);
  const ready = useUI((s) => s.ready);
  const hydrateUI = useUI((s) => s.hydrate);
  const hydrateLibrary = useLibrary((s) => s.hydrate);

  useEffect(() => {
    void (async () => {
      await hydrateUI();
      await Promise.all([hydrateLibrary(), useTasks.getState().hydrate()]);
    })();
  }, [hydrateUI, hydrateLibrary]);

  useEffect(() => {
    if (!ready) return;
    const stop = startAutoSync();
    return stop;
  }, [ready]);

  if (!ready) return <div className="boot" />;

  const routeKey =
    route.name === 'notebook'
      ? `notebook-${route.notebookId}`
      : route.name === 'pdfReader'
        ? `pdf-${route.pdfId}`
        : route.name === 'split'
          ? `split-${route.leftId}-${route.rightId}`
          : 'library';

  return (
    <>
      <div key={routeKey} className="view-stage">
        {route.name === 'library' && <LibraryView />}
        {route.name === 'notebook' && <NotebookView key={route.notebookId} notebookId={route.notebookId} />}
        {route.name === 'pdfReader' && <PdfReaderView key={route.pdfId} pdfId={route.pdfId} />}
        {route.name === 'split' && (
          <SplitNotebookView key={`${route.leftId}-${route.rightId}`} leftId={route.leftId} rightId={route.rightId} />
        )}
      </div>
      <Toasts />
    </>
  );
}
