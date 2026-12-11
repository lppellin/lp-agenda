import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarPlus, Check, CheckSquare, Plus, Repeat, Star } from 'lucide-react';
import type { CalendarEvent, TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { getChecklistStats, getReminderStatus, MONTHS_PT, toDateStr, WEEKDAYS_SHORT } from '../../utils/dates';
import { getBrazilHolidaysForDate, type BrazilHoliday } from '../../utils/brazilHolidays';
import { expandEventsForDate, expandTasksForDate, type ExpandedCalendarEvent } from '../../utils/recurrence';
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

function formatEventAgendaTime(ev: ExpandedCalendarEvent): string {
  if (ev.spanTotalDays > 1) {
    if (ev.allDay) return `Dia inteiro (${ev.spanDayIndex}/${ev.spanTotalDays})`;
    if (ev.spanDayIndex === 1) return `${ev.startTime} (${ev.spanDayIndex}/${ev.spanTotalDays})`;
    if (ev.spanDayIndex === ev.spanTotalDays) return `Até ${ev.endTime} (${ev.spanDayIndex}/${ev.spanTotalDays})`;
    return `Dia inteiro (${ev.spanDayIndex}/${ev.spanTotalDays})`;
  }
  if (ev.allDay) return 'Dia inteiro';
  return ev.endTime ? `${ev.startTime} – ${ev.endTime}` : ev.startTime;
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
    const groups: Array<{ date: Date; dateStr: string; entries: AgendaEntry[] }> = [];
    for (let offset = 1; offset <= upcomingDays; offset++) {
      const d = new Date(year, month, day + offset);
      const dateStr = toDateStr(d);
      const dayEntries = getEntriesForDate(dateStr, events, items, showBrazilHolidays);
      if (dayEntries.length > 0) {
        groups.push({
          date: d,
          dateStr,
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
        <div key={h.id} className="cal-agenda-row" title={`${h.name} — ${h.description}`}>
          <span className="cal-agenda-dot" style={{ background: calendarLayers.holidays.color }} aria-hidden="true" />
          <span className="cal-agenda-time">Dia inteiro</span>
          <div className="cal-agenda-content">
            <span className="cal-agenda-title">{h.name}</span>
            <span className="badge" style={{ flexShrink: 0 }}>Feriado</span>
          </div>
        </div>
      );
    }

    if (entry.kind === 'event') {
      const ev = entry.raw;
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
          className="cal-agenda-row cal-agenda-link"
          title={ev.title}
        >
          <span className="cal-agenda-dot" style={{ background: ev.color }} aria-hidden="true" />
          <span className="cal-agenda-time">{formatEventAgendaTime(ev)}</span>
          <div className="cal-agenda-content">
            <span className="cal-agenda-title">{ev.title}</span>
            {ev.isRecurringInstance && <Repeat size={12} color="var(--muted)" style={{ flexShrink: 0 }} aria-hidden="true" />}
          </div>
        </Link>
      );
    }

    const task = entry.raw;
    const reminderStatus = entry.isProjectedOccurrence ? 'none' : getReminderStatus(task);
    const statusClass = reminderStatus !== 'none' ? reminderStatus : '';
    const statusAccentText =
      reminderStatus === 'overdue'
        ? 'var(--error-text)'
        : reminderStatus === 'past-time'
          ? 'var(--warning-text)'
          : null;
    const dotColor =
      reminderStatus === 'overdue'
        ? 'var(--error)'
        : reminderStatus === 'past-time'
          ? 'var(--warning-solid)'
          : calendarLayers.reminders.color;
    const stats = getChecklistStats(task);

    return (
      <div key={`it_${task.id}_${entry.occurrenceDate}`} className="cal-agenda-row">
        <span className="cal-agenda-dot" style={{ background: dotColor }} aria-hidden="true" />
        <span className="cal-agenda-time" style={{ color: statusAccentText || 'var(--muted)' }}>
          {entry.allDay ? 'Dia inteiro' : entry.time}
        </span>
        <div className="cal-agenda-content">
          {entry.isProjectedOccurrence ? (
            <span
              style={{
                width: 15,
                height: 15,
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
              style={{ width: 15, height: 15, flexShrink: 0 }}
              aria-label={task.completed ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
              aria-pressed={task.completed}
              onClick={() => toggleItemCompleted(task.id)}
            >
              {task.completed && <Check size={9} strokeWidth={3} aria-hidden="true" />}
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
            style={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              alignItems: 'center',
              gap: 6
            }}
          >
            <span
              className="cal-agenda-title"
              style={{
                textDecoration: task.completed ? 'line-through' : 'none',
                opacity: task.completed ? 0.6 : 1,
                color: statusAccentText || 'var(--fg)'
              }}
            >
              {task.title}
            </span>
            {entry.isRecurring && <Repeat size={12} color="var(--muted)" style={{ flexShrink: 0 }} aria-hidden="true" />}
            {task.isProject && stats.total > 0 && (
              <span className="mono" style={{ fontSize: 11, color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
                <CheckSquare size={11} aria-hidden="true" /> {stats.done}/{stats.total}
              </span>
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
            <Star size={13} fill={task.starred ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>
        </div>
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

            {entries.length > 0 && (
              <div className="cal-agenda-wrap cal-agenda-inline">
                <div className="cal-agenda-day today">
                  <button
                    type="button"
                    className="cal-agenda-date"
                    onClick={() => openNewEventModal(todayStr)}
                    title={`Agendar evento em ${day} de ${MONTHS_PT[month]}`}
                  >
                    <span className="cal-agenda-daynum today">{day}</span>
                    <span className="cal-agenda-weekday">
                      {MONTHS_PT[month].slice(0, 3).toUpperCase()}. {WEEKDAYS_SHORT[now.getDay()].toUpperCase()}.
                    </span>
                  </button>
                  <div className="cal-agenda-items">
                    {allDayEntries.map(renderEntry)}
                    {timedEntries.map(renderEntry)}
                  </div>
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
              <div className="cal-agenda-wrap cal-agenda-inline">
                {upcomingGroups.map((group) => {
                  const monthShort = MONTHS_PT[group.date.getMonth()].slice(0, 3).toUpperCase();
                  const weekdayShort = WEEKDAYS_SHORT[group.date.getDay()].toUpperCase();
                  return (
                    <div key={group.dateStr} className="cal-agenda-day">
                      <button
                        type="button"
                        className="cal-agenda-date"
                        onClick={() => openNewEventModal(group.dateStr)}
                        title={`Agendar evento em ${group.date.getDate()} de ${MONTHS_PT[group.date.getMonth()]}`}
                      >
                        <span className="cal-agenda-daynum">{group.date.getDate()}</span>
                        <span className="cal-agenda-weekday">
                          {monthShort}. {weekdayShort}.
                        </span>
                      </button>
                      <div className="cal-agenda-items">
                        {group.entries.map(renderEntry)}
                      </div>
                    </div>
                  );
                })}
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
