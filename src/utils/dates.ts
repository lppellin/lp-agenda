import type { TaskItem } from '../../shared/types';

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

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function isOverdue(item: TaskItem): boolean {
  if (!item || item.completed || !item.reminderEnabled || !item.reminderAt) return false;
  const dt = new Date(item.reminderAt);
  return !Number.isNaN(dt.getTime()) && dt.getTime() < Date.now();
}

export function formatReminderShort(isoStr: string): string {
  if (!isoStr) return '';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return '';
  const dStr = toDateStr(dt);
  const time = `${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  const today = toDateStr(new Date());
  const tomorrow = offsetDateStr(1);
  const yesterday = offsetDateStr(-1);
  if (dStr === today) return `Hoje, ${time}`;
  if (dStr === tomorrow) return `Amanhã, ${time}`;
  if (dStr === yesterday) return `Ontem, ${time}`;
  return `${pad(dt.getDate())}/${pad(dt.getMonth() + 1)} ${time}`;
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
