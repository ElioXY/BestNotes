import { useMemo, useRef, useState } from 'react';
import { CalendarDays, Check, Plus, Trash2 } from 'lucide-react';
import { useTasks } from '../store/tasks';
import { dateInputToDue, dueInfo, sortTasks } from '../study/model';
import styles from './StudyAgenda.module.css';

const COLLAPSED_LIMIT = 5;

/** Student agenda: tasks and exams with friendly due labels. */
export function StudyAgenda() {
  const tasks = useTasks((s) => s.tasks);
  const addTask = useTasks((s) => s.addTask);
  const toggleTask = useTasks((s) => s.toggleTask);
  const removeTask = useTasks((s) => s.removeTask);

  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [showAll, setShowAll] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const sorted = useMemo(() => sortTasks(tasks), [tasks]);
  const pending = sorted.filter((t) => !t.done).length;
  const visible = showAll ? sorted : sorted.slice(0, COLLAPSED_LIMIT);
  const now = Date.now();

  const submit = () => {
    const created = addTask(title, dateInputToDue(date));
    if (!created) return;
    setTitle('');
    setDate('');
    inputRef.current?.focus();
  };

  return (
    <section className={styles.card} aria-labelledby="agenda-title">
      <header className={styles.head}>
        <div>
          <h2 id="agenda-title" className={styles.title}>
            Agenda de estudio
          </h2>
          <p className={styles.sub}>Tareas, entregas y exámenes</p>
        </div>
        <span className={styles.count} aria-label={`${pending} pendientes`}>
          {pending}
        </span>
      </header>

      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
          ref={inputRef}
          className={styles.input}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Añadir tarea o examen…"
          aria-label="Título de la tarea"
          maxLength={140}
        />
        <div className={styles.formRow}>
          <label className={styles.dateField}>
            <CalendarDays size={15} aria-hidden="true" />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-label="Fecha límite"
            />
          </label>
          <button type="submit" className={styles.addBtn} disabled={!title.trim()} aria-label="Añadir tarea">
            <Plus size={18} aria-hidden="true" />
            <span>Añadir</span>
          </button>
        </div>
      </form>

      {sorted.length === 0 ? (
        <p className={styles.empty}>
          Nada pendiente por ahora. <span>Anota aquí tu próximo examen o entrega.</span>
        </p>
      ) : (
        <ul className={styles.list}>
          {visible.map((task) => {
            const due = dueInfo(task.dueAt, task.done, now);
            return (
              <li key={task.id} className={`${styles.item} ${task.done ? styles.done : ''}`}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={task.done}
                  aria-label={task.done ? `Marcar ${task.title} como pendiente` : `Completar ${task.title}`}
                  className={styles.check}
                  onClick={() => toggleTask(task.id)}
                >
                  {task.done && <Check size={13} strokeWidth={3} aria-hidden="true" />}
                </button>
                <div className={styles.body}>
                  <span className={styles.taskTitle}>{task.title}</span>
                  <span className={`${styles.due} ${styles[due.tone]}`}>{due.text}</span>
                </div>
                <button
                  type="button"
                  className={styles.del}
                  onClick={() => removeTask(task.id)}
                  aria-label={`Eliminar ${task.title}`}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {sorted.length > COLLAPSED_LIMIT && (
        <button type="button" className={styles.more} onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Ver menos' : `Ver todas (${sorted.length})`}
        </button>
      )}
    </section>
  );
}
