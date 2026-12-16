import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, CheckSquare, ChevronDown, Repeat, Star } from 'lucide-react';
import type { CalendarEvent, TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  formatReminderShort,
  getChecklistStats,
  getReminderSortTimestamp,
  getReminderStatus,
  isOverdue,
  MONTHS_PT,
  pad,
  toDateStr,
  WEEKDAYS_SHORT
} from '../../utils/dates';
import { getBrazilHolidaysForDate, type BrazilHoliday } from '../../utils/brazilHolidays';
import { expandEventsForDate, expandTasksForDate, type ExpandedCalendarEvent } from '../../utils/recurrence';
import { NewItemMenuButton } from '../../components/ui/NewItemMenuButton';
import { AccountMenuControls } from '../../components/layout/AccountMenuControls';

type AgendaEntry =
  | { kind: 'holiday'; time: '00:00'; allDay: true; raw: BrazilHoliday }
  | { kind: 'event'; time: string; allDay: boolean; raw: ExpandedCalendarEvent }
  | {
      kind: 'task';
      time: string;
      allDay: boolean;
      raw: TaskItem;
      isProjectedOccurrence: boolean;
      isRecurring: boolean;
      occurrenceDate: string;
    };

const WEEKDAYS_FULL = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado'
];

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

export function HomeView() {
  const {
    events,
    items,
    lists,
    weekStartsOn,
    showBrazilHolidays,
    holidaysVersion,
    calendarLayers,
    editingItemId,
    openEventModal,
    openItemModal,
    toggleItemCompleted,
    toggleItemStarred
  } = useWorkspace();

  const now = new Date();
  const todayStr = toDateStr(now);
  const nowTimeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`;

  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr);
  const [overdueOpen, setOverdueOpen] = useState(true);

  const selectedDate = useMemo(() => {
    const [y, m, d] = selectedDateStr.split('-').map(Number);
    return new Date(y, m - 1, d);
  }, [selectedDateStr]);

  const isViewingToday = selectedDateStr === todayStr;

  const weekDays = useMemo(() => {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diff = (start.getDay() - weekStartsOn + 7) % 7;
    start.setDate(start.getDate() - diff);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const str = toDateStr(d);
      const dayEntries = getEntriesForDate(str, events, items, showBrazilHolidays);
      const dotColors: string[] = [];
      for (const e of dayEntries) {
        if (dotColors.length >= 3) break;
        if (e.kind === 'event') dotColors.push(e.raw.color);
        else if (e.kind === 'holiday') dotColors.push(calendarLayers.holidays.color);
        else {
          const list = lists.find((l) => l.id === e.raw.listId);
          dotColors.push(list?.color || calendarLayers.reminders.color);
        }
      }
      return {
        date: d,
        str,
        wd: WEEKDAYS_SHORT[d.getDay()],
        num: d.getDate(),
        isToday: str === todayStr,
        dots: dotColors
      };
    });
  }, [todayStr, weekStartsOn, events, items, showBrazilHolidays, holidaysVersion, lists, calendarLayers]);

  const entries = useMemo(
    () => getEntriesForDate(selectedDateStr, events, items, showBrazilHolidays),
    [selectedDateStr, events, items, showBrazilHolidays, holidaysVersion]
  );

  const overdueItems = useMemo(
    () =>
      items
        .filter((i) => isOverdue(i))
        .sort((a, b) => getReminderSortTimestamp(a) - getReminderSortTimestamp(b)),
    [items]
  );

  const untimedItems = useMemo(
    () => items.filter((i) => !i.completed && (!i.reminderEnabled || !i.reminderAt)).slice(0, 8),
    [items]
  );

  const nowInsertIndex = useMemo(() => {
    if (!isViewingToday) return -1;
    return entries.findIndex((e) => !e.allDay && e.time > nowTimeStr);
  }, [entries, isViewingToday, nowTimeStr]);

  const pageTitle = isViewingToday
    ? 'Hoje'
    : `${WEEKDAYS_SHORT[selectedDate.getDay()]}, ${selectedDate.getDate()} de ${MONTHS_PT[selectedDate.getMonth()].toLowerCase()}`;
  const pageSubtitle = `${WEEKDAYS_FULL[selectedDate.getDay()]}, ${selectedDate.getDate()} de ${MONTHS_PT[selectedDate.getMonth()].toLowerCase()}`;

  const totalTodayCount = entries.length + (isViewingToday ? untimedItems.length : 0);

  const renderAgendaEntry = (entry: AgendaEntry, checkPast = isViewingToday) => {
    if (entry.kind === 'holiday') {
      const h = entry.raw;
      return (
        <div
          key={h.id}
          className="sched-block is-allday"
          style={{ '--ev-c': calendarLayers.holidays.color } as React.CSSProperties}
          title={`${h.name} — ${h.description}`}
        >
          <span className="sched-block-title">{h.name}</span>
          <span className="sched-block-time">
            {h.kind === 'national' ? 'Feriado nacional' : 'Ponto facultativo'}
          </span>
        </div>
      );
    }

    if (entry.kind === 'event') {
      const ev = entry.raw;
      const isPast = checkPast && !ev.allDay && (ev.endTime || ev.startTime) < nowTimeStr;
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
          className={`sched-block ${ev.allDay ? 'is-allday' : ''} ${isPast ? 'is-past' : ''}`}
          style={{ '--ev-c': ev.color } as React.CSSProperties}
        >
          <span className="sched-block-title">{ev.title}</span>
          <span className="sched-block-time">
            {ev.spanTotalDays > 1
              ? `Dia ${ev.spanDayIndex} de ${ev.spanTotalDays}`
              : ev.allDay
                ? 'Dia inteiro'
                : ev.endTime
                  ? `${ev.startTime}–${ev.endTime}`
                  : ev.startTime}
            {ev.isRecurringInstance && (
              <span className="sched-block-rec">
                {' · '}
                <Repeat size={11} aria-hidden="true" />
              </span>
            )}
          </span>
        </Link>
      );
    }

    const task = entry.raw;
    const list = lists.find((l) => l.id === task.listId);
    const stats = getChecklistStats(task);
    const status = entry.isProjectedOccurrence ? 'none' : getReminderStatus(task);
    const isPast = checkPast && !entry.allDay && entry.time < nowTimeStr && !task.completed;
    const isSelected = editingItemId === task.id;

    return (
      <div
        key={`it_${task.id}_${entry.occurrenceDate}`}
        className={`sched-block is-task ${task.completed ? 'done' : ''} ${isSelected ? 'selected' : ''}`}
      >
        {!entry.isProjectedOccurrence ? (
          <button
            type="button"
            className={`clean-chk ${task.starred ? 'p-high' : status === 'past-time' ? 'p-med' : ''} ${task.completed ? 'done' : ''}`}
            style={{ flexShrink: 0 }}
            aria-label={task.completed ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
            aria-pressed={task.completed}
            onClick={() => void toggleItemCompleted(task.id)}
          >
            {task.completed && <Check size={10} strokeWidth={3} aria-hidden="true" />}
          </button>
        ) : (
          <span className="clean-chk" style={{ opacity: 0.45, flexShrink: 0 }} aria-hidden="true" />
        )}

        <Link
          to={`/?item=${encodeURIComponent(task.id)}`}
          onClick={(e) => {
            if (!e.ctrlKey && !e.metaKey && e.button === 0) {
              e.preventDefault();
              openItemModal(task.id);
            }
          }}
          className="sched-block-link"
        >
          <span className="sched-block-title">{task.title}</span>
          <span className="sched-block-meta">
            <span
              className={`sched-block-time ${status === 'overdue' ? 'danger' : isPast ? 'warn' : ''}`}
            >
              {entry.allDay ? 'Dia inteiro' : entry.time}
            </span>
            {list && (
              <span className="clean-row-meta-item">
                <i className="clean-list-dot" style={{ background: list.color }} />
                {list.name}
              </span>
            )}
            {stats.total > 0 && (
              <span className="clean-row-meta-item tabular">
                <CheckSquare size={11} aria-hidden="true" />
                {stats.done}/{stats.total}
              </span>
            )}
            {entry.isRecurring && <Repeat size={11} aria-hidden="true" />}
          </span>
        </Link>

        <button
          type="button"
          className={`clean-icon-btn ${task.starred ? 'star-active' : 'clean-hover-act'}`}
          style={{ width: 28, height: 28, flexShrink: 0 }}
          aria-label={task.starred ? `Remover ${task.title} dos favoritos` : `Favoritar ${task.title}`}
          aria-pressed={task.starred}
          onClick={() => void toggleItemStarred(task.id)}
        >
          <Star size={14} fill={task.starred ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
      </div>
    );
  };

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <header className="clean-view-head">
        <div style={{ minWidth: 0 }}>
          <h1>{pageTitle}</h1>
          <p className="clean-view-sub">{pageSubtitle}</p>
        </div>

        <div className="clean-view-actions">
          {!isViewingToday && (
            <button type="button" className="clean-btn outline" onClick={() => setSelectedDateStr(todayStr)}>
              Hoje
            </button>
          )}
          <NewItemMenuButton defaultDateStr={isViewingToday ? undefined : selectedDateStr} />
          <AccountMenuControls placement="mobile-header" />
        </div>
      </header>

      <div className="clean-scroll">
        <div className="clean-narrow">
          {/* 7-day Week Strip */}
          <div className="week-strip" role="group" aria-label="Dias da semana">
            {weekDays.map((d) => {
              const selected = d.str === selectedDateStr;
              return (
                <button
                  key={d.str}
                  type="button"
                  className={`week-strip-btn ${d.isToday ? 'is-today' : ''} ${selected ? 'is-selected' : ''}`}
                  aria-current={d.isToday ? 'date' : undefined}
                  aria-pressed={selected}
                  onClick={() => setSelectedDateStr(d.str)}
                >
                  <span className="week-strip-wd">{d.wd}</span>
                  <span className="week-strip-dn">{d.num}</span>
                  <span className="week-strip-dots" aria-hidden="true">
                    {d.dots.map((c, idx) => (
                      <i key={`${d.str}_${idx}`} style={{ background: c }} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Overdue section */}
          {overdueItems.length > 0 && (
            <section className={`clean-group ${overdueOpen ? '' : 'collapsed'}`} aria-label="Atrasadas">
              <div className="clean-group-head">
                <button
                  type="button"
                  className="clean-group-toggle"
                  aria-expanded={overdueOpen}
                  onClick={() => setOverdueOpen((v) => !v)}
                >
                  <ChevronDown size={14} className="chev" aria-hidden="true" />
                  <span style={{ color: 'var(--error-text)' }}>Atrasadas</span>
                  <span className="clean-group-cnt danger">{overdueItems.length}</span>
                </button>
              </div>
              {overdueOpen && (
                <div className="sched-day-row home-overdue-row">
                  <div aria-hidden="true" />
                  <div className="sched-day-list">
                  {overdueItems.map((task) => {
                    const list = lists.find((l) => l.id === task.listId);
                    const isSelected = editingItemId === task.id;
                    return (
                      <div
                        key={task.id}
                        className={`sched-block is-task is-overdue ${isSelected ? 'selected' : ''}`}
                      >
                        <button
                          type="button"
                          className={`clean-chk ${task.starred ? 'p-high' : 'p-med'}`}
                          style={{ flexShrink: 0 }}
                          aria-label={`Concluir ${task.title}`}
                          onClick={() => void toggleItemCompleted(task.id)}
                        />
                        <Link
                          to={`/?item=${encodeURIComponent(task.id)}`}
                          onClick={(e) => {
                            if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                              e.preventDefault();
                              openItemModal(task.id);
                            }
                          }}
                          className="sched-block-link"
                        >
                          <span className="sched-block-title">{task.title}</span>
                          <span className="sched-block-meta">
                            <span className="sched-block-time danger">
                              {formatReminderShort(task.reminderAt, Boolean(task.reminderAllDay))}
                            </span>
                            {list && (
                              <span className="clean-row-meta-item">
                                <i className="clean-list-dot" style={{ background: list.color }} />
                                {list.name}
                              </span>
                            )}
                          </span>
                        </Link>
                        <button
                          type="button"
                          className={`clean-icon-btn ${task.starred ? 'star-active' : 'clean-hover-act'}`}
                          style={{ width: 28, height: 28, flexShrink: 0 }}
                          aria-label={task.starred ? 'Remover dos favoritos' : 'Favoritar'}
                          onClick={() => void toggleItemStarred(task.id)}
                        >
                          <Star size={14} fill={task.starred ? 'currentColor' : 'none'} aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Today / Selected Day Agenda (with untimed tasks at the top when viewing Today) */}
          <section className="clean-group" aria-label={isViewingToday ? 'Hoje' : 'Agenda'}>
            <div className="clean-group-head">
              <span>{isViewingToday ? 'Hoje' : 'Agenda'}</span>
              <span className="clean-group-cnt">{totalTodayCount}</span>
            </div>

            <div className={`sched-day-row ${isViewingToday ? 'today' : ''} home-sched-row`}>
              <div className="sched-day-badge">
                <small>{WEEKDAYS_SHORT[selectedDate.getDay()]}</small>
                <b>{selectedDate.getDate()}</b>
              </div>
              <div className="sched-day-list">
                {totalTodayCount === 0 ? (
                  <div style={{ padding: '10px 4px', color: 'var(--muted)', fontSize: '0.875rem' }}>
                    Dia livre — nenhum evento ou tarefa agendada.
                  </div>
                ) : (
                  <>
                    {isViewingToday &&
                      untimedItems.map((task) => {
                        const list = lists.find((l) => l.id === task.listId);
                        const stats = getChecklistStats(task);
                        const isSelected = editingItemId === task.id;
                        return (
                          <div
                            key={`untimed_${task.id}`}
                            className={`sched-block is-task ${isSelected ? 'selected' : ''}`}
                          >
                            <button
                              type="button"
                              className={`clean-chk ${task.starred ? 'p-high' : ''}`}
                              style={{ flexShrink: 0 }}
                              aria-label={`Concluir ${task.title}`}
                              onClick={() => void toggleItemCompleted(task.id)}
                            />
                            <Link
                              to={`/?item=${encodeURIComponent(task.id)}`}
                              onClick={(e) => {
                                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                                  e.preventDefault();
                                  openItemModal(task.id);
                                }
                              }}
                              className="sched-block-link"
                            >
                              <span className="sched-block-title">{task.title}</span>
                              {(list || stats.total > 0) && (
                                <span className="sched-block-meta">
                                  {list && (
                                    <span className="clean-row-meta-item">
                                      <i className="clean-list-dot" style={{ background: list.color }} />
                                      {list.name}
                                    </span>
                                  )}
                                  {stats.total > 0 && (
                                    <span className="clean-row-meta-item tabular">
                                      <CheckSquare size={11} aria-hidden="true" />
                                      {stats.done}/{stats.total}
                                    </span>
                                  )}
                                </span>
                              )}
                            </Link>
                            <button
                              type="button"
                              className={`clean-icon-btn ${task.starred ? 'star-active' : 'clean-hover-act'}`}
                              style={{ width: 28, height: 28, flexShrink: 0 }}
                              aria-label={task.starred ? 'Remover dos favoritos' : 'Favoritar'}
                              onClick={() => void toggleItemStarred(task.id)}
                            >
                              <Star size={14} fill={task.starred ? 'currentColor' : 'none'} aria-hidden="true" />
                            </button>
                          </div>
                        );
                      })}

                    {entries.map((entry, idx) => (
                      <div
                        key={
                          entry.kind === 'holiday'
                            ? entry.raw.id
                            : entry.kind === 'event'
                              ? `e_${entry.raw.sourceId}_${idx}`
                              : `t_${entry.raw.id}_${idx}`
                        }
                        style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
                      >
                        {isViewingToday && idx === nowInsertIndex && (
                          <div className="sched-now-line" aria-label={`Agora, ${nowTimeStr}`}>
                            <span>{nowTimeStr}</span>
                          </div>
                        )}
                        {renderAgendaEntry(entry, isViewingToday)}
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
