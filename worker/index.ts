import { Hono } from 'hono';
import type {
  CalendarEvent,
  Checklist,
  ChecklistItem,
  ItemComment,
  KanbanColumn,
  NotificationHistoryEntry,
  NotificationSource,
  RecurrenceFreq,
  TaskItem,
  TaskList,
  WorkspaceSnapshot
} from '../shared/types';
import { createDemoSnapshot } from '../shared/demoData';
import {
  broadcastPush,
  formatLocalIsoForOffset,
  getEffectiveTzOffsetMinutes,
  getVapidKeys
} from './push';
import { buildIcsFeed, getIcsFeedToken, type IcsEventRow, type IcsTaskRow } from './ics';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  DEMO_MODE?: string;
  ICS_FEED_TOKEN?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  DEFAULT_TZ_OFFSET_MINUTES?: string;
}

const app = new Hono<{ Bindings: Env }>();

function isDemoEnv(env: Env): boolean {
  return env.DEMO_MODE === 'true';
}

app.use('/api/*', async (c, next) => {
  c.header('Cache-Control', 'no-store');
  if (!isDemoEnv(c.env)) {
    return next();
  }
  const method = c.req.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    return c.json({ error: 'Modo demonstração: somente visualização.' }, 403);
  }
  return next();
});

// ============================================================================
// HELPERS: Default seed on empty DB + FTS5 index sync
// ============================================================================
async function ensureDefaults(db: D1Database): Promise<void> {
  const existingCols = await db.prepare('SELECT COUNT(*) as cnt FROM kanban_columns').first<{ cnt: number }>();
  if (!existingCols || existingCols.cnt === 0) {
    const defaultCols = [
      { id: 'col_todo', name: 'A Fazer', color: '#475569', pos: 0, showInTracking: 1, showInAgenda: 0 },
      { id: 'col_doing', name: 'Em Andamento', color: '#2563eb', pos: 1, showInTracking: 1, showInAgenda: 1 },
      { id: 'col_review', name: 'Em Revisão', color: '#d97706', pos: 2, showInTracking: 0, showInAgenda: 0 },
      { id: 'col_done', name: 'Concluído', color: '#059669', pos: 3, showInTracking: 0, showInAgenda: 0 }
    ];
    await db.batch(
      defaultCols.map((c) =>
        db
          .prepare('INSERT OR IGNORE INTO kanban_columns (id, name, color, position, show_in_tracking, show_in_agenda) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(c.id, c.name, c.color, c.pos, c.showInTracking, c.showInAgenda)
      )
    );
  }

  const existingLists = await db.prepare('SELECT COUNT(*) as cnt FROM task_lists').first<{ cnt: number }>();
  if (!existingLists || existingLists.cnt === 0) {
    const defaultLists = [
      { id: 'list_trabalho', name: 'Trabalho', color: '#2563eb', pos: 0 },
      { id: 'list_pessoal', name: 'Pessoal', color: '#059669', pos: 1 },
      { id: 'list_estudos', name: 'Estudos', color: '#d97706', pos: 2 }
    ];
    await db.batch(
      defaultLists.map((l) =>
        db.prepare('INSERT OR IGNORE INTO task_lists (id, name, color, position) VALUES (?, ?, ?, ?)').bind(l.id, l.name, l.color, l.pos)
      )
    );
  }
}

async function upsertSearchIndex(db: D1Database, entityType: string, entityId: string, title: string, body: string) {
  try {
    await db.prepare('DELETE FROM search_index WHERE entity_type = ? AND entity_id = ?').bind(entityType, entityId).run();
    await db
      .prepare('INSERT INTO search_index (entity_type, entity_id, title, body) VALUES (?, ?, ?, ?)')
      .bind(entityType, entityId, title, body)
      .run();
  } catch {
    // FTS5 table might not exist yet if migration 0002 hasn't been applied
  }
}

async function deleteSearchIndex(db: D1Database, entityType: string, entityId: string) {
  try {
    await db.prepare('DELETE FROM search_index WHERE entity_type = ? AND entity_id = ?').bind(entityType, entityId).run();
  } catch {
    // ignore
  }
}

async function loadSnapshot(db: D1Database): Promise<WorkspaceSnapshot> {
  await ensureDefaults(db);

  const [listsRes, colsRes, itemsRes, checklistsRes, clItemsRes, commentsRes, eventsRes] = await Promise.all([
    db.prepare('SELECT id, name, color, position FROM task_lists ORDER BY position ASC, created_at ASC').all<TaskList>(),
    db.prepare('SELECT id, name, color, bg_color, position, show_in_tracking, show_in_agenda FROM kanban_columns ORDER BY position ASC, created_at ASC').all<Record<string, unknown>>(),
    db.prepare('SELECT * FROM items ORDER BY created_at DESC').all<Record<string, unknown>>(),
    db.prepare('SELECT * FROM checklists ORDER BY position ASC').all<Record<string, unknown>>(),
    db.prepare('SELECT * FROM checklist_items ORDER BY position ASC').all<Record<string, unknown>>(),
    db.prepare('SELECT * FROM comments ORDER BY created_at ASC').all<Record<string, unknown>>(),
    db.prepare('SELECT * FROM calendar_events ORDER BY date ASC, start_time ASC').all<Record<string, unknown>>()
  ]);

  const clItemsByChecklist = new Map<string, ChecklistItem[]>();
  for (const row of clItemsRes.results || []) {
    const cid = String(row.checklist_id);
    const arr = clItemsByChecklist.get(cid) || [];
    const reminderEnabled = Boolean(row.reminder_enabled);
    const reminderAt = row.reminder_at ? String(row.reminder_at) : '';
    arr.push({
      id: String(row.id),
      text: String(row.text),
      done: Boolean(row.done),
      ...(reminderEnabled && reminderAt
        ? {
            reminderEnabled: true,
            reminderAt,
            reminderAllDay: Boolean(row.reminder_all_day)
          }
        : {})
    });
    clItemsByChecklist.set(cid, arr);
  }

  const checklistsByItem = new Map<string, Checklist[]>();
  for (const row of checklistsRes.results || []) {
    const iid = String(row.item_id);
    const arr = checklistsByItem.get(iid) || [];
    arr.push({
      id: String(row.id),
      title: String(row.title),
      items: clItemsByChecklist.get(String(row.id)) || []
    });
    checklistsByItem.set(iid, arr);
  }

  const commentsByItem = new Map<string, ItemComment[]>();
  for (const row of commentsRes.results || []) {
    const iid = String(row.item_id);
    const arr = commentsByItem.get(iid) || [];
    arr.push({
      id: String(row.id),
      author: String(row.author || 'Você'),
      text: String(row.body_md || ''),
      createdAt: String(row.created_at || new Date().toISOString())
    });
    commentsByItem.set(iid, arr);
  }

  const items: TaskItem[] = (itemsRes.results || []).map((row) => {
    const id = String(row.id);
    const isProject = Boolean(row.is_project);
    const rawRec = (row.recurrence ? String(row.recurrence) : 'none') as RecurrenceFreq;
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
      color: row.color ? String(row.color) : '',
      checklists: checklistsByItem.get(id) || [],
      comments: commentsByItem.get(id) || [],
      createdAt: String(row.created_at || new Date().toISOString())
    };
  });

  const events: CalendarEvent[] = (eventsRes.results || []).map((row) => {
    let exceptions: string[] = [];
    if (typeof row.recurrence_exceptions_json === 'string' && row.recurrence_exceptions_json) {
      try {
        const parsed = JSON.parse(row.recurrence_exceptions_json);
        if (Array.isArray(parsed)) exceptions = parsed.map(String);
      } catch {
        // ignore
      }
    }
    const rec = String(row.recurrence || 'none') as CalendarEvent['recurrence'];
    return {
      id: String(row.id),
      title: String(row.title),
      description: String(row.description_md || ''),
      date: String(row.date),
      endDate: row.end_date ? String(row.end_date) : '',
      startTime: String(row.start_time || '09:00'),
      endTime: String(row.end_time || '10:00'),
      allDay: Boolean(row.all_day),
      color: row.color ? String(row.color) : '',
      starred: Boolean(row.starred),
      recurrence: rec || 'none',
      recurrenceEnd: row.recurrence_end ? String(row.recurrence_end) : '',
      recurrenceExceptions: exceptions,
      recurrenceParentId: row.recurrence_parent_id ? String(row.recurrence_parent_id) : ''
    };
  });

  const kanbanColumns: KanbanColumn[] = (colsRes.results || []).map((row) => ({
    id: String(row.id),
    name: String(row.name),
    color: String(row.color || '#475569'),
    bgColor: row.bg_color ? String(row.bg_color) : '',
    position: Number(row.position || 0),
    showInTracking: Boolean(row.show_in_tracking),
    showInAgenda: Boolean(row.show_in_agenda)
  }));

  return {
    lists: listsRes.results || [],
    kanbanColumns,
    items,
    events
  };
}

// ============================================================================
// ROUTES
// ============================================================================
app.get('/api/health', (c) => c.json({ ok: true, service: 'lp-agenda', demoMode: isDemoEnv(c.env) }));

// Top-level navigation target to trigger/refresh Cloudflare Access login bypassing SW cache
app.get('/api/login', (c) => c.redirect('/'));

app.get('/api/bootstrap', async (c) => {
  if (isDemoEnv(c.env)) {
    return c.json({ ...createDemoSnapshot(), demoMode: true });
  }
  const snapshot = await loadSnapshot(c.env.DB);
  return c.json(snapshot);
});

// --- ITEMS (Tasks + Projects) ---
app.post('/api/items', async (c) => {
  const item = await c.req.json<TaskItem>();
  const db = c.env.DB;
  const recurrence: RecurrenceFreq = item.isProject ? 'none' : item.recurrence || 'none';
  const recurrenceEnd = item.isProject || recurrence === 'none' ? '' : item.recurrenceEnd || '';

  try {
    await db
      .prepare(
        `INSERT INTO items (id, title, description_md, is_project, completed, priority, reminder_enabled, reminder_at, reminder_all_day, recurrence, recurrence_end, list_id, kanban_column_id, kanban_position, color, tags_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      )
      .bind(
        item.id,
        item.title,
        item.description || '',
        item.isProject ? 1 : 0,
        item.completed ? 1 : 0,
        item.starred ? 'high' : 'medium',
        item.reminderEnabled ? 1 : 0,
        item.reminderEnabled && item.reminderAt ? item.reminderAt : null,
        item.reminderAllDay ? 1 : 0,
        recurrence,
        recurrenceEnd,
        item.listId || null,
        item.kanbanColumnId || null,
        item.kanbanPosition || 0,
        item.color || '',
        '[]',
        item.createdAt || new Date().toISOString()
      )
      .run();
  } catch {
    try {
      // Fallback if migration 0009 hasn't been applied yet
      await db
        .prepare(
          `INSERT INTO items (id, title, description_md, is_project, completed, priority, reminder_enabled, reminder_at, reminder_all_day, recurrence, recurrence_end, list_id, kanban_column_id, kanban_position, tags_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
        )
        .bind(
          item.id,
          item.title,
          item.description || '',
          item.isProject ? 1 : 0,
          item.completed ? 1 : 0,
          item.starred ? 'high' : 'medium',
          item.reminderEnabled ? 1 : 0,
          item.reminderEnabled && item.reminderAt ? item.reminderAt : null,
          item.reminderAllDay ? 1 : 0,
          recurrence,
          recurrenceEnd,
          item.listId || null,
          item.kanbanColumnId || null,
          item.kanbanPosition || 0,
          '[]',
          item.createdAt || new Date().toISOString()
        )
        .run();
    } catch {
      // Fallback if migration 0007 hasn't been applied yet
      await db
        .prepare(
          `INSERT INTO items (id, title, description_md, is_project, completed, priority, reminder_enabled, reminder_at, list_id, kanban_column_id, kanban_position, tags_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
        )
        .bind(
          item.id,
          item.title,
          item.description || '',
          item.isProject ? 1 : 0,
          item.completed ? 1 : 0,
          item.starred ? 'high' : 'medium',
          item.reminderEnabled ? 1 : 0,
          item.reminderEnabled && item.reminderAt ? item.reminderAt : null,
          item.listId || null,
          item.kanbanColumnId || null,
          item.kanbanPosition || 0,
          '[]',
          item.createdAt || new Date().toISOString()
        )
        .run();
    }
  }

  const savedItem: TaskItem = { ...item, recurrence, recurrenceEnd };
  await replaceItemChildren(db, savedItem);
  await indexItem(db, savedItem);
  return c.json(savedItem, 201);
});

app.put('/api/items/:id', async (c) => {
  const id = c.req.param('id');
  const item = await c.req.json<TaskItem>();
  const db = c.env.DB;
  const recurrence: RecurrenceFreq = item.isProject ? 'none' : item.recurrence || 'none';
  const recurrenceEnd = item.isProject || recurrence === 'none' ? '' : item.recurrenceEnd || '';

  try {
    await db
      .prepare(
        `UPDATE items SET
          title = ?, description_md = ?, is_project = ?, completed = ?, priority = ?,
          reminder_enabled = ?, reminder_at = ?, reminder_all_day = ?, reminder_sent = 0,
          recurrence = ?, recurrence_end = ?,
          list_id = ?, kanban_column_id = ?, kanban_position = ?, color = ?, tags_json = ?,
          updated_at = datetime('now')
         WHERE id = ?`
      )
      .bind(
        item.title,
        item.description || '',
        item.isProject ? 1 : 0,
        item.completed ? 1 : 0,
        item.starred ? 'high' : 'medium',
        item.reminderEnabled ? 1 : 0,
        item.reminderEnabled && item.reminderAt ? item.reminderAt : null,
        item.reminderAllDay ? 1 : 0,
        recurrence,
        recurrenceEnd,
        item.listId || null,
        item.kanbanColumnId || null,
        item.kanbanPosition || 0,
        item.color || '',
        '[]',
        id
      )
      .run();
  } catch {
    try {
      // Fallback if migration 0009 hasn't been applied yet
      await db
        .prepare(
          `UPDATE items SET
            title = ?, description_md = ?, is_project = ?, completed = ?, priority = ?,
            reminder_enabled = ?, reminder_at = ?, reminder_all_day = ?, reminder_sent = 0,
            recurrence = ?, recurrence_end = ?,
            list_id = ?, kanban_column_id = ?, kanban_position = ?, tags_json = ?,
            updated_at = datetime('now')
           WHERE id = ?`
        )
        .bind(
          item.title,
          item.description || '',
          item.isProject ? 1 : 0,
          item.completed ? 1 : 0,
          item.starred ? 'high' : 'medium',
          item.reminderEnabled ? 1 : 0,
          item.reminderEnabled && item.reminderAt ? item.reminderAt : null,
          item.reminderAllDay ? 1 : 0,
          recurrence,
          recurrenceEnd,
          item.listId || null,
          item.kanbanColumnId || null,
          item.kanbanPosition || 0,
          '[]',
          id
        )
        .run();
    } catch {
      // Fallback if migration 0007 hasn't been applied yet
      await db
        .prepare(
          `UPDATE items SET
            title = ?, description_md = ?, is_project = ?, completed = ?, priority = ?,
            reminder_enabled = ?, reminder_at = ?, reminder_sent = 0,
            list_id = ?, kanban_column_id = ?, kanban_position = ?, tags_json = ?,
            updated_at = datetime('now')
           WHERE id = ?`
        )
        .bind(
          item.title,
          item.description || '',
          item.isProject ? 1 : 0,
          item.completed ? 1 : 0,
          item.starred ? 'high' : 'medium',
          item.reminderEnabled ? 1 : 0,
          item.reminderEnabled && item.reminderAt ? item.reminderAt : null,
          item.listId || null,
          item.kanbanColumnId || null,
          item.kanbanPosition || 0,
          '[]',
          id
        )
        .run();
    }
  }

  const savedItem: TaskItem = { ...item, id, recurrence, recurrenceEnd };
  await replaceItemChildren(db, savedItem);
  await indexItem(db, savedItem);
  return c.json(savedItem);
});

app.delete('/api/items/:id', async (c) => {
  const id = c.req.param('id');
  await c.env.DB.prepare('DELETE FROM items WHERE id = ?').bind(id).run();
  await deleteSearchIndex(c.env.DB, 'item', id);
  return c.json({ deleted: true });
});

async function replaceItemChildren(db: D1Database, item: TaskItem) {
  const existingSentMap = new Map<string, { reminderAt: string; reminderAllDay: boolean; reminderSent: number }>();
  try {
    const existingRows = await db
      .prepare(
        `SELECT ci.id, ci.reminder_at, ci.reminder_all_day, ci.reminder_sent
         FROM checklist_items ci
         JOIN checklists c ON c.id = ci.checklist_id
         WHERE c.item_id = ?`
      )
      .bind(item.id)
      .all<{ id: string; reminder_at: string | null; reminder_all_day: number; reminder_sent: number }>();
    for (const r of existingRows.results || []) {
      existingSentMap.set(String(r.id), {
        reminderAt: r.reminder_at ? String(r.reminder_at) : '',
        reminderAllDay: Boolean(r.reminder_all_day),
        reminderSent: Number(r.reminder_sent || 0)
      });
    }
  } catch {
    // Migration 0010 may not be applied yet
  }

  await db.prepare('DELETE FROM checklists WHERE item_id = ?').bind(item.id).run();
  await db.prepare('DELETE FROM comments WHERE item_id = ?').bind(item.id).run();

  const buildStmts = (withReminders: boolean): D1PreparedStatement[] => {
    const stmts: D1PreparedStatement[] = [];
    (item.checklists || []).forEach((cl, clIdx) => {
      stmts.push(
        db.prepare('INSERT INTO checklists (id, item_id, title, position) VALUES (?, ?, ?, ?)').bind(cl.id, item.id, cl.title, clIdx)
      );
      (cl.items || []).forEach((ci, ciIdx) => {
        if (withReminders) {
          const remEnabled = Boolean(ci.reminderEnabled && ci.reminderAt);
          const remAt = remEnabled ? ci.reminderAt || null : null;
          const remAllDay = remEnabled && ci.reminderAllDay ? 1 : 0;
          const prev = existingSentMap.get(ci.id);
          const keepSent =
            remEnabled &&
            prev &&
            prev.reminderSent === 1 &&
            prev.reminderAt === (remAt || '') &&
            prev.reminderAllDay === Boolean(remAllDay)
              ? 1
              : 0;
          stmts.push(
            db
              .prepare(
                `INSERT INTO checklist_items
                  (id, checklist_id, text, done, position, reminder_enabled, reminder_at, reminder_all_day, reminder_sent, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
              )
              .bind(ci.id, cl.id, ci.text, ci.done ? 1 : 0, ciIdx, remEnabled ? 1 : 0, remAt, remAllDay, keepSent, ci.createdAt || new Date().toISOString())
          );
        } else {
          stmts.push(
            db
              .prepare('INSERT INTO checklist_items (id, checklist_id, text, done, position) VALUES (?, ?, ?, ?, ?)')
              .bind(ci.id, cl.id, ci.text, ci.done ? 1 : 0, ciIdx)
          );
        }
      });
    });

    (item.comments || []).forEach((cm) => {
      stmts.push(
        db
          .prepare('INSERT INTO comments (id, item_id, author, body_md, created_at) VALUES (?, ?, ?, ?, ?)')
          .bind(cm.id, item.id, cm.author || 'Você', cm.text, cm.createdAt || new Date().toISOString())
      );
    });
    return stmts;
  };

  const stmts = buildStmts(true);
  if (stmts.length > 0) {
    try {
      await db.batch(stmts);
    } catch {
      const fallbackStmts = buildStmts(false);
      if (fallbackStmts.length > 0) {
        await db.batch(fallbackStmts);
      }
    }
  }
}

async function indexItem(db: D1Database, item: TaskItem) {
  const checklistText = (item.checklists || []).map((cl) => `${cl.title} ${cl.items.map((x) => x.text).join(' ')}`).join(' ');
  const commentText = (item.comments || []).map((cm) => cm.text).join(' ');
  const body = `${item.description || ''} ${checklistText} ${commentText}`;
  await upsertSearchIndex(db, 'item', item.id, item.title, body);
}

// --- CALENDAR EVENTS ---
app.post('/api/events', async (c) => {
  const ev = await c.req.json<CalendarEvent>();
  const exceptionsJson = JSON.stringify(ev.recurrenceExceptions || []);
  const endDate = ev.endDate && ev.endDate > ev.date ? ev.endDate : '';
  try {
    await c.env.DB.prepare(
      `INSERT INTO calendar_events (id, title, description_md, date, end_date, start_time, end_time, all_day, color, starred, recurrence, recurrence_end, recurrence_exceptions_json, recurrence_parent_id, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    )
      .bind(
        ev.id,
        ev.title,
        ev.description || '',
        ev.date,
        endDate,
        ev.startTime || '09:00',
        ev.endTime || '10:00',
        ev.allDay ? 1 : 0,
        ev.color ?? '',
        ev.starred ? 1 : 0,
        ev.recurrence || 'none',
        ev.recurrenceEnd || '',
        exceptionsJson,
        ev.recurrenceParentId || ''
      )
      .run();
  } catch {
    try {
      await c.env.DB.prepare(
        `INSERT INTO calendar_events (id, title, description_md, date, start_time, end_time, all_day, color, recurrence, recurrence_end, recurrence_exceptions_json, recurrence_parent_id, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      )
        .bind(
          ev.id,
          ev.title,
          ev.description || '',
          ev.date,
          ev.startTime || '09:00',
          ev.endTime || '10:00',
          ev.allDay ? 1 : 0,
          ev.color ?? '',
          ev.recurrence || 'none',
          ev.recurrenceEnd || '',
          exceptionsJson,
          ev.recurrenceParentId || ''
        )
        .run();
    } catch {
      // Fallback if migrations 0004/0005 haven't been applied yet
      await c.env.DB.prepare(
        `INSERT INTO calendar_events (id, title, description_md, date, start_time, end_time, all_day, color, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      )
        .bind(ev.id, ev.title, ev.description || '', ev.date, ev.startTime || '09:00', ev.endTime || '10:00', ev.allDay ? 1 : 0, ev.color || '#2563eb')
        .run();
    }
  }
  await upsertSearchIndex(c.env.DB, 'event', ev.id, ev.title, `${ev.description || ''} ${ev.date}`);
  return c.json(ev, 201);
});

app.post('/api/events/import', async (c) => {
  const body = await c.req.json<{ events?: CalendarEvent[] }>();
  const list = Array.isArray(body.events) ? body.events : [];
  if (list.length === 0) return c.json({ imported: 0 });

  const db = c.env.DB;
  const CHUNK_SIZE = 50;

  for (let i = 0; i < list.length; i += CHUNK_SIZE) {
    const chunk = list.slice(i, i + CHUNK_SIZE);
    const insertStmts = chunk.map((ev) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO calendar_events (id, title, description_md, date, start_time, end_time, all_day, color, starred, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
        )
        .bind(
          ev.id,
          ev.title,
          ev.description || '',
          ev.date,
          ev.startTime || '09:00',
          ev.endTime || '10:00',
          ev.allDay ? 1 : 0,
          ev.color || '#2563eb',
          ev.starred ? 1 : 0
        )
    );
    await db.batch(insertStmts);

    try {
      const ftsStmts = chunk.map((ev) =>
        db
          .prepare('INSERT INTO search_index (entity_type, entity_id, title, body) VALUES (?, ?, ?, ?)')
          .bind('event', ev.id, ev.title, `${ev.description || ''} ${ev.date}`)
      );
      await db.batch(ftsStmts);
    } catch {
      // FTS5 table might not exist yet if migration 0002 hasn't been applied
    }
  }

  return c.json({ imported: list.length }, 201);
});

app.put('/api/events/:id', async (c) => {
  const id = c.req.param('id');
  const ev = await c.req.json<CalendarEvent>();
  const exceptionsJson = JSON.stringify(ev.recurrenceExceptions || []);
  const endDate = ev.endDate && ev.endDate > ev.date ? ev.endDate : '';
  try {
    await c.env.DB.prepare(
      `UPDATE calendar_events SET title = ?, description_md = ?, date = ?, end_date = ?, start_time = ?, end_time = ?, all_day = ?, color = ?, starred = ?, recurrence = ?, recurrence_end = ?, recurrence_exceptions_json = ?, recurrence_parent_id = ?, updated_at = datetime('now')
       WHERE id = ?`
    )
      .bind(
        ev.title,
        ev.description || '',
        ev.date,
        endDate,
        ev.startTime || '09:00',
        ev.endTime || '10:00',
        ev.allDay ? 1 : 0,
        ev.color ?? '',
        ev.starred ? 1 : 0,
        ev.recurrence || 'none',
        ev.recurrenceEnd || '',
        exceptionsJson,
        ev.recurrenceParentId || '',
        id
      )
      .run();
  } catch {
    try {
      await c.env.DB.prepare(
        `UPDATE calendar_events SET title = ?, description_md = ?, date = ?, start_time = ?, end_time = ?, all_day = ?, color = ?, recurrence = ?, recurrence_end = ?, recurrence_exceptions_json = ?, recurrence_parent_id = ?, updated_at = datetime('now')
         WHERE id = ?`
      )
        .bind(
          ev.title,
          ev.description || '',
          ev.date,
          ev.startTime || '09:00',
          ev.endTime || '10:00',
          ev.allDay ? 1 : 0,
          ev.color ?? '',
          ev.recurrence || 'none',
          ev.recurrenceEnd || '',
          exceptionsJson,
          ev.recurrenceParentId || '',
          id
        )
        .run();
    } catch {
      // Fallback if migrations 0004/0005 haven't been applied yet
      await c.env.DB.prepare(
        `UPDATE calendar_events SET title = ?, description_md = ?, date = ?, start_time = ?, end_time = ?, all_day = ?, color = ?, updated_at = datetime('now')
         WHERE id = ?`
      )
        .bind(ev.title, ev.description || '', ev.date, ev.startTime || '09:00', ev.endTime || '10:00', ev.allDay ? 1 : 0, ev.color ?? '', id)
        .run();
    }
  }
  await upsertSearchIndex(c.env.DB, 'event', id, ev.title, `${ev.description || ''} ${ev.date}`);
  return c.json({ ...ev, id });
});

app.delete('/api/events/:id', async (c) => {
  const id = c.req.param('id');
  await c.env.DB.prepare('DELETE FROM calendar_events WHERE id = ?').bind(id).run();
  await deleteSearchIndex(c.env.DB, 'event', id);
  return c.json({ deleted: true });
});

// --- CLEAR ALL ITEMS & EVENTS ---
app.delete('/api/clear', async (c) => {
  const db = c.env.DB;
  await db.batch([
    db.prepare('DELETE FROM checklist_items'),
    db.prepare('DELETE FROM checklists'),
    db.prepare('DELETE FROM comments'),
    db.prepare('DELETE FROM items'),
    db.prepare('DELETE FROM calendar_events')
  ]);
  try {
    await db.prepare("DELETE FROM search_index WHERE entity_type IN ('item', 'event')").run();
  } catch {
    // FTS5 table might not exist yet if migration 0002 hasn't been applied
  }
  return c.json({ deleted: true });
});

// --- CUSTOM TASK LISTS ---
app.post('/api/lists', async (c) => {
  const list = await c.req.json<TaskList>();
  await c.env.DB.prepare('INSERT INTO task_lists (id, name, color, position) VALUES (?, ?, ?, ?)')
    .bind(list.id, list.name, list.color || '#2563eb', list.position || 0)
    .run();
  await upsertSearchIndex(c.env.DB, 'list', list.id, list.name, 'lista personalizada');
  return c.json(list, 201);
});

app.put('/api/lists/reorder', async (c) => {
  const body = await c.req.json<{ ids?: string[] }>();
  const ids = Array.isArray(body.ids) ? body.ids : [];
  if (ids.length > 0) {
    const stmts = ids.map((id, idx) =>
      c.env.DB.prepare('UPDATE task_lists SET position = ? WHERE id = ?').bind(idx, id)
    );
    await c.env.DB.batch(stmts);
  }
  return c.json({ ok: true });
});

app.put('/api/lists/:id', async (c) => {
  const id = c.req.param('id');
  const list = await c.req.json<Partial<TaskList>>();
  await c.env.DB.prepare('UPDATE task_lists SET name = ?, color = ? WHERE id = ?')
    .bind(list.name || 'Sem nome', list.color || '#2563eb', id)
    .run();
  await upsertSearchIndex(c.env.DB, 'list', id, list.name || '', 'lista personalizada');
  return c.json({ id, ...list });
});

app.delete('/api/lists/:id', async (c) => {
  const id = c.req.param('id');
  await c.env.DB.prepare('DELETE FROM task_lists WHERE id = ?').bind(id).run();
  await deleteSearchIndex(c.env.DB, 'list', id);
  return c.json({ deleted: true });
});

// --- KANBAN COLUMNS ---
app.post('/api/columns', async (c) => {
  const col = await c.req.json<KanbanColumn>();
  const showInTracking = Boolean(col.showInTracking);
  const showInAgenda = Boolean(col.showInAgenda);
  const bgColor = col.bgColor || '';
  await c.env.DB.prepare('INSERT INTO kanban_columns (id, name, color, bg_color, position, show_in_tracking, show_in_agenda) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(col.id, col.name, col.color || '#475569', bgColor, col.position || 0, showInTracking ? 1 : 0, showInAgenda ? 1 : 0)
    .run();
  await upsertSearchIndex(c.env.DB, 'column', col.id, col.name, 'coluna kanban');
  return c.json({ ...col, bgColor, showInTracking, showInAgenda }, 201);
});

app.put('/api/columns/:id', async (c) => {
  const id = c.req.param('id');
  const col = await c.req.json<Partial<KanbanColumn>>();
  const showInTrackingParam = col.showInTracking === undefined ? null : col.showInTracking ? 1 : 0;
  const showInAgendaParam = col.showInAgenda === undefined ? null : col.showInAgenda ? 1 : 0;
  const bgColorParam = col.bgColor === undefined ? null : col.bgColor;
  await c.env.DB.prepare(
    'UPDATE kanban_columns SET name = ?, color = ?, bg_color = COALESCE(?, bg_color), show_in_tracking = COALESCE(?, show_in_tracking), show_in_agenda = COALESCE(?, show_in_agenda) WHERE id = ?'
  )
    .bind(col.name || 'Sem nome', col.color || '#475569', bgColorParam, showInTrackingParam, showInAgendaParam, id)
    .run();
  await upsertSearchIndex(c.env.DB, 'column', id, col.name || '', 'coluna kanban');
  return c.json({ id, ...col });
});

app.delete('/api/columns/:id', async (c) => {
  const id = c.req.param('id');
  await c.env.DB.prepare('DELETE FROM kanban_columns WHERE id = ?').bind(id).run();
  await deleteSearchIndex(c.env.DB, 'column', id);
  return c.json({ deleted: true });
});

const GOOGLE_BR_HOLIDAYS_ICS_URL =
  'https://calendar.google.com/calendar/ical/pt.brazilian%23holiday%40group.v.calendar.google.com/public/basic.ics';

function unescapeIcsValue(val: string): string {
  return val
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseGoogleHolidaysIcs(icsText: string) {
  const unfolded = icsText.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const holidays: Array<{
    id: string;
    date: string;
    name: string;
    kind: 'national' | 'optional';
    description: string;
  }> = [];
  const seen = new Set<string>();

  let inEvent = false;
  let uid = '';
  let summary = '';
  let dtstart = '';
  let description = '';

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      uid = '';
      summary = '';
      dtstart = '';
      description = '';
      continue;
    }
    if (line === 'END:VEVENT') {
      inEvent = false;
      const dateMatch = /^(\d{4})(\d{2})(\d{2})/.exec(dtstart);
      if (dateMatch && summary) {
        const date = `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}`;
        const name = unescapeIcsValue(summary);
        const desc = unescapeIcsValue(description);
        const dedupKey = `${date}::${name.toLowerCase()}`;
        if (!seen.has(dedupKey)) {
          seen.add(dedupKey);
          const isNational = /feriado nacional|public holiday/i.test(desc);
          holidays.push({
            id: uid ? `gcal_${uid}` : `gcal_${date}_${holidays.length}`,
            date,
            name,
            kind: isNational ? 'national' : 'optional',
            description: desc || (isNational ? 'Feriado nacional · Brasil' : 'Data comemorativa · Brasil')
          });
        }
      }
      continue;
    }
    if (!inEvent) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const rawKey = line.slice(0, colonIdx).toUpperCase();
    const val = line.slice(colonIdx + 1);
    const keyName = rawKey.split(';')[0];

    if (keyName === 'UID') uid = val.trim();
    else if (keyName === 'SUMMARY') summary = val;
    else if (keyName === 'DTSTART') dtstart = val.trim();
    else if (keyName === 'DESCRIPTION') description = val;
  }

  holidays.sort((a, b) => a.date.localeCompare(b.date));
  return holidays;
}

// --- PUBLIC BRAZIL HOLIDAYS (GOOGLE CALENDAR ICS) ---
app.get('/api/holidays/br', async (c) => {
  try {
    const res = await fetch(GOOGLE_BR_HOLIDAYS_ICS_URL, {
      headers: {
        'User-Agent': 'lp-agenda/1.0'
      },
      cf: {
        cacheTtl: 86400,
        cacheEverything: true
      }
    } as RequestInit);

    if (!res.ok) {
      return c.json({ error: `Upstream HTTP ${res.status}`, holidays: [] }, 502);
    }

    const icsText = await res.text();
    const holidays = parseGoogleHolidaysIcs(icsText);
    c.header('Cache-Control', 'public, max-age=43200');
    return c.json({ source: 'google-ics', holidays });
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : 'Failed to fetch Google Calendar ICS', holidays: [] },
      502
    );
  }
});

// --- GLOBAL SEARCH (FTS5) ---
app.get('/api/search', async (c) => {
  if (isDemoEnv(c.env)) return c.json({ results: [] });
  const q = (c.req.query('q') || '').trim();
  if (!q) return c.json({ results: [] });

  const safeQuery = q
    .split(/\s+/)
    .map((term) => `"${term.replace(/"/g, '""')}"*`)
    .join(' ');

  try {
    const res = await c.env.DB.prepare(
      'SELECT entity_type, entity_id, title FROM search_index WHERE search_index MATCH ? LIMIT 25'
    )
      .bind(safeQuery)
      .all<{ entity_type: string; entity_id: string; title: string }>();
    return c.json({ results: res.results || [] });
  } catch {
    return c.json({ results: [] });
  }
});

async function recordNotificationHistory(
  db: D1Database,
  entry: {
    id?: string;
    title: string;
    body?: string;
    source?: NotificationSource;
    itemId?: string | null;
    url?: string;
    read?: boolean;
    createdAt?: string;
  }
): Promise<NotificationHistoryEntry | null> {
  const title = (entry.title || '').trim();
  if (!title) return null;
  const source: NotificationSource = entry.source === 'push_test' ? 'push_test' : 'reminder';
  const body = (entry.body || '').trim();
  const itemId = entry.itemId ?? null;
  const url = entry.url || (itemId ? `/?item=${encodeURIComponent(itemId)}` : '/');
  const nowIso = entry.createdAt || new Date().toISOString();
  const read = Boolean(entry.read);
  const id = entry.id || `notif_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  try {
    if (itemId && source === 'reminder' && !entry.createdAt) {
      const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      const existing = await db
        .prepare(
          `SELECT id, title, body, source, item_id, url, read, created_at
           FROM notification_history
           WHERE source = 'reminder' AND item_id = ? AND created_at >= ?
           ORDER BY created_at DESC LIMIT 1`
        )
        .bind(itemId, tenMinutesAgo)
        .first<{
          id: string;
          title: string;
          body: string;
          source: NotificationSource;
          item_id: string | null;
          url: string;
          read: number;
          created_at: string;
        }>();
      if (existing) {
        return {
          id: existing.id,
          title: existing.title,
          body: existing.body,
          source: existing.source,
          itemId: existing.item_id,
          url: existing.url,
          read: Boolean(existing.read),
          createdAt: existing.created_at
        };
      }
    }

    await db
      .prepare(
        `INSERT INTO notification_history (id, title, body, source, item_id, url, read, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(id, title, body, source, itemId, url, read ? 1 : 0, nowIso)
      .run();

    return {
      id,
      title,
      body,
      source,
      itemId,
      url,
      read,
      createdAt: nowIso
    };
  } catch {
    // Migration 0008 might not have been applied yet
    return null;
  }
}

// --- NOTIFICATION HISTORY ---
app.get('/api/notifications', async (c) => {
  if (isDemoEnv(c.env)) {
    return c.json({ notifications: [] });
  }
  try {
    const res = await c.env.DB.prepare(
      `SELECT id, title, body, source, item_id, url, read, created_at
       FROM notification_history
       ORDER BY created_at DESC
       LIMIT 60`
    ).all<{
      id: string;
      title: string;
      body: string;
      source: NotificationSource;
      item_id: string | null;
      url: string;
      read: number;
      created_at: string;
    }>();

    const notifications: NotificationHistoryEntry[] = (res.results || []).map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body || '',
      source: r.source === 'push_test' ? 'push_test' : 'reminder',
      itemId: r.item_id,
      url: r.url || '/',
      read: Boolean(r.read),
      createdAt: r.created_at
    }));
    return c.json({ notifications });
  } catch {
    return c.json({ notifications: [] });
  }
});

app.post('/api/notifications', async (c) => {
  const body = await c.req.json<{
    id?: string;
    title?: string;
    body?: string;
    source?: NotificationSource;
    itemId?: string | null;
    url?: string;
    read?: boolean;
    createdAt?: string;
  }>();
  if (!body.title?.trim()) {
    return c.json({ error: 'Título da notificação é obrigatório' }, 400);
  }
  const created = await recordNotificationHistory(c.env.DB, {
    id: body.id,
    title: body.title,
    body: body.body,
    source: body.source,
    itemId: body.itemId,
    url: body.url,
    read: body.read,
    createdAt: body.createdAt
  });
  return c.json({ notification: created });
});

app.post('/api/notifications/read', async (c) => {
  const body = await c.req.json<{ id?: string; all?: boolean }>().catch(() => ({} as { id?: string; all?: boolean }));
  try {
    if (body.all) {
      await c.env.DB.prepare('UPDATE notification_history SET read = 1 WHERE read = 0').run();
    } else if (body.id) {
      await c.env.DB.prepare('UPDATE notification_history SET read = 1 WHERE id = ?').bind(body.id).run();
    }
  } catch {
    // Migration 0008 might not have been applied yet
  }
  return c.json({ ok: true });
});

app.delete('/api/notifications/:id', async (c) => {
  const id = c.req.param('id');
  try {
    await c.env.DB.prepare('DELETE FROM notification_history WHERE id = ?').bind(id).run();
  } catch {
    // ignore
  }
  return c.json({ ok: true });
});

app.delete('/api/notifications', async (c) => {
  try {
    await c.env.DB.prepare('DELETE FROM notification_history').run();
  } catch {
    // ignore
  }
  return c.json({ ok: true });
});

// --- WEB PUSH SUBSCRIPTION ---
app.get('/api/push/public-key', async (c) => {
  if (isDemoEnv(c.env)) {
    return c.json({ configured: false, publicKey: '', subscriptionCount: 0, demoMode: true });
  }
  const vapid = getVapidKeys(c.env);
  const countRow = await c.env.DB.prepare('SELECT COUNT(*) as cnt FROM push_subscriptions').first<{ cnt: number }>();
  return c.json({
    configured: Boolean(vapid),
    publicKey: vapid?.publicKey || '',
    subscriptionCount: Number(countRow?.cnt || 0)
  });
});

app.post('/api/push/subscribe', async (c) => {
  const body = await c.req.json<{
    endpoint?: string;
    keys?: { p256dh?: string; auth?: string };
    platform?: string;
    userAgent?: string;
    tzOffsetMinutes?: number;
  }>();

  if (!body.endpoint || !body.keys?.p256dh || !body.keys?.auth) {
    return c.json({ error: 'Inscrição push inválida (endpoint/keys ausentes)' }, 400);
  }

  const id = `sub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const tzOffset =
    typeof body.tzOffsetMinutes === 'number' && Number.isFinite(body.tzOffsetMinutes)
      ? Math.round(body.tzOffsetMinutes)
      : -180;
  const platform = (body.platform || '').slice(0, 64);
  const userAgent = (body.userAgent || c.req.header('user-agent') || '').slice(0, 255);
  const nowIso = new Date().toISOString();

  try {
    await c.env.DB.prepare(
      `INSERT INTO push_subscriptions (id, endpoint, p256dh, auth, platform, user_agent, tz_offset_minutes, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET
         p256dh = excluded.p256dh,
         auth = excluded.auth,
         platform = excluded.platform,
         user_agent = excluded.user_agent,
         tz_offset_minutes = excluded.tz_offset_minutes,
         updated_at = excluded.updated_at`
    )
      .bind(id, body.endpoint, body.keys.p256dh, body.keys.auth, platform, userAgent, tzOffset, nowIso)
      .run();
  } catch {
    // Fallback if migration 0003 hasn't been applied yet
    await c.env.DB.prepare(
      `INSERT INTO push_subscriptions (id, endpoint, p256dh, auth)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth`
    )
      .bind(id, body.endpoint, body.keys.p256dh, body.keys.auth)
      .run();
  }

  return c.json({ ok: true });
});

app.post('/api/push/unsubscribe', async (c) => {
  const body = await c.req.json<{ endpoint?: string }>();
  if (!body.endpoint) return c.json({ error: 'Missing endpoint' }, 400);
  await c.env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').bind(body.endpoint).run();
  return c.json({ ok: true });
});

app.post('/api/push/test', async (c) => {
  let targetEndpoint: string | undefined;
  try {
    const body = await c.req.json<{ endpoint?: string }>();
    if (body?.endpoint) targetEndpoint = body.endpoint;
  } catch {
    // empty body is fine — broadcast to all subscribed devices
  }

  const summary = await broadcastPush(
    c.env.DB,
    c.env,
    {
      title: 'Teste de notificação',
      body: 'Notificações push ativas!',
      url: '/',
      tag: 'lp-agenda-test',
      badgeCount: 1
    },
    targetEndpoint
  );

  if (!summary.configured) {
    return c.json({ ...summary, error: 'Chaves VAPID não configuradas no Worker.' }, 503);
  }

  await recordNotificationHistory(c.env.DB, {
    title: 'Teste de notificação',
    body: 'Notificações push ativas!',
    source: 'push_test',
    url: '/'
  });

  return c.json(summary);
});

// --- CALENDAR ICS SUBSCRIPTION FEED (iPhone / Google Calendar) ---
app.get('/api/calendar/feed-info', async (c) => {
  if (isDemoEnv(c.env)) {
    return c.json({ available: false, token: '' });
  }
  const token = await getIcsFeedToken(c.env);
  return c.json({ available: true, token });
});

app.get('/api/calendar.ics', async (c) => {
  if (isDemoEnv(c.env)) {
    return c.text('Feed indisponível no modo demonstração.', 403);
  }
  const expectedToken = await getIcsFeedToken(c.env);
  const providedToken = (c.req.query('token') || '').trim();
  if (!providedToken || providedToken !== expectedToken) {
    return c.text('Token inválido ou ausente.', 401);
  }

  const tzOffsetMinutes = await getEffectiveTzOffsetMinutes(c.env.DB, c.env);

  const [eventsRes, tasksRes] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM calendar_events ORDER BY date ASC, start_time ASC').all<IcsEventRow>(),
    c.env.DB.prepare(
      `SELECT * FROM items
       WHERE completed = 0 AND reminder_enabled = 1 AND reminder_at IS NOT NULL AND reminder_at != ''
       ORDER BY reminder_at ASC`
    ).all<IcsTaskRow>()
  ]);

  const ics = buildIcsFeed(eventsRes.results || [], tasksRes.results || [], tzOffsetMinutes);

  return new Response(ics, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="lp-agenda.ics"',
      'Cache-Control': 'no-store, no-cache, must-revalidate'
    }
  });
});

// Fallback to Cloudflare Static Assets (SPA)
app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledEvent, env: Env, _ctx: ExecutionContext) {
    if (isDemoEnv(env) || !env.DB) return;
    // Runs every minute via Cloudflare Cron Triggers to dispatch due reminders via Web Push
    const tzOffsetMinutes = await getEffectiveTzOffsetMinutes(env.DB, env);
    const nowLocalIso = formatLocalIsoForOffset(new Date(), tzOffsetMinutes);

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
      // Fallback if migration 0007 hasn't been applied yet
      due = await env.DB.prepare(
        `SELECT id, title, reminder_at FROM items
         WHERE completed = 0 AND reminder_enabled = 1 AND reminder_sent = 0
           AND reminder_at IS NOT NULL AND reminder_at != '' AND reminder_at <= ?`
      )
        .bind(nowLocalIso)
        .all<{ id: string; title: string; reminder_at: string }>();
    }

    if (due.results && due.results.length > 0) {
      let badgeCount = due.results.length;
      try {
        const overdueRow = await env.DB.prepare(
          `SELECT COUNT(*) as cnt FROM items
           WHERE completed = 0 AND reminder_enabled = 1
             AND reminder_at IS NOT NULL AND reminder_at != ''
             AND (
               (COALESCE(reminder_all_day, 0) = 0 AND reminder_at <= ?)
               OR (COALESCE(reminder_all_day, 0) = 1 AND (substr(reminder_at, 1, 10) || 'T09:00') <= ?)
             )`
        )
          .bind(nowLocalIso, nowLocalIso)
          .first<{ cnt: number }>();
        if (overdueRow && typeof overdueRow.cnt === 'number') {
          badgeCount = Math.max(due.results.length, overdueRow.cnt);
        }
      } catch {
        // ignore if migration 0007 not applied
      }

      for (const row of due.results) {
        await broadcastPush(env.DB, env, {
          title: row.title,
          body: '',
          url: `/?item=${encodeURIComponent(row.id)}`,
          tag: `reminder-${row.id}`,
          badgeCount
        });
        await recordNotificationHistory(env.DB, {
          title: row.title,
          body: 'Horário agendado atingido',
          source: 'reminder',
          itemId: row.id,
          url: `/?item=${encodeURIComponent(row.id)}`
        });
      }

      await env.DB.batch(
        due.results.map((row) => env.DB.prepare('UPDATE items SET reminder_sent = 1 WHERE id = ?').bind(row.id))
      );
    }

    // Also dispatch due standalone reminders on checklist items
    try {
      const dueChecklistItems = await env.DB.prepare(
        `SELECT ci.id, ci.text, ci.reminder_at, i.id as item_id, i.title as item_title
         FROM checklist_items ci
         JOIN checklists c ON c.id = ci.checklist_id
         JOIN items i ON i.id = c.item_id
         WHERE i.completed = 0 AND ci.done = 0 AND ci.reminder_enabled = 1 AND ci.reminder_sent = 0
           AND ci.reminder_at IS NOT NULL AND ci.reminder_at != ''
           AND (
             (COALESCE(ci.reminder_all_day, 0) = 0 AND ci.reminder_at <= ?)
             OR (COALESCE(ci.reminder_all_day, 0) = 1 AND (substr(ci.reminder_at, 1, 10) || 'T09:00') <= ?)
           )`
      )
        .bind(nowLocalIso, nowLocalIso)
        .all<{ id: string; text: string; reminder_at: string; item_id: string; item_title: string }>();

      if (dueChecklistItems.results && dueChecklistItems.results.length > 0) {
        for (const row of dueChecklistItems.results) {
          const url = `/?item=${encodeURIComponent(row.item_id)}`;
          await broadcastPush(env.DB, env, {
            title: row.text,
            body: row.item_title,
            url,
            tag: `reminder-ci-${row.id}`
          });
          await recordNotificationHistory(env.DB, {
            title: row.text,
            body: `Etapa de ${row.item_title}`,
            source: 'reminder',
            itemId: row.item_id,
            url
          });
        }

        await env.DB.batch(
          dueChecklistItems.results.map((row) =>
            env.DB.prepare('UPDATE checklist_items SET reminder_sent = 1 WHERE id = ?').bind(row.id)
          )
        );
      }
    } catch {
      // ignore if migration 0010 not applied yet
    }
  }
};
