import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_TYPE_COLORS,
  type CalendarEvent,
  type ItemTypeKey,
  type KanbanColumn,
  type NotificationHistoryEntry,
  type NotificationSource,
  type RecurrenceEditScope,
  type RecurrenceFreq,
  type TaskItem,
  type TaskList,
  type TypeColorConfig,
  type WorkspaceSnapshot
} from '../../shared/types';
import {
  api,
  getBackendMode,
  getLastBootstrapError,
  isBootstrapAuthRequired,
  isDemoModeClient,
  resetDemoLocal,
  writeLocal
} from '../services/api';
import { getReminderSortTimestamp, getReminderStatus, isOverdue, uid } from '../utils/dates';
import { addDaysToDateStr, diffDaysBetween, resolveTaskCompletion } from '../utils/recurrence';
import { syncBrazilHolidaysFromGoogle } from '../utils/brazilHolidays';
import { installGlobalTextUndoRedo } from '../utils/textHistory';
import { TOAST_ACTION_AUTO_DISMISS_MS, TOAST_AUTO_DISMISS_MS } from '../utils/toasts';

interface HistoryEntry {
  label: string;
  undo: () => Promise<void>;
  redo: () => Promise<void>;
}

const MAX_HISTORY = 35;

export type CalendarLayerId = 'events' | 'reminders' | 'projects' | 'holidays';
export type CalViewMode = 'month' | 'week' | 'day' | 'agenda';

export type TaskSortMode = 'default' | 'starred' | 'newest' | 'oldest' | 'title';

export const TASK_SORT_OPTIONS: { value: TaskSortMode; label: string }[] = [
  { value: 'default', label: 'Padrão' },
  { value: 'starred', label: 'Favoritas primeiro' },
  { value: 'newest', label: 'Mais recentes' },
  { value: 'oldest', label: 'Mais antigas' },
  { value: 'title', label: 'Título (A–Z)' }
];

const VALID_TASK_SORT_MODES = new Set<TaskSortMode>(['default', 'starred', 'newest', 'oldest', 'title']);

function readTaskSortBy(): TaskSortMode {
  try {
    const saved = localStorage.getItem('lp_agenda_right_panel_sort_v1') as TaskSortMode | null;
    if (saved && VALID_TASK_SORT_MODES.has(saved)) return saved;
  } catch {
    // ignore
  }
  return 'default';
}

export function sortTaskItems(items: TaskItem[], sortBy: TaskSortMode): TaskItem[] {
  return [...items].sort((a, b) => {
    if (sortBy === 'newest') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    if (sortBy === 'oldest') return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    if (sortBy === 'title') return a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base' });
    if (sortBy === 'starred') {
      if (a.starred !== b.starred) return a.starred ? -1 : 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
    const statusRank = (s: ReturnType<typeof getReminderStatus>) =>
      s === 'overdue' ? 0 : s === 'past-time' ? 1 : 2;
    const ao = statusRank(getReminderStatus(a));
    const bo = statusRank(getReminderStatus(b));
    if (ao !== bo) return ao - bo;
    if (a.reminderEnabled && a.reminderAt && b.reminderEnabled && b.reminderAt) {
      return getReminderSortTimestamp(a) - getReminderSortTimestamp(b);
    }
    if (a.reminderEnabled && a.reminderAt) return -1;
    if (b.reminderEnabled && b.reminderAt) return 1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

export interface RightPanelConfig {
  allTasks: boolean;
  listIds: string[];
  columnIds: string[];
}

const DEFAULT_RIGHT_PANEL_CONFIG: RightPanelConfig = {
  allTasks: true,
  listIds: [],
  columnIds: []
};

function readRightPanelConfig(): RightPanelConfig {
  try {
    const raw = localStorage.getItem('lp_agenda_right_panel_config_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RightPanelConfig>;
      return {
        allTasks: Boolean(parsed.allTasks),
        listIds: Array.isArray(parsed.listIds) ? parsed.listIds.filter((id): id is string => typeof id === 'string') : [],
        columnIds: Array.isArray(parsed.columnIds) ? parsed.columnIds.filter((id): id is string => typeof id === 'string') : []
      };
    }
    // Migrate legacy single-source setting if present
    const legacy = localStorage.getItem('lp_agenda_right_panel_source');
    if (legacy && legacy.startsWith('kanban:')) {
      const colId = legacy.slice('kanban:'.length);
      if (colId) {
        return { allTasks: false, listIds: [], columnIds: [colId] };
      }
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_RIGHT_PANEL_CONFIG };
}

export interface CalendarLayerConfig {
  id: CalendarLayerId;
  name: string;
  color: string;
}

const DEFAULT_CALENDAR_LAYERS: Record<CalendarLayerId, CalendarLayerConfig> = {
  events: { id: 'events', name: 'Eventos', color: DEFAULT_TYPE_COLORS.event },
  reminders: { id: 'reminders', name: 'Tarefas', color: DEFAULT_TYPE_COLORS.task },
  projects: { id: 'projects', name: 'Projetos', color: DEFAULT_TYPE_COLORS.project },
  holidays: { id: 'holidays', name: 'Feriados (Brasil)', color: '#0d9488' }
};

function readTypeColors(): TypeColorConfig {
  try {
    const raw = localStorage.getItem('lp_agenda_type_colors_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TypeColorConfig>;
      return {
        event: parsed.event || DEFAULT_TYPE_COLORS.event,
        task: parsed.task || DEFAULT_TYPE_COLORS.task,
        project: parsed.project || DEFAULT_TYPE_COLORS.project
      };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_TYPE_COLORS };
}

function readCalendarLayers(): Record<CalendarLayerId, CalendarLayerConfig> {
  try {
    const raw = localStorage.getItem('lp_agenda_calendar_layers_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<CalendarLayerId, Partial<CalendarLayerConfig>>>;
      return {
        events: {
          id: 'events',
          name: parsed.events?.name?.trim() || DEFAULT_CALENDAR_LAYERS.events.name,
          color: parsed.events?.color || DEFAULT_CALENDAR_LAYERS.events.color
        },
        reminders: {
          id: 'reminders',
          name: parsed.reminders?.name?.trim() || DEFAULT_CALENDAR_LAYERS.reminders.name,
          color: parsed.reminders?.color || DEFAULT_CALENDAR_LAYERS.reminders.color
        },
        projects: {
          id: 'projects',
          name: parsed.projects?.name?.trim() || DEFAULT_CALENDAR_LAYERS.projects.name,
          color: parsed.projects?.color || DEFAULT_CALENDAR_LAYERS.projects.color
        },
        holidays: {
          id: 'holidays',
          name: parsed.holidays?.name?.trim() || DEFAULT_CALENDAR_LAYERS.holidays.name,
          color: parsed.holidays?.color || DEFAULT_CALENDAR_LAYERS.holidays.color
        }
      };
    }
  } catch {
    // ignore
  }
  return DEFAULT_CALENDAR_LAYERS;
}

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
  leaving?: boolean;
}

export interface ItemModalDefaults {
  isProject?: boolean;
  starred?: boolean;
  reminderEnabled?: boolean;
  reminderAt?: string;
  reminderAllDay?: boolean;
  recurrence?: RecurrenceFreq;
  recurrenceEnd?: string;
  listId?: string;
  kanbanColumnId?: string;
}

interface WorkspaceContextValue {
  loading: boolean;
  refreshing: boolean;
  refreshWorkspace: (options?: { silent?: boolean }) => Promise<void>;
  isDemoMode: boolean;
  resetDemoData: () => void;
  backendMode: 'd1' | 'local' | 'demo';
  lists: TaskList[];
  kanbanColumns: KanbanColumn[];
  items: TaskItem[];
  events: CalendarEvent[];
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  weekStartsOn: 0 | 1;
  setWeekStartsOn: (day: 0 | 1) => void;
  calendarView: CalViewMode;
  setCalendarView: (view: CalViewMode) => void;
  calendarCursor: Date;
  setCalendarCursor: React.Dispatch<React.SetStateAction<Date>>;
  showBrazilHolidays: boolean;
  setShowBrazilHolidays: (show: boolean) => void;
  holidaysVersion: number;
  showCalendarEvents: boolean;
  setShowCalendarEvents: (show: boolean) => void;
  showCalendarReminders: boolean;
  setShowCalendarReminders: (show: boolean) => void;
  showCalendarProjects: boolean;
  setShowCalendarProjects: (show: boolean) => void;
  calendarLayers: Record<CalendarLayerId, CalendarLayerConfig>;
  updateCalendarLayer: (id: CalendarLayerId, name: string, color: string) => void;
  typeColors: TypeColorConfig;
  setTypeColor: (type: ItemTypeKey, color: string) => void;
  leftSidebarOpen: boolean;
  setLeftSidebarOpen: (open: boolean) => void;
  rightPanelOpen: boolean;
  setRightPanelOpen: (open: boolean) => void;
  rightPanelConfig: RightPanelConfig;
  setRightPanelConfig: React.Dispatch<React.SetStateAction<RightPanelConfig>>;
  rightPanelSortBy: TaskSortMode;
  setRightPanelSortBy: (mode: TaskSortMode) => void;
  mobileDrawerOpen: boolean;
  setMobileDrawerOpen: (open: boolean) => void;
  mobileRightDrawerOpen: boolean;
  setMobileRightDrawerOpen: (open: boolean) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  pwaModalOpen: boolean;
  setPwaModalOpen: (open: boolean) => void;
  pushModalOpen: boolean;
  setPushModalOpen: (open: boolean) => void;
  importModalOpen: boolean;
  setImportModalOpen: (open: boolean) => void;
  syncModalOpen: boolean;
  setSyncModalOpen: (open: boolean) => void;
  // Item & Event Modals
  editingItemId: string | null;
  newItemDefaults: ItemModalDefaults | null;
  openItemModal: (id: string) => void;
  openNewItemModal: (defaults?: ItemModalDefaults) => void;
  closeItemModal: () => void;
  editingEventId: string | null;
  editingEventOccurrenceDate: string | null;
  newEventDate: string | null;
  openEventModal: (id: string, occurrenceDate?: string) => void;
  openNewEventModal: (date?: string) => void;
  closeEventModal: () => void;
  // CRUD
  saveItem: (item: TaskItem, isNew: boolean, options?: { silent?: boolean }) => Promise<void>;
  deleteItem: (id: string) => Promise<void>;
  toggleItemCompleted: (id: string) => Promise<void>;
  toggleChecklistItemCompleted: (itemId: string, checklistId: string, checklistItemId: string) => Promise<void>;
  toggleItemStarred: (id: string) => Promise<void>;
  toggleEventStarred: (id: string) => Promise<void>;
  moveItemToColumn: (itemId: string, colId: string) => Promise<void>;
  reorderKanbanColumnItems: (colId: string, orderedIds: string[]) => Promise<void>;
  saveEvent: (ev: CalendarEvent, isNew: boolean, options?: { silent?: boolean }) => Promise<void>;
  saveRecurringEvent: (
    sourceId: string,
    occurrenceDate: string,
    draft: CalendarEvent,
    scope: RecurrenceEditScope
  ) => Promise<void>;
  importEvents: (events: CalendarEvent[]) => Promise<void>;
  deleteEvent: (id: string) => Promise<void>;
  deleteRecurringEvent: (
    sourceId: string,
    occurrenceDate: string,
    scope: RecurrenceEditScope
  ) => Promise<void>;
  clearAllItemsAndEvents: () => Promise<void>;
  createList: (name: string, color: string) => Promise<TaskList>;
  updateList: (list: TaskList) => Promise<void>;
  reorderLists: (orderedIds: string[]) => Promise<void>;
  deleteList: (id: string) => Promise<void>;
  createColumn: (name: string, color: string, showInTracking?: boolean, showInAgenda?: boolean) => Promise<KanbanColumn>;
  updateColumn: (col: KanbanColumn) => Promise<void>;
  deleteColumn: (id: string) => Promise<void>;
  // Undo / Redo
  undo: () => Promise<void>;
  redo: () => Promise<void>;
  // Toasts
  toasts: ToastItem[];
  notify: (title: string, subtitle?: string, tone?: ToastItem['tone'], action?: ToastAction) => void;
  dismissToast: (id: string) => void;
  notifications: NotificationHistoryEntry[];
  unreadNotificationCount: number;
  refreshNotifications: () => Promise<void>;
  recordNotification: (input: {
    id?: string;
    title: string;
    body?: string;
    source?: NotificationSource;
    itemId?: string | null;
    url?: string;
  }) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  deleteNotificationEntry: (id: string) => Promise<void>;
  clearNotificationHistory: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => isDemoModeClient());
  const [backendMode, setBackendMode] = useState<'d1' | 'local' | 'demo'>(() => getBackendMode());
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
  const [weekStartsOn, setWeekStartsOnState] = useState<0 | 1>(() => {
    const saved = localStorage.getItem('lp_agenda_week_start');
    return saved === '1' ? 1 : 0;
  });
  const setWeekStartsOn = useCallback((day: 0 | 1) => {
    setWeekStartsOnState(day);
    localStorage.setItem('lp_agenda_week_start', String(day));
  }, []);
  const [calendarView, setCalendarViewState] = useState<CalViewMode>(() => {
    const saved = localStorage.getItem('lp_agenda_cal_view');
    return saved === 'week' || saved === 'day' || saved === 'month' || saved === 'agenda' ? saved : 'month';
  });
  const setCalendarView = useCallback((next: CalViewMode) => {
    setCalendarViewState(next);
    localStorage.setItem('lp_agenda_cal_view', next);
  }, []);
  const [calendarCursor, setCalendarCursor] = useState<Date>(() => new Date());
  const [showBrazilHolidays, setShowBrazilHolidaysState] = useState<boolean>(() => {
    const saved = localStorage.getItem('lp_agenda_br_holidays');
    return saved === 'false' ? false : true;
  });
  const [holidaysVersion, setHolidaysVersion] = useState(0);
  const setShowBrazilHolidays = useCallback((show: boolean) => {
    setShowBrazilHolidaysState(show);
    localStorage.setItem('lp_agenda_br_holidays', String(show));
  }, []);

  useEffect(() => {
    if (!showBrazilHolidays) return;
    let active = true;
    void syncBrazilHolidaysFromGoogle().then((ok) => {
      if (active && ok) setHolidaysVersion((v) => v + 1);
    });
    return () => {
      active = false;
    };
  }, [showBrazilHolidays]);
  const [showCalendarEvents, setShowCalendarEventsState] = useState<boolean>(() => {
    const saved = localStorage.getItem('lp_agenda_cal_events');
    return saved === 'false' ? false : true;
  });
  const setShowCalendarEvents = useCallback((show: boolean) => {
    setShowCalendarEventsState(show);
    localStorage.setItem('lp_agenda_cal_events', String(show));
  }, []);
  const [showCalendarReminders, setShowCalendarRemindersState] = useState<boolean>(() => {
    const saved = localStorage.getItem('lp_agenda_cal_reminders');
    return saved === 'false' ? false : true;
  });
  const setShowCalendarReminders = useCallback((show: boolean) => {
    setShowCalendarRemindersState(show);
    localStorage.setItem('lp_agenda_cal_reminders', String(show));
  }, []);
  const [showCalendarProjects, setShowCalendarProjectsState] = useState<boolean>(() => {
    return localStorage.getItem('lp_agenda_cal_show_projects') !== 'false';
  });
  const setShowCalendarProjects = useCallback((show: boolean) => {
    setShowCalendarProjectsState(show);
    localStorage.setItem('lp_agenda_cal_show_projects', String(show));
  }, []);
  const [calendarLayers, setCalendarLayers] = useState<Record<CalendarLayerId, CalendarLayerConfig>>(readCalendarLayers);
  const [typeColors, setTypeColors] = useState<TypeColorConfig>(readTypeColors);
  const [leftSidebarOpen, setLeftSidebarOpenState] = useState<boolean>(() => {
    const saved = localStorage.getItem('lp_agenda_left_sidebar');
    return saved === 'false' ? false : true;
  });
  const setLeftSidebarOpen = useCallback((open: boolean) => {
    setLeftSidebarOpenState(open);
    localStorage.setItem('lp_agenda_left_sidebar', String(open));
  }, []);
  const [rightPanelOpen, setRightPanelOpenState] = useState<boolean>(() => {
    const saved = localStorage.getItem('lp_agenda_right_panel');
    return saved === 'true';
  });
  const setRightPanelOpen = useCallback((open: boolean) => {
    setRightPanelOpenState(open);
    localStorage.setItem('lp_agenda_right_panel', String(open));
  }, []);
  const [rightPanelConfig, setRightPanelConfigState] = useState<RightPanelConfig>(readRightPanelConfig);
  const setRightPanelConfig = useCallback<React.Dispatch<React.SetStateAction<RightPanelConfig>>>((updater) => {
    setRightPanelConfigState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      try {
        localStorage.setItem('lp_agenda_right_panel_config_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);
  const [rightPanelSortBy, setRightPanelSortByState] = useState<TaskSortMode>(readTaskSortBy);
  const setRightPanelSortBy = useCallback((mode: TaskSortMode) => {
    setRightPanelSortByState(mode);
    try {
      localStorage.setItem('lp_agenda_right_panel_sort_v1', mode);
    } catch {
      // ignore
    }
  }, []);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobileRightDrawerOpen, setMobileRightDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [pwaModalOpen, setPwaModalOpen] = useState(false);
  const [pushModalOpen, setPushModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);

  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [newItemDefaults, setNewItemDefaults] = useState<ItemModalDefaults | null>(null);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editingEventOccurrenceDate, setEditingEventOccurrenceDate] = useState<string | null>(null);
  const [newEventDate, setNewEventDate] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationHistoryEntry[]>(() => api.readLocalNotifications());

  const firedRemindersRef = useRef<Set<string>>(new Set());
  const undoStackRef = useRef<HistoryEntry[]>([]);
  const redoStackRef = useRef<HistoryEntry[]>([]);
  const isReplayingRef = useRef(false);
  const reconnectingRef = useRef(false);

  const anyModalOpen =
    searchOpen ||
    editingItemId !== null ||
    newItemDefaults !== null ||
    editingEventId !== null ||
    newEventDate !== null ||
    pwaModalOpen ||
    pushModalOpen ||
    importModalOpen;
  const anyModalOpenRef = useRef(anyModalOpen);
  anyModalOpenRef.current = anyModalOpen;

  const pushHistory = useCallback((entry: HistoryEntry) => {
    if (isReplayingRef.current) return;
    undoStackRef.current.push(entry);
    if (undoStackRef.current.length > MAX_HISTORY) {
      undoStackRef.current.shift();
    }
    redoStackRef.current = [];
  }, []);

  const unreadNotificationCount = useMemo(
    () => notifications.reduce((acc, n) => (n.read ? acc : acc + 1), 0),
    [notifications]
  );

  useEffect(() => {
    api.writeLocalNotifications(notifications);
  }, [notifications]);

  const refreshNotifications = useCallback(async () => {
    const list = await api.listNotifications();
    setNotifications(list);
  }, []);

  const recordNotification = useCallback(
    async (input: {
      id?: string;
      title: string;
      body?: string;
      source?: NotificationSource;
      itemId?: string | null;
      url?: string;
    }) => {
      const created = await api.createNotificationEntry(input);
      setNotifications((prev) => {
        if (prev.some((n) => n.id === created.id)) return prev;
        return [created, ...prev].slice(0, 60);
      });
    },
    []
  );

  const markNotificationRead = useCallback(async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    await api.markNotificationRead(id).catch(() => {});
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => (n.read ? n : { ...n, read: true })));
    await api.markAllNotificationsRead().catch(() => {});
  }, []);

  const dismissToast = useCallback((id: string) => {
    console.log('[Workspace] dismissToast chamado', id);
    setToasts((prev) => {
      const next = prev.map((t) => (t.id === id ? { ...t, leaving: true } : t));
      console.log('[Workspace] toasts após dismiss (leaving):', next.length);
      return next;
    });
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const delay = reduced ? 0 : 150;
    const timer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, delay);
    return () => window.clearTimeout(timer);
  }, []);

  const notify = useCallback(
    (title: string, subtitle?: string, tone: ToastItem['tone'] = 'default', action?: ToastAction) => {
      const id = uid('toast');
      setToasts((prev) => [...prev, { id, title, subtitle, tone, action }]);
      if (tone !== 'error') {
        const reduced =
          typeof window !== 'undefined' &&
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const exitDelay = reduced ? 0 : 150;
        const autoDismissMs = action ? TOAST_ACTION_AUTO_DISMISS_MS : TOAST_AUTO_DISMISS_MS;
        setTimeout(() => {
          setToasts((prev) =>
            prev.map((t) => (t.id === id ? { ...t, leaving: true } : t))
          );
        }, autoDismissMs - exitDelay);
        setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, autoDismissMs);
      }
    },
    []
  );

  const restoreNotificationEntries = useCallback(async (entries: NotificationHistoryEntry[]) => {
    if (entries.length === 0) return;
    await Promise.all(
      entries.map((entry) =>
        api
          .createNotificationEntry({
            id: entry.id,
            title: entry.title,
            body: entry.body,
            source: entry.source,
            itemId: entry.itemId,
            url: entry.url,
            read: entry.read,
            createdAt: entry.createdAt
          })
          .catch(() => {})
      )
    );
  }, []);

  const deleteNotificationEntry = useCallback(
    async (id: string) => {
      const target = notifications.find((n) => n.id === id);
      if (!target) return;
      const index = notifications.findIndex((n) => n.id === id);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      await api.deleteNotificationEntry(id).catch(() => {});
      notify('Notificação removida', target.title, 'default', {
        label: 'Desfazer',
        onClick: () => {
          setNotifications((prev) => {
            if (prev.some((n) => n.id === target.id)) return prev;
            const next = [...prev];
            next.splice(Math.min(Math.max(0, index), next.length), 0, target);
            return next.slice(0, 60);
          });
          void restoreNotificationEntries([target]);
        }
      });
    },
    [notifications, notify, restoreNotificationEntries]
  );

  const clearNotificationHistory = useCallback(async () => {
    if (notifications.length === 0) return;
    const previous = notifications;
    setNotifications([]);
    await api.clearNotificationHistory().catch(() => {});
    notify(
      'Histórico de notificações limpo',
      `${previous.length} ${previous.length === 1 ? 'notificação removida' : 'notificações removidas'}`,
      'default',
      {
        label: 'Desfazer',
        onClick: () => {
          setNotifications((prev) => {
            const existingIds = new Set(prev.map((n) => n.id));
            const merged = [...prev, ...previous.filter((n) => !existingIds.has(n.id))];
            return merged.slice(0, 60);
          });
          void restoreNotificationEntries(previous);
        }
      }
    );
  }, [notifications, notify, restoreNotificationEntries]);

  const resetDemoData = useCallback(() => {
    const fresh = resetDemoLocal();
    setSnapshot(fresh);
    setEditingItemId(null);
    setNewItemDefaults(null);
    setEditingEventId(null);
    setEditingEventOccurrenceDate(null);
    setNewEventDate(null);
    undoStackRef.current = [];
    redoStackRef.current = [];
    firedRemindersRef.current.clear();
    notify('Dados de exemplo restaurados', 'Ambiente de demonstração reiniciado', 'success');
  }, [notify]);

  const updateCalendarLayer = useCallback(
    (id: CalendarLayerId, name: string, color: string) => {
      setCalendarLayers((prev) => {
        const next = {
          ...prev,
          [id]: { id, name: name.trim() || DEFAULT_CALENDAR_LAYERS[id].name, color }
        };
        try {
          localStorage.setItem('lp_agenda_calendar_layers_v1', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      const syncedTypeKey: ItemTypeKey | null =
        id === 'events' ? 'event' : id === 'reminders' ? 'task' : id === 'projects' ? 'project' : null;
      if (syncedTypeKey) {
        setTypeColors((prev) => {
          const next = { ...prev, [syncedTypeKey]: color };
          try {
            localStorage.setItem('lp_agenda_type_colors_v1', JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
      }
      notify('Calendário atualizado', name.trim() || DEFAULT_CALENDAR_LAYERS[id].name, 'success');
    },
    [notify]
  );

  const setTypeColor = useCallback((type: ItemTypeKey, color: string) => {
    setTypeColors((prev) => {
      const next = { ...prev, [type]: color };
      try {
        localStorage.setItem('lp_agenda_type_colors_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    const syncedLayerId: CalendarLayerId =
      type === 'event' ? 'events' : type === 'task' ? 'reminders' : 'projects';
    setCalendarLayers((prev) => {
      const next = {
        ...prev,
        [syncedLayerId]: { ...prev[syncedLayerId], color }
      };
      try {
        localStorage.setItem('lp_agenda_calendar_layers_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('theme-switching');
    root.setAttribute('data-theme', theme);
    localStorage.setItem('lp_agenda_theme', theme);
    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', theme === 'light' ? '#ffffff' : '#111113');
    }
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

  const notifyLocalFallback = useCallback(
    (isRetry = false) => {
      if (isBootstrapAuthRequired()) {
        notify('Autenticação necessária', 'Faça login no Cloudflare Access para usar o banco D1.', 'error', {
          label: 'Entrar no Access',
          onClick: () => {
            window.location.assign('/api/login');
          }
        });
        return;
      }
      notify(
        isRetry ? 'Ainda sem conexão com o D1' : 'Sem conexão com o Cloudflare D1',
        getLastBootstrapError() || 'Exibindo dados salvos no navegador.',
        'error',
        {
          label: 'Tentar D1',
          onClick: () => {
            void reconnectD1Ref.current?.(true);
          }
        }
      );
    },
    [notify]
  );

  const reconnectD1Ref = useRef<((manual?: boolean) => Promise<void>) | null>(null);
  const lastSyncAtRef = useRef<number>(0);

  const refreshWorkspace = useCallback(
    async (options?: { silent?: boolean }) => {
      if (reconnectingRef.current) return;
      reconnectingRef.current = true;
      if (!options?.silent) setRefreshing(true);
      try {
        const data = await api.bootstrap();
        const demo = isDemoModeClient();
        const mode = getBackendMode();
        setIsDemoMode(demo);
        setBackendMode(mode);
        if (mode === 'd1' || mode === 'demo') {
          lastSyncAtRef.current = Date.now();
          setSnapshot(data);
          void refreshNotifications();
          if (!options?.silent) {
            notify('Dados atualizados', mode === 'd1' ? 'Sincronizado com a nuvem.' : 'Modo demonstração atualizado.', 'success');
          }
        } else if (!options?.silent && mode === 'local') {
          notifyLocalFallback(true);
        }
      } finally {
        reconnectingRef.current = false;
        if (!options?.silent) setRefreshing(false);
      }
    },
    [notify, notifyLocalFallback]
  );

  const reconnectD1 = useCallback(
    async (manual = false) => {
      await refreshWorkspace({ silent: !manual });
    },
    [refreshWorkspace]
  );
  reconnectD1Ref.current = reconnectD1;

  useEffect(() => {
    let active = true;
    api.bootstrap().then((data) => {
      if (!active) return;
      const demo = isDemoModeClient();
      const mode = getBackendMode();
      setIsDemoMode(demo);
      setBackendMode(mode);
      setSnapshot(data);
      lastSyncAtRef.current = Date.now();
      setLoading(false);
      void refreshNotifications();
      if (!demo && mode === 'local') {
        notifyLocalFallback(false);
      }
    });
    return () => {
      active = false;
    };
  }, [notifyLocalFallback]);

  useEffect(() => {
    if (loading || isDemoMode) return;
    const AUTO_SYNC_COOLDOWN_MS = 8000;

    const triggerSync = (force = false) => {
      if (backendMode === 'local') {
        void reconnectD1(false);
        return;
      }
      if (document.querySelector('.modal-backdrop')) return;
      const now = Date.now();
      if (!force && now - lastSyncAtRef.current < AUTO_SYNC_COOLDOWN_MS) return;
      void refreshWorkspace({ silent: true });
    };

    const onOnline = () => {
      triggerSync(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerSync(false);
      }
    };
    const onFocus = () => {
      if (backendMode === 'd1') {
        triggerSync(false);
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [loading, isDemoMode, backendMode, reconnectD1, refreshWorkspace]);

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
        const triggerIso = item.reminderAllDay ? `${item.reminderAt.slice(0, 10)}T09:00` : item.reminderAt;
        const reminderKey = `${item.id}_${triggerIso}`;
        if (firedRemindersRef.current.has(reminderKey)) continue;
        const ts = new Date(triggerIso).getTime();
        if (!Number.isNaN(ts) && ts <= now && now - ts < 60000 * 5) {
          firedRemindersRef.current.add(reminderKey);
          notify(`Lembrete: ${item.title}`, 'Horário agendado atingido', 'success');
          void recordNotification({
            title: item.title,
            body: 'Horário agendado atingido',
            source: 'reminder',
            itemId: item.id,
            url: `/?item=${encodeURIComponent(item.id)}`
          });
          if ('Notification' in window && Notification.permission === 'granted') {
            const title = item.title;
            const options: NotificationOptions = {
              icon: '/icons/icon-192.png',
              tag: `reminder-${item.id}`,
              data: { url: `/?item=${encodeURIComponent(item.id)}` }
            };
            if ('serviceWorker' in navigator) {
              void navigator.serviceWorker
                .getRegistration()
                .then((reg) => {
                  if (reg) return reg.showNotification(title, options);
                  new Notification(title, options);
                })
                .catch(() => {
                  // ignore
                });
            } else {
              try {
                new Notification(title, options);
              } catch {
                // ignore
              }
            }
          }
        }
      }
    };
    const timer = setInterval(checkDue, 30000);
    return () => clearInterval(timer);
  }, [snapshot.items, notify]);

  // Sync PWA app icon badge with overdue reminders count (iOS 16.4+ / Android / Desktop)
  useEffect(() => {
    if (loading) return;
    const nav = navigator as Navigator & {
      setAppBadge?: (contents?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (!nav.setAppBadge && !nav.clearAppBadge) return;
    const overdueCount = snapshot.items.filter((i) => isOverdue(i)).length;
    if (overdueCount > 0 && nav.setAppBadge) {
      void nav.setAppBadge(overdueCount).catch(() => {});
    } else if (overdueCount === 0 && nav.clearAppBadge) {
      void nav.clearAppBadge().catch(() => {});
    }
  }, [loading, snapshot.items]);

  const undo = useCallback(async () => {
    if (isReplayingRef.current) return;
    const entry = undoStackRef.current.pop();
    if (!entry) {
      notify('Nada para desfazer');
      return;
    }
    isReplayingRef.current = true;
    try {
      await entry.undo();
      redoStackRef.current.push(entry);
      notify('Desfeito', entry.label);
    } finally {
      isReplayingRef.current = false;
    }
  }, [notify]);

  const redo = useCallback(async () => {
    if (isReplayingRef.current) return;
    const entry = redoStackRef.current.pop();
    if (!entry) {
      notify('Nada para refazer');
      return;
    }
    isReplayingRef.current = true;
    try {
      await entry.redo();
      undoStackRef.current.push(entry);
      notify('Refeito', entry.label);
    } finally {
      isReplayingRef.current = false;
    }
  }, [notify]);

  // Global Ctrl+Z / Ctrl+Y for all text inputs, descriptions and comments
  useEffect(() => installGlobalTextUndoRedo(), []);

  // Global Ctrl+Z / Cmd+Z and Ctrl+Y / Cmd+Y shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const key = e.key.toLowerCase();
      if (e.key === 'Escape') {
        setSearchOpen(false);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const isEditable =
          target !== null &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable);
        if (isEditable || anyModalOpenRef.current) return;

        if (key === 'z' && !e.shiftKey) {
          e.preventDefault();
          void undo();
        } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
          e.preventDefault();
          void redo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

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

  const openEventModal = useCallback((id: string, occurrenceDate?: string) => {
    setNewEventDate(null);
    setEditingEventId(id);
    setEditingEventOccurrenceDate(occurrenceDate || null);
  }, []);

  const openNewEventModal = useCallback((date?: string) => {
    setEditingEventId(null);
    setEditingEventOccurrenceDate(null);
    setNewEventDate(date || new Date().toISOString().slice(0, 10));
  }, []);

  const closeEventModal = useCallback(() => {
    setEditingEventId(null);
    setEditingEventOccurrenceDate(null);
    setNewEventDate(null);
  }, []);

  const saveItem = useCallback(
    async (item: TaskItem, isNew: boolean, options?: { silent?: boolean }) => {
      const previous = isNew ? null : snapshot.items.find((x) => x.id === item.id) || null;
      let normalized: TaskItem = item.isProject
        ? { ...item, recurrence: 'none', recurrenceEnd: '' }
        : {
            ...item,
            recurrenceEnd: item.recurrence && item.recurrence !== 'none' ? item.recurrenceEnd || '' : ''
          };
      let advancedToDate: string | null = null;
      if (!isNew && previous && !previous.completed && normalized.completed) {
        const res = resolveTaskCompletion(normalized, true, snapshot.kanbanColumns);
        normalized = res.updated;
        advancedToDate = res.advancedToDate;
      }
      setSnapshot((prev) => ({
        ...prev,
        items: isNew ? [normalized, ...prev.items] : prev.items.map((x) => (x.id === normalized.id ? normalized : x))
      }));
      try {
        if (isNew) await api.createItem(normalized);
        else await api.updateItem(normalized);
      } catch {
        notify('Salvo localmente', 'Sem conexão com a API Cloudflare no momento');
      }
      pushHistory({
        label: isNew ? `Criar "${normalized.title}"` : `Editar "${normalized.title}"`,
        undo: async () => {
          if (isNew) {
            setSnapshot((prev) => ({ ...prev, items: prev.items.filter((x) => x.id !== normalized.id) }));
            await api.deleteItem(normalized.id).catch(() => {});
          } else if (previous) {
            setSnapshot((prev) => ({
              ...prev,
              items: prev.items.map((x) => (x.id === previous.id ? previous : x))
            }));
            await api.updateItem(previous).catch(() => {});
          }
        },
        redo: async () => {
          if (isNew) {
            setSnapshot((prev) => ({
              ...prev,
              items: prev.items.some((x) => x.id === normalized.id) ? prev.items : [normalized, ...prev.items]
            }));
            await api.createItem(normalized).catch(() => {});
          } else {
            setSnapshot((prev) => ({
              ...prev,
              items: prev.items.map((x) => (x.id === normalized.id ? normalized : x))
            }));
            await api.updateItem(normalized).catch(() => {});
          }
        }
      });
      if (advancedToDate) {
        notify('Próxima ocorrência agendada', `${normalized.title} · ${advancedToDate.split('-').reverse().join('/')}`, 'success');
      } else if (!options?.silent) {
        notify(isNew ? (normalized.isProject ? 'Projeto criado' : 'Tarefa criada') : 'Alterações salvas', normalized.title, 'success');
      }
    },
    [snapshot.items, snapshot.kanbanColumns, notify, pushHistory]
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
      pushHistory({
        label: `Excluir "${target.title}"`,
        undo: async () => {
          setSnapshot((prev) => ({
            ...prev,
            items: prev.items.some((x) => x.id === target.id) ? prev.items : [target, ...prev.items]
          }));
          await api.createItem(target).catch(() => {});
        },
        redo: async () => {
          setSnapshot((prev) => ({ ...prev, items: prev.items.filter((x) => x.id !== target.id) }));
          await api.deleteItem(target.id).catch(() => {});
        }
      });
      notify('Item excluído', target.title, 'default', {
        label: 'Desfazer',
        onClick: () => {
          setSnapshot((prev) => ({
            ...prev,
            items: prev.items.some((x) => x.id === target.id) ? prev.items : [target, ...prev.items]
          }));
          void api.createItem(target).catch(() => {});
        }
      });
    },
    [snapshot.items, notify, pushHistory]
  );

  const toggleItemCompleted = useCallback(
    async (id: string) => {
      const current = snapshot.items.find((x) => x.id === id);
      if (!current) return;
      const { updated, advancedToDate } = resolveTaskCompletion(current, !current.completed, snapshot.kanbanColumns);
      setSnapshot((prev) => ({
        ...prev,
        items: prev.items.map((x) => (x.id === id ? updated : x))
      }));
      try {
        await api.updateItem(updated);
      } catch {
        // ignore
      }
      pushHistory({
        label: advancedToDate
          ? `Avançar "${updated.title}"`
          : updated.completed
            ? `Concluir "${updated.title}"`
            : `Reabrir "${updated.title}"`,
        undo: async () => {
          setSnapshot((prev) => ({ ...prev, items: prev.items.map((x) => (x.id === id ? current : x)) }));
          await api.updateItem(current).catch(() => {});
        },
        redo: async () => {
          setSnapshot((prev) => ({ ...prev, items: prev.items.map((x) => (x.id === id ? updated : x)) }));
          await api.updateItem(updated).catch(() => {});
        }
      });
      if (advancedToDate) {
        notify(
          'Próxima ocorrência agendada',
          `${updated.title} · ${advancedToDate.split('-').reverse().join('/')}`,
          'success',
          { label: 'Desfazer', onClick: () => { void undo(); } }
        );
      } else {
        notify(
          updated.completed ? 'Tarefa concluída' : 'Tarefa reaberta',
          updated.title,
          updated.completed ? 'success' : 'default'
        );
      }
    },
    [snapshot.items, snapshot.kanbanColumns, notify, pushHistory, undo]
  );

  const toggleChecklistItemCompleted = useCallback(
    async (itemId: string, checklistId: string, checklistItemId: string) => {
      const current = snapshot.items.find((x) => x.id === itemId);
      if (!current) return;
      let toggledLabel = '';
      let nextDone = false;
      const updated: TaskItem = {
        ...current,
        checklists: (current.checklists || []).map((cl) =>
          cl.id === checklistId
            ? {
                ...cl,
                items: cl.items.map((ci) => {
                  if (ci.id !== checklistItemId) return ci;
                  toggledLabel = ci.text;
                  nextDone = !ci.done;
                  return { ...ci, done: nextDone };
                })
              }
            : cl
        )
      };
      if (!toggledLabel) return;
      setSnapshot((prev) => ({
        ...prev,
        items: prev.items.map((x) => (x.id === itemId ? updated : x))
      }));
      try {
        await api.updateItem(updated);
      } catch {
        // ignore
      }
      pushHistory({
        label: nextDone ? `Concluir "${toggledLabel}"` : `Reabrir "${toggledLabel}"`,
        undo: async () => {
          setSnapshot((prev) => ({ ...prev, items: prev.items.map((x) => (x.id === itemId ? current : x)) }));
          await api.updateItem(current).catch(() => {});
        },
        redo: async () => {
          setSnapshot((prev) => ({ ...prev, items: prev.items.map((x) => (x.id === itemId ? updated : x)) }));
          await api.updateItem(updated).catch(() => {});
        }
      });
      notify(nextDone ? 'Etapa concluída' : 'Etapa reaberta', toggledLabel, nextDone ? 'success' : 'default');
    },
    [snapshot.items, notify, pushHistory]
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
      pushHistory({
        label: updated.starred ? `Favoritar "${updated.title}"` : `Desfavoritar "${updated.title}"`,
        undo: async () => {
          setSnapshot((prev) => ({ ...prev, items: prev.items.map((x) => (x.id === id ? current : x)) }));
          await api.updateItem(current).catch(() => {});
        },
        redo: async () => {
          setSnapshot((prev) => ({ ...prev, items: prev.items.map((x) => (x.id === id ? updated : x)) }));
          await api.updateItem(updated).catch(() => {});
        }
      });
    },
    [snapshot.items, pushHistory]
  );

  const toggleEventStarred = useCallback(
    async (id: string) => {
      const current = snapshot.events.find((x) => x.id === id);
      if (!current) return;
      const updated: CalendarEvent = { ...current, starred: !current.starred };
      setSnapshot((prev) => ({
        ...prev,
        events: prev.events.map((x) => (x.id === id ? updated : x))
      }));
      try {
        await api.updateEvent(updated);
      } catch {
        // ignore
      }
      pushHistory({
        label: updated.starred ? `Favoritar "${updated.title}"` : `Desfavoritar "${updated.title}"`,
        undo: async () => {
          setSnapshot((prev) => ({ ...prev, events: prev.events.map((x) => (x.id === id ? current : x)) }));
          await api.updateEvent(current).catch(() => {});
        },
        redo: async () => {
          setSnapshot((prev) => ({ ...prev, events: prev.events.map((x) => (x.id === id ? updated : x)) }));
          await api.updateEvent(updated).catch(() => {});
        }
      });
    },
    [snapshot.events, pushHistory]
  );

  const moveItemToColumn = useCallback(
    async (itemId: string, colId: string) => {
      const current = snapshot.items.find((x) => x.id === itemId);
      if (!current || current.kanbanColumnId === colId) return;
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
      pushHistory({
        label: `Mover "${current.title}" no Quadro`,
        undo: async () => {
          setSnapshot((prev) => ({ ...prev, items: prev.items.map((x) => (x.id === itemId ? current : x)) }));
          await api.updateItem(current).catch(() => {});
        },
        redo: async () => {
          setSnapshot((prev) => ({ ...prev, items: prev.items.map((x) => (x.id === itemId ? updated : x)) }));
          await api.updateItem(updated).catch(() => {});
        }
      });
    },
    [snapshot.items, snapshot.kanbanColumns, pushHistory]
  );

  const reorderKanbanColumnItems = useCallback(
    async (colId: string, orderedIds: string[]) => {
      const targetCol = snapshot.kanbanColumns.find((c) => c.id === colId);
      const isDoneCol = Boolean(targetCol && targetCol.name.toLowerCase().includes('conclu'));
      const posById = new Map(orderedIds.map((id, idx) => [id, idx]));
      const changed: TaskItem[] = [];

      const nextItems = snapshot.items.map((item) => {
        const nextPos = posById.get(item.id);
        if (nextPos === undefined) return item;
        const movingAcross = item.kanbanColumnId !== colId;
        const nextCompleted = movingAcross
          ? isDoneCol
            ? true
            : item.completed && targetCol
              ? false
              : item.completed
          : item.completed;
        if (!movingAcross && item.kanbanPosition === nextPos) return item;
        const updated: TaskItem = {
          ...item,
          kanbanColumnId: colId,
          kanbanPosition: nextPos,
          completed: nextCompleted
        };
        changed.push(updated);
        return updated;
      });

      if (changed.length === 0) return;

      setSnapshot((prev) => ({
        ...prev,
        items: nextItems
      }));

      await Promise.all(changed.map((u) => api.updateItem(u).catch(() => {})));
    },
    [snapshot.items, snapshot.kanbanColumns]
  );

  const saveEvent = useCallback(
    async (ev: CalendarEvent, isNew: boolean, options?: { silent?: boolean }) => {
      const previous = isNew ? null : snapshot.events.find((x) => x.id === ev.id) || null;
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
      pushHistory({
        label: isNew ? `Agendar "${ev.title}"` : `Editar evento "${ev.title}"`,
        undo: async () => {
          if (isNew) {
            setSnapshot((prev) => ({ ...prev, events: prev.events.filter((x) => x.id !== ev.id) }));
            await api.deleteEvent(ev.id).catch(() => {});
          } else if (previous) {
            setSnapshot((prev) => ({
              ...prev,
              events: prev.events.map((x) => (x.id === previous.id ? previous : x))
            }));
            await api.updateEvent(previous).catch(() => {});
          }
        },
        redo: async () => {
          if (isNew) {
            setSnapshot((prev) => ({
              ...prev,
              events: prev.events.some((x) => x.id === ev.id) ? prev.events : [...prev.events, ev]
            }));
            await api.createEvent(ev).catch(() => {});
          } else {
            setSnapshot((prev) => ({
              ...prev,
              events: prev.events.map((x) => (x.id === ev.id ? ev : x))
            }));
            await api.updateEvent(ev).catch(() => {});
          }
        }
      });
      if (!options?.silent) {
        notify(isNew ? 'Evento agendado' : 'Evento atualizado', ev.title, 'success');
      }
    },
    [snapshot.events, notify, pushHistory]
  );

  const saveRecurringEvent = useCallback(
    async (
      sourceId: string,
      occurrenceDate: string,
      draft: CalendarEvent,
      scope: RecurrenceEditScope
    ) => {
      const source = snapshot.events.find((x) => x.id === sourceId);
      if (!source) return;

      const seriesId = source.recurrenceParentId || source.id;
      const family = snapshot.events.filter((x) => x.id === seriesId || x.recurrenceParentId === seriesId);
      const familyIds = new Set(family.map((x) => x.id));
      const baseFreq =
        (draft.recurrence && draft.recurrence !== 'none' ? draft.recurrence : undefined) ||
        family.find((x) => x.recurrence && x.recurrence !== 'none')?.recurrence ||
        'none';

      const applyFamilyMutation = async (
        nextFamily: CalendarEvent[],
        historyLabel: string,
        toastTitle: string,
        toastSubtitle: string
      ) => {
        const nextIds = new Set(nextFamily.map((x) => x.id));
        const toDelete = family.filter((x) => !nextIds.has(x.id));
        const toCreate = nextFamily.filter((x) => !familyIds.has(x.id));
        const toUpdate = nextFamily.filter((x) => familyIds.has(x.id));

        const commitState = (targetFamily: CalendarEvent[]) => {
          setSnapshot((prev) => ({
            ...prev,
            events: [...prev.events.filter((x) => !familyIds.has(x.id) && !nextIds.has(x.id)), ...targetFamily]
          }));
        };

        commitState(nextFamily);
        try {
          await Promise.all([
            ...toDelete.map((x) => api.deleteEvent(x.id)),
            ...toUpdate.map((x) => api.updateEvent(x)),
            ...toCreate.map((x) => api.createEvent(x))
          ]);
        } catch {
          // ignore
        }

        pushHistory({
          label: historyLabel,
          undo: async () => {
            commitState(family);
            await Promise.all([
              ...toCreate.map((x) => api.deleteEvent(x.id).catch(() => {})),
              ...toUpdate.map((x) => {
                const orig = family.find((f) => f.id === x.id);
                return orig ? api.updateEvent(orig).catch(() => {}) : Promise.resolve();
              }),
              ...toDelete.map((x) => api.createEvent(x).catch(() => {}))
            ]);
          },
          redo: async () => {
            commitState(nextFamily);
            await Promise.all([
              ...toDelete.map((x) => api.deleteEvent(x.id).catch(() => {})),
              ...toUpdate.map((x) => api.updateEvent(x).catch(() => {})),
              ...toCreate.map((x) => api.createEvent(x).catch(() => {}))
            ]);
          }
        });

        notify(toastTitle, toastSubtitle, 'success');
      };

      const draftSpanOffset =
        draft.endDate && draft.endDate > draft.date ? diffDaysBetween(draft.date, draft.endDate) : 0;

      if (scope === 'single') {
        const isSourceRecurring = Boolean(source.recurrence && source.recurrence !== 'none');
        if (!isSourceRecurring) {
          // Already a detached occurrence linked to the series: update in place
          const updatedSingle: CalendarEvent = {
            ...source,
            title: draft.title,
            description: draft.description,
            date: draft.date,
            endDate: draft.endDate || '',
            startTime: draft.startTime,
            endTime: draft.endTime,
            allDay: draft.allDay,
            color: draft.color,
            recurrence: 'none',
            recurrenceEnd: '',
            recurrenceExceptions: [],
            recurrenceParentId: seriesId
          };
          const nextFamily = family.map((x) => (x.id === source.id ? updatedSingle : x));
          await applyFamilyMutation(nextFamily, `Editar ocorrência "${updatedSingle.title}"`, 'Ocorrência atualizada', updatedSingle.title);
          return;
        }

        const nextExceptions = Array.from(new Set([...(source.recurrenceExceptions || []), occurrenceDate]));
        const updatedSource: CalendarEvent = { ...source, recurrenceExceptions: nextExceptions };
        const detached: CalendarEvent = {
          ...draft,
          id: uid('ev'),
          recurrence: 'none',
          recurrenceEnd: '',
          recurrenceExceptions: [],
          recurrenceParentId: seriesId
        };
        const nextFamily = [...family.map((x) => (x.id === source.id ? updatedSource : x)), detached];
        await applyFamilyMutation(nextFamily, `Editar ocorrência "${detached.title}"`, 'Ocorrência atualizada', detached.title);
        return;
      }

      if (scope === 'all') {
        const root = family.find((x) => x.id === seriesId) || source;
        const earliestDate = family.reduce((min, x) => (x.date < min ? x.date : min), root.date);
        const deltaDays = diffDaysBetween(occurrenceDate, draft.date);
        const shiftedStart = deltaDays !== 0 ? addDaysToDateStr(earliestDate, deltaDays) : earliestDate;
        const shiftedEnd = draftSpanOffset > 0 ? addDaysToDateStr(shiftedStart, draftSpanOffset) : '';
        const unified: CalendarEvent = {
          ...root,
          title: draft.title,
          description: draft.description,
          date: shiftedStart,
          endDate: shiftedEnd,
          startTime: draft.startTime,
          endTime: draft.endTime,
          allDay: draft.allDay,
          color: draft.color,
          recurrence: draft.recurrence || baseFreq,
          recurrenceEnd: draft.recurrenceEnd || '',
          recurrenceExceptions: [],
          recurrenceParentId: ''
        };
        await applyFamilyMutation([unified], `Editar série "${unified.title}"`, 'Série atualizada', unified.title);
        return;
      }

      // scope === 'following': keep earlier records before occurrenceDate, reabsorb everything >= occurrenceDate
      const prevEnd = addDaysToDateStr(occurrenceDate, -1);
      const preservedBefore: CalendarEvent[] = [];
      for (const member of family) {
        if (member.date >= occurrenceDate) continue; // reabsorbed into the new series
        const isRec = Boolean(member.recurrence && member.recurrence !== 'none');
        if (isRec && (!member.recurrenceEnd || member.recurrenceEnd >= occurrenceDate)) {
          preservedBefore.push({
            ...member,
            recurrenceEnd: prevEnd,
            recurrenceExceptions: (member.recurrenceExceptions || []).filter((d) => d < occurrenceDate)
          });
        } else {
          preservedBefore.push(member);
        }
      }

      const newEnd = draftSpanOffset > 0 ? addDaysToDateStr(draft.date, draftSpanOffset) : '';
      if (preservedBefore.length === 0) {
        // Nothing before occurrenceDate: reuse root record cleanly without creating extra fragments
        const root = family.find((x) => x.id === seriesId) || source;
        const unified: CalendarEvent = {
          ...root,
          title: draft.title,
          description: draft.description,
          date: draft.date,
          endDate: newEnd,
          startTime: draft.startTime,
          endTime: draft.endTime,
          allDay: draft.allDay,
          color: draft.color,
          recurrence: draft.recurrence || baseFreq,
          recurrenceEnd: draft.recurrenceEnd || '',
          recurrenceExceptions: [],
          recurrenceParentId: ''
        };
        await applyFamilyMutation([unified], `Editar série "${unified.title}"`, 'Série atualizada', unified.title);
        return;
      }

      const newSeries: CalendarEvent = {
        ...draft,
        id: uid('ev'),
        date: draft.date,
        endDate: newEnd,
        recurrence: draft.recurrence || baseFreq,
        recurrenceEnd: draft.recurrenceEnd || '',
        recurrenceExceptions: [],
        recurrenceParentId: seriesId
      };
      await applyFamilyMutation(
        [...preservedBefore, newSeries],
        `Editar próximos "${newSeries.title}"`,
        'Este e os próximos eventos atualizados',
        newSeries.title
      );
    },
    [snapshot.events, notify, pushHistory]
  );

  const deleteRecurringEvent = useCallback(
    async (sourceId: string, occurrenceDate: string, scope: RecurrenceEditScope) => {
      const source = snapshot.events.find((x) => x.id === sourceId);
      if (!source) return;

      const seriesId = source.recurrenceParentId || source.id;
      const family = snapshot.events.filter((x) => x.id === seriesId || x.recurrenceParentId === seriesId);
      const familyIds = new Set(family.map((x) => x.id));

      const applyDeleteMutation = async (
        nextFamily: CalendarEvent[],
        historyLabel: string,
        toastTitle: string
      ) => {
        const nextIds = new Set(nextFamily.map((x) => x.id));
        const toDelete = family.filter((x) => !nextIds.has(x.id));
        const toUpdate = nextFamily.filter((x) => familyIds.has(x.id));

        const commitState = (targetFamily: CalendarEvent[]) => {
          setSnapshot((prev) => ({
            ...prev,
            events: [...prev.events.filter((x) => !familyIds.has(x.id)), ...targetFamily]
          }));
        };

        commitState(nextFamily);
        try {
          await Promise.all([
            ...toDelete.map((x) => api.deleteEvent(x.id)),
            ...toUpdate.map((x) => api.updateEvent(x))
          ]);
        } catch {
          // ignore
        }

        const undoMutation = async () => {
          commitState(family);
          await Promise.all([
            ...toUpdate.map((x) => {
              const orig = family.find((f) => f.id === x.id);
              return orig ? api.updateEvent(orig).catch(() => {}) : Promise.resolve();
            }),
            ...toDelete.map((x) => api.createEvent(x).catch(() => {}))
          ]);
        };

        pushHistory({
          label: historyLabel,
          undo: undoMutation,
          redo: async () => {
            commitState(nextFamily);
            await Promise.all([
              ...toDelete.map((x) => api.deleteEvent(x.id).catch(() => {})),
              ...toUpdate.map((x) => api.updateEvent(x).catch(() => {}))
            ]);
          }
        });

        notify(toastTitle, source.title, 'default', {
          label: 'Desfazer',
          onClick: () => {
            void undoMutation();
          }
        });
      };

      if (scope === 'all') {
        await applyDeleteMutation([], `Excluir série "${source.title}"`, 'Série de eventos removida');
        return;
      }

      if (scope === 'single') {
        const isSourceRecurring = Boolean(source.recurrence && source.recurrence !== 'none');
        if (!isSourceRecurring) {
          const nextFamily = family.filter((x) => x.id !== source.id);
          await applyDeleteMutation(nextFamily, `Excluir ocorrência "${source.title}"`, 'Ocorrência removida');
          return;
        }
        const nextExceptions = Array.from(new Set([...(source.recurrenceExceptions || []), occurrenceDate]));
        const updatedSource: CalendarEvent = { ...source, recurrenceExceptions: nextExceptions };
        const nextFamily = family.map((x) => (x.id === source.id ? updatedSource : x));
        await applyDeleteMutation(nextFamily, `Excluir ocorrência "${source.title}"`, 'Ocorrência removida');
        return;
      }

      // scope === 'following'
      const prevEnd = addDaysToDateStr(occurrenceDate, -1);
      const nextFamily: CalendarEvent[] = [];
      for (const member of family) {
        if (member.date >= occurrenceDate) continue;
        const isRec = Boolean(member.recurrence && member.recurrence !== 'none');
        if (isRec && (!member.recurrenceEnd || member.recurrenceEnd >= occurrenceDate)) {
          nextFamily.push({
            ...member,
            recurrenceEnd: prevEnd,
            recurrenceExceptions: (member.recurrenceExceptions || []).filter((d) => d < occurrenceDate)
          });
        } else {
          nextFamily.push(member);
        }
      }
      await applyDeleteMutation(nextFamily, `Excluir próximos "${source.title}"`, 'Este e os próximos eventos removidos');
    },
    [snapshot.events, notify, pushHistory]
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
      pushHistory({
        label: `Excluir evento "${target.title}"`,
        undo: async () => {
          setSnapshot((prev) => ({
            ...prev,
            events: prev.events.some((x) => x.id === target.id) ? prev.events : [...prev.events, target]
          }));
          await api.createEvent(target).catch(() => {});
        },
        redo: async () => {
          setSnapshot((prev) => ({ ...prev, events: prev.events.filter((x) => x.id !== target.id) }));
          await api.deleteEvent(target.id).catch(() => {});
        }
      });
      notify('Evento removido', target.title, 'default', {
        label: 'Desfazer',
        onClick: () => {
          setSnapshot((prev) => ({
            ...prev,
            events: prev.events.some((x) => x.id === target.id) ? prev.events : [...prev.events, target]
          }));
          void api.createEvent(target).catch(() => {});
        }
      });
    },
    [snapshot.events, notify, pushHistory]
  );

  const clearAllItemsAndEvents = useCallback(async () => {
    const itemsCount = snapshot.items.length;
    const eventsCount = snapshot.events.length;
    if (itemsCount === 0 && eventsCount === 0) return;
    const previousItems = snapshot.items;
    const previousEvents = snapshot.events;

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

    const restore = async () => {
      setSnapshot((prev) => {
        const itemIds = new Set(prev.items.map((x) => x.id));
        const eventIds = new Set(prev.events.map((x) => x.id));
        return {
          ...prev,
          items: [...prev.items, ...previousItems.filter((x) => !itemIds.has(x.id))],
          events: [...prev.events, ...previousEvents.filter((x) => !eventIds.has(x.id))]
        };
      });
      await Promise.all([
        ...previousItems.map((item) => api.createItem(item).catch(() => {})),
        api.importEvents(previousEvents).catch(() => {})
      ]);
    };

    pushHistory({
      label: 'Limpar agenda',
      undo: restore,
      redo: async () => {
        setSnapshot((prev) => ({ ...prev, items: [], events: [] }));
        await api.clearAllItemsAndEvents().catch(() => {});
      }
    });

    const parts: string[] = [];
    if (itemsCount > 0) parts.push(`${itemsCount} ${itemsCount === 1 ? 'tarefa' : 'tarefas'}`);
    if (eventsCount > 0) parts.push(`${eventsCount} ${eventsCount === 1 ? 'evento' : 'eventos'}`);
    notify('Agenda limpa', `${parts.join(' e ')} removidos.`, 'default', {
      label: 'Desfazer',
      onClick: () => {
        void restore();
      }
    });
  }, [snapshot.items, snapshot.events, notify, pushHistory]);

  const createList = useCallback(
    async (name: string, color: string): Promise<TaskList> => {
      const list: TaskList = { id: uid('list'), name, color, position: snapshot.lists.length };
      setSnapshot((prev) => ({ ...prev, lists: [...prev.lists, list] }));
      try {
        await api.createList(list);
      } catch {
        // ignore
      }
      pushHistory({
        label: `Criar lista "${name}"`,
        undo: async () => {
          setSnapshot((prev) => ({ ...prev, lists: prev.lists.filter((l) => l.id !== list.id) }));
          await api.deleteList(list.id).catch(() => {});
        },
        redo: async () => {
          setSnapshot((prev) => ({
            ...prev,
            lists: prev.lists.some((l) => l.id === list.id) ? prev.lists : [...prev.lists, list]
          }));
          await api.createList(list).catch(() => {});
        }
      });
      notify('Lista personalizada criada', name, 'success');
      return list;
    },
    [snapshot.lists.length, notify, pushHistory]
  );

  const updateList = useCallback(
    async (list: TaskList) => {
      const previous = snapshot.lists.find((l) => l.id === list.id) || null;
      setSnapshot((prev) => ({
        ...prev,
        lists: prev.lists.map((l) => (l.id === list.id ? list : l))
      }));
      try {
        await api.updateList(list);
      } catch {
        // ignore
      }
      if (previous) {
        pushHistory({
          label: `Editar lista "${list.name}"`,
          undo: async () => {
            setSnapshot((prev) => ({ ...prev, lists: prev.lists.map((l) => (l.id === previous.id ? previous : l)) }));
            await api.updateList(previous).catch(() => {});
          },
          redo: async () => {
            setSnapshot((prev) => ({ ...prev, lists: prev.lists.map((l) => (l.id === list.id ? list : l)) }));
            await api.updateList(list).catch(() => {});
          }
        });
      }
      notify('Lista atualizada', list.name, 'success');
    },
    [snapshot.lists, notify, pushHistory]
  );

  const applyListOrder = useCallback((orderedIds: string[]) => {
    setSnapshot((prev) => {
      const byId = new Map(prev.lists.map((l) => [l.id, l]));
      const nextLists: TaskList[] = [];
      orderedIds.forEach((id, idx) => {
        const found = byId.get(id);
        if (found) {
          nextLists.push({ ...found, position: idx });
          byId.delete(id);
        }
      });
      byId.forEach((remaining) => {
        nextLists.push({ ...remaining, position: nextLists.length });
      });
      return { ...prev, lists: nextLists };
    });
  }, []);

  const reorderLists = useCallback(
    async (orderedIds: string[]) => {
      const previousIds = snapshot.lists.map((l) => l.id);
      if (previousIds.join(',') === orderedIds.join(',')) return;
      applyListOrder(orderedIds);
      try {
        await api.reorderLists(orderedIds);
      } catch {
        // ignore
      }
      pushHistory({
        label: 'Reordenar listas',
        undo: async () => {
          applyListOrder(previousIds);
          await api.reorderLists(previousIds).catch(() => {});
        },
        redo: async () => {
          applyListOrder(orderedIds);
          await api.reorderLists(orderedIds).catch(() => {});
        }
      });
    },
    [snapshot.lists, applyListOrder, pushHistory]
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
      const restore = async () => {
        setSnapshot((prev) => ({
          ...prev,
          lists: prev.lists.some((l) => l.id === targetList.id)
            ? prev.lists
            : [...prev.lists, targetList].sort((a, b) => a.position - b.position),
          items: prev.items.map((i) => (affectedItemIds.has(i.id) ? { ...i, listId: id } : i))
        }));
        await api.createList(targetList).catch(() => {});
      };
      pushHistory({
        label: `Excluir lista "${targetList.name}"`,
        undo: restore,
        redo: async () => {
          setSnapshot((prev) => ({
            ...prev,
            lists: prev.lists.filter((l) => l.id !== id),
            items: prev.items.map((i) => (i.listId === id ? { ...i, listId: '' } : i))
          }));
          await api.deleteList(id).catch(() => {});
        }
      });
      notify('Lista removida', targetList.name, 'default', {
        label: 'Desfazer',
        onClick: () => {
          void restore();
        }
      });
    },
    [snapshot.lists, snapshot.items, notify, pushHistory]
  );

  const createColumn = useCallback(
    async (name: string, color: string, showInTracking = false, showInAgenda = false): Promise<KanbanColumn> => {
      const col: KanbanColumn = {
        id: uid('col'),
        name,
        color,
        position: snapshot.kanbanColumns.length,
        showInTracking,
        showInAgenda
      };
      setSnapshot((prev) => ({ ...prev, kanbanColumns: [...prev.kanbanColumns, col] }));
      try {
        await api.createColumn(col);
      } catch {
        // ignore
      }
      pushHistory({
        label: `Criar coluna "${name}"`,
        undo: async () => {
          setSnapshot((prev) => ({ ...prev, kanbanColumns: prev.kanbanColumns.filter((c) => c.id !== col.id) }));
          await api.deleteColumn(col.id).catch(() => {});
        },
        redo: async () => {
          setSnapshot((prev) => ({
            ...prev,
            kanbanColumns: prev.kanbanColumns.some((c) => c.id === col.id) ? prev.kanbanColumns : [...prev.kanbanColumns, col]
          }));
          await api.createColumn(col).catch(() => {});
        }
      });
      notify('Coluna do Quadro criada', name, 'success');
      return col;
    },
    [snapshot.kanbanColumns.length, notify, pushHistory]
  );

  const updateColumn = useCallback(
    async (col: KanbanColumn) => {
      const previous = snapshot.kanbanColumns.find((c) => c.id === col.id) || null;
      setSnapshot((prev) => ({
        ...prev,
        kanbanColumns: prev.kanbanColumns.map((c) => (c.id === col.id ? col : c))
      }));
      try {
        await api.updateColumn(col);
      } catch {
        // ignore
      }
      if (previous) {
        pushHistory({
          label: `Editar coluna "${col.name}"`,
          undo: async () => {
            setSnapshot((prev) => ({
              ...prev,
              kanbanColumns: prev.kanbanColumns.map((c) => (c.id === previous.id ? previous : c))
            }));
            await api.updateColumn(previous).catch(() => {});
          },
          redo: async () => {
            setSnapshot((prev) => ({
              ...prev,
              kanbanColumns: prev.kanbanColumns.map((c) => (c.id === col.id ? col : c))
            }));
            await api.updateColumn(col).catch(() => {});
          }
        });
      }
      notify('Coluna do Quadro atualizada', col.name, 'success');
    },
    [snapshot.kanbanColumns, notify, pushHistory]
  );

  const deleteColumn = useCallback(
    async (id: string) => {
      if (snapshot.kanbanColumns.length <= 1) {
        notify('Mantenha pelo menos uma coluna no Quadro', undefined, 'error');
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
      const restore = async () => {
        setSnapshot((prev) => ({
          ...prev,
          kanbanColumns: prev.kanbanColumns.some((c) => c.id === targetCol.id)
            ? prev.kanbanColumns
            : [...prev.kanbanColumns, targetCol].sort((a, b) => a.position - b.position),
          items: prev.items.map((i) => (affectedItemIds.has(i.id) ? { ...i, kanbanColumnId: id } : i))
        }));
        await api.createColumn(targetCol).catch(() => {});
      };
      pushHistory({
        label: `Excluir coluna "${targetCol.name}"`,
        undo: restore,
        redo: async () => {
          setSnapshot((prev) => ({
            ...prev,
            kanbanColumns: prev.kanbanColumns.filter((c) => c.id !== id),
            items: prev.items.map((i) => (i.kanbanColumnId === id ? { ...i, kanbanColumnId: '' } : i))
          }));
          await api.deleteColumn(id).catch(() => {});
        }
      });
      notify('Coluna do Quadro removida', targetCol.name, 'default', {
        label: 'Desfazer',
        onClick: () => {
          void restore();
        }
      });
    },
    [snapshot.kanbanColumns, snapshot.items, notify, pushHistory]
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      loading,
      refreshing,
      refreshWorkspace,
      isDemoMode,
      resetDemoData,
      backendMode,
      lists: snapshot.lists,
      kanbanColumns: snapshot.kanbanColumns,
      items: snapshot.items,
      events: snapshot.events,
      theme,
      toggleTheme,
      weekStartsOn,
      setWeekStartsOn,
      calendarView,
      setCalendarView,
      calendarCursor,
      setCalendarCursor,
      showBrazilHolidays,
      setShowBrazilHolidays,
      holidaysVersion,
      showCalendarEvents,
      setShowCalendarEvents,
      showCalendarReminders,
      setShowCalendarReminders,
      showCalendarProjects,
      setShowCalendarProjects,
      calendarLayers,
      updateCalendarLayer,
      typeColors,
      setTypeColor,
      leftSidebarOpen,
      setLeftSidebarOpen,
      rightPanelOpen,
      setRightPanelOpen,
      rightPanelConfig,
      setRightPanelConfig,
      rightPanelSortBy,
      setRightPanelSortBy,
      mobileDrawerOpen,
      setMobileDrawerOpen,
      mobileRightDrawerOpen,
      setMobileRightDrawerOpen,
      searchOpen,
      setSearchOpen,
      pwaModalOpen,
      setPwaModalOpen,
      pushModalOpen,
      setPushModalOpen,
      importModalOpen,
      setImportModalOpen,
      syncModalOpen,
      setSyncModalOpen,
      editingItemId,
      newItemDefaults,
      openItemModal,
      openNewItemModal,
      closeItemModal,
      editingEventId,
      editingEventOccurrenceDate,
      newEventDate,
      openEventModal,
      openNewEventModal,
      closeEventModal,
      saveItem,
      deleteItem,
      toggleItemCompleted,
      toggleChecklistItemCompleted,
      toggleItemStarred,
      toggleEventStarred,
      moveItemToColumn,
      reorderKanbanColumnItems,
      saveEvent,
      saveRecurringEvent,
      importEvents,
      deleteEvent,
      deleteRecurringEvent,
      clearAllItemsAndEvents,
      createList,
      updateList,
      reorderLists,
      deleteList,
      createColumn,
      updateColumn,
      deleteColumn,
      undo,
      redo,
      toasts,
      notify,
      dismissToast,
      notifications,
      unreadNotificationCount,
      refreshNotifications,
      recordNotification,
      markNotificationRead,
      markAllNotificationsRead,
      deleteNotificationEntry,
      clearNotificationHistory
    }),
    [
      loading, refreshing, refreshWorkspace, isDemoMode, backendMode, resetDemoData, snapshot, theme, toggleTheme, weekStartsOn, setWeekStartsOn, calendarView, setCalendarView, calendarCursor, showBrazilHolidays, setShowBrazilHolidays, holidaysVersion, showCalendarEvents, setShowCalendarEvents, showCalendarReminders, setShowCalendarReminders, showCalendarProjects, setShowCalendarProjects, calendarLayers, updateCalendarLayer, typeColors, setTypeColor, leftSidebarOpen, setLeftSidebarOpen, rightPanelOpen, setRightPanelOpen, rightPanelConfig, setRightPanelConfig, rightPanelSortBy, setRightPanelSortBy, mobileDrawerOpen, mobileRightDrawerOpen, searchOpen, pwaModalOpen, pushModalOpen, importModalOpen, syncModalOpen,
      editingItemId, newItemDefaults, openItemModal, openNewItemModal, closeItemModal,
      editingEventId, editingEventOccurrenceDate, newEventDate, openEventModal, openNewEventModal, closeEventModal,
      saveItem, deleteItem, toggleItemCompleted, toggleChecklistItemCompleted, toggleItemStarred, toggleEventStarred, moveItemToColumn, reorderKanbanColumnItems, saveEvent, saveRecurringEvent, importEvents, deleteEvent, deleteRecurringEvent,
      clearAllItemsAndEvents,
      createList, updateList, reorderLists, deleteList, createColumn, updateColumn, deleteColumn, undo, redo, toasts, notify, dismissToast,
      notifications, unreadNotificationCount, refreshNotifications, recordNotification, markNotificationRead, markAllNotificationsRead, deleteNotificationEntry, clearNotificationHistory
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
