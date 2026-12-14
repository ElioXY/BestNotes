import { useUI } from '../store/ui';
import styles from './Toasts.module.css';

export function Toasts() {
  const toasts = useUI((s) => s.toasts);
  const dismiss = useUI((s) => s.dismissToast);
  return (
    <div className={styles.wrap} aria-live="polite">
      {toasts.map((t) => (
        <button key={t.id} className={`${styles.toast} ${styles[t.kind ?? 'info']}`} onClick={() => dismiss(t.id)}>
          {t.text}
        </button>
      ))}
    </div>
  );
}
