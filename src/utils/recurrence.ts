import type { CalendarEvent, ChecklistItem, KanbanColumn, RecurrenceFreq, TaskItem } from '../../shared/types.ts';
import { getChecklistItemReminderStatus, getReminderSortTimestamp, pad } from './dates.ts';
import { stripMarkdown } from './markdown.ts';

export interface ExpandedCalendarEvent extends CalendarEvent {
  sourceId: string;
  occurrenceDate: string; // start date of this occurrence (YYYY-MM-DD)
  isRecurringInstance: boolean;
  spanDayIndex: number; // 1-based day within multi-day span
  spanTotalDays: number; // total days in span (>= 1)
}

export const RECURRENCE_OPTIONS: ReadonlyArray<{ value: RecurrenceFreq; label: string }> = [
  { value: 'none', label: 'Não se repete' },
  { value: 'daily', label: 'Todos os dias' },
  { value: 'weekdays', label: 'Dias úteis (Seg a Sex)' },
  { value: 'weekly', label: 'Toda semana' },
  { value: 'biweekly', label: 'A cada 2 semanas' },
  { value: 'monthly', label: 'Todo mês' },
  { value: 'yearly', label: 'Todo ano' }
];

export function getRecurrenceLabel(freq?: RecurrenceFreq): string {
  return RECURRENCE_OPTIONS.find((o) => o.value === (freq || 'none'))?.label || 'Não se repete';
}

export function isRecurringEvent(ev: Pick<CalendarEvent, 'recurrence'>): boolean {
  return Boolean(ev.recurrence && ev.recurrence !== 'none');
}

export function isRecurringTask(item: Pick<TaskItem, 'isProject' | 'recurrence'>): boolean {
  if (item.isProject) return false;
  return Boolean(item.recurrence && item.recurrence !== 'none');
}

function parseDateParts(dateStr: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function daysInMonth(year: number, month1Based: number): number {
  return new Date(year, month1Based, 0).getDate();
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const parts = parseDateParts(dateStr);
  if (!parts) return dateStr;
  const d = new Date(parts[0], parts[1] - 1, parts[2] + days);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function diffDaysBetween(fromDateStr: string, toDateStr: string): number {
  const a = parseDateParts(fromDateStr);
  const b = parseDateParts(toDateStr);
  if (!a || !b) return 0;
  const utcA = Date.UTC(a[0], a[1] - 1, a[2]);
  const utcB = Date.UTC(b[0], b[1] - 1, b[2]);
  return Math.round((utcB - utcA) / 86400000);
}

export function getEventSpanDays(ev: Pick<CalendarEvent, 'date' | 'endDate'>): number {
  if (!ev.endDate || ev.endDate <= ev.date) return 1;
  return Math.max(1, diffDaysBetween(ev.date, ev.endDate) + 1);
}

export function getEffectiveEndDate(ev: Pick<CalendarEvent, 'date' | 'endDate'>): string {
  return ev.endDate && ev.endDate >= ev.date ? ev.endDate : ev.date;
}

export function matchesRecurrenceDate(
  startDateStr: string,
  targetDateStr: string,
  freq: RecurrenceFreq = 'none',
  recurrenceEnd?: string,
  exceptions?: string[]
): boolean {
  if (freq === 'none') {
    return startDateStr === targetDateStr;
  }

  if (targetDateStr < startDateStr) return false;
  if (recurrenceEnd && targetDateStr > recurrenceEnd) return false;
  if (exceptions && exceptions.includes(targetDateStr)) return false;

  const startParts = parseDateParts(startDateStr);
  const targetParts = parseDateParts(targetDateStr);
  if (!startParts || !targetParts) return false;

  if (freq === 'daily') return true;

  const startDate = new Date(startParts[0], startParts[1] - 1, startParts[2]);
  const targetDate = new Date(targetParts[0], targetParts[1] - 1, targetParts[2]);

  if (freq === 'weekdays') {
    const dow = targetDate.getDay();
    return dow >= 1 && dow <= 5;
  }

  if (freq === 'weekly') {
    return targetDate.getDay() === startDate.getDay();
  }

  if (freq === 'biweekly') {
    if (targetDate.getDay() !== startDate.getDay()) return false;
    const diff = diffDaysBetween(startDateStr, targetDateStr);
    return diff >= 0 && Math.round(diff / 7) % 2 === 0;
  }

  if (freq === 'monthly') {
    const expectedDay = Math.min(startParts[2], daysInMonth(targetParts[0], targetParts[1]));
    return targetParts[2] === expectedDay;
  }

  if (freq === 'yearly') {
    if (targetParts[1] !== startParts[1]) return false;
    const expectedDay = Math.min(startParts[2], daysInMonth(targetParts[0], targetParts[1]));
    return targetParts[2] === expectedDay;
  }

  return false;
}

export function getNextOccurrenceDateStr(
  currentDateStr: string,
  freq: RecurrenceFreq = 'none',
  recurrenceEnd?: string
): string | null {
  if (!freq || freq === 'none') return null;
  const parts = parseDateParts(currentDateStr);
  if (!parts) return null;

  const [year, month, day] = parts;
  let next: string;

  if (freq === 'daily') {
    next = addDaysToDateStr(currentDateStr, 1);
  } else if (freq === 'weekdays') {
    const d = new Date(year, month - 1, day);
    do {
      d.setDate(d.getDate() + 1);
    } while (d.getDay() === 0 || d.getDay() === 6);
    next = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  } else if (freq === 'weekly') {
    next = addDaysToDateStr(currentDateStr, 7);
  } else if (freq === 'biweekly') {
    next = addDaysToDateStr(currentDateStr, 14);
  } else if (freq === 'monthly') {
    const nextYear = month === 12 ? year + 1 : year;
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextDay = Math.min(day, daysInMonth(nextYear, nextMonth));
    next = `${nextYear}-${pad(nextMonth)}-${pad(nextDay)}`;
  } else if (freq === 'yearly') {
    const nextYear = year + 1;
    const nextDay = Math.min(day, daysInMonth(nextYear, month));
    next = `${nextYear}-${pad(month)}-${pad(nextDay)}`;
  } else {
    return null;
  }

  if (recurrenceEnd && next > recurrenceEnd) return null;
  return next;
}

export function eventStartsOnDate(ev: CalendarEvent, dateStr: string): boolean {
  return matchesRecurrenceDate(
    ev.date,
    dateStr,
    ev.recurrence || 'none',
    ev.recurrenceEnd,
    ev.recurrenceExceptions
  );
}

export function expandEventsForDate(events: CalendarEvent[], dateStr: string): ExpandedCalendarEvent[] {
  const out: ExpandedCalendarEvent[] = [];
  for (const ev of events) {
    const spanTotalDays = getEventSpanDays(ev);
    const recurring = isRecurringEvent(ev);

    if (!recurring) {
      const end = getEffectiveEndDate(ev);
      if (dateStr >= ev.date && dateStr <= end) {
        const spanDayIndex = diffDaysBetween(ev.date, dateStr) + 1;
        out.push({
          ...ev,
          date: dateStr,
          allDay: ev.allDay || (spanTotalDays > 1 && spanDayIndex > 1 && spanDayIndex < spanTotalDays),
          sourceId: ev.id,
          occurrenceDate: ev.date,
          isRecurringInstance: false,
          spanDayIndex,
          spanTotalDays
        });
      }
      continue;
    }

    // For recurring events (including multi-day recurring events), check each possible start offset
    for (let offset = 0; offset < spanTotalDays; offset++) {
      const candidateStart = offset === 0 ? dateStr : addDaysToDateStr(dateStr, -offset);
      if (eventStartsOnDate(ev, candidateStart)) {
        const spanDayIndex = offset + 1;
        out.push({
          ...ev,
          date: dateStr,
          allDay: ev.allDay || (spanTotalDays > 1 && spanDayIndex > 1 && spanDayIndex < spanTotalDays),
          sourceId: ev.id,
          occurrenceDate: candidateStart,
          isRecurringInstance: true,
          spanDayIndex,
          spanTotalDays
        });
        break;
      }
    }
  }
  return out;
}

export function formatExpandedEventTime(ev: ExpandedCalendarEvent): string {
  if (ev.spanTotalDays > 1) {
    if (ev.allDay) return `Dia ${ev.spanDayIndex}/${ev.spanTotalDays}`;
    if (ev.spanDayIndex === 1) return `${ev.startTime} · Dia 1/${ev.spanTotalDays}`;
    if (ev.spanDayIndex === ev.spanTotalDays) return `Até ${ev.endTime} · Dia ${ev.spanDayIndex}/${ev.spanTotalDays}`;
    return `Dia ${ev.spanDayIndex}/${ev.spanTotalDays}`;
  }
  if (ev.allDay) return 'Dia inteiro';
  return `${ev.startTime}${ev.endTime ? `–${ev.endTime}` : ''}`;
}

export interface ExpandedTaskOccurrence {
  item: TaskItem;
  occurrenceDate: string;
  isProjectedOccurrence: boolean;
  isRecurring: boolean;
  allDay: boolean;
  time: string;
}

export function expandTasksForDate(items: TaskItem[], dateStr: string): ExpandedTaskOccurrence[] {
  const out: ExpandedTaskOccurrence[] = [];
  for (const item of items) {
    if (!item.reminderEnabled || !item.reminderAt) continue;
    const baseDate = item.reminderAt.slice(0, 10);
    if (!parseDateParts(baseDate)) continue;

    const recurring = isRecurringTask(item);
    const allDay = Boolean(item.reminderAllDay);
    const time = allDay ? '00:00' : item.reminderAt.slice(11, 16) || '09:00';

    if (baseDate === dateStr) {
      out.push({
        item,
        occurrenceDate: dateStr,
        isProjectedOccurrence: false,
        isRecurring: recurring,
        allDay,
        time
      });
      continue;
    }

    if (recurring && !item.completed && matchesRecurrenceDate(baseDate, dateStr, item.recurrence, item.recurrenceEnd)) {
      out.push({
        item,
        occurrenceDate: dateStr,
        isProjectedOccurrence: true,
        isRecurring: true,
        allDay,
        time
      });
    }
  }
  return out;
}

export function expandAgendaColumnItemsForDate(
  items: TaskItem[],
  kanbanColumns: KanbanColumn[],
  dateStr: string,
  todayStr: string,
  alreadyIncludedIds?: Set<string>
): TaskItem[] {
  if (dateStr !== todayStr) return [];
  const activeColIds = new Set(kanbanColumns.filter((c) => c.showInAgenda).map((c) => c.id));
  if (activeColIds.size === 0) return [];
  return items.filter(
    (item) =>
      !item.completed &&
      (!item.reminderEnabled || !item.reminderAt) &&
      activeColIds.has(item.kanbanColumnId) &&
      !alreadyIncludedIds?.has(item.id)
  );
}

export interface ExpandedChecklistReminder {
  project: TaskItem;
  checklistId: string;
  checklistTitle: string;
  checklistItem: ChecklistItem;
  occurrenceDate: string;
  allDay: boolean;
  time: string;
}

export function expandChecklistRemindersForDate(
  items: TaskItem[],
  dateStr: string
): ExpandedChecklistReminder[] {
  const out: ExpandedChecklistReminder[] = [];
  for (const project of items) {
    if (project.completed) continue;
    for (const cl of project.checklists || []) {
      for (const ci of cl.items || []) {
        if (!ci.reminderEnabled || !ci.reminderAt) continue;
        const baseDate = ci.reminderAt.slice(0, 10);
        if (!parseDateParts(baseDate) || baseDate !== dateStr) continue;
        const allDay = Boolean(ci.reminderAllDay);
        const time = allDay ? '00:00' : ci.reminderAt.slice(11, 16) || '09:00';
        out.push({
          project,
          checklistId: cl.id,
          checklistTitle: cl.title,
          checklistItem: ci,
          occurrenceDate: dateStr,
          allDay,
          time
        });
      }
    }
  }
  return out;
}

export function getOverdueChecklistReminders(
  items: TaskItem[],
  now = new Date()
): ExpandedChecklistReminder[] {
  const out: ExpandedChecklistReminder[] = [];
  for (const project of items) {
    if (project.completed) continue;
    for (const cl of project.checklists || []) {
      for (const ci of cl.items || []) {
        if (getChecklistItemReminderStatus(ci, now) !== 'overdue') continue;
        const reminderAt = ci.reminderAt || '';
        const allDay = Boolean(ci.reminderAllDay);
        out.push({
          project,
          checklistId: cl.id,
          checklistTitle: cl.title,
          checklistItem: ci,
          occurrenceDate: reminderAt.slice(0, 10),
          allDay,
          time: allDay ? '00:00' : reminderAt.slice(11, 16) || '09:00'
        });
      }
    }
  }
  return out.sort(
    (a, b) => getReminderSortTimestamp(a.checklistItem) - getReminderSortTimestamp(b.checklistItem)
  );
}

export function checklistReminderToCardTask(entry: ExpandedChecklistReminder): TaskItem {
  const { project, checklistItem } = entry;
  return {
    ...project,
    id: `${project.id}__ci__${checklistItem.id}`,
    title: stripMarkdown(checklistItem.text),
    completed: checklistItem.done,
    starred: false,
    reminderEnabled: Boolean(checklistItem.reminderEnabled),
    reminderAt: checklistItem.reminderAt || '',
    reminderAllDay: Boolean(checklistItem.reminderAllDay),
    recurrence: 'none',
    recurrenceEnd: '',
    checklists: [],
    comments: []
  };
}

export function resolveTaskCompletion(
  current: TaskItem,
  targetCompleted: boolean,
  kanbanColumns: KanbanColumn[]
): { updated: TaskItem; advancedToDate: string | null } {
  if (targetCompleted && isRecurringTask(current) && current.reminderEnabled && current.reminderAt) {
    const currentDate = current.reminderAt.slice(0, 10);
    const nextDate = getNextOccurrenceDateStr(currentDate, current.recurrence, current.recurrenceEnd);
    if (nextDate) {
      const timePart = current.reminderAt.slice(11, 16) || '09:00';
      return {
        updated: {
          ...current,
          completed: false,
          reminderAt: `${nextDate}T${timePart}`
        },
        advancedToDate: nextDate
      };
    }
  }

  let nextCol = current.kanbanColumnId;
  if (targetCompleted && nextCol) {
    const doneCol = kanbanColumns.find(
      (c) => c.id === 'col_done' || c.name.toLowerCase().includes('conclu')
    );
    if (doneCol) nextCol = doneCol.id;
  }

  return {
    updated: {
      ...current,
      completed: targetCompleted,
      kanbanColumnId: nextCol
    },
    advancedToDate: null
  };
}
