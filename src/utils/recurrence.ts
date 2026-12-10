import type { CalendarEvent, RecurrenceFreq } from '../../shared/types';
import { pad } from './dates';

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

export function eventStartsOnDate(ev: CalendarEvent, dateStr: string): boolean {
  const freq = ev.recurrence || 'none';
  if (freq === 'none') {
    return ev.date === dateStr;
  }

  if (dateStr < ev.date) return false;
  if (ev.recurrenceEnd && dateStr > ev.recurrenceEnd) return false;
  if (ev.recurrenceExceptions && ev.recurrenceExceptions.includes(dateStr)) return false;

  const startParts = parseDateParts(ev.date);
  const targetParts = parseDateParts(dateStr);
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
    const diff = diffDaysBetween(ev.date, dateStr);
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
