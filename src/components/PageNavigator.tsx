import { ChevronLeft, ChevronRight } from 'lucide-react';
import styles from './PageNavigator.module.css';

/** Goodnotes-style page pill: "8 / 32". Tap the number to jump to a page. */
export function PageNavigator({
  index,
  total,
  onPrev,
  onNext,
  onJump,
}: {
  index: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
  onJump?: (index: number) => void;
}) {
  return (
    <div className={styles.pill}>
      <button className={styles.arrow} onClick={onPrev} disabled={index <= 0} aria-label="Página anterior">
        <ChevronLeft size={17} />
      </button>
      <button
        key={`${index + 1}/${total}`}
        className={styles.counter}
        onClick={() => {
          if (!onJump) return;
          const answer = window.prompt('Ir a la página', String(index + 1));
          if (answer) {
            const n = Number(answer);
            if (Number.isFinite(n)) onJump(Math.min(total - 1, Math.max(0, Math.round(n) - 1)));
          }
        }}
      >
        {index + 1} <span className={styles.total}>/ {total}</span>
      </button>
      <button className={styles.arrow} onClick={onNext} disabled={index >= total - 1} aria-label="Página siguiente">
        <ChevronRight size={17} />
      </button>
    </div>
  );
}
