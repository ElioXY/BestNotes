import { useEffect } from 'react';
import { Pause, Play, RotateCcw, Timer, X } from 'lucide-react';
import { FOCUS_DURATIONS, useFocus } from '../store/focus';
import { formatClock } from '../study/model';
import styles from './MiniPomodoro.module.css';

/** Compact Pomodoro that floats over the notebook while the student writes. */
export function MiniPomodoro({ onClose }: { onClose: () => void }) {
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
    <aside className={styles.mini} aria-label="Temporizador Pomodoro">
      <div className={styles.head}>
        <span className={styles.label}>
          <Timer size={13} aria-hidden="true" />
          Pomodoro
        </span>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Cerrar Pomodoro">
          <X size={14} />
        </button>
      </div>

      <div className={styles.clockRow}>
        <span className={styles.clock} role="timer" aria-live="off">
          {formatClock(remaining)}
        </span>
        <span className={running ? styles.stateOn : styles.stateOff}>{running ? 'En marcha' : mode === 'focus' ? 'Enfoque' : 'Pausa'}</span>
      </div>

      <div className={styles.track} aria-hidden="true">
        <span className={styles.fill} style={{ width: `${progress}%` }} />
      </div>

      <div className={styles.controls}>
        <button
          type="button"
          className={styles.modeBtn}
          onClick={() => chooseMode(mode === 'focus' ? 'break' : 'focus')}
          aria-label={mode === 'focus' ? 'Cambiar a pausa de 5 minutos' : 'Cambiar a enfoque de 25 minutos'}
        >
          {mode === 'focus' ? '25 min' : 'Pausa 5'}
        </button>
        <button type="button" className={styles.playBtn} onClick={toggle} aria-label={running ? 'Pausar Pomodoro' : 'Empezar Pomodoro'}>
          {running ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <button type="button" className={styles.resetBtn} onClick={reset} aria-label="Reiniciar Pomodoro">
          <RotateCcw size={14} />
        </button>
      </div>
    </aside>
  );
}
