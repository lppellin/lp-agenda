export type Priority = 'low' | 'medium' | 'high';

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
  priority: Priority;
  reminderEnabled: boolean;
  reminderAt: string;
  listId: string;
  kanbanColumnId: string;
  kanbanPosition: number;
  tags: string[];
  checklists: Checklist[];
  comments: ItemComment[];
  createdAt: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  allDay: boolean;
  color: string;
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

export const COLOR_PALETTE = [
  { id: 'blue', name: 'Azul', hex: '#2563eb' },
  { id: 'emerald', name: 'Verde', hex: '#059669' },
  { id: 'amber', name: 'Âmbar', hex: '#d97706' },
  { id: 'rose', name: 'Coral', hex: '#e11d48' },
  { id: 'cyan', name: 'Ciano', hex: '#0891b2' },
  { id: 'slate', name: 'Grafite', hex: '#475569' }
] as const;

export const AVAILABLE_TAGS = [
  { id: 'urgente', label: 'Urgente', hex: '#be123c' },
  { id: 'dev', label: 'Dev', hex: '#1d4ed8' },
  { id: 'design', label: 'Design', hex: '#0e7490' },
  { id: 'cloudflare', label: 'Cloudflare', hex: '#b45309' },
  { id: 'pessoal', label: 'Pessoal', hex: '#047857' },
  { id: 'financeiro', label: 'Financeiro', hex: '#475569' }
] as const;
