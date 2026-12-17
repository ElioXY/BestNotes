/** Study agenda store: tasks and exams, kept on this device (not part of cloud sync). */
import { create } from 'zustand';
import { nanoid } from 'nanoid';
import { prefs } from '../storage/preferences';
import type { StudyTask } from '../study/model';

const TASKS_KEY = 'bestnotes.tasks.v1';

export interface TasksState {
  tasks: StudyTask[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  addTask: (title: string, dueAt: number | null) => StudyTask | null;
  toggleTask: (id: string) => void;
  removeTask: (id: string) => void;
}

export const useTasks = create<TasksState>((set, get) => {
  const persist = () => void prefs.set(TASKS_KEY, get().tasks);

  return {
    tasks: [],
    hydrated: false,

    hydrate: async () => {
      const saved = await prefs.get<StudyTask[]>(TASKS_KEY);
      const tasks = Array.isArray(saved)
        ? saved.filter((t) => t && typeof t.title === 'string' && typeof t.id === 'string')
        : [];
      set({ tasks, hydrated: true });
    },

    addTask: (title, dueAt) => {
      const clean = title.trim();
      if (!clean) return null;
      const task: StudyTask = {
        id: nanoid(10),
        title: clean.slice(0, 140),
        dueAt,
        done: false,
        createdAt: Date.now(),
      };
      set((s) => ({ tasks: [task, ...s.tasks] }));
      persist();
      return task;
    },

    toggleTask: (id) => {
      set((s) => ({
        tasks: s.tasks.map((t) =>
          t.id === id ? { ...t, done: !t.done, doneAt: t.done ? undefined : Date.now() } : t,
        ),
      }));
      persist();
    },

    removeTask: (id) => {
      set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) }));
      persist();
    },
  };
});
