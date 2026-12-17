import { useEffect, useRef, useState } from 'react';
import { Mic, Pause, Play, Trash2 } from 'lucide-react';
import type { AudioRecording, Page } from '../types';
import { formatClock } from '../study/model';
import styles from './RecordingChips.module.css';

function RecordingChip({ rec, onDelete }: { rec: AudioRecording; onDelete: () => void }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

  const toggle = async () => {
    let audio = audioRef.current;
    if (!audio) {
      audio = new Audio(rec.dataUrl);
      audio.preload = 'metadata';
      audio.addEventListener('timeupdate', () => {
        if (!audio) return;
        const total = audio.duration;
        if (Number.isFinite(total) && total > 0) setProgress(Math.min(1, audio.currentTime / total));
      });
      audio.addEventListener('ended', () => {
        setPlaying(false);
        setProgress(0);
        if (audio) audio.currentTime = 0;
      });
      audio.addEventListener('pause', () => setPlaying(false));
      audioRef.current = audio;
    }
    if (playing) {
      audio.pause();
      setPlaying(false);
      return;
    }
    try {
      await audio.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
    }
  };

  return (
    <div className={`${styles.chip} ${playing ? styles.chipPlaying : ''}`}>
      <button
        type="button"
        className={styles.playBtn}
        onClick={() => void toggle()}
        aria-label={playing ? `Pausar grabación ${rec.title}` : `Reproducir grabación ${rec.title}`}
      >
        {playing ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
      </button>
      <span className={styles.meta}>
        <span className={styles.title}>
          <Mic size={11} aria-hidden="true" />
          <span>{rec.title}</span>
        </span>
        <span className={styles.sub}>
          {playing ? `Sonando · ${formatClock(rec.duration)}` : `Grabación · ${formatClock(rec.duration)}`}
        </span>
        <span className={styles.progress} aria-hidden="true">
          <span style={{ width: `${Math.round(progress * 100)}%` }} />
        </span>
      </span>
      <button type="button" className={styles.deleteBtn} onClick={onDelete} aria-label={`Eliminar grabación ${rec.title}`}>
        <Trash2 size={14} />
      </button>
    </div>
  );
}

/** Class recordings attached to a page, shown as small players in the page corner. */
export function RecordingChips({ page, onDelete }: { page: Page; onDelete: (id: string) => void }) {
  const recordings = page.recordings ?? [];
  if (!recordings.length) return null;
  return (
    <div className={styles.chips} aria-label="Grabaciones de clase de esta página">
      {recordings.map((rec) => (
        <RecordingChip key={rec.id} rec={rec} onDelete={() => onDelete(rec.id)} />
      ))}
    </div>
  );
}
