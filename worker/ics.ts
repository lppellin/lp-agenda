import type { RecurrenceFreq } from '../shared/types';

export interface IcsEventRow {
  id: string;
  title: string;
  description_md: string | null;
  date: string;
  end_date?: string | null;
  start_time: string | null;
  end_time: string | null;
  all_day: number | boolean;
  recurrence?: string | null;
  recurrence_end?: string | null;
  recurrence_exceptions_json?: string | null;
}

export interface IcsTaskRow {
  id: string;
  title: string;
  description_md: string | null;
  reminder_at: string | null;
  reminder_all_day?: number | boolean;
  recurrence?: string | null;
  recurrence_end?: string | null;
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function getIcsFeedToken(env: {
  ICS_FEED_TOKEN?: string;
  VAPID_PRIVATE_KEY?: string;
}): Promise<string> {
  const explicit = env.ICS_FEED_TOKEN?.trim();
  if (explicit) return explicit;

  const secret = env.VAPID_PRIVATE_KEY?.trim();
  if (!secret) return 'lp-agenda-local-feed';

  const data = new TextEncoder().encode(`lp-agenda-ics-v1:${secret}`);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return toHex(hash).slice(0, 32);
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function foldIcsLine(line: string): string {
  if (line.length <= 74) return line;
  const parts: string[] = [];
  let i = 0;
  while (i < line.length) {
    const chunkLen = i === 0 ? 74 : 73;
    parts.push((i === 0 ? '' : ' ') + line.slice(i, i + chunkLen));
    i += chunkLen;
  }
  return parts.join('\r\n');
}

function addDaysYmd(ymd: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return ymd;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatYmdCompact(ymd: string): string {
  return ymd.replace(/-/g, '');
}

function localDateTimeToUtcIcs(ymd: string, hhmm: string, tzOffsetMinutes: number): string | null {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  const tm = /^(\d{1,2}):(\d{2})/.exec(hhmm || '09:00');
  if (!dm || !tm) return null;
  const localUtcMs = Date.UTC(
    Number(dm[1]),
    Number(dm[2]) - 1,
    Number(dm[3]),
    Number(tm[1]),
    Number(tm[2]),
    0
  );
  const utcMs = localUtcMs - tzOffsetMinutes * 60_000;
  const d = new Date(utcMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
}

function addMinutesToTime(hhmm: string, minsToAdd: number): { time: string; dayOffset: number } {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm || '09:00');
  if (!m) return { time: '09:30', dayOffset: 0 };
  const total = Number(m[1]) * 60 + Number(m[2]) + minsToAdd;
  const dayOffset = Math.floor(total / 1440);
  const rem = ((total % 1440) + 1440) % 1440;
  const h = Math.floor(rem / 60);
  const min = rem % 60;
  return {
    time: `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`,
    dayOffset
  };
}

function buildRrule(recurrence: string | null | undefined, recurrenceEnd: string | null | undefined): string | null {
  const freqMap: Record<Exclude<RecurrenceFreq, 'none'>, string> = {
    daily: 'FREQ=DAILY',
    weekly: 'FREQ=WEEKLY',
    biweekly: 'FREQ=WEEKLY;INTERVAL=2',
    monthly: 'FREQ=MONTHLY',
    yearly: 'FREQ=YEARLY',
    weekdays: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'
  };
  const key = (recurrence || 'none') as RecurrenceFreq;
  if (key === 'none' || !(key in freqMap)) return null;
  let rule = `RRULE:${freqMap[key]}`;
  if (recurrenceEnd && /^\d{4}-\d{2}-\d{2}$/.test(recurrenceEnd)) {
    rule += `;UNTIL=${formatYmdCompact(recurrenceEnd)}T235959Z`;
  }
  return rule;
}

export function buildIcsFeed(
  events: IcsEventRow[],
  tasks: IcsTaskRow[],
  tzOffsetMinutes: number
): string {
  const nowStamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LP Agenda//Cloudflare Workers//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:LP Agenda',
    'X-WR-CALDESC:Eventos e lembretes sincronizados do LP Agenda',
    'REFRESH-INTERVAL;VALUE=DURATION:PT15M',
    'X-PUBLISHED-TTL:PT15M'
  ];

  for (const ev of events) {
    if (!ev.date || !/^\d{4}-\d{2}-\d{2}$/.test(ev.date)) continue;
    const isAllDay = Boolean(ev.all_day);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:event-${ev.id}@lp-agenda`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(foldIcsLine(`SUMMARY:${escapeIcsText(ev.title || 'Evento')}`));
    if (ev.description_md) {
      lines.push(foldIcsLine(`DESCRIPTION:${escapeIcsText(ev.description_md)}`));
    }

    if (isAllDay) {
      const endDate = ev.end_date && ev.end_date > ev.date ? ev.end_date : ev.date;
      const exclusiveEnd = addDaysYmd(endDate, 1);
      lines.push(`DTSTART;VALUE=DATE:${formatYmdCompact(ev.date)}`);
      lines.push(`DTEND;VALUE=DATE:${formatYmdCompact(exclusiveEnd)}`);
    } else {
      const startTime = ev.start_time || '09:00';
      let endTime = ev.end_time || '10:00';
      let endDate = ev.end_date && ev.end_date > ev.date ? ev.end_date : ev.date;
      if (endDate === ev.date && endTime <= startTime) {
        const plus = addMinutesToTime(startTime, 60);
        endTime = plus.time;
        if (plus.dayOffset > 0) endDate = addDaysYmd(endDate, plus.dayOffset);
      }

      const dtStart = localDateTimeToUtcIcs(ev.date, startTime, tzOffsetMinutes);
      const dtEnd = localDateTimeToUtcIcs(endDate, endTime, tzOffsetMinutes);
      if (dtStart && dtEnd) {
        lines.push(`DTSTART:${dtStart}`);
        lines.push(`DTEND:${dtEnd}`);
      }
    }

    const rrule = buildRrule(ev.recurrence, ev.recurrence_end);
    if (rrule) lines.push(rrule);

    if (ev.recurrence_exceptions_json) {
      try {
        const ex = JSON.parse(ev.recurrence_exceptions_json) as string[];
        if (Array.isArray(ex) && ex.length > 0) {
          const valid = ex.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
          if (valid.length > 0) {
            if (isAllDay) {
              lines.push(`EXDATE;VALUE=DATE:${valid.map(formatYmdCompact).join(',')}`);
            } else {
              const exUtc = valid
                .map((d) => localDateTimeToUtcIcs(d, ev.start_time || '09:00', tzOffsetMinutes))
                .filter((x): x is string => Boolean(x));
              if (exUtc.length > 0) lines.push(`EXDATE:${exUtc.join(',')}`);
            }
          }
        }
      } catch {
        // ignore invalid json
      }
    }

    lines.push('END:VEVENT');
  }

  for (const task of tasks) {
    if (!task.reminder_at) continue;
    const datePart = task.reminder_at.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) continue;
    const isAllDay = Boolean(task.reminder_all_day);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:task-${task.id}@lp-agenda`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(foldIcsLine(`SUMMARY:${escapeIcsText(task.title || 'Lembrete')}`));
    if (task.description_md) {
      lines.push(foldIcsLine(`DESCRIPTION:${escapeIcsText(task.description_md)}`));
    } else {
      lines.push('DESCRIPTION:Lembrete do LP Agenda');
    }

    if (isAllDay) {
      lines.push(`DTSTART;VALUE=DATE:${formatYmdCompact(datePart)}`);
      lines.push(`DTEND;VALUE=DATE:${formatYmdCompact(addDaysYmd(datePart, 1))}`);
    } else {
      const timePart = task.reminder_at.length >= 16 ? task.reminder_at.slice(11, 16) : '09:00';
      const endCalc = addMinutesToTime(timePart, 30);
      const endDate = endCalc.dayOffset > 0 ? addDaysYmd(datePart, endCalc.dayOffset) : datePart;
      const dtStart = localDateTimeToUtcIcs(datePart, timePart, tzOffsetMinutes);
      const dtEnd = localDateTimeToUtcIcs(endDate, endCalc.time, tzOffsetMinutes);
      if (dtStart && dtEnd) {
        lines.push(`DTSTART:${dtStart}`);
        lines.push(`DTEND:${dtEnd}`);
      }
    }

    const rrule = buildRrule(task.recurrence, task.recurrence_end);
    if (rrule) lines.push(rrule);

    lines.push('BEGIN:VALARM');
    lines.push('ACTION:DISPLAY');
    lines.push(foldIcsLine(`DESCRIPTION:${escapeIcsText(task.title || 'Lembrete')}`));
    lines.push('TRIGGER:PT0M');
    lines.push('END:VALARM');
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}
