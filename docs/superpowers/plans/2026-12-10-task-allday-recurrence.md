# Task All-Day & Recurrence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar suporte a lembretes de **Dia inteiro** em itens (`TaskItem`) e **Repetição** exclusiva para **tarefas** (`isProject === false`), com avanço automático para a próxima ocorrência ao concluir e projeção das ocorrências futuras no Calendário e na Home.

**Architecture:** Estende `TaskItem` (`shared/types.ts`), o schema D1 (`migrations/0007_task_allday_recurrence.sql`) e o Worker (`worker/index.ts`, incluindo push cron às `09:00` para dia inteiro). Centraliza regras puras de status/formatação (`src/utils/dates.ts`) e motor compartilhado de recorrência (`src/utils/recurrence.ts`) reutilizado por eventos e tarefas, aplicando a lógica de conclusão no `WorkspaceContext` e atualizando `ItemModal` e todas as views de exibição.

**Tech Stack:** TypeScript 5.7, React 19, Cloudflare Workers + Hono + D1 SQLite, Vite 6, `node:test` com `--experimental-strip-types`.

**Spec:** [2026-12-10-task-allday-recurrence-design.md](../specs/2026-12-10-task-allday-recurrence-design.md)

## Global Constraints

- **Repetição é exclusiva de tarefas (`!item.isProject`)**: projetos nunca exibem UI de repetição nem persistem/executam recorrência (`recurrence` forçado para `'none'` e `recurrenceEnd` para `''`).
- **Dia inteiro (`reminderAllDay`)** está disponível para tarefas e projetos sempre que o lembrete estiver ativo; `reminderAt` permanece no formato `YYYY-MM-DDTHH:mm` preservando a hora anterior.
- **TDD obrigatório** para toda lógica pura nova/alterada (`tests/recurrence.test.ts` via `node --experimental-strip-types --test`).
- **Não quebrar bancos D1 sem migration 0007 aplicada**: `worker/index.ts` mantém fallback para `INSERT`/`UPDATE` sem as colunas novas.

---

### Task 1: Shared types, D1 migration, and Worker persistence + push cron

**Files:**
- Modify: `shared/types.ts:35-53`
- Create: `migrations/0007_task_allday_recurrence.sql`
- Modify: `worker/index.ts:148-166,226-291,832-863`

**Interfaces:**
- Produces: `TaskItem.reminderAllDay?: boolean`, `TaskItem.recurrence?: RecurrenceFreq`, `TaskItem.recurrenceEnd?: string`

- [ ] **Step 1: Atualizar `TaskItem` em `shared/types.ts`**

Editar `shared/types.ts` adicionando os três campos opcionais em `TaskItem`:

```ts
export interface TaskItem {
  id: string;
  title: string;
  description: string;
  isProject: boolean;
  completed: boolean;
  starred: boolean;
  reminderEnabled: boolean;
  reminderAt: string;
  reminderAllDay?: boolean;
  recurrence?: RecurrenceFreq;
  recurrenceEnd?: string;
  listId: string;
  kanbanColumnId: string;
  kanbanPosition: number;
  checklists: Checklist[];
  comments: ItemComment[];
  createdAt: string;
}
```

- [ ] **Step 2: Criar migration `migrations/0007_task_allday_recurrence.sql`**

```sql
-- LP Agenda — All-day reminders & task recurrence
ALTER TABLE items ADD COLUMN reminder_all_day INTEGER NOT NULL DEFAULT 0;
ALTER TABLE items ADD COLUMN recurrence TEXT NOT NULL DEFAULT 'none';
ALTER TABLE items ADD COLUMN recurrence_end TEXT NOT NULL DEFAULT '';
```

- [ ] **Step 3: Atualizar `loadSnapshot`, `POST /api/items`, `PUT /api/items/:id` e `scheduled` em `worker/index.ts`**

Em `loadSnapshot` (`worker/index.ts:148-166`), mapear os novos campos normalizando projetos:

```ts
  const items: TaskItem[] = (itemsRes.results || []).map((row) => {
    const id = String(row.id);
    const isProject = Boolean(row.is_project);
    const rawRec = String(row.recurrence || 'none') as TaskItem['recurrence'];
    return {
      id,
      title: String(row.title),
      description: String(row.description_md || ''),
      isProject,
      completed: Boolean(row.completed),
      starred: String(row.priority || '') === 'high',
      reminderEnabled: Boolean(row.reminder_enabled),
      reminderAt: row.reminder_at ? String(row.reminder_at) : '',
      reminderAllDay: Boolean(row.reminder_all_day),
      recurrence: isProject ? 'none' : rawRec || 'none',
      recurrenceEnd: isProject ? '' : row.recurrence_end ? String(row.recurrence_end) : '',
      listId: row.list_id ? String(row.list_id) : '',
      kanbanColumnId: row.kanban_column_id ? String(row.kanban_column_id) : '',
      kanbanPosition: Number(row.kanban_position || 0),
      checklists: checklistsByItem.get(id) || [],
      comments: commentsByItem.get(id) || [],
      createdAt: String(row.created_at || new Date().toISOString())
    };
  });
```

Em `POST /api/items` e `PUT /api/items/:id`, normalizar `const recurrence = item.isProject ? 'none' : item.recurrence || 'none';` e `const recurrenceEnd = item.isProject || recurrence === 'none' ? '' : item.recurrenceEnd || '';`, tentar o SQL com `reminder_all_day, recurrence, recurrence_end` e fazer `catch` para o SQL legado caso a migration 0007 ainda não tenha sido aplicada.

Em `scheduled` (`worker/index.ts:832-863`), atualizar a query com fallback para `reminder_all_day`:

```ts
    let due: D1Result<{ id: string; title: string; reminder_at: string }>;
    try {
      due = await env.DB.prepare(
        `SELECT id, title, reminder_at FROM items
         WHERE completed = 0 AND reminder_enabled = 1 AND reminder_sent = 0
           AND reminder_at IS NOT NULL AND reminder_at != ''
           AND (
             (COALESCE(reminder_all_day, 0) = 0 AND reminder_at <= ?)
             OR (COALESCE(reminder_all_day, 0) = 1 AND (substr(reminder_at, 1, 10) || 'T09:00') <= ?)
           )`
      )
        .bind(nowLocalIso, nowLocalIso)
        .all<{ id: string; title: string; reminder_at: string }>();
    } catch {
      due = await env.DB.prepare(
        `SELECT id, title, reminder_at FROM items
         WHERE completed = 0 AND reminder_enabled = 1 AND reminder_sent = 0
           AND reminder_at IS NOT NULL AND reminder_at != '' AND reminder_at <= ?`
      )
        .bind(nowLocalIso)
        .all<{ id: string; title: string; reminder_at: string }>();
    }
```

- [ ] **Step 4: Verificar typecheck do cliente e do Worker**

Run: `npm run typecheck`
Expected: Exit code 0 sem erros de tipo.

---

### Task 2: All-day reminder status, formatting, and sorting utilities (TDD)

**Files:**
- Create: `tests/recurrence.test.ts`
- Modify: `src/utils/dates.ts:80-115`
- Modify: `src/utils/tracking.ts:1-47`

**Interfaces:**
- Consumes: `TaskItem` from `shared/types.ts`
- Produces:
  - `getReminderStatus(item: TaskItem, now?: Date): ReminderStatus`
  - `formatReminderShort(isoStr: string, allDay?: boolean): string`
  - `getReminderSortTimestamp(item: Pick<TaskItem, 'reminderEnabled' | 'reminderAt' | 'reminderAllDay'>): number`

- [ ] **Step 1: Escrever os testes falhando em `tests/recurrence.test.ts` (RED)**

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import type { TaskItem } from '../shared/types.ts';
import {
  formatReminderShort,
  getReminderSortTimestamp,
  getReminderStatus,
  toDateStr
} from '../src/utils/dates.ts';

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
```

- [ ] **Step 2: Rodar o teste para confirmar que falha (RED)**

Run: `node --experimental-strip-types --test tests/recurrence.test.ts`
Expected: FAIL (`getReminderStatus` retorna `'past-time'` para all-day, `formatReminderShort` ignora `allDay`, e `getReminderSortTimestamp` não existe).

- [ ] **Step 3: Implementar as funções em `src/utils/dates.ts` e atualizar `src/utils/tracking.ts` (GREEN)**

Em `src/utils/dates.ts`:

```ts
export function getReminderStatus(item: TaskItem, now = new Date()): ReminderStatus {
  if (!item || item.completed || !item.reminderEnabled || !item.reminderAt) return 'none';
  const datePart = item.reminderAt.slice(0, 10);
  const todayPart = toDateStr(now);
  if (item.reminderAllDay) {
    return datePart < todayPart ? 'overdue' : 'none';
  }
  const dt = new Date(item.reminderAt);
  if (Number.isNaN(dt.getTime())) return 'none';
  if (toDateStr(dt) < todayPart) return 'overdue';
  if (dt.getTime() < now.getTime()) return 'past-time';
  return 'none';
}

export function getReminderSortTimestamp(
  item: Pick<TaskItem, 'reminderEnabled' | 'reminderAt' | 'reminderAllDay'>
): number {
  if (!item.reminderEnabled || !item.reminderAt) return Number.POSITIVE_INFINITY;
  const iso = item.reminderAllDay ? `${item.reminderAt.slice(0, 10)}T00:00` : item.reminderAt;
  const ts = new Date(iso).getTime();
  return Number.isNaN(ts) ? Number.POSITIVE_INFINITY : ts;
}

export function formatReminderShort(isoStr: string, allDay = false): string {
  if (!isoStr) return '';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return '';
  const dStr = toDateStr(dt);
  const today = toDateStr(new Date());
  const tomorrow = offsetDateStr(1);
  const yesterday = offsetDateStr(-1);
  const dayLabel =
    dStr === today
      ? 'Hoje'
      : dStr === tomorrow
        ? 'Amanhã'
        : dStr === yesterday
          ? 'Ontem'
          : `${pad(dt.getDate())}/${pad(dt.getMonth() + 1)}`;
  if (allDay) return `${dayLabel} · Dia inteiro`;
  const time = `${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  return `${dayLabel}, ${time}`;
}
```

Em `src/utils/tracking.ts`, importar `getReminderSortTimestamp` de `./dates.ts` e usá-lo em `compareTrackedItems` e na ordenação de `overdueItems`:

```ts
function compareTrackedItems(a: TaskItem, b: TaskItem): number {
  const aHasReminder = Boolean(a.reminderEnabled && a.reminderAt);
  const bHasReminder = Boolean(b.reminderEnabled && b.reminderAt);
  if (aHasReminder && bHasReminder) {
    return getReminderSortTimestamp(a) - getReminderSortTimestamp(b);
  }
  if (aHasReminder) return -1;
  if (bHasReminder) return 1;
  if (a.isProject !== b.isProject) {
    return (b.isProject ? 1 : 0) - (a.isProject ? 1 : 0);
  }
  return a.kanbanPosition - b.kanbanPosition;
}
```

E em `buildTrackingData`:

```ts
  const overdueItems = items
    .filter((i) => isOverdue(i))
    .sort((a, b) => getReminderSortTimestamp(a) - getReminderSortTimestamp(b));
```

- [ ] **Step 4: Rodar todos os testes para confirmar que passam (GREEN)**

Run: `node --experimental-strip-types --test tests/tracking.test.ts tests/recurrence.test.ts`
Expected: PASS em todos os testes.

---

### Task 3: Shared recurrence engine, next-occurrence advancement, and task expansion (TDD)

**Files:**
- Modify: `tests/recurrence.test.ts`
- Modify: `src/utils/recurrence.ts:1-168`

**Interfaces:**
- Consumes: `CalendarEvent`, `KanbanColumn`, `RecurrenceFreq`, `TaskItem` from `shared/types.ts`, `pad` from `src/utils/dates.ts`
- Produces in `src/utils/recurrence.ts`:
  - `isRecurringTask(item: Pick<TaskItem, 'isProject' | 'recurrence'>): boolean`
  - `matchesRecurrenceDate(startDateStr: string, targetDateStr: string, freq?: RecurrenceFreq, recurrenceEnd?: string, exceptions?: string[]): boolean`
  - `getNextOccurrenceDateStr(currentDateStr: string, freq?: RecurrenceFreq, recurrenceEnd?: string): string | null`
  - `ExpandedTaskOccurrence`: `{ item: TaskItem; occurrenceDate: string; isProjectedOccurrence: boolean; isRecurring: boolean; allDay: boolean; time: string }`
  - `expandTasksForDate(items: TaskItem[], dateStr: string): ExpandedTaskOccurrence[]`
  - `resolveTaskCompletion(current: TaskItem, targetCompleted: boolean, kanbanColumns: KanbanColumn[]): { updated: TaskItem; advancedToDate: string | null }`

- [ ] **Step 1: Adicionar testes de recorrência de tarefas, expansão e conclusão em `tests/recurrence.test.ts` (RED)**

Anexar ao `tests/recurrence.test.ts`:

```ts
import type { KanbanColumn } from '../shared/types.ts';
import {
  expandTasksForDate,
  getNextOccurrenceDateStr,
  isRecurringTask,
  resolveTaskCompletion
} from '../src/utils/recurrence.ts';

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
```

- [ ] **Step 2: Rodar o teste para confirmar que falha (RED)**

Run: `node --experimental-strip-types --test tests/recurrence.test.ts`
Expected: FAIL (`isRecurringTask`, `getNextOccurrenceDateStr`, `expandTasksForDate`, `resolveTaskCompletion` não exportados).

- [ ] **Step 3: Implementar as funções em `src/utils/recurrence.ts` (GREEN)**

Refatorar `src/utils/recurrence.ts` mantendo 100% da compatibilidade com `CalendarEvent` e adicionando as funções compartilhadas para tarefas:
- Importar `type { CalendarEvent, KanbanColumn, RecurrenceFreq, TaskItem } from '../../shared/types.ts'` e `{ pad } from './dates.ts'` (usar extensão `.ts` nos imports relativos para manter compatibilidade com `--experimental-strip-types` igual a `src/utils/tracking.ts`).
- Extrair `matchesRecurrenceDate(startDateStr, targetDateStr, freq, recurrenceEnd, exceptions)` e usá-la em `eventStartsOnDate`.
- Implementar `isRecurringTask`, `getNextOccurrenceDateStr`, `expandTasksForDate`, `resolveTaskCompletion`:

```ts
export interface ExpandedTaskOccurrence {
  item: TaskItem;
  occurrenceDate: string;
  isProjectedOccurrence: boolean;
  isRecurring: boolean;
  allDay: boolean;
  time: string;
}

export function isRecurringTask(item: Pick<TaskItem, 'isProject' | 'recurrence'>): boolean {
  return !item.isProject && Boolean(item.recurrence && item.recurrence !== 'none');
}

export function matchesRecurrenceDate(
  startDateStr: string,
  targetDateStr: string,
  freq: RecurrenceFreq = 'none',
  recurrenceEnd?: string,
  exceptions?: string[]
): boolean {
  if (freq === 'none') {
    return startDateStr === targetDateStr;
  }

  if (targetDateStr < startDateStr) return false;
  if (recurrenceEnd && targetDateStr > recurrenceEnd) return false;
  if (exceptions && exceptions.includes(targetDateStr)) return false;

  const startParts = parseDateParts(startDateStr);
  const targetParts = parseDateParts(targetDateStr);
  if (!startParts || !targetParts) return false;

  if (freq === 'daily') return true;

  const startDate = new Date(startParts[0], startParts[1] - 1, startParts[2]);
  const targetDate = new Date(targetParts[0], targetParts[1] - 1, targetParts[2]);

  if (freq === 'weekdays') {
    const dow = targetDate.getDay();
    return dow >= 1 && dow <= 5;
  }

  if (freq === 'weekly') {
    return targetDate.getDay() === startDate.getDay();
  }

  if (freq === 'biweekly') {
    if (targetDate.getDay() !== startDate.getDay()) return false;
    const diff = diffDaysBetween(startDateStr, targetDateStr);
    return diff >= 0 && Math.round(diff / 7) % 2 === 0;
  }

  if (freq === 'monthly') {
    const expectedDay = Math.min(startParts[2], daysInMonth(targetParts[0], targetParts[1]));
    return targetParts[2] === expectedDay;
  }

  if (freq === 'yearly') {
    if (targetParts[1] !== startParts[1]) return false;
    const expectedDay = Math.min(startParts[2], daysInMonth(targetParts[0], targetParts[1]));
    return targetParts[2] === expectedDay;
  }

  return false;
}

export function getNextOccurrenceDateStr(
  currentDateStr: string,
  freq: RecurrenceFreq = 'none',
  recurrenceEnd?: string
): string | null {
  if (freq === 'none') return null;
  const parts = parseDateParts(currentDateStr);
  if (!parts) return null;

  let candidate: string;
  if (freq === 'daily') {
    candidate = addDaysToDateStr(currentDateStr, 1);
  } else if (freq === 'weekdays') {
    candidate = addDaysToDateStr(currentDateStr, 1);
    for (let i = 0; i < 7; i++) {
      const p = parseDateParts(candidate)!;
      const dow = new Date(p[0], p[1] - 1, p[2]).getDay();
      if (dow >= 1 && dow <= 5) break;
      candidate = addDaysToDateStr(candidate, 1);
    }
  } else if (freq === 'weekly') {
    candidate = addDaysToDateStr(currentDateStr, 7);
  } else if (freq === 'biweekly') {
    candidate = addDaysToDateStr(currentDateStr, 14);
  } else if (freq === 'monthly') {
    const nextMonth1Based = parts[1] === 12 ? 1 : parts[1] + 1;
    const nextYear = parts[1] === 12 ? parts[0] + 1 : parts[0];
    const nextDay = Math.min(parts[2], daysInMonth(nextYear, nextMonth1Based));
    candidate = `${nextYear}-${pad(nextMonth1Based)}-${pad(nextDay)}`;
  } else if (freq === 'yearly') {
    const nextYear = parts[0] + 1;
    const nextDay = Math.min(parts[2], daysInMonth(nextYear, parts[1]));
    candidate = `${nextYear}-${pad(parts[1])}-${pad(nextDay)}`;
  } else {
    return null;
  }

  if (recurrenceEnd && candidate > recurrenceEnd) return null;
  return candidate;
}

export function expandTasksForDate(items: TaskItem[], dateStr: string): ExpandedTaskOccurrence[] {
  const out: ExpandedTaskOccurrence[] = [];
  for (const item of items) {
    if (!item.reminderEnabled || !item.reminderAt) continue;
    const itemDate = item.reminderAt.slice(0, 10);
    if (!itemDate) continue;
    const allDay = Boolean(item.reminderAllDay);
    const time = allDay ? '00:00' : item.reminderAt.slice(11, 16) || '09:00';
    const recurring = isRecurringTask(item);

    if (itemDate === dateStr) {
      out.push({
        item,
        occurrenceDate: dateStr,
        isProjectedOccurrence: false,
        isRecurring: recurring,
        allDay,
        time
      });
      continue;
    }

    if (
      recurring &&
      !item.completed &&
      dateStr > itemDate &&
      matchesRecurrenceDate(itemDate, dateStr, item.recurrence, item.recurrenceEnd)
    ) {
      out.push({
        item,
        occurrenceDate: dateStr,
        isProjectedOccurrence: true,
        isRecurring: true,
        allDay,
        time
      });
    }
  }
  return out;
}

export function resolveTaskCompletion(
  current: TaskItem,
  targetCompleted: boolean,
  kanbanColumns: KanbanColumn[]
): { updated: TaskItem; advancedToDate: string | null } {
  if (
    targetCompleted &&
    isRecurringTask(current) &&
    current.reminderEnabled &&
    current.reminderAt
  ) {
    const currentDate = current.reminderAt.slice(0, 10);
    const currentTime = current.reminderAt.length >= 16 ? current.reminderAt.slice(11, 16) : '12:00';
    const nextDate = getNextOccurrenceDateStr(currentDate, current.recurrence, current.recurrenceEnd);
    if (nextDate) {
      return {
        updated: {
          ...current,
          completed: false,
          reminderAt: `${nextDate}T${currentTime}`
        },
        advancedToDate: nextDate
      };
    }
  }

  let nextCol = current.kanbanColumnId;
  if (targetCompleted && nextCol) {
    const doneCol = kanbanColumns.find(
      (c) => c.id === 'col_done' || c.name.toLowerCase().includes('conclu')
    );
    if (doneCol) nextCol = doneCol.id;
  }

  return {
    updated: {
      ...current,
      completed: targetCompleted,
      kanbanColumnId: nextCol
    },
    advancedToDate: null
  };
}
```

- [ ] **Step 4: Rodar os testes para confirmar que passam (GREEN)**

Run: `node --experimental-strip-types --test tests/tracking.test.ts tests/recurrence.test.ts`
Expected: PASS em todos os testes.

---

### Task 4: WorkspaceContext completion, in-app reminders, and ItemModal controls

**Files:**
- Modify: `src/context/WorkspaceContext.tsx:444-485,598-660`
- Modify: `src/components/modals/ItemModal.tsx:1-30,80-165,235-255,720-795`

**Interfaces:**
- Consumes: `resolveTaskCompletion` from `src/utils/recurrence.ts`, `RECURRENCE_OPTIONS` from `src/utils/recurrence.ts`, `RecurrenceFreq` from `shared/types.ts`

- [ ] **Step 1: Atualizar `WorkspaceContext.tsx` para usar `resolveTaskCompletion` e suportar `reminderAllDay` no watcher**

1. No watcher de lembretes in-app (`WorkspaceContext.tsx:444-485`):
   - Para `item.reminderAllDay`, calcular `triggerIso = `${item.reminderAt.slice(0, 10)}T09:00``; caso contrário, `item.reminderAt`.
   - Usar chave `${item.id}_${triggerIso}` em `firedRemindersRef.current` para que uma tarefa recorrente possa disparar novamente na próxima ocorrência.
2. Em `toggleItemCompleted` (`WorkspaceContext.tsx:628-660`):
   - Substituir o cálculo manual de `nextCol` / `updated` por `const { updated, advancedToDate } = resolveTaskCompletion(current, !current.completed, snapshot.kanbanColumns);`.
   - Quando `advancedToDate` não for `null`, exibir toast `notify('Próxima ocorrência agendada', `${updated.title} · ${advancedToDate.split('-').reverse().join('/')}`, 'success', { label: 'Desfazer', onClick: ... })` (ou usar `pushHistory` com rótulo `Avançar "${updated.title}"`).
3. Em `saveItem` (`WorkspaceContext.tsx:598-645`):
   - Normalizar projeto: se `item.isProject`, garantir `recurrence: 'none'` e `recurrenceEnd: ''`.
   - Se `!isNew && previous && !previous.completed && item.completed`, aplicar `resolveTaskCompletion(item, true, snapshot.kanbanColumns)` e, se `advancedToDate` existir, avisar via `notify`.

- [ ] **Step 2: Atualizar `ItemModal.tsx` com "Dia inteiro" e "Repetição" exclusiva para tarefas**

1. Importar `Repeat` de `lucide-react`, `RecurrenceFreq` de `../../../shared/types`, e `RECURRENCE_OPTIONS` de `../../utils/recurrence`.
2. Inicializar `reminderAllDay: Boolean(newItemDefaults.reminderAllDay)`, `recurrence: isProject ? 'none' : newItemDefaults.recurrence || 'none'`, `recurrenceEnd: isProject ? '' : newItemDefaults.recurrenceEnd || ''` em `newItemDefaults`.
3. Em `handleToggleProject(isProject)`:

```ts
  const handleToggleProject = (isProject: boolean) => {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            isProject,
            ...(isProject ? { recurrence: 'none' as RecurrenceFreq, recurrenceEnd: '' } : {})
          }
        : prev
    );
  };
```

4. Em `handleSave`: quando `draft.isProject`, limpar `recurrence: 'none'` e `recurrenceEnd: ''`.
5. Na seção **Lembrete** (`ItemModal.tsx:741-790`), quando `draft.reminderEnabled` estiver ativo:
   - Adicionar linha de switch **Dia inteiro** (`aria-checked={Boolean(draft.reminderAllDay)}`).
   - Ocultar a coluna **Hora** (`TimePicker`) quando `draft.reminderAllDay` estiver ativo (ajustando o grid para `'1fr'` quando `draft.reminderAllDay`).
   - Nos chips rápidos de horário (`timeChips`), ao clicar definir `reminderAllDay: false` junto com `reminderAt: chip.iso`.
   - Logo abaixo dos chips (quando `!draft.isProject`), renderizar bloco com borda superior sutil contendo `CustomSelect` de **Repetição** (`RECURRENCE_OPTIONS`) e, quando `draft.recurrence && draft.recurrence !== 'none'`, `DatePicker` clearable de **Termina em (opcional)**.

- [ ] **Step 3: Verificar typecheck**

Run: `npm run typecheck`
Expected: Exit code 0.

---

### Task 5: Renderizar Dia inteiro e Repetição nas views (Home, Calendário, Tarefas, Kanban, Painel e Busca)

**Files:**
- Modify: `src/features/home/HomeView.tsx:12-65,102-125,203-295`
- Modify: `src/features/calendar/CalendarView.tsx:12-104,335-410,565-640,724-775,1055-1130`
- Modify: `src/features/tasks/TasksView.tsx:70-88,302-325`
- Modify: `src/features/kanban/KanbanView.tsx:50-70,443-465`
- Modify: `src/components/layout/RightFocusPanel.tsx:75-95`
- Modify: `src/components/modals/CommandSearch.tsx:155-170`

**Interfaces:**
- Consumes: `expandTasksForDate`, `isRecurringTask` from `src/utils/recurrence.ts`; `formatReminderShort`, `getReminderSortTimestamp` from `src/utils/dates.ts`

- [ ] **Step 1: Atualizar `HomeView.tsx`**

- Alterar `AgendaEntry` de `task` para `{ kind: 'task'; time: string; allDay: boolean; raw: TaskItem; isProjectedOccurrence: boolean; isRecurring: boolean; occurrenceDate: string }`.
- Em `getEntriesForDate`, substituir o filtro manual de `items` por `expandTasksForDate(items, dateStr).forEach((t) => entries.push({ kind: 'task', time: t.time, allDay: t.allDay, raw: t.item, isProjectedOccurrence: t.isProjectedOccurrence, isRecurring: t.isRecurring, occurrenceDate: t.occurrenceDate }))`.
- Em `renderEntry`:
  - Usar key `it_${task.id}_${entry.occurrenceDate}`.
  - Na coluna de horário à esquerda: quando `entry.allDay` exibir `'Dia todo'` (sem ícone de sino de horário específico ou com `<Bell size={11} /> Dia todo`); caso contrário, exibir `entry.time`.
  - Se `entry.isProjectedOccurrence`: mostrar `<Repeat size={12} color="var(--muted)" aria-hidden="true" />` no lugar do botão checkbox (ou desativado/decorativo) para não concluir datas futuras por engano.
  - Quando `entry.isRecurring`: exibir `<Repeat size={11} color="var(--muted)" aria-hidden="true" />` ao lado do título.

- [ ] **Step 2: Atualizar `CalendarView.tsx`**

- Atualizar `CalEntry` para `{ kind: 'task'; time: string; allDay: boolean; raw: TaskItem; isProjectedOccurrence: boolean; isRecurring: boolean; occurrenceDate: string }`.
- Em `getEntriesForDate`, usar `expandTasksForDate(items, dateStr)`.
- Nos 4 pontos de renderização de `task` (Mês linhas 335-405, Semana linhas 565-640, Dia linhas 724-775 e Modal de Detalhe do Dia linhas 1055-1130):
  - Usar key `it_${task.id}_${entry.occurrenceDate}`.
  - Exibir `'Dia todo'` quando `entry.allDay` (e no mês omitir hora antes do título, igual eventos all-day, ou mostrar só título + `<Repeat />`).
  - Exibir `<Repeat />` quando `entry.isRecurring`.
  - Ocultar o botão `.check-circle` quando `entry.isProjectedOccurrence` for `true`.

- [ ] **Step 3: Atualizar `TasksView.tsx`, `KanbanView.tsx`, `RightFocusPanel.tsx` e `CommandSearch.tsx`**

- Passar `item.reminderAllDay` para `formatReminderShort(item.reminderAt, item.reminderAllDay)` em todos esses arquivos.
- Em `TasksView.tsx` (ordenação linha 78) e `KanbanView.tsx` (ordenação linha 58), usar `getReminderSortTimestamp(a) - getReminderSortTimestamp(b)` (em `CommandSearch.tsx` também para `sortTs` quando `reminderEnabled && reminderAt`).
- Em `TasksView.tsx`, `KanbanView.tsx` e `RightFocusPanel.tsx`, exibir `<Repeat size={11} aria-hidden="true" />` (importado de `lucide-react`) junto ao badge de lembrete quando `isRecurringTask(item)` for `true`.

- [ ] **Step 4: Executar toda a suíte de testes e o build completo**

Run: `node --experimental-strip-types --test tests/tracking.test.ts tests/recurrence.test.ts; if ($LASTEXITCODE -eq 0) { npm run build }`
Expected: Todos os testes passando (`0` falhas) e `npm run build` concluído com código `0`.
