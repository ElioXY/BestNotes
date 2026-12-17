import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TEMPLATES,
  dateInputToDue,
  daysUntil,
  dueInfo,
  formatClock,
  formatToday,
  greetingFor,
  sortTasks,
  templateFirstPageTexts,
  type StudyTask,
} from '../../src/study/model.ts';

const local = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min, 0, 0).getTime();
const task = (id: string, patch: Partial<StudyTask> = {}): StudyTask => ({
  id,
  title: id,
  dueAt: null,
  done: false,
  createdAt: 1,
  ...patch,
});

test('daysUntil counts calendar days, not 24 h slices', () => {
  const late = local(2026, 3, 10, 23, 30);
  const early = local(2026, 3, 11, 0, 30);
  assert.equal(daysUntil(early, late), 1);
  assert.equal(daysUntil(late, late), 0);
  assert.equal(daysUntil(local(2026, 3, 9), late), -1);
});

test('dueInfo returns friendly labels and tones', () => {
  const now = local(2026, 3, 10, 12);
  assert.deepEqual(dueInfo(local(2026, 3, 8), false, now), { text: 'Vencida · 8 mar', tone: 'overdue' });
  assert.deepEqual(dueInfo(local(2026, 3, 9, 23, 59), false, now), { text: 'Venció ayer', tone: 'overdue' });
  assert.deepEqual(dueInfo(local(2026, 3, 10, 23, 59), false, now), { text: 'Hoy', tone: 'today' });
  assert.deepEqual(dueInfo(local(2026, 3, 11, 23, 59), false, now), { text: 'Mañana', tone: 'soon' });
  assert.equal(dueInfo(local(2026, 3, 15, 23, 59), false, now).tone, 'soon');
  assert.equal(dueInfo(local(2026, 3, 25, 23, 59), false, now).tone, 'later');
  assert.deepEqual(dueInfo(null, false, now), { text: 'Sin fecha', tone: 'none' });
  assert.deepEqual(dueInfo(local(2026, 3, 8), true, now), { text: 'Hecha', tone: 'done' });
});

test('sortTasks puts pending by due date, undated last, done at the end', () => {
  const input = [
    task('done-old', { done: true, doneAt: 10 }),
    task('undated', { createdAt: 3 }),
    task('later', { dueAt: 200 }),
    task('done-new', { done: true, doneAt: 50 }),
    task('soon', { dueAt: 100 }),
    task('undated-2', { createdAt: 1 }),
  ];
  const sorted = sortTasks(input).map((t) => t.id);
  assert.deepEqual(sorted, ['soon', 'later', 'undated-2', 'undated', 'done-new', 'done-old']);
  assert.deepEqual(input.map((t) => t.id), ['done-old', 'undated', 'later', 'done-new', 'soon', 'undated-2']);
});

test('dateInputToDue uses local end of day and rejects bad input', () => {
  assert.equal(dateInputToDue(''), null);
  assert.equal(dateInputToDue('abc'), null);
  const due = dateInputToDue('2026-03-05');
  assert.equal(due, new Date(2026, 2, 5, 23, 59, 0, 0).getTime());
});

test('formatClock formats mm:ss and clamps negatives', () => {
  assert.equal(formatClock(0), '00:00');
  assert.equal(formatClock(65), '01:05');
  assert.equal(formatClock(25 * 60), '25:00');
  assert.equal(formatClock(-4), '00:00');
});

test('greeting and date helpers are stable for the day', () => {
  assert.equal(greetingFor(local(2026, 3, 10, 8)), 'Buenos días');
  assert.equal(greetingFor(local(2026, 3, 10, 17)), 'Buenas tardes');
  assert.equal(greetingFor(local(2026, 3, 10, 22)), 'Buenas noches');
  assert.equal(greetingFor(local(2026, 3, 10, 3)), 'Buenas noches');
  const label = formatToday(local(2026, 3, 10, 12));
  assert.match(label, /^[A-ZÁÉÍÓÚ]/);
  assert.ok(label.includes('10'));
});

test('templates are well formed and prefilled on first page', () => {
  const ids = TEMPLATES.map((t) => t.id);
  assert.equal(new Set(ids).size, TEMPLATES.length);
  assert.ok(TEMPLATES.some((t) => t.quickStart));
  assert.deepEqual(templateFirstPageTexts('blank'), []);
  for (const tpl of TEMPLATES) {
    if (tpl.id === 'blank') continue;
    const texts = templateFirstPageTexts(tpl.id);
    assert.ok(texts.length > 0, `${tpl.id} should prefill text`);
    for (const t of texts) {
      assert.equal(t.font, 'hand');
      assert.ok(t.text.trim().length > 0);
      assert.ok(t.width > 0 && t.fontSize > 0);
    }
    assert.equal(new Set(texts.map((t) => t.id)).size, texts.length);
  }
});
