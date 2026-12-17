import { Columns2 } from 'lucide-react';
import { useLibrary } from '../store/library';
import { useUI } from '../store/ui';
import { NotebookView } from './NotebookView';
import styles from './SplitNotebookView.module.css';

/** Two notebooks open at once, one on each half of the screen. */
export function SplitNotebookView({ leftId, rightId }: { leftId: string; rightId: string }) {
  const back = useUI((s) => s.back);
  const left = useLibrary((s) => s.notebooks[leftId]);
  const right = useLibrary((s) => s.notebooks[rightId]);

  if (!left || !right) {
    const missing = !left && !right ? 'los dos cuadernos' : 'uno de los cuadernos';
    return (
      <div className={styles.missing}>
        <Columns2 size={26} aria-hidden="true" />
        <p>No se encontró {missing}.</p>
        <button type="button" onClick={back}>
          Volver
        </button>
      </div>
    );
  }

  return (
    <div className={styles.root}>
      <div className={styles.pane}>
        <NotebookView notebookId={leftId} embedded onExitSplit={back} />
      </div>
      <div className={styles.pane}>
        <NotebookView notebookId={rightId} embedded onExitSplit={back} />
      </div>
    </div>
  );
}
