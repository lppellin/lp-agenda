import type { KanbanColumn, TaskItem } from '../../shared/types.ts';
import { getReminderSortTimestamp, isOverdue } from './dates.ts';

export interface TrackingColumnGroup {
  column: KanbanColumn;
  items: TaskItem[];
}

export interface TrackingData {
  overdueItems: TaskItem[];
  columnGroups: TrackingColumnGroup[];
  totalTrackedItems: number;
}

export function normalizeKanbanColumnTracking(
  col: Omit<KanbanColumn, 'showInTracking'> & { showInTracking?: boolean; showInAgenda?: boolean }
): KanbanColumn {
  return {
    ...col,
    showInTracking:
      typeof col.showInTracking === 'boolean'
        ? col.showInTracking
        : col.id === 'col_todo' ||
          col.id === 'col_doing' ||
          /a fazer|em andamento/i.test(col.name || ''),
    showInAgenda:
      typeof col.showInAgenda === 'boolean'
        ? col.showInAgenda
        : col.id === 'col_doing' || /em andamento/i.test(col.name || '')
  };
}

function compareTrackedItems(a: TaskItem, b: TaskItem): number {
  const aTs = getReminderSortTimestamp(a);
  const bTs = getReminderSortTimestamp(b);
  if (aTs !== bTs) return aTs - bTs;
  if (a.isProject !== b.isProject) {
    return (b.isProject ? 1 : 0) - (a.isProject ? 1 : 0);
  }
  return a.kanbanPosition - b.kanbanPosition;
}

export function buildTrackingData(items: TaskItem[], kanbanColumns: KanbanColumn[]): TrackingData {
  const overdueItems = items
    .filter((i) => isOverdue(i))
    .sort((a, b) => getReminderSortTimestamp(a) - getReminderSortTimestamp(b));

  const overdueIds = new Set(overdueItems.map((i) => i.id));
  const openNonOverdue = items.filter((i) => !i.completed && !overdueIds.has(i.id));

  const columnGroups: TrackingColumnGroup[] = kanbanColumns
    .filter((col) => col.showInTracking)
    .map((column) => ({
      column,
      items: openNonOverdue
        .filter((item) => item.kanbanColumnId === column.id)
        .sort(compareTrackedItems)
    }));

  const totalTrackedItems = columnGroups.reduce((sum, group) => sum + group.items.length, 0);

  return { overdueItems, columnGroups, totalTrackedItems };
}
