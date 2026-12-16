import test from 'node:test';
import assert from 'node:assert/strict';
import type { KanbanColumn, TaskItem } from '../shared/types.ts';
import { buildTrackingData, normalizeKanbanColumnTracking } from '../src/utils/tracking.ts';

function makeColumn(overrides: Partial<KanbanColumn> & { id: string; name: string }): KanbanColumn {
  return {
    color: '#475569',
    position: 0,
    showInTracking: false,
    ...overrides
  };
}

function makeItem(overrides: Partial<TaskItem> & { id: string; title: string }): TaskItem {
  return {
    description: '',
    isProject: false,
    completed: false,
    starred: false,
    reminderEnabled: false,
    reminderAt: '',
    listId: 'list_1',
    kanbanColumnId: '',
    kanbanPosition: 0,
    checklists: [],
    comments: [],
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides
  };
}

test('normalizeKanbanColumnTracking infers defaults for legacy columns and preserves explicit values', () => {
  assert.equal(normalizeKanbanColumnTracking({ id: 'col_todo', name: 'Qualquer', color: '#111', position: 0 }).showInTracking, true);
  assert.equal(normalizeKanbanColumnTracking({ id: 'col_doing', name: 'Qualquer', color: '#111', position: 1 }).showInTracking, true);
  assert.equal(normalizeKanbanColumnTracking({ id: 'custom_1', name: 'A Fazer (Semana)', color: '#111', position: 2 }).showInTracking, true);
  assert.equal(normalizeKanbanColumnTracking({ id: 'custom_2', name: 'Em andamento', color: '#111', position: 3 }).showInTracking, true);
  assert.equal(normalizeKanbanColumnTracking({ id: 'col_review', name: 'Em Revisão', color: '#111', position: 4 }).showInTracking, false);
  assert.equal(normalizeKanbanColumnTracking({ id: 'col_done', name: 'Concluído', color: '#111', position: 5 }).showInTracking, false);
  assert.equal(normalizeKanbanColumnTracking({ id: 'col_todo', name: 'A Fazer', color: '#111', position: 0, showInTracking: false }).showInTracking, false);
  assert.equal(normalizeKanbanColumnTracking({ id: 'col_review', name: 'Em Revisão', color: '#111', position: 4, showInTracking: true }).showInTracking, true);
});

test('buildTrackingData puts overdue items only in overdueItems and never duplicates them in columnGroups', () => {
  const columns: KanbanColumn[] = [
    makeColumn({ id: 'col_todo', name: 'A Fazer', position: 0, showInTracking: true }),
    makeColumn({ id: 'col_doing', name: 'Em Andamento', color: '#2563eb', position: 1, showInTracking: true })
  ];
  const pastOlder = '2020-01-01T09:00';
  const pastNewer = '2020-01-02T09:00';
  const future = '2099-01-01T09:00';

  const items: TaskItem[] = [
    makeItem({ id: 'overdue_doing', title: 'Atrasada em andamento', kanbanColumnId: 'col_doing', reminderEnabled: true, reminderAt: pastNewer }),
    makeItem({ id: 'overdue_none', title: 'Atrasada sem coluna', kanbanColumnId: '', reminderEnabled: true, reminderAt: pastOlder }),
    makeItem({ id: 'open_doing', title: 'Aberta em andamento', kanbanColumnId: 'col_doing', reminderEnabled: true, reminderAt: future })
  ];

  const data = buildTrackingData(items, columns);
  assert.deepEqual(data.overdueItems.map((i) => i.id), ['overdue_none', 'overdue_doing']);
  assert.equal(data.columnGroups.length, 2);
  assert.deepEqual(data.columnGroups[0].items.map((i) => i.id), []);
  assert.deepEqual(data.columnGroups[1].items.map((i) => i.id), ['open_doing']);
  assert.equal(data.totalTrackedItems, 1);
});

test('buildTrackingData excludes completed items and does not leak unboarded projects or reminder items into columnGroups', () => {
  const columns: KanbanColumn[] = [
    makeColumn({ id: 'col_doing', name: 'Em Andamento', color: '#2563eb', position: 0, showInTracking: true }),
    makeColumn({ id: 'col_done', name: 'Concluído', color: '#059669', position: 1, showInTracking: false })
  ];
  const future = '2099-05-01T10:00';
  const past = '2020-05-01T10:00';

  const items: TaskItem[] = [
    makeItem({ id: 'done_overdue', title: 'Concluída com lembrete passado', completed: true, kanbanColumnId: 'col_doing', reminderEnabled: true, reminderAt: past }),
    makeItem({ id: 'done_open', title: 'Concluída na coluna', completed: true, kanbanColumnId: 'col_doing' }),
    makeItem({ id: 'loose_project', title: 'Projeto fora do quadro', isProject: true, kanbanColumnId: '' }),
    makeItem({ id: 'loose_reminder', title: 'Tarefa com lembrete fora do quadro', reminderEnabled: true, reminderAt: future, kanbanColumnId: '' }),
    makeItem({ id: 'untracked_col', title: 'Item em coluna não acompanhada', isProject: true, kanbanColumnId: 'col_done' }),
    makeItem({ id: 'valid_item', title: 'Item válido na coluna', kanbanColumnId: 'col_doing' })
  ];

  const data = buildTrackingData(items, columns);
  assert.deepEqual(data.overdueItems, []);
  assert.equal(data.columnGroups.length, 1);
  assert.deepEqual(data.columnGroups[0].items.map((i) => i.id), ['valid_item']);
  assert.equal(data.totalTrackedItems, 1);
});

test('buildTrackingData preserves column order, reflects renamed names/colors, and sorts items cleanly', () => {
  const columns: KanbanColumn[] = [
    makeColumn({ id: 'c1', name: 'Backlog Prioritário', color: '#7c3aed', position: 0, showInTracking: true }),
    makeColumn({ id: 'c2', name: 'Oculta', color: '#475569', position: 1, showInTracking: false }),
    makeColumn({ id: 'c3', name: 'Execução', color: '#ea580c', position: 2, showInTracking: true })
  ];

  const items: TaskItem[] = [
    makeItem({ id: 'no_rem_task_2', title: 'Sem lembrete pos 2', kanbanColumnId: 'c1', kanbanPosition: 2 }),
    makeItem({ id: 'no_rem_task_1', title: 'Sem lembrete pos 1', kanbanColumnId: 'c1', kanbanPosition: 1 }),
    makeItem({ id: 'no_rem_proj', title: 'Projeto sem lembrete', isProject: true, kanbanColumnId: 'c1', kanbanPosition: 5 }),
    makeItem({ id: 'rem_late', title: 'Lembrete depois', kanbanColumnId: 'c1', reminderEnabled: true, reminderAt: '2099-02-10T10:00' }),
    makeItem({ id: 'rem_early', title: 'Lembrete antes', kanbanColumnId: 'c1', reminderEnabled: true, reminderAt: '2099-02-01T10:00' }),
    makeItem({ id: 'c3_item', title: 'Em execução', kanbanColumnId: 'c3' })
  ];

  const data = buildTrackingData(items, columns);
  assert.deepEqual(
    data.columnGroups.map((g) => ({ id: g.column.id, name: g.column.name, color: g.column.color })),
    [
      { id: 'c1', name: 'Backlog Prioritário', color: '#7c3aed' },
      { id: 'c3', name: 'Execução', color: '#ea580c' }
    ]
  );
  assert.deepEqual(
    data.columnGroups[0].items.map((i) => i.id),
    ['rem_early', 'rem_late', 'no_rem_proj', 'no_rem_task_1', 'no_rem_task_2']
  );
  assert.equal(data.totalTrackedItems, 6);
});

test('buildTrackingData returns empty columnGroups when no columns are tracked', () => {
  const columns: KanbanColumn[] = [
    makeColumn({ id: 'col_todo', name: 'A Fazer', showInTracking: false }),
    makeColumn({ id: 'col_doing', name: 'Em Andamento', showInTracking: false })
  ];
  const items: TaskItem[] = [
    makeItem({ id: 't1', title: 'Tarefa', kanbanColumnId: 'col_doing' })
  ];

  const data = buildTrackingData(items, columns);
  assert.deepEqual(data.overdueItems, []);
  assert.deepEqual(data.columnGroups, []);
  assert.equal(data.totalTrackedItems, 0);
});

test('normalizeKanbanColumnTracking defaults showInAgenda to true for Em Andamento and preserves explicit values', () => {
  const doing = normalizeKanbanColumnTracking({ id: 'col_doing', name: 'Em Andamento', color: '#2563eb', position: 1 });
  const todo = normalizeKanbanColumnTracking({ id: 'col_todo', name: 'A Fazer', color: '#475569', position: 0 });
  const custom = normalizeKanbanColumnTracking({
    id: 'c_custom',
    name: 'Revisão',
    color: '#d97706',
    position: 2,
    showInTracking: false,
    showInAgenda: true
  });

  assert.equal(doing.showInAgenda, true);
  assert.equal(todo.showInAgenda, false);
  assert.equal(custom.showInAgenda, true);
});
