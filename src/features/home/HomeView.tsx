import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CalendarPlus, Check, CheckSquare, Plus, Repeat, Star } from 'lucide-react';
import type { CalendarEvent, TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { getChecklistStats, getReminderStatus, MONTHS_PT, toDateStr, WEEKDAYS_SHORT } from '../../utils/dates';
import { getBrazilHolidaysForDate, type BrazilHoliday } from '../../utils/brazilHolidays';
import { expandEventsForDate, expandTasksForDate, type ExpandedCalendarEvent } from '../../utils/recurrence';
import { stripMarkdown } from '../../utils/markdown';
import { MobileHomeTrackingBlock } from '../../components/layout/RightFocusPanel';

type AgendaEntry =
  | { kind: 'holiday'; time: '00:00'; allDay: true; raw: BrazilHoliday }
  | { kind: 'event'; time: string; allDay: boolean; raw: ExpandedCalendarEvent }
  | { kind: 'task'; time: string; allDay: boolean; raw: TaskItem; isProjectedOccurrence: boolean; isRecurring: boolean; occurrenceDate: string };

type UpcomingRange = 3 | 7;

const UPCOMING_DAYS_STORAGE_KEY = 'lp_agenda_home_upcoming_days';

function readUpcomingRange(): UpcomingRange {
  try {
    return localStorage.getItem(UPCOMING_DAYS_STORAGE_KEY) === '3' ? 3 : 7;
  } catch {
    return 7;
  }
}

function getEntriesForDate(
  dateStr: string,
  events: CalendarEvent[],
  items: TaskItem[],
  showBrazilHolidays: boolean
): AgendaEntry[] {
  const entries: AgendaEntry[] = [];
  if (showBrazilHolidays) {
    getBrazilHolidaysForDate(dateStr).forEach((h) =>
      entries.push({ kind: 'holiday', time: '00:00', allDay: true, raw: h })
    );
  }
  expandEventsForDate(events, dateStr).forEach((e) =>
    entries.push({ kind: 'event', time: e.allDay ? '00:00' : e.startTime || '09:00', allDay: e.allDay, raw: e })
  );
  expandTasksForDate(items, dateStr).forEach((t) =>
    entries.push({
      kind: 'task',
      time: t.time,
      allDay: t.allDay,
      raw: t.item,
      isProjectedOccurrence: t.isProjectedOccurrence,
      isRecurring: t.isRecurring,
      occurrenceDate: t.occurrenceDate
    })
  );

  entries.sort((a, b) => {
    if (a.kind === 'holiday' && b.kind !== 'holiday') return -1;
    if (b.kind === 'holiday' && a.kind !== 'holiday') return 1;
    return a.allDay === b.allDay ? a.time.localeCompare(b.time) : a.allDay ? -1 : 1;
  });
  return entries;
}

function formatUpcomingDayLabel(date: Date, offset: number): string {
  const shortMonth = MONTHS_PT[date.getMonth()].slice(0, 3);
  const base = `${WEEKDAYS_SHORT[date.getDay()]}, ${date.getDate()} ${shortMonth}`;
  return offset === 1 ? `Amanhã · ${base}` : base;
}

export function HomeView() {
  const {
    events,
    items,
    showBrazilHolidays,
    holidaysVersion,
    calendarLayers,
    setRightPanelOpen,
    openEventModal,
    openItemModal,
    openNewEventModal,
    openNewItemModal,
    toggleItemCompleted,
    toggleItemStarred
  } = useWorkspace();

  const [upcomingDays, setUpcomingDays] = useState<UpcomingRange>(readUpcomingRange);

  // Keep right Acompanhamento panel expanded by default when entering Home
  useEffect(() => {
    setRightPanelOpen(true);
  }, [setRightPanelOpen]);

  useEffect(() => {
    try {
      localStorage.setItem(UPCOMING_DAYS_STORAGE_KEY, String(upcomingDays));
    } catch {
      // ignore storage errors
    }
  }, [upcomingDays]);

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();
  const todayStr = toDateStr(now);
  const fullDateLabel = `${WEEKDAYS_SHORT[now.getDay()]}, ${day} de ${MONTHS_PT[month]} de ${year}`;

  const entries = useMemo(
    () => getEntriesForDate(todayStr, events, items, showBrazilHolidays),
    [todayStr, events, items, showBrazilHolidays, holidaysVersion]
  );
  const allDayEntries = entries.filter((e) => e.allDay);
  const timedEntries = entries.filter((e) => !e.allDay);

  const upcomingGroups = useMemo(() => {
    const groups: Array<{ dateStr: string; label: string; entries: AgendaEntry[] }> = [];
    for (let offset = 1; offset <= upcomingDays; offset++) {
      const d = new Date(year, month, day + offset);
      const dateStr = toDateStr(d);
      const dayEntries = getEntriesForDate(dateStr, events, items, showBrazilHolidays);
      if (dayEntries.length > 0) {
        groups.push({
          dateStr,
          label: formatUpcomingDayLabel(d, offset),
          entries: dayEntries
        });
      }
    }
    return groups;
  }, [year, month, day, upcomingDays, events, items, showBrazilHolidays, holidaysVersion]);

  const upcomingTotal = upcomingGroups.reduce((sum, group) => sum + group.entries.length, 0);

  const renderEntry = (entry: AgendaEntry) => {
    if (entry.kind === 'holiday') {
      const h = entry.raw;
      return (
        <div key={h.id} className="item-row">
          <div className="mono" style={{ width: 58, flexShrink: 0, fontSize: '0.75rem', paddingTop: 2 }}>
            <div style={{ fontWeight: 500 }}>Feriado</div>
            <div style={{ color: 'var(--muted)' }}>Brasil</div>
          </div>
          <div aria-hidden="true" style={{ width: 2, alignSelf: 'stretch', borderRadius: 999, background: calendarLayers.holidays.color, flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.875rem', fontWeight: 500 }}>{h.name}</span>
            </div>
            <p style={{ margin: '3px 0 0', fontSize: '0.75rem', color: 'var(--muted)' }}>
              {h.description}
            </p>
          </div>
        </div>
      );
    }

    if (entry.kind === 'event') {
      const ev = entry.raw;
      const snippet = stripMarkdown(ev.description);
      return (
        <Link
          key={`ev_${ev.sourceId}_${ev.occurrenceDate}`}
          to={`/calendario?event=${encodeURIComponent(ev.sourceId)}`}
          onClick={(e) => {
            if (!e.ctrlKey && !e.metaKey && e.button === 0) {
              e.preventDefault();
              openEventModal(ev.sourceId, ev.occurrenceDate);
            }
          }}
          className="item-row"
        >
          <div className="mono" style={{ width: 58, flexShrink: 0, fontSize: 12, paddingTop: 2 }}>
            <div style={{ fontWeight: 500 }}>
              {ev.spanTotalDays > 1
                ? `Dia ${ev.spanDayIndex}/${ev.spanTotalDays}`
                : ev.allDay
                  ? 'Dia todo'
                  : ev.startTime}
            </div>
            {ev.spanTotalDays > 1 ? (
              !ev.allDay && (
                <div style={{ color: 'var(--muted)' }}>
                  {ev.spanDayIndex === 1
                    ? ev.startTime
                    : ev.spanDayIndex === ev.spanTotalDays
                      ? `Até ${ev.endTime}`
                      : 'Dia todo'}
                </div>
              )
            ) : (
              !ev.allDay && ev.endTime && <div style={{ color: 'var(--muted)' }}>{ev.endTime}</div>
            )}
          </div>
          <div aria-hidden="true" style={{ width: 2, alignSelf: 'stretch', borderRadius: 999, background: ev.color, flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 14, fontWeight: 500 }}>{ev.title}</span>
              {ev.isRecurringInstance && <Repeat size={12} color="var(--muted)" aria-hidden="true" />}
            </div>
            {snippet && (
              <p style={{ margin: '3px 0 0', fontSize: 12, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {snippet}
              </p>
            )}
          </div>
        </Link>
      );
    }

    const task = entry.raw;
    const reminderStatus = entry.isProjectedOccurrence ? 'none' : getReminderStatus(task);
    const statusClass = reminderStatus !== 'none' ? reminderStatus : '';
    const stats = getChecklistStats(task);
    const snippet = stripMarkdown(task.description);

    return (
      <div key={`it_${task.id}_${entry.occurrenceDate}`} className="item-row">
        <div
          className="mono"
          style={{
            minWidth: 58,
            flexShrink: 0,
            fontSize: 12,
            paddingTop: 2,
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            whiteSpace: 'nowrap',
            color:
              reminderStatus === 'overdue'
                ? 'var(--error-text)'
                : reminderStatus === 'past-time'
                  ? 'var(--warning-text)'
                  : 'var(--muted)',
            fontWeight: reminderStatus !== 'none' ? 600 : 400
          }}
        >
          <Bell size={11} style={{ flexShrink: 0 }} aria-hidden="true" />
          <span>{entry.allDay ? 'Dia todo' : entry.time}</span>
        </div>
        {entry.isProjectedOccurrence ? (
          <span
            style={{
              width: 18,
              height: 18,
              marginTop: 2,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--muted)',
              flexShrink: 0
            }}
            title="Ocorrência recorrente futura"
          >
            <Repeat size={12} aria-hidden="true" />
          </span>
        ) : (
          <button
            type="button"
            className={`check-circle ${statusClass} ${task.completed ? 'done' : ''}`}
            style={{ marginTop: 2 }}
            aria-label={task.completed ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
            aria-pressed={task.completed}
            onClick={() => toggleItemCompleted(task.id)}
          >
            {task.completed && <Check size={11} strokeWidth={3} aria-hidden="true" />}
          </button>
        )}
        <Link
          to={`/?item=${encodeURIComponent(task.id)}`}
          onClick={(e) => {
            if (!e.ctrlKey && !e.metaKey && e.button === 0) {
              e.preventDefault();
              openItemModal(task.id);
            }
          }}
          style={{ flex: 1, minWidth: 0 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: 14,
                fontWeight: 500,
                textDecoration: task.completed ? 'line-through' : 'none',
                opacity: task.completed ? 0.6 : 1,
                color:
                  reminderStatus === 'overdue'
                    ? 'var(--error-text)'
                    : reminderStatus === 'past-time'
                      ? 'var(--warning-text)'
                      : 'var(--fg)'
              }}
            >
              {task.title}
            </span>
            {entry.isRecurring && <Repeat size={11} color="var(--muted)" aria-hidden="true" />}
            {task.isProject && stats.total > 0 && (
              <span className="mono" style={{ fontSize: 11, color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                <CheckSquare size={11} aria-hidden="true" /> {stats.done}/{stats.total}
              </span>
            )}
          </div>
          {snippet && (
            <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {snippet}
            </p>
          )}
        </Link>
        <button
          type="button"
          className={`star-btn star-btn-compact ${task.starred ? 'active' : ''}`}
          aria-label={task.starred ? `Remover ${task.title} dos favoritos` : `Marcar ${task.title} como favorito`}
          aria-pressed={task.starred}
          title={task.starred ? 'Remover dos favoritos' : 'Favoritar'}
          onClick={() => toggleItemStarred(task.id)}
        >
          <Star size={14} fill={task.starred ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
      </div>
    );
  };

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div className="view-header">
        <h1 className="view-title-lg">{fullDateLabel}</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button type="button" className="btn btn-sm" onClick={() => openNewEventModal(todayStr)}>
            <CalendarPlus size={14} aria-hidden="true" />
            <span>Evento</span>
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => openNewItemModal()}>
            <Plus size={14} aria-hidden="true" />
            <span>Tarefa</span>
          </button>
        </div>
      </div>

      <div className="view-scroll">
        <div style={{ maxWidth: 740, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 28 }}>
          <MobileHomeTrackingBlock />

          <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h2 style={{ margin: 0, fontSize: '0.8125rem', fontWeight: 600 }}>Agenda de hoje</h2>
                <span className="badge">{entries.length}</span>
              </div>
              <Link to="/calendario" style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--primary-text)' }}>
                Ver calendário →
              </Link>
            </div>

            {allDayEntries.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--muted)' }}>
                  Dia inteiro
                </div>
                <div className="item-list">
                  {allDayEntries.map(renderEntry)}
                </div>
              </div>
            )}

            {timedEntries.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {allDayEntries.length > 0 && (
                  <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--muted)' }}>
                    Horários
                  </div>
                )}
                <div className="item-list">
                  {timedEntries.map(renderEntry)}
                </div>
              </div>
            )}

            {entries.length === 0 && (
              <div
                style={{
                  borderRadius: 16,
                  border: '1px dashed var(--border)',
                  padding: 36,
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 10
                }}
              >
                <div style={{ fontSize: 14, color: 'var(--muted)' }}>
                  Nenhum evento ou lembrete agendado para hoje.
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn-sm" onClick={() => openNewEventModal(todayStr)}>
                    <CalendarPlus size={14} aria-hidden="true" />
                    <span>Evento</span>
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => openNewItemModal()}>
                    <Plus size={14} aria-hidden="true" />
                    <span>Tarefa</span>
                  </button>
                </div>
              </div>
            )}
          </section>

          <section style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 20, borderTop: '1px solid var(--border)' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h2 style={{ margin: 0, fontSize: '0.8125rem', fontWeight: 600 }}>Próximos dias</h2>
                <span className="badge">{upcomingTotal}</span>
              </div>
              <div className="segmented" role="group" aria-label="Período dos próximos dias">
                {([3, 7] as const).map((days) => (
                  <button
                    key={days}
                    type="button"
                    className={`segmented-btn ${upcomingDays === days ? 'active' : ''}`}
                    aria-pressed={upcomingDays === days}
                    onClick={() => setUpcomingDays(days)}
                  >
                    {days} dias
                  </button>
                ))}
              </div>
            </div>

            {upcomingGroups.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                {upcomingGroups.map((group) => (
                  <div key={group.dateStr} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <h3 style={{ margin: 0, fontSize: '0.75rem', fontWeight: 600, color: 'var(--muted)' }}>
                        {group.label}
                      </h3>
                      <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                        {group.entries.length}
                      </span>
                    </div>
                    <div className="item-list">
                      {group.entries.map(renderEntry)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div
                style={{
                  borderRadius: 16,
                  border: '1px dashed var(--border)',
                  padding: 24,
                  textAlign: 'center',
                  fontSize: 13,
                  color: 'var(--muted)'
                }}
              >
                Nenhum evento ou lembrete nos próximos {upcomingDays} dias.
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
