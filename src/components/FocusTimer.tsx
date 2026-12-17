import { useEffect } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { FOCUS_DURATIONS, useFocus } from '../store/focus';
import { formatClock } from '../study/model';
import styles from './FocusTimer.module.css';

/** Small Pomodoro-style focus timer for study sessions. Shared with the in-editor mini timer. */
export function FocusTimer() {
  const mode = useFocus((s) => s.mode);
  const remaining = useFocus((s) => s.remaining);
  const endsAt = useFocus((s) => s.endsAt);
  const toggle = useFocus((s) => s.toggle);
  const reset = useFocus((s) => s.reset);
  const chooseMode = useFocus((s) => s.chooseMode);
  const running = endsAt != null;

  useEffect(() => {
    useFocus.getState().tick();
    const id = window.setInterval(() => useFocus.getState().tick(), 500);
    return () => window.clearInterval(id);
  }, []);

  const total = FOCUS_DURATIONS[mode];
  const progress = Math.min(100, Math.max(0, ((total - remaining) / total) * 100));

  return (
    <section className={styles.card} aria-labelledby="focus-title">
      <header className={styles.head}>
        <h2 id="focus-title" className={styles.title}>
          Sesión de enfoque
        </h2>
        <div className={styles.modes} role="group" aria-label="Tipo de sesión">
          <button
            type="button"
            className={mode === 'focus' ? styles.modeActive : ''}
            aria-pressed={mode === 'focus'}
            onClick={() => chooseMode('focus')}
          >
            25 min
          </button>
          <button
            type="button"
            className={mode === 'break' ? styles.modeActive : ''}
            aria-pressed={mode === 'break'}
            onClick={() => chooseMode('break')}
          >
            Pausa 5
          </button>
        </div>
      </header>

      <div className={styles.clockRow}>
        <span className={styles.clock} role="timer" aria-live="off">
          {formatClock(remaining)}
        </span>
        <span className={styles.note}>{mode === 'focus' ? 'una cosa a la vez' : 'respira y vuelve'}</span>
      </div>

      <div className={styles.track} aria-hidden="true">
        <span className={styles.fill} style={{ width: `${progress}%` }} />
      </div>

      <div className={styles.controls}>
        <button type="button" className={styles.start} onClick={toggle}>
          {running ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
          {running ? 'Pausar' : remaining < total ? 'Seguir' : 'Empezar'}
        </button>
        <button type="button" className={styles.reset} onClick={reset} aria-label="Reiniciar temporizador">
          <RotateCcw size={16} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
