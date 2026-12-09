import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { CalendarEvent, KanbanColumn, TaskItem, TaskList, WorkspaceSnapshot } from '../../shared/types';
import { api, getBackendMode, writeLocal } from '../services/api';
import { uid } from '../utils/dates';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastItem {
  id: string;
  title: string;
  subtitle?: string;
  tone?: 'default' | 'success' | 'error';
  action?: ToastAction;
}

export interface ItemModalDefaults {
  isProject?: boolean;
  starred?: boolean;
  reminderEnabled?: boolean;
  reminderAt?: string;
  listId?: string;
  kanbanColumnId?: string;
}

interface WorkspaceContextValue {
  loading: boolean;
  backendMode: 'd1' | 'local';
  lists: TaskList[];
  kanbanColumns: KanbanColumn[];
  items: TaskItem[];
  events: CalendarEvent[];
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  rightPanelOpen: boolean;
  setRightPanelOpen: (open: boolean) => void;
  mobileDrawerOpen: boolean;
  setMobileDrawerOpen: (open: boolean) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  pwaModalOpen: boolean;
  setPwaModalOpen: (open: boolean) => void;
  importModalOpen: boolean;
  setImportModalOpen: (open: boolean) => void;
  // Item & Event Modals
  editingItemId: string | null;
  newItemDefaults: ItemModalDefaults | null;
  openItemModal: (id: string) => void;
  openNewItemModal: (defaults?: ItemModalDefaults) => void;
  closeItemModal: () => void;
  editingEventId: string | null;
  newEventDate: string | null;
  openEventModal: (id: string) => void;
  openNewEventModal: (date?: string) => void;
  closeEventModal: () => void;
  // CRUD
  saveItem: (item: TaskItem, isNew: boolean) => Promise<void>;
  deleteItem: (id: string) => Promise<void>;
  toggleItemCompleted: (id: string) => Promise<void>;
  toggleItemStarred: (id: string) => Promise<void>;
  moveItemToColumn: (itemId: string, colId: string) => Promise<void>;
  saveEvent: (ev: CalendarEvent, isNew: boolean) => Promise<void>;
  importEvents: (events: CalendarEvent[]) => Promise<void>;
  deleteEvent: (id: string) => Promise<void>;
  clearAllItemsAndEvents: () => Promise<void>;
  createList: (name: string, color: string) => Promise<TaskList>;
  deleteList: (id: string) => Promise<void>;
  createColumn: (name: string, color: string) => Promise<KanbanColumn>;
  updateColumn: (col: KanbanColumn) => Promise<void>;
  deleteColumn: (id: string) => Promise<void>;
  // Toasts
  toasts: ToastItem[];
  notify: (title: string, subtitle?: string, tone?: ToastItem['tone'], action?: ToastAction) => void;
  dismissToast: (id: string) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>({
    lists: [],
    kanbanColumns: [],
    items: [],
    events: []
  });
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('lp_agenda_theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [pwaModalOpen, setPwaModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [newItemDefaults, setNewItemDefaults] = useState<ItemModalDefaults | null>(null);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [newEventDate, setNewEventDate] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const firedRemindersRef = useRef<Set<string>>(new Set());

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (title: string, subtitle?: string, tone: ToastItem['tone'] = 'default', action?: ToastAction) => {
      const id = uid('toast');
      setToasts((prev) => [...prev, { id, title, subtitle, tone, action }]);
      if (tone !== 'error') {
        const duration = action ? 6500 : 3400;
        setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, duration);
      }
    },
    []
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('theme-switching');
    root.setAttribute('data-theme', theme);
    localStorage.setItem('lp_agenda_theme', theme);
    void root.offsetHeight;
    const raf = requestAnimationFrame(() => {
      root.classList.remove('theme-switching');
    });
    return () => {
      cancelAnimationFrame(raf);
      root.classList.remove('theme-switching');
    };
  }, [theme]);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 960) {
        setMobileDrawerOpen(false);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    let active = true;
    api.bootstrap().then((data) => {
      if (!active) return;
      setSnapshot(data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist local cache whenever snapshot changes
  useEffect(() => {
    if (!loading) {
      writeLocal(snapshot);
    }
  }, [snapshot, loading]);

  // Client-side reminder watcher (triggers in-app toast & Notification API if granted)
  useEffect(() => {
    const checkDue = () => {
      const now = Date.now();
      for (const item of snapshot.items) {
        if (item.completed || !item.reminderEnabled || !item.reminderAt) continue;
        if (firedRemindersRef.current.has(item.id)) continue;
        const ts = new Date(item.reminderAt).getTime();
        if (!Number.isNaN(ts) && ts <= now && now - ts < 60000 * 5) {
          firedRemindersRef.current.add(item.id);
          notify(`Lembrete: ${item.title}`, 'Horário agendado atingido', 'success');
          if ('Notification' in window && Notification.permission === 'granted') {
            try {
              new Notification(`LP Agenda — ${item.title}`, { body: 'Lembrete agendado' });
            } catch {
              // ignore
            }
          }
        }
      }
    };
    const timer = setInterval(checkDue, 30000);
    return () => clearInterval(timer);
  }, [snapshot.items, notify]);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const openItemModal = useCallback((id: string) => {
    setNewItemDefaults(null);
    setEditingItemId(id);
  }, []);

  const openNewItemModal = useCallback((defaults: ItemModalDefaults = {}) => {
    setEditingItemId(null);
    setNewItemDefaults(defaults);
  }, []);

  const closeItemModal = useCallback(() => {
    setEditingItemId(null);
    setNewItemDefaults(null);
  }, []);

  const openEventModal = useCallback((id: string) => {
    setNewEventDate(null);
    setEditingEventId(id);
  }, []);

  const openNewEventModal = useCallback((date?: string) => {
    setEditingEventId(null);
    setNewEventDate(date || new Date().toISOString().slice(0, 10));
  }, []);

  const closeEventModal = useCallback(() => {
    setEditingEventId(null);
    setNewEventDate(null);
  }, []);

  const saveItem = useCallback(
    async (item: TaskItem, isNew: boolean) => {
      setSnapshot((prev) => ({
        ...prev,
        items: isNew ? [item, ...prev.items] : prev.items.map((x) => (x.id === item.id ? item : x))
      }));
      try {
        if (isNew) await api.createItem(item);
        else await api.updateItem(item);
      } catch {
        notify('Salvo localmente', 'Sem conexão com a API Cloudflare no momento');
      }
      notify(isNew ? (item.isProject ? 'Projeto criado' : 'Tarefa criada') : 'Alterações salvas', item.title, 'success');
    },
    [notify]
  );

  const deleteItem = useCallback(
    async (id: string) => {
      const target = snapshot.items.find((x) => x.id === id);
      if (!target) return;
      setSnapshot((prev) => ({ ...prev, items: prev.items.filter((x) => x.id !== id) }));
      try {
        await api.deleteItem(id);
      } catch {
        // ignore
      }
      notify('Item excluído', target.title, 'default', {
        label: 'Desfazer',
        onClick: () => {
          setSnapshot((prev) => ({ ...prev, items: [target, ...prev.items] }));
          void api.createItem(target).catch(() => {});
        }
      });
    },
    [snapshot.items, notify]
  );

  const toggleItemCompleted = useCallback(
    async (id: string) => {
      const current = snapshot.items.find((x) => x.id === id);
      if (!current) return;
      const nextCompleted = !current.completed;
      let nextCol = current.kanbanColumnId;
      if (nextCompleted && nextCol) {
        const doneCol = snapshot.kanbanColumns.find(
          (c) => c.id === 'col_done' || c.name.toLowerCase().includes('conclu')
        );
        if (doneCol) nextCol = doneCol.id;
      }
      const updated: TaskItem = { ...current, completed: nextCompleted, kanbanColumnId: nextCol };
      setSnapshot((prev) => ({
        ...prev,
        items: prev.items.map((x) => (x.id === id ? updated : x))
      }));
      try {
        await api.updateItem(updated);
      } catch {
        // ignore
      }
      notify(nextCompleted ? 'Tarefa concluída' : 'Tarefa reaberta', updated.title, nextCompleted ? 'success' : 'default');
    },
    [snapshot.items, snapshot.kanbanColumns, notify]
  );

  const toggleItemStarred = useCallback(
    async (id: string) => {
      const current = snapshot.items.find((x) => x.id === id);
      if (!current) return;
      const updated: TaskItem = { ...current, starred: !current.starred };
      setSnapshot((prev) => ({
        ...prev,
        items: prev.items.map((x) => (x.id === id ? updated : x))
      }));
      try {
        await api.updateItem(updated);
      } catch {
        // ignore
      }
    },
    [snapshot.items]
  );

  const moveItemToColumn = useCallback(
    async (itemId: string, colId: string) => {
      const current = snapshot.items.find((x) => x.id === itemId);
      if (!current) return;
      const targetCol = snapshot.kanbanColumns.find((c) => c.id === colId);
      const isDoneCol = Boolean(targetCol && targetCol.name.toLowerCase().includes('conclu'));
      const updated: TaskItem = {
        ...current,
        kanbanColumnId: colId,
        completed: isDoneCol ? true : current.completed && targetCol ? false : current.completed
      };
      setSnapshot((prev) => ({
        ...prev,
        items: prev.items.map((x) => (x.id === itemId ? updated : x))
      }));
      try {
        await api.updateItem(updated);
      } catch {
        // ignore
      }
    },
    [snapshot.items, snapshot.kanbanColumns]
  );

  const saveEvent = useCallback(
    async (ev: CalendarEvent, isNew: boolean) => {
      setSnapshot((prev) => ({
        ...prev,
        events: isNew ? [...prev.events, ev] : prev.events.map((x) => (x.id === ev.id ? ev : x))
      }));
      try {
        if (isNew) await api.createEvent(ev);
        else await api.updateEvent(ev);
      } catch {
        // ignore
      }
      notify(isNew ? 'Evento agendado' : 'Evento atualizado', ev.title, 'success');
    },
    [notify]
  );

  const importEvents = useCallback(
    async (newEvents: CalendarEvent[]) => {
      if (newEvents.length === 0) return;
      setSnapshot((prev) => ({
        ...prev,
        events: [...prev.events, ...newEvents]
      }));
      try {
        await api.importEvents(newEvents);
      } catch {
        notify('Salvo localmente', 'Sem conexão com a API Cloudflare no momento');
      }
      notify(
        `${newEvents.length} ${newEvents.length === 1 ? 'evento importado' : 'eventos importados'}`,
        'Disponível na aba Calendário',
        'success'
      );
    },
    [notify]
  );

  const deleteEvent = useCallback(
    async (id: string) => {
      const target = snapshot.events.find((x) => x.id === id);
      if (!target) return;
      setSnapshot((prev) => ({ ...prev, events: prev.events.filter((x) => x.id !== id) }));
      try {
        await api.deleteEvent(id);
      } catch {
        // ignore
      }
      notify('Evento removido', target.title, 'default', {
        label: 'Desfazer',
        onClick: () => {
          setSnapshot((prev) => ({ ...prev, events: [...prev.events, target] }));
          void api.createEvent(target).catch(() => {});
        }
      });
    },
    [snapshot.events, notify]
  );

  const clearAllItemsAndEvents = useCallback(async () => {
    const itemsCount = snapshot.items.length;
    const eventsCount = snapshot.events.length;
    if (itemsCount === 0 && eventsCount === 0) return;

    setSnapshot((prev) => ({ ...prev, items: [], events: [] }));
    setEditingItemId(null);
    setNewItemDefaults(null);
    setEditingEventId(null);
    setNewEventDate(null);
    firedRemindersRef.current.clear();

    try {
      await api.clearAllItemsAndEvents();
    } catch {
      notify('Limpo localmente', 'Sem conexão com a API Cloudflare no momento');
    }

    const parts: string[] = [];
    if (itemsCount > 0) parts.push(`${itemsCount} ${itemsCount === 1 ? 'tarefa' : 'tarefas'}`);
    if (eventsCount > 0) parts.push(`${eventsCount} ${eventsCount === 1 ? 'evento' : 'eventos'}`);
    notify('Agenda limpa', `${parts.join(' e ')} removidos.`, 'success');
  }, [snapshot.items.length, snapshot.events.length, notify]);

  const createList = useCallback(
    async (name: string, color: string): Promise<TaskList> => {
      const list: TaskList = { id: uid('list'), name, color, position: snapshot.lists.length };
      setSnapshot((prev) => ({ ...prev, lists: [...prev.lists, list] }));
      try {
        await api.createList(list);
      } catch {
        // ignore
      }
      notify('Lista personalizada criada', name, 'success');
      return list;
    },
    [snapshot.lists.length, notify]
  );

  const deleteList = useCallback(
    async (id: string) => {
      const targetList = snapshot.lists.find((l) => l.id === id);
      if (!targetList) return;
      const affectedItemIds = new Set(snapshot.items.filter((i) => i.listId === id).map((i) => i.id));
      setSnapshot((prev) => ({
        ...prev,
        lists: prev.lists.filter((l) => l.id !== id),
        items: prev.items.map((i) => (i.listId === id ? { ...i, listId: '' } : i))
      }));
      try {
        await api.deleteList(id);
      } catch {
        // ignore
      }
      notify('Lista removida', targetList.name, 'default', {
        label: 'Desfazer',
        onClick: () => {
          setSnapshot((prev) => ({
            ...prev,
            lists: [...prev.lists, targetList].sort((a, b) => a.position - b.position),
            items: prev.items.map((i) => (affectedItemIds.has(i.id) ? { ...i, listId: id } : i))
          }));
          void api.createList(targetList).catch(() => {});
        }
      });
    },
    [snapshot.lists, snapshot.items, notify]
  );

  const createColumn = useCallback(
    async (name: string, color: string): Promise<KanbanColumn> => {
      const col: KanbanColumn = { id: uid('col'), name, color, position: snapshot.kanbanColumns.length };
      setSnapshot((prev) => ({ ...prev, kanbanColumns: [...prev.kanbanColumns, col] }));
      try {
        await api.createColumn(col);
      } catch {
        // ignore
      }
      notify('Coluna do Kanban criada', name, 'success');
      return col;
    },
    [snapshot.kanbanColumns.length, notify]
  );

  const updateColumn = useCallback(
    async (col: KanbanColumn) => {
      setSnapshot((prev) => ({
        ...prev,
        kanbanColumns: prev.kanbanColumns.map((c) => (c.id === col.id ? col : c))
      }));
      try {
        await api.updateColumn(col);
      } catch {
        // ignore
      }
      notify('Coluna do Kanban atualizada', col.name, 'success');
    },
    [notify]
  );

  const deleteColumn = useCallback(
    async (id: string) => {
      if (snapshot.kanbanColumns.length <= 1) {
        notify('Mantenha pelo menos uma coluna no Kanban', undefined, 'error');
        return;
      }
      const targetCol = snapshot.kanbanColumns.find((c) => c.id === id);
      if (!targetCol) return;
      const affectedItemIds = new Set(snapshot.items.filter((i) => i.kanbanColumnId === id).map((i) => i.id));
      setSnapshot((prev) => ({
        ...prev,
        kanbanColumns: prev.kanbanColumns.filter((c) => c.id !== id),
        items: prev.items.map((i) => (i.kanbanColumnId === id ? { ...i, kanbanColumnId: '' } : i))
      }));
      try {
        await api.deleteColumn(id);
      } catch {
        // ignore
      }
      notify('Coluna do Kanban removida', targetCol.name, 'default', {
        label: 'Desfazer',
        onClick: () => {
          setSnapshot((prev) => ({
            ...prev,
            kanbanColumns: [...prev.kanbanColumns, targetCol].sort((a, b) => a.position - b.position),
            items: prev.items.map((i) => (affectedItemIds.has(i.id) ? { ...i, kanbanColumnId: id } : i))
          }));
          void api.createColumn(targetCol).catch(() => {});
        }
      });
    },
    [snapshot.kanbanColumns, snapshot.items, notify]
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      loading,
      backendMode: getBackendMode(),
      lists: snapshot.lists,
      kanbanColumns: snapshot.kanbanColumns,
      items: snapshot.items,
      events: snapshot.events,
      theme,
      toggleTheme,
      rightPanelOpen,
      setRightPanelOpen,
      mobileDrawerOpen,
      setMobileDrawerOpen,
      searchOpen,
      setSearchOpen,
      pwaModalOpen,
      setPwaModalOpen,
      importModalOpen,
      setImportModalOpen,
      editingItemId,
      newItemDefaults,
      openItemModal,
      openNewItemModal,
      closeItemModal,
      editingEventId,
      newEventDate,
      openEventModal,
      openNewEventModal,
      closeEventModal,
      saveItem,
      deleteItem,
      toggleItemCompleted,
      toggleItemStarred,
      moveItemToColumn,
      saveEvent,
      importEvents,
      deleteEvent,
      clearAllItemsAndEvents,
      createList,
      deleteList,
      createColumn,
      updateColumn,
      deleteColumn,
      toasts,
      notify,
      dismissToast
    }),
    [
      loading, snapshot, theme, toggleTheme, rightPanelOpen, mobileDrawerOpen, searchOpen, pwaModalOpen, importModalOpen,
      editingItemId, newItemDefaults, openItemModal, openNewItemModal, closeItemModal,
      editingEventId, newEventDate, openEventModal, openNewEventModal, closeEventModal,
      saveItem, deleteItem, toggleItemCompleted, toggleItemStarred, moveItemToColumn, saveEvent, importEvents, deleteEvent,
      clearAllItemsAndEvents,
      createList, deleteList, createColumn, updateColumn, deleteColumn, toasts, notify, dismissToast
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
