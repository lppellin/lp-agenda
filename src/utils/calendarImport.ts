import type { CalendarEvent } from '../../shared/types';
import { pad, toDateStr, uid } from './dates';

export interface ParsedCalendarEvent {
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  allDay: boolean;
}

export interface CalendarImportResult {
  format: 'ics' | 'csv';
  events: ParsedCalendarEvent[];
  warnings: string[];
}

const MAX_MULTIDAY_SPAN = 31;
const MAX_RRULE_OCCURRENCES = 365;

// ============================================================================
// PUBLIC ENTRY POINT
// ============================================================================
export function parseCalendarFile(filename: string, content: string): CalendarImportResult {
  const cleanContent = content.replace(/^\uFEFF/, '');
  const lower = filename.toLowerCase();

  if (lower.endsWith('.ics') || lower.endsWith('.ical') || cleanContent.includes('BEGIN:VCALENDAR')) {
    return parseICS(cleanContent);
  }
  if (lower.endsWith('.csv')) {
    return parseCSV(cleanContent);
  }

  // Fallback sniff
  if (cleanContent.includes('BEGIN:VEVENT')) {
    return parseICS(cleanContent);
  }
  return parseCSV(cleanContent);
}

export function eventFingerprint(ev: Pick<CalendarEvent, 'title' | 'date' | 'startTime' | 'endTime' | 'allDay'>): string {
  const normTitle = ev.title.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${ev.date}|${ev.allDay ? 'ALLDAY' : `${ev.startTime}-${ev.endTime}`}|${normTitle}`;
}

export function materializeImportedEvents(
  parsed: ParsedCalendarEvent[],
  color: string,
  existingEvents: CalendarEvent[],
  skipDuplicates: boolean
): { toImport: CalendarEvent[]; skippedDuplicates: number } {
  const existingKeys = new Set(existingEvents.map(eventFingerprint));
  const batchKeys = new Set<string>();
  const toImport: CalendarEvent[] = [];
  let skippedDuplicates = 0;

  for (const item of parsed) {
    const key = eventFingerprint(item);
    if (skipDuplicates && (existingKeys.has(key) || batchKeys.has(key))) {
      skippedDuplicates++;
      continue;
    }
    batchKeys.add(key);
    toImport.push({
      id: uid('ev'),
      title: item.title,
      description: item.description,
      date: item.date,
      startTime: item.startTime,
      endTime: item.endTime,
      allDay: item.allDay,
      color,
      starred: false
    });
  }

  return { toImport, skippedDuplicates };
}

// ============================================================================
// ICS (iCalendar / RFC 5545) PARSER
// ============================================================================
interface IcsProp {
  name: string;
  params: Record<string, string>;
  value: string;
}

function unfoldIcsLines(raw: string): string[] {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalized.split('\n');
  const unfolded: string[] = [];
  for (const line of rawLines) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && unfolded.length > 0) {
      unfolded[unfolded.length - 1] += line.slice(1);
    } else if (line.trim() !== '') {
      unfolded.push(line);
    }
  }
  return unfolded;
}

function parseIcsLine(line: string): IcsProp | null {
  // Split first ':' that is not inside double quotes
  let inQuotes = false;
  let colonIdx = -1;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === ':' && !inQuotes) {
      colonIdx = i;
      break;
    }
  }
  if (colonIdx === -1) return null;

  const left = line.slice(0, colonIdx);
  const value = line.slice(colonIdx + 1);

  const parts: string[] = [];
  let current = '';
  inQuotes = false;
  for (let i = 0; i < left.length; i++) {
    const ch = left[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === ';' && !inQuotes) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current);

  const name = parts[0].trim().toUpperCase();
  const params: Record<string, string> = {};
  for (let i = 1; i < parts.length; i++) {
    const eqIdx = parts[i].indexOf('=');
    if (eqIdx !== -1) {
      const k = parts[i].slice(0, eqIdx).trim().toUpperCase();
      const v = parts[i].slice(eqIdx + 1).trim().replace(/^"|"$/g, '');
      params[k] = v;
    }
  }

  return { name, params, value };
}

function unescapeIcsText(text: string): string {
  return text
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

interface ParsedIcsDate {
  date: Date;
  allDay: boolean;
}

function convertZonedToLocalDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  tzid?: string
): Date {
  if (!tzid) {
    return new Date(year, month - 1, day, hour, minute, second);
  }
  try {
    // Interpret wall-clock time in tzid using Intl.DateTimeFormat
    const utcGuess = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: tzid,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
    const parts = fmt.formatToParts(utcGuess);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || '0');
    const tzHour = get('hour') === 24 ? 0 : get('hour');
    const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), tzHour, get('minute'), get('second'));
    const offsetMs = asUtc - utcGuess.getTime();
    return new Date(utcGuess.getTime() - offsetMs);
  } catch {
    // Unknown TZID (e.g. Windows timezone name) — fallback to local wall clock
    return new Date(year, month - 1, day, hour, minute, second);
  }
}

function parseIcsDateValue(value: string, params: Record<string, string>): ParsedIcsDate | null {
  const clean = value.trim();
  const isDateOnly = params.VALUE === 'DATE' || /^\d{8}$/.test(clean);

  const dateMatch = /^(\d{4})(\d{2})(\d{2})$/.exec(clean);
  if (isDateOnly && dateMatch) {
    const [, y, m, d] = dateMatch;
    return {
      date: new Date(Number(y), Number(m) - 1, Number(d), 0, 0, 0),
      allDay: true
    };
  }

  const dtMatch = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i.exec(clean);
  if (!dtMatch) return null;

  const year = Number(dtMatch[1]);
  const month = Number(dtMatch[2]);
  const day = Number(dtMatch[3]);
  const hour = Number(dtMatch[4]);
  const minute = Number(dtMatch[5]);
  const second = Number(dtMatch[6] || '0');
  const isUtc = Boolean(dtMatch[7]);

  if (isUtc) {
    return {
      date: new Date(Date.UTC(year, month - 1, day, hour, minute, second)),
      allDay: false
    };
  }

  return {
    date: convertZonedToLocalDate(year, month - 1 + 1, day, hour, minute, second, params.TZID),
    allDay: false
  };
}

function parseIcsDurationMs(raw: string): number {
  const m = /^(-)?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(raw.trim());
  if (!m) return 3600000;
  const sign = m[1] ? -1 : 1;
  const weeks = Number(m[2] || 0);
  const days = Number(m[3] || 0);
  const hours = Number(m[4] || 0);
  const mins = Number(m[5] || 0);
  const secs = Number(m[6] || 0);
  return sign * (((weeks * 7 + days) * 24 + hours) * 3600 + mins * 60 + secs) * 1000;
}

const BYDAY_MAP: Record<string, number> = {
  SU: 0,
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6
};

function expandRRuleDates(start: Date, rruleRaw: string, exdateKeys: Set<string>): Date[] {
  const rules: Record<string, string> = {};
  for (const part of rruleRaw.split(';')) {
    const eq = part.indexOf('=');
    if (eq !== -1) {
      rules[part.slice(0, eq).trim().toUpperCase()] = part.slice(eq + 1).trim().toUpperCase();
    }
  }

  const freq = rules.FREQ;
  if (!freq) return [start];

  const interval = Math.max(1, Number(rules.INTERVAL || 1));
  const count = rules.COUNT ? Math.min(MAX_RRULE_OCCURRENCES, Math.max(1, Number(rules.COUNT))) : MAX_RRULE_OCCURRENCES;

  // Window: up to 2 years from today (or 2 years from start if start is further in the future)
  const now = new Date();
  const defaultUntil = new Date(Math.max(now.getTime(), start.getTime()));
  defaultUntil.setFullYear(defaultUntil.getFullYear() + 2);

  let until = defaultUntil;
  if (rules.UNTIL) {
    const parsedUntil = parseIcsDateValue(rules.UNTIL, {});
    if (parsedUntil) {
      const u = parsedUntil.date;
      if (parsedUntil.allDay) {
        u.setHours(23, 59, 59, 999);
      }
      if (u.getTime() < until.getTime()) {
        until = u;
      }
    }
  }

  const byDays = rules.BYDAY
    ? rules.BYDAY.split(',')
        .map((token) => BYDAY_MAP[token.replace(/^[+-]?\d+/, '')])
        .filter((d): d is number => d !== undefined)
    : [];

  const results: Date[] = [];
  const pushIfValid = (d: Date): boolean => {
    if (d.getTime() < start.getTime()) return true;
    if (d.getTime() > until.getTime()) return false;
    if (!exdateKeys.has(toDateStr(d))) {
      results.push(new Date(d));
    }
    return results.length < count;
  };

  if (freq === 'DAILY') {
    const cur = new Date(start);
    let safety = 0;
    while (cur.getTime() <= until.getTime() && results.length < count && safety < 2000) {
      safety++;
      if (!pushIfValid(cur)) break;
      cur.setDate(cur.getDate() + interval);
    }
  } else if (freq === 'WEEKLY') {
    const targetDays = byDays.length > 0 ? [...new Set(byDays)].sort((a, b) => a - b) : [start.getDay()];
    // Align to Sunday of start's week
    const weekStart = new Date(start);
    weekStart.setDate(start.getDate() - start.getDay());
    let safety = 0;
    while (weekStart.getTime() <= until.getTime() && results.length < count && safety < 600) {
      safety++;
      for (const dow of targetDays) {
        const candidate = new Date(weekStart);
        candidate.setDate(weekStart.getDate() + dow);
        candidate.setHours(start.getHours(), start.getMinutes(), start.getSeconds(), 0);
        if (candidate.getTime() > until.getTime()) break;
        if (!pushIfValid(candidate)) break;
      }
      weekStart.setDate(weekStart.getDate() + interval * 7);
    }
  } else if (freq === 'MONTHLY') {
    let monthOffset = 0;
    const baseDay = rules.BYMONTHDAY ? Number(rules.BYMONTHDAY.split(',')[0]) || start.getDate() : start.getDate();
    while (results.length < count && monthOffset < 240) {
      const targetYear = start.getFullYear() + Math.floor((start.getMonth() + monthOffset) / 12);
      const targetMonth = (start.getMonth() + monthOffset) % 12;
      const daysInMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
      const day = Math.min(Math.max(1, baseDay), daysInMonth);
      const candidate = new Date(targetYear, targetMonth, day, start.getHours(), start.getMinutes(), start.getSeconds());
      if (candidate.getTime() > until.getTime()) break;
      if (!pushIfValid(candidate)) break;
      monthOffset += interval;
    }
  } else if (freq === 'YEARLY') {
    let yearOffset = 0;
    while (results.length < count && yearOffset < 50) {
      const candidate = new Date(
        start.getFullYear() + yearOffset,
        start.getMonth(),
        start.getDate(),
        start.getHours(),
        start.getMinutes(),
        start.getSeconds()
      );
      if (candidate.getTime() > until.getTime()) break;
      if (!pushIfValid(candidate)) break;
      yearOffset += interval;
    }
  } else {
    results.push(start);
  }

  return results.length > 0 ? results : [start];
}

function buildDescription(description: string, location: string): string {
  const parts: string[] = [];
  if (location) parts.push(`Local: ${location}`);
  if (description) parts.push(description);
  return parts.join('\n\n');
}

function pushEventSpan(
  out: ParsedCalendarEvent[],
  title: string,
  description: string,
  start: Date,
  end: Date,
  allDay: boolean
): void {
  if (allDay) {
    // In ICS, DTEND for all-day is exclusive (e.g. 2026-12-10 -> 2026-12-11 is 1 day)
    const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate());
    const diffDays = Math.round((endDay.getTime() - startDay.getTime()) / 86400000);
    const span = Math.max(1, Math.min(MAX_MULTIDAY_SPAN, diffDays));

    for (let i = 0; i < span; i++) {
      const d = new Date(startDay);
      d.setDate(startDay.getDate() + i);
      out.push({
        title,
        description,
        date: toDateStr(d),
        startTime: '00:00',
        endTime: '23:59',
        allDay: true
      });
    }
    return;
  }

  const startDateStr = toDateStr(start);
  const endDateStr = toDateStr(end);
  const startTime = `${pad(start.getHours())}:${pad(start.getMinutes())}`;
  const endTime = `${pad(end.getHours())}:${pad(end.getMinutes())}`;

  if (startDateStr === endDateStr || end.getTime() <= start.getTime()) {
    const safeEnd =
      end.getTime() <= start.getTime()
        ? `${pad(Math.min(23, start.getHours() + 1))}:${pad(start.getMinutes())}`
        : endTime;
    out.push({
      title,
      description,
      date: startDateStr,
      startTime,
      endTime: safeEnd,
      allDay: false
    });
    return;
  }

  // Multi-day timed event: split across days
  const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  const totalDays = Math.min(
    MAX_MULTIDAY_SPAN,
    Math.round((endDay.getTime() - startDay.getTime()) / 86400000) + 1
  );

  for (let i = 0; i < totalDays; i++) {
    const d = new Date(startDay);
    d.setDate(startDay.getDate() + i);
    const isFirst = i === 0;
    const isLast = i === totalDays - 1;
    // If ends at 00:00 of the last day, don't create an empty trailing day
    if (isLast && end.getHours() === 0 && end.getMinutes() === 0) break;
    out.push({
      title,
      description,
      date: toDateStr(d),
      startTime: isFirst ? startTime : '00:00',
      endTime: isLast ? endTime : '23:59',
      allDay: !isFirst && !isLast
    });
  }
}

function parseICS(raw: string): CalendarImportResult {
  const lines = unfoldIcsLines(raw);
  const events: ParsedCalendarEvent[] = [];
  const warnings: string[] = [];

  let inEvent = false;
  let inAlarm = false;
  let currentProps: IcsProp[] = [];
  let recurringCount = 0;

  const flushEvent = () => {
    const findProp = (name: string) => currentProps.find((p) => p.name === name);
    const status = findProp('STATUS')?.value.trim().toUpperCase();
    if (status === 'CANCELLED') return;

    const dtStartProp = findProp('DTSTART');
    if (!dtStartProp) return;

    const startParsed = parseIcsDateValue(dtStartProp.value, dtStartProp.params);
    if (!startParsed) {
      warnings.push(`Data inválida ignorada: ${dtStartProp.value}`);
      return;
    }

    const dtEndProp = findProp('DTEND');
    const durationProp = findProp('DURATION');

    let endDate: Date;
    if (dtEndProp) {
      const endParsed = parseIcsDateValue(dtEndProp.value, dtEndProp.params);
      endDate = endParsed ? endParsed.date : new Date(startParsed.date.getTime() + (startParsed.allDay ? 86400000 : 3600000));
    } else if (durationProp) {
      endDate = new Date(startParsed.date.getTime() + parseIcsDurationMs(durationProp.value));
    } else {
      endDate = new Date(startParsed.date.getTime() + (startParsed.allDay ? 86400000 : 3600000));
    }

    const durationMs = Math.max(startParsed.allDay ? 86400000 : 60000, endDate.getTime() - startParsed.date.getTime());
    const title = unescapeIcsText(findProp('SUMMARY')?.value || '') || 'Evento sem título';
    const desc = unescapeIcsText(findProp('DESCRIPTION')?.value || '');
    const loc = unescapeIcsText(findProp('LOCATION')?.value || '');
    const fullDescription = buildDescription(desc, loc);

    const exdateKeys = new Set<string>();
    for (const prop of currentProps) {
      if (prop.name === 'EXDATE') {
        for (const token of prop.value.split(',')) {
          const ex = parseIcsDateValue(token, prop.params);
          if (ex) exdateKeys.add(toDateStr(ex.date));
        }
      }
    }

    const rruleProp = findProp('RRULE');
    if (rruleProp) {
      recurringCount++;
      const occurrences = expandRRuleDates(startParsed.date, rruleProp.value, exdateKeys);
      for (const occStart of occurrences) {
        const occEnd = new Date(occStart.getTime() + durationMs);
        pushEventSpan(events, title, fullDescription, occStart, occEnd, startParsed.allDay);
      }
    } else {
      pushEventSpan(events, title, fullDescription, startParsed.date, endDate, startParsed.allDay);
    }
  };

  for (const line of lines) {
    const upper = line.trim().toUpperCase();
    if (upper === 'BEGIN:VEVENT') {
      inEvent = true;
      inAlarm = false;
      currentProps = [];
      continue;
    }
    if (upper === 'END:VEVENT') {
      if (inEvent) flushEvent();
      inEvent = false;
      inAlarm = false;
      currentProps = [];
      continue;
    }
    if (!inEvent) continue;
    if (upper === 'BEGIN:VALARM') {
      inAlarm = true;
      continue;
    }
    if (upper === 'END:VALARM') {
      inAlarm = false;
      continue;
    }
    if (inAlarm) continue;

    const prop = parseIcsLine(line);
    if (prop) currentProps.push(prop);
  }

  if (recurringCount > 0) {
    warnings.push(
      `${recurringCount} ${recurringCount === 1 ? 'evento recorrente foi expandido' : 'eventos recorrentes foram expandidos'} (limite de até 2 anos).`
    );
  }

  events.sort((a, b) => (a.date !== b.date ? a.date.localeCompare(b.date) : a.startTime.localeCompare(b.startTime)));
  return { format: 'ics', events, warnings };
}

// ============================================================================
// CSV (Google Calendar CSV) PARSER
// ============================================================================
function detectCsvDelimiter(firstLine: string): string {
  let commas = 0;
  let semicolons = 0;
  let inQuotes = false;
  for (const ch of firstLine) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes) {
      if (ch === ',') commas++;
      else if (ch === ';') semicolons++;
    }
  }
  return semicolons > commas ? ';' : ',';
}

function parseCsvRows(raw: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const next = raw[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field);
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function normalizeHeader(h: string): string {
  return h
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function detectSlashDateOrder(samples: string[]): 'MDY' | 'DMY' {
  for (const s of samples) {
    const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(s.trim());
    if (!m) continue;
    const first = Number(m[1]);
    const second = Number(m[2]);
    if (first > 12 && second <= 12) return 'DMY';
    if (second > 12 && first <= 12) return 'MDY';
  }
  // Google Calendar CSV default is MM/DD/YYYY
  return 'MDY';
}

function parseCsvDate(raw: string, slashOrder: 'MDY' | 'DMY'): Date | null {
  const s = raw.trim();
  if (!s) return null;

  // ISO YYYY-MM-DD
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  }

  // Slash/dash MM/DD/YYYY or DD/MM/YYYY
  const sl = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(s);
  if (sl) {
    const a = Number(sl[1]);
    const b = Number(sl[2]);
    let y = Number(sl[3]);
    if (y < 100) y += y >= 70 ? 1900 : 2000;
    const month = slashOrder === 'MDY' ? a : b;
    const day = slashOrder === 'MDY' ? b : a;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return new Date(y, month - 1, day);
    }
  }

  return null;
}

function parseCsvTime(raw: string): { hour: number; minute: number } | null {
  const s = raw.trim().toUpperCase();
  if (!s) return null;

  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/.exec(s);
  if (!m) return null;

  let hour = Number(m[1]);
  const minute = Number(m[2]);
  const meridiem = m[3];

  if (meridiem === 'PM' && hour < 12) hour += 12;
  if (meridiem === 'AM' && hour === 12) hour = 0;

  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return { hour, minute };
}

function parseCSV(raw: string): CalendarImportResult {
  const firstLine = raw.split(/\r?\n/, 1)[0] || '';
  const delimiter = detectCsvDelimiter(firstLine);
  const rows = parseCsvRows(raw, delimiter);
  const warnings: string[] = [];

  if (rows.length < 2) {
    warnings.push('O arquivo CSV não contém linhas de eventos.');
    return { format: 'csv', events: [], warnings };
  }

  const headers = rows[0].map(normalizeHeader);
  const findCol = (aliases: string[]): number => headers.findIndex((h) => aliases.includes(h));

  const idxSubject = findCol(['subject', 'title', 'summary', 'assunto', 'titulo', 'evento', 'nome']);
  const idxStartDate = findCol(['start date', 'date', 'data de inicio', 'data inicio', 'data']);
  const idxStartTime = findCol(['start time', 'hora de inicio', 'hora inicio', 'inicio']);
  const idxEndDate = findCol(['end date', 'data de termino', 'data fim', 'data final']);
  const idxEndTime = findCol(['end time', 'hora de termino', 'hora fim', 'termino', 'fim']);
  const idxAllDay = findCol(['all day event', 'all day', 'evento o dia todo', 'dia inteiro', 'dia todo']);
  const idxDesc = findCol(['description', 'descricao', 'notas', 'notes']);
  const idxLoc = findCol(['location', 'local', 'localizacao', 'endereco']);

  if (idxSubject === -1 || idxStartDate === -1) {
    warnings.push('Cabeçalhos esperados não encontrados. Use o formato CSV do Google Agenda (Subject, Start Date, etc.).');
    return { format: 'csv', events: [], warnings };
  }

  const dateSamples = rows
    .slice(1)
    .flatMap((r) => [r[idxStartDate] || '', idxEndDate !== -1 ? r[idxEndDate] || '' : ''])
    .filter(Boolean);
  const slashOrder = detectSlashDateOrder(dateSamples);

  const events: ParsedCalendarEvent[] = [];
  let invalidRows = 0;

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const title = (row[idxSubject] || '').trim() || 'Evento sem título';
    const startDay = parseCsvDate(row[idxStartDate] || '', slashOrder);
    if (!startDay) {
      invalidRows++;
      continue;
    }

    const allDayRaw = idxAllDay !== -1 ? (row[idxAllDay] || '').trim().toLowerCase() : '';
    const startTimeParsed = idxStartTime !== -1 ? parseCsvTime(row[idxStartTime] || '') : null;
    const endTimeParsed = idxEndTime !== -1 ? parseCsvTime(row[idxEndTime] || '') : null;
    const allDay =
      allDayRaw === 'true' ||
      allDayRaw === 'yes' ||
      allDayRaw === 'sim' ||
      allDayRaw === '1' ||
      (!startTimeParsed && !endTimeParsed);

    const endDayParsed = idxEndDate !== -1 ? parseCsvDate(row[idxEndDate] || '', slashOrder) : null;
    const desc = idxDesc !== -1 ? (row[idxDesc] || '').trim() : '';
    const loc = idxLoc !== -1 ? (row[idxLoc] || '').trim() : '';
    const fullDescription = buildDescription(desc, loc);

    if (allDay) {
      // In CSV, End Date is inclusive (e.g. 12/10/2026 to 12/10/2026 is 1 day), so add 1 day for pushEventSpan
      const inclusiveEnd = endDayParsed && endDayParsed.getTime() >= startDay.getTime() ? endDayParsed : startDay;
      const exclusiveEnd = new Date(inclusiveEnd);
      exclusiveEnd.setDate(inclusiveEnd.getDate() + 1);
      pushEventSpan(events, title, fullDescription, startDay, exclusiveEnd, true);
    } else {
      const st = startTimeParsed || { hour: 9, minute: 0 };
      const startDt = new Date(startDay.getFullYear(), startDay.getMonth(), startDay.getDate(), st.hour, st.minute, 0);
      const endBase = endDayParsed && endDayParsed.getTime() >= startDay.getTime() ? endDayParsed : startDay;
      const et = endTimeParsed || { hour: Math.min(23, st.hour + 1), minute: st.minute };
      const endDt = new Date(endBase.getFullYear(), endBase.getMonth(), endBase.getDate(), et.hour, et.minute, 0);
      pushEventSpan(events, title, fullDescription, startDt, endDt, false);
    }
  }

  if (invalidRows > 0) {
    warnings.push(`${invalidRows} ${invalidRows === 1 ? 'linha com data inválida foi ignorada' : 'linhas com datas inválidas foram ignoradas'}.`);
  }

  events.sort((a, b) => (a.date !== b.date ? a.date.localeCompare(b.date) : a.startTime.localeCompare(b.startTime)));
  return { format: 'csv', events, warnings };
}
