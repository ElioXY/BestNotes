import type { ReactNode } from 'react';
import {
  Columns2,
  Compass,
  GraduationCap,
  Mic,
  MonitorPlay,
  Plus,
  Shapes,
  Square,
  Timer,
} from 'lucide-react';
import { Modal } from './Modal';
import type { Notebook } from '../types';
import { useLibrary } from '../store/library';
import { formatClock } from '../study/model';
import styles from './StudyToolsSheet.module.css';

interface Props {
  open: boolean;
  onClose: () => void;
  notebookId: string;
  browserOn: boolean;
  onBrowser: () => void;
  youTubeOn: boolean;
  onYouTube: () => void;
  recording: boolean;
  recElapsed: number;
  onRecord: () => void;
  pomodoroOn: boolean;
  onPomodoro: () => void;
  shapeRecognition: boolean;
  onShapeRecognition: () => void;
  onOpenSplit: (otherId: string) => void;
}

function ToolRow({
  icon,
  title,
  desc,
  active,
  children,
}: {
  icon: ReactNode;
  title: string;
  desc: string;
  active?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`${styles.row} ${active ? styles.rowActive : ''}`}>
      <span className={styles.icon} aria-hidden="true">
        {icon}
      </span>
      <span className={styles.text}>
        <span className={styles.rowTitle}>{title}</span>
        <span className={styles.rowDesc}>{desc}</span>
      </span>
      <span className={styles.control}>{children}</span>
    </div>
  );
}

function coverBackground(cover: Notebook['cover']): string {
  switch (cover.type) {
    case 'solid':
      return cover.color;
    case 'gradient':
      return `linear-gradient(140deg, ${cover.from}, ${cover.to})`;
    case 'pattern':
      return cover.color;
    case 'image':
      return `url(${cover.src}) center / cover`;
    default:
      return '#F2C94C';
  }
}

function Switch({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`${styles.switch} ${on ? styles.switchOn : ''}`} onClick={onClick}>
      <span />
    </button>
  );
}

/** Study tools hub: floating browser, floating YouTube, split view, class recording, Pomodoro and shapes. */
export function StudyToolsSheet(props: Props) {
  const { open, onClose, notebookId } = props;
  const notebooks = useLibrary((s) => s.notebooks);
  const otherNotebooks = Object.values(notebooks)
    .filter((n) => n.id !== notebookId)
    .sort((a, b) => (b.lastOpenedAt ?? b.updatedAt) - (a.lastOpenedAt ?? a.updatedAt));

  const createAndSplit = () => {
    const nb = useLibrary.getState().createNotebook({ title: 'Cuaderno para dividir' });
    props.onOpenSplit(nb.id);
  };

  return (
    <Modal open={open} onClose={onClose} title="Herramientas de estudio">
      <div className={styles.intro}>
        <span className={styles.introIcon} aria-hidden="true">
          <GraduationCap size={16} />
        </span>
        <p>Todo lo que necesitas para estudiar sin salir de tus apuntes.</p>
      </div>

      <div className={styles.grid}>
        <ToolRow icon={<Compass size={18} />} title="Navegador flotante" desc="Abre webs mientras escribes." active={props.browserOn}>
          <button type="button" className={styles.actionBtn} onClick={props.onBrowser}>
            {props.browserOn ? 'Cerrar' : 'Abrir'}
          </button>
        </ToolRow>

        <ToolRow icon={<MonitorPlay size={18} />} title="YouTube flotante" desc="Mira un vídeo mientras escribes." active={props.youTubeOn}>
          <button type="button" className={styles.actionBtn} onClick={props.onYouTube}>
            {props.youTubeOn ? 'Cerrar' : 'Abrir'}
          </button>
        </ToolRow>

        <ToolRow
          icon={<Mic size={18} />}
          title="Grabar clase"
          desc="Guarda el audio en la página actual."
          active={props.recording}
        >
          <button
            type="button"
            className={`${styles.actionBtn} ${props.recording ? styles.recBtnOn : ''}`}
            onClick={props.onRecord}
          >
            {props.recording ? (
              <>
                <Square size={12} fill="currentColor" aria-hidden="true" /> {formatClock(props.recElapsed)}
              </>
            ) : (
              'Grabar'
            )}
          </button>
        </ToolRow>

        <ToolRow icon={<Timer size={18} />} title="Pomodoro" desc="Enfoque de 25 min mientras tomas apuntes." active={props.pomodoroOn}>
          <Switch on={props.pomodoroOn} label="Pomodoro" onClick={props.onPomodoro} />
        </ToolRow>

        <ToolRow
          icon={<Shapes size={18} />}
          title="Formas automáticas"
          desc="Convierte círculos, cuadrados, triángulos, estrellas y más en figuras perfectas."
          active={props.shapeRecognition}
        >
          <Switch on={props.shapeRecognition} label="Formas automáticas" onClick={props.onShapeRecognition} />
        </ToolRow>
      </div>

      <section className={styles.splitSection} aria-labelledby="split-title">
        <h3 id="split-title" className={styles.sectionTitle}>
          <Columns2 size={16} aria-hidden="true" />
          Dos notas a la vez
        </h3>
        <p className={styles.sectionDesc}>Abre otro cuaderno al lado, separados por la mitad de la pantalla.</p>
        {otherNotebooks.length > 0 ? (
          <div className={styles.splitList}>
            {otherNotebooks.map((nb) => (
              <button key={nb.id} type="button" className={styles.splitBtn} onClick={() => props.onOpenSplit(nb.id)}>
                <span
                  className={styles.splitCover}
                  style={{ background: coverBackground(nb.cover) }}
                  aria-hidden="true"
                />
                <span className={styles.splitName}>{nb.title}</span>
                <span className={styles.splitAction}>Abrir al lado</span>
              </button>
            ))}
          </div>
        ) : (
          <p className={styles.emptyNote}>Aún no tienes otro cuaderno. Crea uno y ábrelo al lado.</p>
        )}
        <button type="button" className={styles.createSplitBtn} onClick={createAndSplit}>
          <Plus size={15} aria-hidden="true" /> Crear cuaderno nuevo y dividir
        </button>
      </section>

      <button type="button" className={styles.doneBtn} onClick={onClose}>
        Listo
      </button>
    </Modal>
  );
}
