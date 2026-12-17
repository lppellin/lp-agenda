import type {
  CalendarEvent,
  KanbanColumn,
  NotificationHistoryEntry,
  NotificationSource,
  TaskItem,
  TaskList,
  WorkspaceSnapshot
} from '../../shared/types';
import { createDemoSnapshot } from '../../shared/demoData.ts';
import { offsetDateStr, offsetDateTimeISO } from '../utils/dates.ts';
import { normalizeKanbanColumnTracking } from '../utils/tracking.ts';

const LOCAL_STORAGE_KEY = 'lp_agenda_local_v1';
const DEMO_LOCAL_STORAGE_KEY = 'lp_agenda_demo_v1';
const NOTIF_LOCAL_STORAGE_KEY = 'lp_agenda_notifications_local_v1';
const NOTIF_DEMO_STORAGE_KEY = 'lp_agenda_notifications_demo_v1';
const MAX_LOCAL_NOTIFICATIONS = 60;

let backendMode: 'd1' | 'local' | 'demo' = 'd1';
let runtimeDemoMode = false;
let lastBootstrapError: string | null = null;
let bootstrapAuthRequired = false;

class AccessAuthError extends Error {
  constructor(message = 'Sessão do Cloudflare Access expirada ou não autenticada.') {
    super(message);
    this.name = 'AccessAuthError';
  }
}

const BOOTSTRAP_MAX_ATTEMPTS = 3;
const BOOTSTRAP_RETRY_DELAY_MS = 150;

export function isDemoModeClient(): boolean {
  if (runtimeDemoMode) return true;
  if (import.meta.env?.VITE_DEMO_MODE === 'true') return true;
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('demo');
    if (param === '1' || param === 'true') return true;
  }
  return false;
}

export function getBackendMode(): 'd1' | 'local' | 'demo' {
  return backendMode;
}

export function getLastBootstrapError(): string | null {
  return lastBootstrapError;
}

export function isBootstrapAuthRequired(): boolean {
  return bootstrapAuthRequired;
}

export function createSeedSnapshot(): WorkspaceSnapshot {
  const nowHour = Math.max(8, Math.min(20, new Date().getHours()));
  return {
    lists: [
      { id: 'list_trabalho', name: 'Trabalho', color: '#2563eb', position: 0 },
      { id: 'list_pessoal', name: 'Pessoal', color: '#059669', position: 1 },
      { id: 'list_estudos', name: 'Estudos', color: '#d97706', position: 2 }
    ],
    kanbanColumns: [
      { id: 'col_todo', name: 'A Fazer', color: '#475569', position: 0, showInTracking: true, showInAgenda: false },
      { id: 'col_doing', name: 'Em Andamento', color: '#2563eb', position: 1, showInTracking: true, showInAgenda: true },
      { id: 'col_review', name: 'Em Revisão', color: '#d97706', position: 2, showInTracking: false, showInAgenda: false },
      { id: 'col_done', name: 'Concluído', color: '#059669', position: 3, showInTracking: false, showInAgenda: false }
    ],
    items: [
      {
        id: 'item_welcome_project',
        title: 'Publicar LP Agenda na Cloudflare',
        description:
          '### Checklist inicial\nSubir o app com **Cloudflare Workers + D1 SQLite + PWA**.\n\n- [x] Estrutura React + Hono + D1\n- [ ] Criar banco D1 com `wrangler d1 create lp-agenda-db`\n- [ ] Rodar `npm run db:migrate:remote`\n- ~~Servidor separado~~ (tudo no mesmo Worker)',
        isProject: true,
        completed: false,
        starred: true,
        reminderEnabled: true,
        reminderAt: offsetDateTimeISO(0, Math.min(22, nowHour + 2), 0),
        listId: 'list_trabalho',
        kanbanColumnId: 'col_doing',
        kanbanPosition: 0,
        checklists: [
          {
            id: 'cl_deploy',
            title: 'Deploy Cloudflare',
            items: [
              { id: 'cli_1', text: 'Atualizar database_id no wrangler.jsonc', done: false },
              { id: 'cli_2', text: 'Aplicar migrations no D1 remoto', done: false },
              { id: 'cli_3', text: 'Instalar PWA no celular via navegador', done: false }
            ]
          }
        ],
        comments: [
          {
            id: 'cm_1',
            author: 'Você',
            text: 'Use `P` para pesquisar em **toda a conta** ou `Ctrl+Click` para abrir itens em nova aba.',
            createdAt: new Date(Date.now() - 3600000).toISOString()
          }
        ],
        createdAt: new Date(Date.now() - 86400000).toISOString()
      },
      {
        id: 'item_overdue_sample',
        title: 'Revisar tarefas atrasadas da semana',
        description: 'Exemplo de tarefa com lembrete vencido aparecendo no painel de **Acompanhamento**.',
        isProject: false,
        completed: false,
        starred: true,
        reminderEnabled: true,
        reminderAt: offsetDateTimeISO(-1, 15, 0),
        listId: 'list_trabalho',
        kanbanColumnId: 'col_todo',
        kanbanPosition: 0,
        checklists: [],
        comments: [],
        createdAt: new Date(Date.now() - 172800000).toISOString()
      }
    ],
    events: [
      {
        id: 'ev_today_1',
        title: 'Planejamento do dia',
        description: 'Revisar **agenda** e prioridades no quadro.',
        date: offsetDateStr(0),
        startTime: '10:00',
        endTime: '11:00',
        allDay: false,
        color: '#2563eb',
        starred: false
      }
    ]
  };
}

function readLocalSnapshot(storageKey: string, fallbackFactory: () => WorkspaceSnapshot): WorkspaceSnapshot {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceSnapshot;
      if (parsed && Array.isArray(parsed.items)) {
        return {
          ...parsed,
          kanbanColumns: (parsed.kanbanColumns || []).map((rawCol) =>
            normalizeKanbanColumnTracking(rawCol as KanbanColumn & { showInTracking?: boolean })
          ),
          items: parsed.items.map((rawItem) => {
            const legacy = rawItem as TaskItem & { priority?: string };
            return {
              ...rawItem,
              starred: typeof legacy.starred === 'boolean' ? legacy.starred : legacy.priority === 'high'
            };
          }),
          events: (parsed.events || []).map((rawEvent) => {
            const legacy = rawEvent as CalendarEvent & { starred?: boolean };
            return {
              ...rawEvent,
              starred: typeof legacy.starred === 'boolean' ? legacy.starred : false
            };
          })
        };
      }
    }
  } catch {
    // ignore
  }
  const seed = fallbackFactory();
  try {
    localStorage.setItem(storageKey, JSON.stringify(seed));
  } catch {
    // ignore
  }
  return seed;
}

function readLocal(): WorkspaceSnapshot {
  return readLocalSnapshot(LOCAL_STORAGE_KEY, createSeedSnapshot);
}

function readDemoLocal(): WorkspaceSnapshot {
  return readLocalSnapshot(DEMO_LOCAL_STORAGE_KEY, createDemoSnapshot);
}

export function resetDemoLocal(): WorkspaceSnapshot {
  const seed = createDemoSnapshot();
  try {
    localStorage.setItem(DEMO_LOCAL_STORAGE_KEY, JSON.stringify(seed));
  } catch {
    // ignore
  }
  return seed;
}

export function writeLocal(snapshot: WorkspaceSnapshot): void {
  const key = isDemoModeClient() || backendMode === 'demo' ? DEMO_LOCAL_STORAGE_KEY : LOCAL_STORAGE_KEY;
  try {
    localStorage.setItem(key, JSON.stringify(snapshot));
  } catch {
    // ignore
  }
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    cache: 'no-store',
    redirect: 'manual',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {})
    }
  });
  if (res.type === 'opaqueredirect') {
    throw new AccessAuthError();
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const api = {
  async bootstrap(): Promise<WorkspaceSnapshot> {
    if (isDemoModeClient()) {
      runtimeDemoMode = true;
      backendMode = 'demo';
      lastBootstrapError = null;
      bootstrapAuthRequired = false;
      return readDemoLocal();
    }

    let lastErr: unknown = null;
    for (let attempt = 1; attempt <= BOOTSTRAP_MAX_ATTEMPTS; attempt++) {
      try {
        const data = await apiRequest<WorkspaceSnapshot & { demoMode?: boolean }>('/api/bootstrap');
        if (data.demoMode) {
          runtimeDemoMode = true;
          backendMode = 'demo';
          lastBootstrapError = null;
          bootstrapAuthRequired = false;
          return readDemoLocal();
        }
        backendMode = 'd1';
        lastBootstrapError = null;
        bootstrapAuthRequired = false;
        return data;
      } catch (err) {
        lastErr = err;
        if (err instanceof AccessAuthError) {
          break;
        }
        if (attempt < BOOTSTRAP_MAX_ATTEMPTS) {
          await waitMs(BOOTSTRAP_RETRY_DELAY_MS * attempt);
        }
      }
    }

    if (isDemoModeClient()) {
      runtimeDemoMode = true;
      backendMode = 'demo';
      lastBootstrapError = null;
      bootstrapAuthRequired = false;
      return readDemoLocal();
    }
    backendMode = 'local';
    bootstrapAuthRequired = lastErr instanceof AccessAuthError;
    lastBootstrapError = lastErr instanceof Error ? lastErr.message : 'Falha ao conectar ao Cloudflare D1';
    return readLocal();
  },

  async createItem(item: TaskItem): Promise<void> {
    if (backendMode === 'd1') {
      await apiRequest('/api/items', { method: 'POST', body: JSON.stringify(item) });
    }
  },

  async updateItem(item: TaskItem): Promise<void> {
    if (backendMode === 'd1') {
      await apiRequest(`/api/items/${encodeURIComponent(item.id)}`, { method: 'PUT', body: JSON.stringify(item) });
    }
  },

  async deleteItem(id: string): Promise<void> {
    if (backendMode === 'd1') {
      await apiRequest(`/api/items/${encodeURIComponent(id)}`, { method: 'DELETE' });
    }
  },

  async createEvent(ev: CalendarEvent): Promise<void> {
    if (backendMode === 'd1') {
      await apiRequest('/api/events', { method: 'POST', body: JSON.stringify(ev) });
    }
  },

  async importEvents(events: CalendarEvent[]): Promise<void> {
    if (backendMode === 'd1' && events.length > 0) {
      await apiRequest('/api/events/import', { method: 'POST', body: JSON.stringify({ events }) });
    }
  },

  async updateEvent(ev: CalendarEvent): Promise<void> {
    if (backendMode === 'd1') {
      await apiRequest(`/api/events/${encodeURIComponent(ev.id)}`, { method: 'PUT', body: JSON.stringify(ev) });
    }
  },

  async deleteEvent(id: string): Promise<void> {
    if (backendMode === 'd1') {
      await apiRequest(`/api/events/${encodeURIComponent(id)}`, { method: 'DELETE' });
    }
  },

  async clearAllItemsAndEvents(): Promise<void> {
    if (backendMode === 'd1') {
      await apiRequest('/api/clear', { method: 'DELETE' });
    }
  },

  async createList(list: TaskList): Promise<void> {
    if (backendMode === 'd1') {
      await apiRequest('/api/lists', { method: 'POST', body: JSON.stringify(list) });
    }
  },

  async updateList(list: TaskList): Promise<void> {
    if (backendMode === 'd1') {
      await apiRequest(`/api/lists/${encodeURIComponent(list.id)}`, { method: 'PUT', body: JSON.stringify(list) });
    }
  },

  async reorderLists(ids: string[]): Promise<void> {
    if (backendMode === 'd1' && ids.length > 0) {
      await apiRequest('/api/lists/reorder', { method: 'PUT', body: JSON.stringify({ ids }) });
    }
  },

  async deleteList(id: string): Promise<void> {
    if (backendMode === 'd1') {
      await apiRequest(`/api/lists/${encodeURIComponent(id)}`, { method: 'DELETE' });
    }
  },

  async createColumn(col: KanbanColumn): Promise<void> {
    if (backendMode === 'd1') {
      await apiRequest('/api/columns', { method: 'POST', body: JSON.stringify(col) });
    }
  },

  async updateColumn(col: KanbanColumn): Promise<void> {
    if (backendMode === 'd1') {
      await apiRequest(`/api/columns/${encodeURIComponent(col.id)}`, { method: 'PUT', body: JSON.stringify(col) });
    }
  },

  async deleteColumn(id: string): Promise<void> {
    if (backendMode === 'd1') {
      await apiRequest(`/api/columns/${encodeURIComponent(id)}`, { method: 'DELETE' });
    }
  },

  readLocalNotifications(): NotificationHistoryEntry[] {
    const key = isDemoModeClient() ? NOTIF_DEMO_STORAGE_KEY : NOTIF_LOCAL_STORAGE_KEY;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as NotificationHistoryEntry[];
      return Array.isArray(parsed) ? parsed.slice(0, MAX_LOCAL_NOTIFICATIONS) : [];
    } catch {
      return [];
    }
  },

  writeLocalNotifications(entries: NotificationHistoryEntry[]): void {
    const key = isDemoModeClient() ? NOTIF_DEMO_STORAGE_KEY : NOTIF_LOCAL_STORAGE_KEY;
    try {
      localStorage.setItem(key, JSON.stringify(entries.slice(0, MAX_LOCAL_NOTIFICATIONS)));
    } catch {
      // ignore
    }
  },

  async listNotifications(): Promise<NotificationHistoryEntry[]> {
    if (backendMode === 'd1') {
      try {
        const res = await apiRequest<{ notifications: NotificationHistoryEntry[] }>('/api/notifications');
        const list = Array.isArray(res.notifications) ? res.notifications : [];
        this.writeLocalNotifications(list);
        return list;
      } catch {
        return this.readLocalNotifications();
      }
    }
    return this.readLocalNotifications();
  },

  async createNotificationEntry(input: {
    id?: string;
    title: string;
    body?: string;
    source?: NotificationSource;
    itemId?: string | null;
    url?: string;
    read?: boolean;
    createdAt?: string;
  }): Promise<NotificationHistoryEntry> {
    const fallback: NotificationHistoryEntry = {
      id: input.id || `notif_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      title: input.title,
      body: input.body || '',
      source: input.source === 'push_test' ? 'push_test' : 'reminder',
      itemId: input.itemId ?? null,
      url: input.url || (input.itemId ? `/?item=${encodeURIComponent(input.itemId)}` : '/'),
      read: Boolean(input.read),
      createdAt: input.createdAt || new Date().toISOString()
    };

    if (backendMode === 'd1') {
      try {
        const res = await apiRequest<{ notification: NotificationHistoryEntry | null }>('/api/notifications', {
          method: 'POST',
          body: JSON.stringify(input)
        });
        if (res.notification) return res.notification;
      } catch {
        // fallback to local entry
      }
    }
    return fallback;
  },

  async markNotificationRead(id: string): Promise<void> {
    if (backendMode === 'd1') {
      await apiRequest('/api/notifications/read', { method: 'POST', body: JSON.stringify({ id }) });
    }
  },

  async markAllNotificationsRead(): Promise<void> {
    if (backendMode === 'd1') {
      await apiRequest('/api/notifications/read', { method: 'POST', body: JSON.stringify({ all: true }) });
    }
  },

  async deleteNotificationEntry(id: string): Promise<void> {
    if (backendMode === 'd1') {
      await apiRequest(`/api/notifications/${encodeURIComponent(id)}`, { method: 'DELETE' });
    }
  },

  async clearNotificationHistory(): Promise<void> {
    if (backendMode === 'd1') {
      await apiRequest('/api/notifications', { method: 'DELETE' });
    }
  }
};
