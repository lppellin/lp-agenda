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
  position: number;
  showInTracking: boolean;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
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
  { id: 'indigo', name: 'Índigo', hex: '#4f46e5' },
  { id: 'violet', name: 'Roxo', hex: '#7c3aed' },
  { id: 'pink', name: 'Rosa', hex: '#db2777' },
  { id: 'rose', name: 'Coral', hex: '#e11d48' },
  { id: 'orange', name: 'Laranja', hex: '#ea580c' },
  { id: 'amber', name: 'Âmbar', hex: '#d97706' },
  { id: 'lime', name: 'Lima', hex: '#65a30d' },
  { id: 'emerald', name: 'Verde', hex: '#059669' },
  { id: 'teal', name: 'Turquesa', hex: '#0d9488' },
  { id: 'cyan', name: 'Ciano', hex: '#0891b2' },
  { id: 'slate', name: 'Grafite', hex: '#475569' }
] as const;
