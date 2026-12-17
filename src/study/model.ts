/** Student layer model: study tasks and notebook templates. Pure helpers, easy to test. */
import type { CoverStyle, ID, PaperColor, PaperStyle, TextItem } from '../types';

// ---------------------------------------------------------------------------
// Study tasks
// ---------------------------------------------------------------------------

export interface StudyTask {
  id: ID;
  title: string;
  /** Due timestamp (local end of day). null = no date. */
  dueAt: number | null;
  done: boolean;
  createdAt: number;
  doneAt?: number;
}

export type DueTone = 'overdue' | 'today' | 'soon' | 'later' | 'none' | 'done';

export interface DueInfo {
  text: string;
  tone: DueTone;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const startOfDay = (ts: number) => {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/** Whole days from `now` to `dueAt`, counted by calendar day (not 24 h slices). */
export function daysUntil(dueAt: number, now: number): number {
  return Math.round((startOfDay(dueAt) - startOfDay(now)) / DAY_MS);
}

const formatShortDate = (ts: number) =>
  new Date(ts).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });

/** Label and tone for a task due date. */
export function dueInfo(dueAt: number | null, done: boolean, now: number): DueInfo {
  if (done) return { text: 'Hecha', tone: 'done' };
  if (dueAt == null) return { text: 'Sin fecha', tone: 'none' };
  const days = daysUntil(dueAt, now);
  if (days < 0) return { text: days === -1 ? 'Venció ayer' : `Vencida · ${formatShortDate(dueAt)}`, tone: 'overdue' };
  if (days === 0) return { text: 'Hoy', tone: 'today' };
  if (days === 1) return { text: 'Mañana', tone: 'soon' };
  if (days <= 7) return { text: formatShortDate(dueAt), tone: 'soon' };
  return { text: formatShortDate(dueAt), tone: 'later' };
}

/** Pending first (by due date, undated last), done tasks at the end. */
export function sortTasks(tasks: StudyTask[]): StudyTask[] {
  const pending = tasks.filter((t) => !t.done);
  const done = tasks.filter((t) => t.done);
  pending.sort((a, b) => {
    if (a.dueAt == null && b.dueAt == null) return a.createdAt - b.createdAt;
    if (a.dueAt == null) return 1;
    if (b.dueAt == null) return -1;
    return a.dueAt - b.dueAt || a.createdAt - b.createdAt;
  });
  done.sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));
  return [...pending, ...done];
}

/** Local end of day for a yyyy-mm-dd value from an <input type="date">. */
export function dateInputToDue(value: string): number | null {
  if (!value) return null;
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, 23, 59, 0, 0).getTime();
}

/** Long Spanish date for the library greeting. */
export function formatToday(now: number): string {
  const text = new Date(now).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Part of the day, used for the handwritten greeting. */
export function greetingFor(now: number): string {
  const h = new Date(now).getHours();
  if (h < 6) return 'Buenas noches';
  if (h < 13) return 'Buenos días';
  if (h < 20) return 'Buenas tardes';
  return 'Buenas noches';
}

/** mm:ss clock for the focus timer. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Student templates
// ---------------------------------------------------------------------------

export type StudentTemplateId = 'blank' | 'cornell' | 'class' | 'planner' | 'vocab' | 'exam' | 'math';

export interface StudentTemplate {
  id: StudentTemplateId;
  name: string;
  tagline: string;
  title: string;
  paper: PaperStyle;
  background: PaperColor;
  orientation: 'portrait' | 'landscape';
  cover: CoverStyle;
  /** Shown in the quick-start shelf. */
  quickStart: boolean;
}

const INK = '#2a2119';
const SOFT_INK = '#7a6a58';
const AMBER_INK = '#9a5a14';

const text = (
  x: number,
  y: number,
  width: number,
  value: string,
  fontSize: number,
  color: string = INK,
): TextItem => ({
  id: crypto.randomUUID(),
  x,
  y,
  width,
  text: value,
  fontSize,
  color,
  font: 'hand',
});

export const TEMPLATES: StudentTemplate[] = [
  {
    id: 'blank',
    name: 'En blanco',
    tagline: 'Un cuaderno libre para lo que surja.',
    title: 'Cuaderno nuevo',
    paper: 'ruled',
    background: 'white',
    orientation: 'portrait',
    cover: { type: 'solid', color: '#F2C94C' },
    quickStart: false,
  },
  {
    id: 'cornell',
    name: 'Cornell',
    tagline: 'Apuntes, preguntas clave y repaso.',
    title: 'Apuntes Cornell',
    paper: 'cornell',
    background: 'ivory',
    orientation: 'portrait',
    cover: { type: 'solid', color: '#F2994A' },
    quickStart: true,
  },
  {
    id: 'class',
    name: 'Notas de clase',
    tagline: 'Título y fecha listos para cada lección.',
    title: 'Notas de clase',
    paper: 'ruled',
    background: 'white',
    orientation: 'portrait',
    cover: { type: 'gradient', from: '#2D9CDB', to: '#274F91' },
    quickStart: true,
  },
  {
    id: 'planner',
    name: 'Planificador',
    tagline: 'Tu semana de estudio en una hoja.',
    title: 'Planificador semanal',
    paper: 'dots',
    background: 'ivory',
    orientation: 'landscape',
    cover: { type: 'gradient', from: '#56CCF2', to: '#27AE60' },
    quickStart: true,
  },
  {
    id: 'vocab',
    name: 'Vocabulario',
    tagline: 'Palabra, significado y ejemplo.',
    title: 'Vocabulario',
    paper: 'ruled',
    background: 'yellow',
    orientation: 'portrait',
    cover: { type: 'pattern', color: '#EB5757', pattern: 'lines' },
    quickStart: true,
  },
  {
    id: 'exam',
    name: 'Preparar examen',
    tagline: 'Temas, fórmulas y dudas en un sitio.',
    title: 'Preparar examen',
    paper: 'grid',
    background: 'ivory',
    orientation: 'portrait',
    cover: { type: 'gradient', from: '#9B51E0', to: '#5856D6' },
    quickStart: true,
  },
  {
    id: 'math',
    name: 'Ejercicios',
    tagline: 'Cuadrícula para cuentas y gráficas.',
    title: 'Ejercicios de mates',
    paper: 'graph',
    background: 'white',
    orientation: 'portrait',
    cover: { type: 'solid', color: '#27AE60' },
    quickStart: true,
  },
];

export const getTemplate = (id: StudentTemplateId): StudentTemplate =>
  TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];

/** Handwritten guide text for the first page of a template (empty for blank). */
export function templateFirstPageTexts(id: StudentTemplateId): TextItem[] {
  switch (id) {
    case 'cornell':
      return [
        text(136, 64, 980, 'Tema de la clase:', 58, INK),
        text(136, 188, 700, 'Fecha: ____________________', 34, SOFT_INK),
        text(86, 306, 360, 'Preguntas clave', 34, AMBER_INK),
        text(500, 306, 620, 'Apuntes', 34, SOFT_INK),
      ];
    case 'class':
      return [
        text(136, 58, 1020, 'Clase: ______________________________', 54, INK),
        text(136, 132, 1020, 'Ideas clave', 32, AMBER_INK),
      ];
    case 'planner':
      return [
        text(90, 58, 900, 'Planificador semanal', 64, INK),
        text(980, 82, 700, 'Semana del ______________', 40, SOFT_INK),
        ...['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((day, i) =>
          text(90 + i * 225, 210, 200, day, 46, i < 5 ? INK : SOFT_INK),
        ),
        text(90, 320, 680, 'Prioridades de la semana', 34, AMBER_INK),
      ];
    case 'vocab':
      return [
        text(136, 54, 1020, 'Vocabulario · ________________________', 52, INK),
        text(136, 128, 1040, 'Palabra          Significado          Ejemplo', 34, AMBER_INK),
      ];
    case 'exam':
      return [
        text(110, 70, 1040, 'Preparar examen: ______________________', 54, INK),
        text(110, 190, 760, 'Temas que entran', 40, AMBER_INK),
        text(110, 600, 760, 'Fórmulas y definiciones clave', 40, AMBER_INK),
        text(110, 1040, 760, 'Dudas para preguntar en clase', 40, AMBER_INK),
      ];
    case 'math':
      return [
        text(110, 56, 1000, 'Ejercicios de mates', 52, INK),
        text(110, 140, 1000, 'Bloque / tema: ________________________', 34, SOFT_INK),
      ];
    default:
      return [];
  }
}
