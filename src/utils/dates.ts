import type { ChecklistItem, TaskItem } from '../../shared/types';

export const MONTHS_PT = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

export const WEEKDAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function offsetDateStr(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toDateStr(d);
}

export function offsetDateTimeISO(days: number, hour: number, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${toDateStr(d)}T${pad(hour)}:${pad(minute)}`;
}

export function addHoursToTime(timeStr: string, hours = 1): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return '10:00';
  const totalMinutes = Math.min(23 * 60 + 59, Number(match[1]) * 60 + Number(match[2]) + hours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${pad(h)}:${pad(m)}`;
}

export interface TimeSuggestionChip {
  id: string;
  label: string;
  title: string;
  date: string;
  time: string;
  endTime: string;
  iso: string;
}

export function getTimeSuggestionChips(): TimeSuggestionChip[] {
  const presets = [
    { id: 'today-noon', label: 'Hoje 12h', title: 'Hoje ao meio-dia (12:00)', days: 0, hour: 12 },
    { id: 'today-evening', label: 'Hoje 19h', title: 'Hoje à noite (19:00)', days: 0, hour: 19 },
    { id: 'tomorrow-morning', label: 'Amanhã 8h', title: 'Amanhã de manhã (08:00)', days: 1, hour: 8 },
    { id: 'tomorrow-noon', label: 'Amanhã 12h', title: 'Amanhã ao meio-dia (12:00)', days: 1, hour: 12 },
    { id: 'tomorrow-evening', label: 'Amanhã 19h', title: 'Amanhã à noite (19:00)', days: 1, hour: 19 },
    { id: 'next-week', label: 'Semana que vem', title: '+7 dias ao meio-dia (12:00)', days: 7, hour: 12 }
  ];

  return presets.map((p) => {
    const date = offsetDateStr(p.days);
    const time = `${pad(p.hour)}:00`;
    return {
      id: p.id,
      label: p.label,
      title: p.title,
      date,
      time,
      endTime: addHoursToTime(time, 1),
      iso: `${date}T${time}`
    };
  });
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export type ReminderStatus = 'none' | 'past-time' | 'overdue';

export function getReminderStatus(item: TaskItem, now = new Date()): ReminderStatus {
  if (!item || item.completed || !item.reminderEnabled || !item.reminderAt) return 'none';
  const dt = new Date(item.reminderAt);
  if (Number.isNaN(dt.getTime())) return 'none';
  if (item.reminderAllDay) {
    return item.reminderAt.slice(0, 10) < toDateStr(now) ? 'overdue' : 'none';
  }
  if (toDateStr(dt) < toDateStr(now)) return 'overdue';
  if (dt.getTime() < now.getTime()) return 'past-time';
  return 'none';
}

export function isOverdue(item: TaskItem): boolean {
  return getReminderStatus(item) === 'overdue';
}

export function isPastReminderTime(item: TaskItem): boolean {
  return getReminderStatus(item) === 'past-time';
}

export function getChecklistItemReminderStatus(
  ci: ChecklistItem,
  now = new Date()
): ReminderStatus {
  if (!ci || ci.done || !ci.reminderEnabled || !ci.reminderAt) return 'none';
  const dt = new Date(ci.reminderAt);
  if (Number.isNaN(dt.getTime())) return 'none';
  if (ci.reminderAllDay) {
    return ci.reminderAt.slice(0, 10) < toDateStr(now) ? 'overdue' : 'none';
  }
  if (toDateStr(dt) < toDateStr(now)) return 'overdue';
  if (dt.getTime() < now.getTime()) return 'past-time';
  return 'none';
}

export function getReminderSortTimestamp(
  item: Pick<ChecklistItem, 'reminderEnabled' | 'reminderAt' | 'reminderAllDay'>
): number {
  if (!item?.reminderEnabled || !item.reminderAt) return Number.POSITIVE_INFINITY;
  const iso = item.reminderAllDay ? `${item.reminderAt.slice(0, 10)}T00:00` : item.reminderAt;
  const time = new Date(iso).getTime();
  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
}

export function formatReminderShort(isoStr: string, allDay = false): string {
  if (!isoStr) return '';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return '';
  const dStr = toDateStr(dt);
  const time = `${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  const today = toDateStr(new Date());
  const tomorrow = offsetDateStr(1);
  const yesterday = offsetDateStr(-1);
  const dayLabel =
    dStr === today
      ? 'Hoje'
      : dStr === tomorrow
        ? 'Amanhã'
        : dStr === yesterday
          ? 'Ontem'
          : `${pad(dt.getDate())}/${pad(dt.getMonth() + 1)}`;
  if (allDay) return `${dayLabel} · Dia inteiro`;
  return dStr === today || dStr === tomorrow || dStr === yesterday
    ? `${dayLabel}, ${time}`
    : `${dayLabel} ${time}`;
}

export function formatRelativeOverdue(isoStr: string): string {
  const dt = new Date(isoStr);
  const diffMs = Date.now() - dt.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `Atrasada há ${Math.max(1, mins)} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Atrasada há ${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `Atrasada há ${days} ${days === 1 ? 'dia' : 'dias'}`;
}

export function formatRelativeTime(isoStr: string): string {
  const dt = new Date(isoStr);
  const diffMs = Date.now() - dt.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'agora';
  if (mins < 60) return `há ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `há ${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `há ${days}d`;
}

export function getChecklistStats(item: TaskItem): { total: number; done: number; pct: number } {
  let total = 0;
  let done = 0;
  for (const cl of item.checklists || []) {
    for (const ci of cl.items || []) {
      total++;
      if (ci.done) done++;
    }
  }
  return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
}
