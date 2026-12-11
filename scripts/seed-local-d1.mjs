import { writeFileSync, unlinkSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createDemoSnapshot } from '../shared/demoData.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');

function pad(n) {
  return String(n).padStart(2, '0');
}

function offsetDateStr(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function sqlStr(value) {
  if (value === null || value === undefined) return 'NULL';
  return `'${String(value).replace(/'/g, "''")}'`;
}

function buildExtraItems() {
  const today = offsetDateStr(0);
  const tomorrow = offsetDateStr(1);
  const in30Days = offsetDateStr(30);
  const nowIso = new Date().toISOString();

  return [
    {
      id: 'seed_task_allday',
      title: 'Revisar faturas e boletos do mês',
      description: 'Tarefa com **lembrete de dia inteiro** (`reminderAllDay: true`) para testar exibição e notificação sem horário fixo.',
      isProject: false,
      completed: false,
      starred: true,
      reminderEnabled: true,
      reminderAt: `${today}T09:00`,
      reminderAllDay: true,
      recurrence: 'none',
      recurrenceEnd: '',
      listId: 'demo_list_personal',
      kanbanColumnId: 'col_todo',
      kanbanPosition: 10,
      checklists: [],
      comments: [],
      createdAt: nowIso
    },
    {
      id: 'seed_task_recurring_weekdays',
      title: 'Checar caixa de entrada e pendências',
      description: 'Tarefa **recorrente em dias úteis** (`weekdays`) com lembrete de dia inteiro.',
      isProject: false,
      completed: false,
      starred: false,
      reminderEnabled: true,
      reminderAt: `${today}T08:00`,
      reminderAllDay: true,
      recurrence: 'weekdays',
      recurrenceEnd: '',
      listId: 'demo_list_work',
      kanbanColumnId: 'col_todo',
      kanbanPosition: 11,
      checklists: [],
      comments: [],
      createdAt: nowIso
    },
    {
      id: 'seed_task_recurring_weekly_end',
      title: 'Enviar report semanal de progresso',
      description: 'Tarefa **recorrente semanal** (`weekly`) com horário específico e data limite (`recurrenceEnd`).',
      isProject: false,
      completed: false,
      starred: false,
      reminderEnabled: true,
      reminderAt: `${tomorrow}T14:00`,
      reminderAllDay: false,
      recurrence: 'weekly',
      recurrenceEnd: in30Days,
      listId: 'demo_list_work',
      kanbanColumnId: 'col_doing',
      kanbanPosition: 10,
      checklists: [],
      comments: [],
      createdAt: nowIso
    }
  ];
}

function buildExtraEvents() {
  const today = offsetDateStr(0);
  const nextWeek = offsetDateStr(7);
  const in60Days = offsetDateStr(60);

  return [
    {
      id: 'seed_ev_recurring_exception',
      title: 'Sync de Arquitetura (com exceção)',
      description: 'Evento semanal com **exceção** marcada para daqui 7 dias (`recurrenceExceptions`).',
      date: today,
      endDate: '',
      startTime: '16:00',
      endTime: '16:45',
      allDay: false,
      color: '#7c3aed',
      recurrence: 'weekly',
      recurrenceEnd: in60Days,
      recurrenceExceptions: [nextWeek],
      recurrenceParentId: ''
    }
  ];
}

function buildSeedSql() {
  const snapshot = createDemoSnapshot();
  const items = [...snapshot.items, ...buildExtraItems()];
  const events = [...snapshot.events, ...buildExtraEvents()];

  const lines = [
    'PRAGMA foreign_keys = ON;',
    'DELETE FROM search_index;',
    'DELETE FROM checklist_items;',
    'DELETE FROM checklists;',
    'DELETE FROM comments;',
    'DELETE FROM items;',
    'DELETE FROM calendar_events;',
    'DELETE FROM kanban_columns;',
    'DELETE FROM task_lists;'
  ];

  for (const list of snapshot.lists) {
    lines.push(
      `INSERT INTO task_lists (id, name, color, position) VALUES (${sqlStr(list.id)}, ${sqlStr(list.name)}, ${sqlStr(list.color)}, ${Number(list.position || 0)});`
    );
  }

  for (const col of snapshot.kanbanColumns) {
    lines.push(
      `INSERT INTO kanban_columns (id, name, color, position, show_in_tracking) VALUES (${sqlStr(col.id)}, ${sqlStr(col.name)}, ${sqlStr(col.color)}, ${Number(col.position || 0)}, ${col.showInTracking ? 1 : 0});`
    );
  }

  for (const item of items) {
    const isProject = item.isProject ? 1 : 0;
    const recurrence = item.isProject ? 'none' : item.recurrence || 'none';
    const recurrenceEnd = item.isProject || recurrence === 'none' ? '' : item.recurrenceEnd || '';

    lines.push(
      `INSERT INTO items (id, title, description_md, is_project, completed, priority, reminder_enabled, reminder_at, reminder_all_day, recurrence, recurrence_end, list_id, kanban_column_id, kanban_position, tags_json, created_at, updated_at) VALUES (${sqlStr(item.id)}, ${sqlStr(item.title)}, ${sqlStr(item.description || '')}, ${isProject}, ${item.completed ? 1 : 0}, ${sqlStr(item.starred ? 'high' : 'medium')}, ${item.reminderEnabled ? 1 : 0}, ${item.reminderEnabled && item.reminderAt ? sqlStr(item.reminderAt) : 'NULL'}, ${item.reminderAllDay ? 1 : 0}, ${sqlStr(recurrence)}, ${sqlStr(recurrenceEnd)}, ${item.listId ? sqlStr(item.listId) : 'NULL'}, ${item.kanbanColumnId ? sqlStr(item.kanbanColumnId) : 'NULL'}, ${Number(item.kanbanPosition || 0)}, '[]', ${sqlStr(item.createdAt || new Date().toISOString())}, datetime('now'));`
    );

    const searchEntity = item.isProject ? 'project' : 'task';
    lines.push(
      `INSERT INTO search_index (entity_type, entity_id, title, body) VALUES (${sqlStr(searchEntity)}, ${sqlStr(item.id)}, ${sqlStr(item.title)}, ${sqlStr(item.description || '')});`
    );

    (item.checklists || []).forEach((cl, clIdx) => {
      lines.push(
        `INSERT INTO checklists (id, item_id, title, position) VALUES (${sqlStr(cl.id)}, ${sqlStr(item.id)}, ${sqlStr(cl.title)}, ${clIdx});`
      );
      (cl.items || []).forEach((cli, cliIdx) => {
        lines.push(
          `INSERT INTO checklist_items (id, checklist_id, text, done, position) VALUES (${sqlStr(cli.id)}, ${sqlStr(cl.id)}, ${sqlStr(cli.text)}, ${cli.done ? 1 : 0}, ${cliIdx});`
        );
      });
    });

    for (const cm of item.comments || []) {
      lines.push(
        `INSERT INTO comments (id, item_id, author, body_md, created_at) VALUES (${sqlStr(cm.id)}, ${sqlStr(item.id)}, ${sqlStr(cm.author || 'Você')}, ${sqlStr(cm.text || '')}, ${sqlStr(cm.createdAt || new Date().toISOString())});`
      );
    }
  }

  for (const ev of events) {
    const recurrence = ev.recurrence || 'none';
    const recurrenceEnd = recurrence === 'none' ? '' : ev.recurrenceEnd || '';
    const exceptionsJson = JSON.stringify(ev.recurrenceExceptions || []);

    lines.push(
      `INSERT INTO calendar_events (id, title, description_md, date, end_date, start_time, end_time, all_day, color, recurrence, recurrence_end, recurrence_exceptions_json, recurrence_parent_id) VALUES (${sqlStr(ev.id)}, ${sqlStr(ev.title)}, ${sqlStr(ev.description || '')}, ${sqlStr(ev.date)}, ${sqlStr(ev.endDate || '')}, ${sqlStr(ev.startTime || '09:00')}, ${sqlStr(ev.endTime || '10:00')}, ${ev.allDay ? 1 : 0}, ${sqlStr(ev.color || '#2563eb')}, ${sqlStr(recurrence)}, ${sqlStr(recurrenceEnd)}, ${sqlStr(exceptionsJson)}, ${sqlStr(ev.recurrenceParentId || '')});`
    );

    lines.push(
      `INSERT INTO search_index (entity_type, entity_id, title, body) VALUES ('event', ${sqlStr(ev.id)}, ${sqlStr(ev.title)}, ${sqlStr(ev.description || '')});`
    );
  }

  return {
    sql: lines.join('\n'),
    counts: {
      lists: snapshot.lists.length,
      kanbanColumns: snapshot.kanbanColumns.length,
      items: items.length,
      events: events.length
    }
  };
}

function runWrangler(args) {
  const quoted = args.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ');
  const res = spawnSync(`npx wrangler ${quoted}`, {
    cwd: rootDir,
    stdio: 'inherit',
    shell: true
  });
  if (res.status !== 0) {
    process.exit(res.status || 1);
  }
}

const cacheDir = resolve(rootDir, '.wrangler');
mkdirSync(cacheDir, { recursive: true });
const tmpSqlPath = resolve(cacheDir, 'seed-local-tmp.sql');

try {
  console.log('1/2 Aplicando migrations no D1 local...');
  runWrangler(['d1', 'migrations', 'apply', 'lp-agenda-db', '--local']);

  console.log('2/2 Populando D1 local com dados de demonstração + cenários extras...');
  const { sql, counts } = buildSeedSql();
  writeFileSync(tmpSqlPath, sql, 'utf8');
  runWrangler(['d1', 'execute', 'lp-agenda-db', '--local', '--file', tmpSqlPath]);

  console.log(
    `Seed local concluído: ${counts.lists} listas, ${counts.kanbanColumns} colunas Kanban, ${counts.items} itens (tarefas/projetos) e ${counts.events} eventos.`
  );
} finally {
  try {
    unlinkSync(tmpSqlPath);
  } catch {
    // ignore
  }
}
