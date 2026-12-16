import test from 'node:test';
import assert from 'node:assert/strict';
import type { KanbanColumn, TaskItem } from '../shared/types.ts';
import {
  formatReminderShort,
  getReminderSortTimestamp,
  getReminderStatus,
  toDateStr
} from '../src/utils/dates.ts';
import {
  expandAgendaColumnItemsForDate,
  expandTasksForDate,
  getNextOccurrenceDateStr,
  isRecurringTask,
  resolveTaskCompletion
} from '../src/utils/recurrence.ts';

function makeTask(overrides: Partial<TaskItem> = {}): TaskItem {
  return {
    id: 'it_1',
    title: 'Tarefa teste',
    description: '',
    isProject: false,
    completed: false,
    starred: false,
    reminderEnabled: true,
    reminderAt: '2026-12-10T12:00',
    reminderAllDay: false,
    recurrence: 'none',
    recurrenceEnd: '',
    listId: 'list_1',
    kanbanColumnId: 'col_todo',
    kanbanPosition: 0,
    checklists: [],
    comments: [],
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides
  };
}

test('getReminderStatus treats all-day task on today as none even late in the day, and overdue only on past dates', () => {
  const nowEvening = new Date(2026, 11, 10, 22, 30, 0);
  assert.equal(
    getReminderStatus(makeTask({ reminderAt: '2026-12-10T09:00', reminderAllDay: false }), nowEvening),
    'past-time'
  );
  assert.equal(
    getReminderStatus(makeTask({ reminderAt: '2026-12-10T09:00', reminderAllDay: true }), nowEvening),
    'none'
  );
  assert.equal(
    getReminderStatus(makeTask({ reminderAt: '2026-12-09T09:00', reminderAllDay: true }), nowEvening),
    'overdue'
  );
});

test('formatReminderShort omits clock time and labels Dia inteiro when allDay is true', () => {
  const today = toDateStr(new Date());
  assert.equal(formatReminderShort(`${today}T14:30`, false), 'Hoje, 14:30');
  assert.equal(formatReminderShort(`${today}T14:30`, true), 'Hoje · Dia inteiro');
  assert.equal(formatReminderShort('2026-01-05T14:30', true), '05/01 · Dia inteiro');
});

test('getReminderSortTimestamp orders all-day tasks at start of day before timed tasks on same date', () => {
  const allDay = makeTask({ reminderAt: '2026-12-10T18:00', reminderAllDay: true });
  const timed = makeTask({ reminderAt: '2026-12-10T08:00', reminderAllDay: false });
  assert.ok(getReminderSortTimestamp(allDay) < getReminderSortTimestamp(timed));
});

const cols: KanbanColumn[] = [
  { id: 'col_todo', name: 'A Fazer', color: '#475569', position: 0, showInTracking: true },
  { id: 'col_done', name: 'Concluído', color: '#059669', position: 2, showInTracking: false }
];

test('isRecurringTask returns false for projects even if recurrence field is populated', () => {
  assert.equal(isRecurringTask({ isProject: false, recurrence: 'daily' }), true);
  assert.equal(isRecurringTask({ isProject: false, recurrence: 'none' }), false);
  assert.equal(isRecurringTask({ isProject: true, recurrence: 'daily' }), false);
});

test('getNextOccurrenceDateStr computes next dates across frequencies and respects recurrenceEnd', () => {
  assert.equal(getNextOccurrenceDateStr('2026-12-10', 'daily'), '2026-12-11');
  // 2026-12-11 is Friday -> next weekday is Monday 2026-12-14
  assert.equal(getNextOccurrenceDateStr('2026-12-11', 'weekdays'), '2026-12-14');
  assert.equal(getNextOccurrenceDateStr('2026-12-10', 'weekly'), '2026-12-17');
  assert.equal(getNextOccurrenceDateStr('2026-12-10', 'biweekly'), '2026-12-24');
  // Jan 31 -> Feb 28 on non-leap year 2026
  assert.equal(getNextOccurrenceDateStr('2026-01-31', 'monthly'), '2026-02-28');
  // Leap day 2024-02-29 -> 2025-02-28
  assert.equal(getNextOccurrenceDateStr('2024-02-29', 'yearly'), '2025-02-28');
  // Respects inclusive recurrenceEnd
  assert.equal(getNextOccurrenceDateStr('2026-12-10', 'daily', '2026-12-10'), null);
  assert.equal(getNextOccurrenceDateStr('2026-12-10', 'daily', '2026-12-11'), '2026-12-11');
});

test('expandTasksForDate returns real occurrence on current date and projected occurrences only for open recurring tasks', () => {
  const dailyTask = makeTask({
    id: 't_daily',
    reminderAt: '2026-12-10T10:30',
    reminderAllDay: false,
    recurrence: 'daily',
    recurrenceEnd: '2026-12-12'
  });
  const doneTask = makeTask({
    id: 't_done',
    completed: true,
    reminderAt: '2026-12-10T09:00',
    recurrence: 'daily'
  });
  const projectWithLegacyRec = makeTask({
    id: 'p_proj',
    isProject: true,
    reminderAt: '2026-12-10T09:00',
    recurrence: 'daily'
  });

  const dec10 = expandTasksForDate([dailyTask, doneTask, projectWithLegacyRec], '2026-12-10');
  assert.equal(dec10.length, 3);
  assert.equal(dec10[0].isProjectedOccurrence, false);
  assert.equal(dec10[0].isRecurring, true);
  assert.equal(dec10[2].isRecurring, false);

  const dec11 = expandTasksForDate([dailyTask, doneTask, projectWithLegacyRec], '2026-12-11');
  assert.equal(dec11.length, 1);
  assert.equal(dec11[0].item.id, 't_daily');
  assert.equal(dec11[0].isProjectedOccurrence, true);
  assert.equal(dec11[0].occurrenceDate, '2026-12-11');

  const dec13 = expandTasksForDate([dailyTask], '2026-12-13');
  assert.equal(dec13.length, 0);
});

test('resolveTaskCompletion advances recurring task to next date keeping time and column, and completes on recurrenceEnd or for projects', () => {
  const recurring = makeTask({
    id: 't_rec',
    kanbanColumnId: 'col_todo',
    reminderAt: '2026-12-10T14:15',
    recurrence: 'weekly',
    recurrenceEnd: '2026-12-20'
  });

  const step1 = resolveTaskCompletion(recurring, true, cols);
  assert.equal(step1.advancedToDate, '2026-12-17');
  assert.equal(step1.updated.completed, false);
  assert.equal(step1.updated.reminderAt, '2026-12-17T14:15');
  assert.equal(step1.updated.kanbanColumnId, 'col_todo');

  // Next weekly after 2026-12-17 is 2026-12-24 > recurrenceEnd 2026-12-20 -> completes permanently
  const step2 = resolveTaskCompletion(step1.updated, true, cols);
  assert.equal(step2.advancedToDate, null);
  assert.equal(step2.updated.completed, true);
  assert.equal(step2.updated.kanbanColumnId, 'col_done');

  // Projects ignore recurrence and complete normally
  const proj = makeTask({
    id: 'p_1',
    isProject: true,
    kanbanColumnId: 'col_todo',
    reminderAt: '2026-12-10T14:15',
    recurrence: 'daily'
  });
  const projDone = resolveTaskCompletion(proj, true, cols);
  assert.equal(projDone.advancedToDate, null);
  assert.equal(projDone.updated.completed, true);
  assert.equal(projDone.updated.kanbanColumnId, 'col_done');
});

test('expandAgendaColumnItemsForDate includes open tasks and projects in showInAgenda columns only on todayStr and deduplicates', () => {
  const agendaCols: KanbanColumn[] = [
    { id: 'col_todo', name: 'A Fazer', color: '#475569', position: 0, showInTracking: true, showInAgenda: false },
    { id: 'col_doing', name: 'Em Andamento', color: '#2563eb', position: 1, showInTracking: true, showInAgenda: true }
  ];

  const activeProject = makeTask({
    id: 'p_active',
    isProject: true,
    kanbanColumnId: 'col_doing',
    reminderEnabled: false,
    reminderAt: ''
  });
  const alreadyIncludedProject = makeTask({
    id: 'p_rem_today',
    isProject: true,
    kanbanColumnId: 'col_doing',
    reminderEnabled: true,
    reminderAt: '2026-12-16T10:00'
  });
  const completedProject = makeTask({
    id: 'p_done',
    isProject: true,
    completed: true,
    kanbanColumnId: 'col_doing',
    reminderEnabled: false,
    reminderAt: ''
  });
  const taskInDoing = makeTask({
    id: 't_doing',
    isProject: false,
    kanbanColumnId: 'col_doing',
    reminderEnabled: false,
    reminderAt: ''
  });
  const projectInTodo = makeTask({
    id: 'p_todo',
    isProject: true,
    kanbanColumnId: 'col_todo',
    reminderEnabled: false,
    reminderAt: ''
  });
  const remFutureProject = makeTask({
    id: 'p_rem_future',
    isProject: true,
    kanbanColumnId: 'col_doing',
    reminderEnabled: true,
    reminderAt: '2026-12-20T10:00'
  });
  const taskInTodo = makeTask({
    id: 't_todo',
    isProject: false,
    kanbanColumnId: 'col_todo',
    reminderEnabled: false,
    reminderAt: ''
  });

  const allItems = [
    activeProject,
    alreadyIncludedProject,
    completedProject,
    taskInDoing,
    projectInTodo,
    remFutureProject,
    taskInTodo
  ];
  const todayResult = expandAgendaColumnItemsForDate(
    allItems,
    agendaCols,
    '2026-12-16',
    '2026-12-16',
    new Set(['p_rem_today'])
  );
  assert.deepEqual(todayResult.map((i) => i.id), ['p_active', 't_doing']);

  const otherDayResult = expandAgendaColumnItemsForDate(
    allItems,
    agendaCols,
    '2026-12-17',
    '2026-12-16'
  );
  assert.deepEqual(otherDayResult, []);
});
