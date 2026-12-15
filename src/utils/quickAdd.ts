import type { TaskList } from '../../shared/types';
import { offsetDateStr, pad, toDateStr } from './dates';

export interface ParsedQuickAdd {
  title: string;
  dateStr: string | null;
  dayLabel: string | null;
  time: string | null;
  list: TaskList | null;
  starred: boolean;
  priority: 'high' | 'med' | 'low' | null;
}

const WEEKDAY_MAP: Record<string, { targetDow: number; label: string }> = {
  dom: { targetDow: 0, label: 'Dom' },
  domingo: { targetDow: 0, label: 'Dom' },
  seg: { targetDow: 1, label: 'Seg' },
  segunda: { targetDow: 1, label: 'Seg' },
  ter: { targetDow: 2, label: 'Ter' },
  terca: { targetDow: 2, label: 'Ter' },
  'terça': { targetDow: 2, label: 'Ter' },
  qua: { targetDow: 3, label: 'Qua' },
  quarta: { targetDow: 3, label: 'Qua' },
  qui: { targetDow: 4, label: 'Qui' },
  quinta: { targetDow: 4, label: 'Qui' },
  sex: { targetDow: 5, label: 'Sex' },
  sexta: { targetDow: 5, label: 'Sex' },
  sab: { targetDow: 6, label: 'Sáb' },
  'sáb': { targetDow: 6, label: 'Sáb' },
  sabado: { targetDow: 6, label: 'Sáb' },
  'sábado': { targetDow: 6, label: 'Sáb' }
};

function nextWeekdayDateStr(targetDow: number, now = new Date()): string {
  const cur = now.getDay();
  let diff = (targetDow - cur + 7) % 7;
  if (diff === 0) diff = 7;
  const d = new Date(now);
  d.setDate(now.getDate() + diff);
  return toDateStr(d);
}

function normalizeStr(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function parseQuickAdd(input: string, lists: TaskList[], now = new Date()): ParsedQuickAdd {
  let title = input;
  let dateStr: string | null = null;
  let dayLabel: string | null = null;
  let time: string | null = null;
  let list: TaskList | null = null;
  let priority: 'high' | 'med' | 'low' | null = null;
  let starred = false;

  // Match day keywords: hoje, amanhã, weekdays
  const dayMatch = title.match(
    /(?:^|\s)(hoje|amanh[aã]|dom(?:ingo)?|seg(?:unda)?|ter(?:[cç]a)?|qua(?:rta)?|qui(?:nta)?|sex(?:ta)?|s[aá]b(?:ado)?)(?=\s|$)/i
  );
  if (dayMatch) {
    const token = dayMatch[1].toLowerCase();
    if (token === 'hoje') {
      dateStr = toDateStr(now);
      dayLabel = 'Hoje';
    } else if (token.startsWith('amanh')) {
      dateStr = offsetDateStr(1);
      dayLabel = 'Amanhã';
    } else {
      const wd = WEEKDAY_MAP[token] || WEEKDAY_MAP[normalizeStr(token)];
      if (wd) {
        dateStr = nextWeekdayDateStr(wd.targetDow, now);
        dayLabel = wd.label;
      }
    }
    title = title.replace(dayMatch[0], ' ');
  }

  // Match explicit dd/mm date if no keyword matched
  if (!dateStr) {
    const dmMatch = title.match(/(?:^|\s)(\d{1,2})\/(\d{1,2})(?=\s|$)/);
    if (dmMatch) {
      const d = Number(dmMatch[1]);
      const m = Number(dmMatch[2]);
      if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
        const candidate = new Date(now.getFullYear(), m - 1, d);
        if (candidate.getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) {
          candidate.setFullYear(now.getFullYear() + 1);
        }
        dateStr = toDateStr(candidate);
        dayLabel = `${pad(d)}/${pad(m)}`;
        title = title.replace(dmMatch[0], ' ');
      }
    }
  }

  // Match time: 15h, 15h30, 15:30
  const timeMatch = title.match(/(?:^|\s)(\d{1,2})(?:h(\d{2})?|:(\d{2}))(?=\s|$)/i);
  if (timeMatch) {
    const h = Number(timeMatch[1]);
    const m = Number(timeMatch[2] || timeMatch[3] || '0');
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      time = `${pad(h)}:${pad(m)}`;
      title = title.replace(timeMatch[0], ' ');
      if (!dateStr) {
        dateStr = toDateStr(now);
        dayLabel = 'Hoje';
      }
    }
  }

  // Match #list
  const listMatch = title.match(/#([\wÀ-ú-]+)/);
  if (listMatch) {
    const query = normalizeStr(listMatch[1]);
    const found =
      lists.find((l) => normalizeStr(l.name) === query) ||
      lists.find((l) => normalizeStr(l.name).startsWith(query)) ||
      lists.find((l) => normalizeStr(l.name).includes(query));
    if (found) {
      list = found;
      title = title.replace(listMatch[0], ' ');
    }
  }

  // Match !alta / !media / !baixa
  const prioMatch = title.match(/!(alta|m[eé]dia|baixa)/i);
  if (prioMatch) {
    const p = normalizeStr(prioMatch[1]);
    if (p.startsWith('a')) {
      priority = 'high';
      starred = true;
    } else if (p.startsWith('b')) {
      priority = 'low';
    } else {
      priority = 'med';
    }
    title = title.replace(prioMatch[0], ' ');
  }

  return {
    title: title.replace(/\s+/g, ' ').trim(),
    dateStr,
    dayLabel,
    time,
    list,
    starred,
    priority
  };
}
