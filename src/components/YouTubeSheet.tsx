import { useEffect, useState, type FormEvent } from 'react';
import { MonitorPlay, Play } from 'lucide-react';
import { Modal } from './Modal';
import { parseYouTubeId } from '../study/youtube';
import styles from './YouTubeSheet.module.css';

/** Dialog to paste a YouTube link and open it in the floating mini player. */
export function YouTubeSheet({
  open,
  currentId,
  onClose,
  onPlay,
}: {
  open: boolean;
  currentId: string | null;
  onClose: () => void;
  onPlay: (id: string | null) => void;
}) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setValue(currentId ? `https://www.youtube.com/watch?v=${currentId}` : '');
    setError(null);
  }, [open, currentId]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const id = parseYouTubeId(value);
    if (!id) {
      setError('Pega un enlace válido de YouTube (watch, youtu.be, shorts o live).');
      return;
    }
    onPlay(id);
  };

  return (
    <Modal open={open} onClose={onClose} title="Vídeo de YouTube flotante">
      <div className={styles.sheet}>
        <div className={styles.lead}>
          <span className={styles.leadIcon} aria-hidden="true">
            <MonitorPlay size={20} />
          </span>
          <p>
            Pega un enlace de YouTube. El vídeo se abre en una ventana pequeña que puedes mover, minimizar o cerrar
            mientras escribes.
          </p>
        </div>

        <form onSubmit={submit} className={styles.form}>
          <label className={styles.field}>
            <MonitorPlay size={16} aria-hidden="true" />
            <input
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                if (error) setError(null);
              }}
              placeholder="https://www.youtube.com/watch?v=…"
              aria-label="Enlace de YouTube"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
          </label>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <p className={styles.help}>Sirven enlaces normales, youtu.be, shorts, live o el identificador del vídeo.</p>
          <div className={styles.actions}>
            {currentId && (
              <button type="button" className={styles.secondary} onClick={() => onPlay(null)}>
                Quitar vídeo
              </button>
            )}
            <button type="submit" className={styles.primary}>
              <Play size={16} aria-hidden="true" /> Ver flotante
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
