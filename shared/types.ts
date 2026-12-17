export interface TaskList {
  id: string;
  name: string;
  color: string;
  position: number;
}

export interface KanbanColumn {
  id: string;
  name: string;
  color: string;
  bgColor?: string;
  position: number;
  showInTracking: boolean;
  showInAgenda?: boolean;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
  reminderEnabled?: boolean;
  reminderAt?: string;
  reminderAllDay?: boolean;
  position?: number;
  createdAt?: string;
}

export interface Checklist {
  id: string;
  title: string;
  items: ChecklistItem[];
}

export interface ItemComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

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
  color?: string;
  checklists: Checklist[];
  comments: ItemComment[];
  createdAt: string;
}

export type RecurrenceFreq = 'none' | 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'yearly' | 'weekdays';
export type RecurrenceEditScope = 'single' | 'following' | 'all';

export interface CalendarEvent {
  id: string;
  title: string;
  description: string;
  date: string; // YYYY-MM-DD (start date)
  endDate?: string; // optional inclusive YYYY-MM-DD for multi-day events
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  allDay: boolean;
  color: string;
  starred: boolean;
  recurrence?: RecurrenceFreq;
  recurrenceEnd?: string; // optional inclusive YYYY-MM-DD
  recurrenceExceptions?: string[]; // skipped YYYY-MM-DD dates
  recurrenceParentId?: string;
}

export interface WorkspaceSnapshot {
  lists: TaskList[];
  kanbanColumns: KanbanColumn[];
  items: TaskItem[];
  events: CalendarEvent[];
}

export interface SearchHit {
  type: 'item' | 'event' | 'list' | 'column';
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  color?: string;
  overdue?: boolean;
}

export type NotificationSource = 'reminder' | 'push_test';

export interface NotificationHistoryEntry {
  id: string;
  title: string;
  body: string;
  source: NotificationSource;
  itemId?: string | null;
  url: string;
  read: boolean;
  createdAt: string;
}

export const COLOR_PALETTE = [
  { id: 'blue', name: 'Azul', hex: '#2563eb' },
  { id: 'cyan', name: 'Ciano', hex: '#06b6d4' },
  { id: 'indigo', name: 'Índigo', hex: '#4f46e5' },
  { id: 'violet', name: 'Roxo', hex: '#7c3aed' },
  { id: 'pink', name: 'Rosa', hex: '#ec4899' },
  { id: 'red', name: 'Vermelho', hex: '#dc2626' },
  { id: 'orange', name: 'Laranja', hex: '#f97316' },
  { id: 'yellow', name: 'Amarelo', hex: '#eab308' },
  { id: 'lime', name: 'Lima', hex: '#84cc16' },
  { id: 'emerald', name: 'Verde', hex: '#16a34a' },
  { id: 'brown', name: 'Marrom', hex: '#92400e' },
  { id: 'slate', name: 'Grafite', hex: '#64748b' }
] as const;

export type ItemTypeKey = 'event' | 'task' | 'project';

export interface TypeColorConfig {
  event: string;
  task: string;
  project: string;
}

export const DEFAULT_TYPE_COLORS: TypeColorConfig = {
  event: '#eab308',
  task: '#f97316',
  project: '#64748b'
};

export function getItemEffectiveColor(
  item: Pick<TaskItem, 'isProject' | 'color'>,
  typeColors: TypeColorConfig
): string {
  const custom = item.color?.trim();
  if (custom) return custom;
  return item.isProject ? typeColors.project : typeColors.task;
}

export function getEventEffectiveColor(
  ev: Pick<CalendarEvent, 'color'>,
  typeColors: TypeColorConfig
): string {
  const custom = ev.color?.trim();
  return custom || typeColors.event;
}
