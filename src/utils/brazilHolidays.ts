import { pad } from './dates';

export interface BrazilHoliday {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  kind: 'national' | 'optional';
  description: string;
}

/**
 * Anonymous Gregorian algorithm (Meeus/Jones/Butcher) for Easter Sunday.
 */
function getEasterDate(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3=March, 4=April
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function formatDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addDays(base: Date, days: number): string {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
  return formatDate(d);
}

const cache = new Map<number, BrazilHoliday[]>();
const dateMapCache = new Map<number, Map<string, BrazilHoliday[]>>();

export function getBrazilHolidaysForYear(year: number): BrazilHoliday[] {
  const cached = cache.get(year);
  if (cached) return cached;

  const easter = getEasterDate(year);
  const list: BrazilHoliday[] = [
    {
      id: `br_${year}_0101`,
      date: `${year}-01-01`,
      name: 'Confraternização Universal',
      kind: 'national',
      description: 'Feriado nacional · Ano Novo'
    },
    {
      id: `br_${year}_carnaval_seg`,
      date: addDays(easter, -48),
      name: 'Carnaval (Segunda-feira)',
      kind: 'optional',
      description: 'Ponto facultativo · Brasil'
    },
    {
      id: `br_${year}_carnaval_ter`,
      date: addDays(easter, -47),
      name: 'Carnaval (Terça-feira)',
      kind: 'optional',
      description: 'Ponto facultativo · Brasil'
    },
    {
      id: `br_${year}_cinzas`,
      date: addDays(easter, -46),
      name: 'Quarta-feira de Cinzas',
      kind: 'optional',
      description: 'Ponto facultativo até 14h · Brasil'
    },
    {
      id: `br_${year}_paixao`,
      date: addDays(easter, -2),
      name: 'Sexta-feira Santa',
      kind: 'national',
      description: 'Feriado nacional · Paixão de Cristo'
    },
    {
      id: `br_${year}_pascoa`,
      date: formatDate(easter),
      name: 'Páscoa',
      kind: 'optional',
      description: 'Data comemorativa · Domingo de Páscoa'
    },
    {
      id: `br_${year}_0421`,
      date: `${year}-04-21`,
      name: 'Tiradentes',
      kind: 'national',
      description: 'Feriado nacional · Brasil'
    },
    {
      id: `br_${year}_0501`,
      date: `${year}-05-01`,
      name: 'Dia do Trabalho',
      kind: 'national',
      description: 'Feriado nacional · Brasil'
    },
    {
      id: `br_${year}_corpus`,
      date: addDays(easter, 60),
      name: 'Corpus Christi',
      kind: 'optional',
      description: 'Ponto facultativo · Brasil'
    },
    {
      id: `br_${year}_0907`,
      date: `${year}-09-07`,
      name: 'Independência do Brasil',
      kind: 'national',
      description: 'Feriado nacional · Brasil'
    },
    {
      id: `br_${year}_1012`,
      date: `${year}-10-12`,
      name: 'Nossa Senhora Aparecida',
      kind: 'national',
      description: 'Feriado nacional · Padroeira do Brasil'
    },
    {
      id: `br_${year}_1102`,
      date: `${year}-11-02`,
      name: 'Finados',
      kind: 'national',
      description: 'Feriado nacional · Brasil'
    },
    {
      id: `br_${year}_1115`,
      date: `${year}-11-15`,
      name: 'Proclamação da República',
      kind: 'national',
      description: 'Feriado nacional · Brasil'
    },
    ...(year >= 2024
      ? [
          {
            id: `br_${year}_1120`,
            date: `${year}-11-20`,
            name: 'Dia da Consciência Negra',
            kind: 'national' as const,
            description: 'Feriado nacional · Dia Nacional de Zumbi e da Consciência Negra'
          }
        ]
      : []),
    {
      id: `br_${year}_1225`,
      date: `${year}-12-25`,
      name: 'Natal',
      kind: 'national',
      description: 'Feriado nacional · Brasil'
    }
  ];

  list.sort((a, b) => a.date.localeCompare(b.date));
  cache.set(year, list);

  const byDate = new Map<string, BrazilHoliday[]>();
  for (const h of list) {
    const arr = byDate.get(h.date) || [];
    arr.push(h);
    byDate.set(h.date, arr);
  }
  dateMapCache.set(year, byDate);

  return list;
}

export function getBrazilHolidaysForDate(dateStr: string): BrazilHoliday[] {
  const year = Number(dateStr.slice(0, 4));
  if (!Number.isFinite(year) || year < 1900 || year > 2200) return [];

  if (syncedYears.has(year)) {
    return syncedByDate.get(dateStr) || [];
  }

  if (!dateMapCache.has(year)) {
    getBrazilHolidaysForYear(year);
  }
  return dateMapCache.get(year)?.get(dateStr) || [];
}

const SYNC_CACHE_KEY = 'lp_agenda_br_holidays_ics_v1';
const SYNC_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

const syncedByDate = new Map<string, BrazilHoliday[]>();
const syncedYears = new Set<number>();

function hydrateSyncedHolidays(holidays: BrazilHoliday[]) {
  syncedByDate.clear();
  syncedYears.clear();
  for (const h of holidays) {
    if (!h?.date || !h?.name) continue;
    const year = Number(h.date.slice(0, 4));
    if (Number.isFinite(year)) syncedYears.add(year);
    const arr = syncedByDate.get(h.date) || [];
    arr.push(h);
    syncedByDate.set(h.date, arr);
  }
}

// Hydrate immediately from localStorage cache if available
try {
  const raw = localStorage.getItem(SYNC_CACHE_KEY);
  if (raw) {
    const parsed = JSON.parse(raw) as { fetchedAt?: number; holidays?: BrazilHoliday[] };
    if (Array.isArray(parsed.holidays) && parsed.holidays.length > 0) {
      hydrateSyncedHolidays(parsed.holidays);
    }
  }
} catch {
  // ignore
}

export async function syncBrazilHolidaysFromGoogle(force = false): Promise<boolean> {
  try {
    if (!force) {
      const raw = localStorage.getItem(SYNC_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { fetchedAt?: number; holidays?: BrazilHoliday[] };
        if (
          typeof parsed.fetchedAt === 'number' &&
          Date.now() - parsed.fetchedAt < SYNC_TTL_MS &&
          Array.isArray(parsed.holidays) &&
          parsed.holidays.length > 0
        ) {
          hydrateSyncedHolidays(parsed.holidays);
          return true;
        }
      }
    }

    const res = await fetch('/api/holidays/br');
    if (!res.ok) return false;
    const data = (await res.json()) as { holidays?: BrazilHoliday[] };
    if (!Array.isArray(data.holidays) || data.holidays.length === 0) return false;

    hydrateSyncedHolidays(data.holidays);
    try {
      localStorage.setItem(SYNC_CACHE_KEY, JSON.stringify({ fetchedAt: Date.now(), holidays: data.holidays }));
    } catch {
      // ignore storage quota errors
    }
    return true;
  } catch {
    return false;
  }
}
