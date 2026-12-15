import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Check, CheckSquare, ChevronLeft, ChevronRight, Plus, Repeat, X } from 'lucide-react';
import type { TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from '../../components/modals/ModalDialog';
import { getChecklistStats, getReminderStatus, MONTHS_PT, toDateStr, WEEKDAYS_SHORT } from '../../utils/dates';
import { getBrazilHolidaysForDate, type BrazilHoliday } from '../../utils/brazilHolidays';
import { expandEventsForDate, expandTasksForDate, formatExpandedEventTime, type ExpandedCalendarEvent } from '../../utils/recurrence';
import { stripMarkdown } from '../../utils/markdown';
import { shouldIgnoreSingleKeyShortcut } from '../../utils/shortcuts';

type CalEntry =
  | { kind: 'holiday'; time: '00:00'; allDay: true; raw: BrazilHoliday }
  | { kind: 'event'; time: string; allDay: boolean; raw: ExpandedCalendarEvent }
  | { kind: 'task'; time: string; allDay: boolean; raw: TaskItem; isProjectedOccurrence: boolean; isRecurring: boolean; occurrenceDate: string };

export function CalendarView() {
  const {
    events,
    items,
    weekStartsOn,
    calendarView: view,
    setCalendarView: setView,
    calendarCursor: cursor,
    setCalendarCursor: setCursor,
    showCalendarEvents,
    setShowCalendarEvents,
    showCalendarReminders,
    setShowCalendarReminders,
    showBrazilHolidays,
    setShowBrazilHolidays,
    calendarLayers,
    openEventModal,
    openItemModal,
    openNewEventModal,
    openNewItemModal,
    toggleItemCompleted
  } = useWorkspace();

  const holidayColor = calendarLayers.holidays.color;
  const reminderColor = calendarLayers.reminders.color;

  const getContrastText = (hex: string): string => {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return '#ffffff';
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.62 ? '#111827' : '#ffffff';
  };

  const [quickDate, setQuickDate] = useState<string | null>(null);
  const [dayDetailDate, setDayDetailDate] = useState<string | null>(null);
  const weekScrollRef = useRef<HTMLDivElement>(null);
  const todayColRef = useRef<HTMLDivElement>(null);
  const agendaScrollRef = useRef<HTMLDivElement>(null);
  const todayAgendaRef = useRef<HTMLDivElement>(null);
  const suppressWeekClickRef = useRef(false);
  const weekDragCleanupRef = useRef<(() => void) | null>(null);

  const todayStr = toDateStr(new Date());

  const handleDayClick = (dateStr: string) => {
    if (getEntriesForDate(dateStr).length > 0) {
      setDayDetailDate(dateStr);
    } else {
      setQuickDate(dateStr);
    }
  };

  const getWeekStart = (d: Date): Date => {
    const start = new Date(d);
    const diff = (d.getDay() - weekStartsOn + 7) % 7;
    start.setDate(d.getDate() - diff);
    return start;
  };

  useEffect(() => {
    if (view !== 'week') return;
    const raf = requestAnimationFrame(() => {
      const container = weekScrollRef.current;
      const target = todayColRef.current;
      if (!container || !target) return;
      const maxScroll = container.scrollWidth - container.clientWidth;
      if (maxScroll <= 0) return;
      const desired = target.offsetLeft - (container.clientWidth - target.clientWidth) / 2;
      container.scrollTo({ left: Math.max(0, Math.min(maxScroll, desired)), behavior: 'auto' });
    });
    return () => cancelAnimationFrame(raf);
  }, [view, cursor, weekStartsOn]);

  const getEntriesForDate = (dateStr: string): CalEntry[] => {
    const out: CalEntry[] = [];
    if (showBrazilHolidays) {
      getBrazilHolidaysForDate(dateStr).forEach((h) =>
        out.push({ kind: 'holiday', time: '00:00', allDay: true, raw: h })
      );
    }
    if (showCalendarEvents) {
      expandEventsForDate(events, dateStr).forEach((e) =>
        out.push({ kind: 'event', time: e.allDay ? '00:00' : e.startTime || '09:00', allDay: e.allDay, raw: e })
      );
    }
    if (showCalendarReminders) {
      expandTasksForDate(items, dateStr).forEach((t) =>
        out.push({
          kind: 'task',
          time: t.time,
          allDay: t.allDay,
          raw: t.item,
          isProjectedOccurrence: t.isProjectedOccurrence,
          isRecurring: t.isRecurring,
          occurrenceDate: t.occurrenceDate
        })
      );
    }
    return out.sort((a, b) => {
      if (a.kind === 'holiday' && b.kind !== 'holiday') return -1;
      if (b.kind === 'holiday' && a.kind !== 'holiday') return 1;
      return a.allDay === b.allDay ? a.time.localeCompare(b.time) : a.allDay ? -1 : 1;
    });
  };

  useEffect(() => {
    return () => {
      weekDragCleanupRef.current?.();
    };
  }, []);

  const handleWeekMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const container = weekScrollRef.current;
    if (!container) return;

    weekDragCleanupRef.current?.();

    const startX = e.clientX;
    const startScrollLeft = container.scrollLeft;
    let hasDragged = false;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const dx = moveEvent.clientX - startX;
      if (!hasDragged && Math.abs(dx) >= 5) {
        hasDragged = true;
        container.classList.add('dragging');
      }
      if (hasDragged) {
        moveEvent.preventDefault();
        container.scrollLeft = startScrollLeft - dx;
      }
    };

    const cleanup = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      container.classList.remove('dragging');
      weekDragCleanupRef.current = null;
    };

    const onMouseUp = () => {
      cleanup();
      if (hasDragged) {
        suppressWeekClickRef.current = true;
        setTimeout(() => {
          suppressWeekClickRef.current = false;
        }, 0);
      }
    };

    weekDragCleanupRef.current = cleanup;
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  useEffect(() => {
    if (view !== 'agenda') return;
    const raf = requestAnimationFrame(() => {
      const target = todayAgendaRef.current;
      if (!target) return;
      target.scrollIntoView({ block: 'start', behavior: 'auto' });
    });
    return () => cancelAnimationFrame(raf);
  }, [view, cursor]);

  const navigatePeriod = useCallback(
    (dir: 'prev' | 'next' | 'today') => {
      if (dir === 'today') {
        setCursor(new Date());
        return;
      }
      const delta = dir === 'next' ? 1 : -1;
      setCursor((prev) => {
        const d = new Date(prev);
        if (view === 'month' || view === 'agenda') d.setMonth(d.getMonth() + delta);
        else if (view === 'week') d.setDate(d.getDate() + delta * 7);
        else d.setDate(d.getDate() + delta);
        return d;
      });
    },
    [view, setCursor]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (shouldIgnoreSingleKeyShortcut(e)) return;

      const key = e.key.toLowerCase();
      if (key === 'w') {
        e.preventDefault();
        setView('week');
      } else if (key === 'm') {
        e.preventDefault();
        setView('month');
      } else if (key === 'd') {
        e.preventDefault();
        setView('day');
      } else if (key === 'p') {
        e.preventDefault();
        setView('agenda');
      } else if (key === 't') {
        e.preventDefault();
        navigatePeriod('today');
      } else if (e.key === ',') {
        e.preventDefault();
        navigatePeriod('prev');
      } else if (e.key === '.') {
        e.preventDefault();
        navigatePeriod('next');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setView, navigatePeriod]);

  let periodTitle = `${MONTHS_PT[cursor.getMonth()]} ${cursor.getFullYear()}`;
  if (view === 'day') {
    periodTitle = `${WEEKDAYS_SHORT[cursor.getDay()]}, ${cursor.getDate()} ${MONTHS_PT[cursor.getMonth()].slice(0, 3)} ${cursor.getFullYear()}`;
  } else if (view === 'week') {
    const start = getWeekStart(cursor);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
    periodTitle = sameMonth
      ? `${start.getDate()}–${end.getDate()} ${MONTHS_PT[end.getMonth()].slice(0, 3)} ${end.getFullYear()}`
      : `${start.getDate()} ${MONTHS_PT[start.getMonth()].slice(0, 3)}–${end.getDate()} ${MONTHS_PT[end.getMonth()].slice(0, 3)} ${end.getFullYear()}`;
  }

  const renderMonth = () => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const firstDay = new Date(year, month, 1);
    const offset = (firstDay.getDay() - weekStartsOn + 7) % 7;
    const gridStart = new Date(year, month, 1 - offset);
    const orderedWeekdays = weekStartsOn === 1 ? [...WEEKDAYS_SHORT.slice(1), WEEKDAYS_SHORT[0]] : WEEKDAYS_SHORT;

    const cells: Date[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      cells.push(d);
    }

    return (
      <div className="cal-month-wrap">
        <div className="cal-weekdays">
          {orderedWeekdays.map((w) => (
            <div key={w} className="cal-weekday">{w}</div>
          ))}
        </div>
        <div className="cal-month-grid">
          {cells.map((d) => {
            const dateStr = toDateStr(d);
            const inMonth = d.getMonth() === month;
            const isToday = dateStr === todayStr;
            const entries = getEntriesForDate(dateStr);
            const dayLabel = `${d.getDate()} de ${MONTHS_PT[d.getMonth()]} de ${d.getFullYear()}`;

            return (
              <div
                key={dateStr}
                className={`cal-day-cell ${inMonth ? '' : 'outside'}`}
                onClick={() => handleDayClick(dateStr)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <button
                    type="button"
                    className={`cal-day-trigger ${isToday ? 'today' : ''}`}
                    aria-label={
                      entries.length > 0
                        ? `Ver ${entries.length} itens em ${dayLabel}`
                        : `Criar evento ou tarefa em ${dayLabel}`
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDayClick(dateStr);
                    }}
                  >
                    {d.getDate()}
                  </button>
                </div>

                  <div className="cal-mobile-dots" aria-hidden="true">
                    {entries.slice(0, 4).map((entry, idx) => {
                      const dotColor =
                        entry.kind === 'holiday'
                          ? holidayColor
                          : entry.kind === 'event'
                            ? entry.raw.color
                            : reminderColor;
                      return <span key={idx} className="cal-mobile-dot" style={{ background: dotColor }} />;
                    })}
                  </div>

                  <div className="cal-day-entries" style={{ display: 'flex', flexDirection: 'column', gap: 3, overflow: 'hidden' }}>
                    {entries.slice(0, 4).map((entry) => {
                      if (entry.kind === 'holiday') {
                        const h = entry.raw;
                        return (
                          <div
                            key={h.id}
                            style={{
                              padding: '2px 6px',
                              borderRadius: 6,
                              fontSize: 11,
                              display: 'flex',
                              alignItems: 'center',
                              gap: 4,
                              overflow: 'hidden',
                              whiteSpace: 'nowrap',
                              background: holidayColor,
                              color: getContrastText(holidayColor)
                            }}
                            title={`${h.name} — ${h.description}`}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: 600 }}>{h.name}</span>
                          </div>
                        );
                      }

                      if (entry.kind === 'event') {
                        const ev = entry.raw;
                        const isSolidAllDay = ev.allDay;
                        return (
                          <Link
                            key={`ev_${ev.sourceId}_${ev.occurrenceDate}`}
                            to={`/calendario?event=${encodeURIComponent(ev.sourceId)}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                                e.preventDefault();
                                openEventModal(ev.sourceId, ev.occurrenceDate);
                              }
                            }}
                            style={
                              isSolidAllDay
                                ? {
                                    padding: '2px 6px',
                                    borderRadius: 6,
                                    fontSize: 11,
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    overflow: 'hidden',
                                    whiteSpace: 'nowrap',
                                    background: ev.color,
                                    color: getContrastText(ev.color)
                                  }
                                : {
                                    padding: '2px 6px',
                                    borderRadius: 6,
                                    fontSize: 11,
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    overflow: 'hidden',
                                    whiteSpace: 'nowrap',
                                    background: 'color-mix(in srgb, var(--muted) 20%, var(--card-elevated))',
                                    borderLeft: `3px solid ${ev.color}`,
                                    color: 'var(--fg)'
                                  }
                            }
                            title={ev.title}
                          >
                            {ev.spanTotalDays > 1 ? (
                              <span className="mono" style={{ opacity: 0.8, fontSize: 10 }}>
                                {ev.spanDayIndex}/{ev.spanTotalDays}
                              </span>
                            ) : (
                              !ev.allDay && <span className="mono" style={{ opacity: 0.78 }}>{ev.startTime}</span>
                            )}
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: 600 }}>{ev.title}</span>
                            {ev.isRecurringInstance && <Repeat size={10} style={{ flexShrink: 0, opacity: 0.75 }} aria-hidden="true" />}
                          </Link>
                        );
                      }

                      const task = entry.raw;
                      const reminderStatus = entry.isProjectedOccurrence ? 'none' : getReminderStatus(task);
                      const statusClass = reminderStatus !== 'none' ? reminderStatus : '';
                      const taskAccent =
                        reminderStatus === 'overdue'
                          ? 'var(--error)'
                          : reminderStatus === 'past-time'
                            ? 'var(--warning-solid)'
                            : reminderColor;
                      const statusText =
                        reminderStatus === 'overdue'
                          ? 'var(--error-text)'
                          : reminderStatus === 'past-time'
                            ? 'var(--warning-text)'
                            : 'var(--fg)';
                      return (
                        <div
                          key={`it_${task.id}_${entry.occurrenceDate}`}
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            padding: '2px 6px',
                            borderRadius: 6,
                            fontSize: 11,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 5,
                            background: `color-mix(in srgb, ${taskAccent} 18%, var(--card-elevated))`,
                            border: `1px solid color-mix(in srgb, ${taskAccent} 35%, transparent)`
                          }}
                        >
                          {!entry.isProjectedOccurrence && (
                            <button
                              type="button"
                              className={`check-circle ${statusClass} ${task.completed ? 'done' : ''}`}
                              style={{
                                width: 13,
                                height: 13,
                                borderColor: task.completed ? undefined : taskAccent
                              }}
                              aria-label={task.completed ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
                              aria-pressed={task.completed}
                              onClick={() => toggleItemCompleted(task.id)}
                            >
                              {task.completed && <Check size={9} strokeWidth={3} aria-hidden="true" />}
                            </button>
                          )}
                          <Link
                            to={`/calendario?item=${encodeURIComponent(task.id)}`}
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
                              gap: 4,
                              overflow: 'hidden',
                              whiteSpace: 'nowrap',
                              textDecoration: task.completed ? 'line-through' : 'none',
                              opacity: task.completed ? 0.6 : 1,
                              color: statusText,
                              fontWeight: 500
                            }}
                          >
                            {!entry.allDay && <span className="mono" style={{ opacity: 0.78 }}>{entry.time}</span>}
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{task.title}</span>
                            {entry.isRecurring && <Repeat size={10} style={{ flexShrink: 0, opacity: 0.75 }} aria-hidden="true" />}
                          </Link>
                        </div>
                      );
                    })}
                    {entries.length > 4 && (
                      <div style={{ fontSize: 11, color: 'var(--muted)', paddingLeft: 4 }}>+{entries.length - 4} mais</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
      </div>
    );
  };

  // Compact horizontal sequence of 7 days (Sun–Sat or Mon–Sun based on weekStartsOn)
  const renderWeek = () => {
    const start = getWeekStart(cursor);
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const str = toDateStr(d);
      return { date: d, str, isToday: str === todayStr };
    });

    return (
      <div
        className="cal-week-scroll"
        ref={weekScrollRef}
        onMouseDown={handleWeekMouseDown}
        onDragStart={(e) => e.preventDefault()}
        onClickCapture={(e) => {
          if (suppressWeekClickRef.current) {
            e.preventDefault();
            e.stopPropagation();
            suppressWeekClickRef.current = false;
          }
        }}
      >
        <div className="cal-week-row">
          {days.map((day) => {
            const entries = getEntriesForDate(day.str);
            return (
              <div
                key={day.str}
                ref={day.isToday ? todayColRef : undefined}
                className={`cal-week-col ${day.isToday ? 'today' : ''}`}
              >
                <div
                  style={{
                    padding: '8px 10px',
                    borderBottom: '1px solid var(--border)',
                    background: 'var(--sidebar)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexShrink: 0
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 999,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 12,
                        fontWeight: 700,
                        background: day.isToday ? 'var(--primary)' : 'var(--hover)',
                        color: day.isToday ? 'var(--primary-fg)' : 'var(--fg)'
                      }}
                    >
                      {day.date.getDate()}
                    </span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: day.isToday ? 'var(--primary)' : 'var(--muted)' }}>
                      {WEEKDAYS_SHORT[day.date.getDay()]}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    {entries.length > 0 && <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{entries.length}</span>}
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      style={{ width: 26, minHeight: 26, border: 0 }}
                      onClick={() => setQuickDate(day.str)}
                      aria-label={`Adicionar em ${day.date.getDate()}/${day.date.getMonth() + 1}`}
                      title={`Adicionar em ${day.date.getDate()}/${day.date.getMonth() + 1}`}
                    >
                      <Plus size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div
                  style={{ flex: 1, overflowY: 'auto', padding: 8, display: 'flex', flexDirection: 'column', gap: 6, cursor: 'pointer' }}
                  onClick={() => handleDayClick(day.str)}
                >
                  {entries.length === 0 ? (
                    <div style={{ padding: '18px 0', textAlign: 'center', fontSize: 12, color: 'var(--muted)', opacity: 0.7 }}>
                      Livre
                    </div>
                  ) : (
                    entries.map((entry) => {
                      if (entry.kind === 'holiday') {
                        const h = entry.raw;
                        return (
                          <div
                            key={h.id}
                            style={{
                              borderRadius: 6,
                              padding: '5px 8px',
                              background: holidayColor,
                              color: getContrastText(holidayColor),
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 2
                            }}
                            title={h.description}
                          >
                            <span style={{ fontSize: 12, fontWeight: 600, lineHeight: 1.3, wordBreak: 'break-word' }}>
                              {h.name}
                            </span>
                            <span className="mono" style={{ fontSize: 10, opacity: 0.82 }}>
                              {h.kind === 'national' ? 'Feriado BR' : 'Ponto facultativo'}
                            </span>
                          </div>
                        );
                      }

                      if (entry.kind === 'event') {
                        const ev = entry.raw;
                        if (ev.allDay) {
                          return (
                            <Link
                              key={`ev_${ev.sourceId}_${ev.occurrenceDate}`}
                              to={`/calendario?event=${encodeURIComponent(ev.sourceId)}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                                  e.preventDefault();
                                  openEventModal(ev.sourceId, ev.occurrenceDate);
                                }
                              }}
                              style={{
                                borderRadius: 6,
                                padding: '5px 8px',
                                background: ev.color,
                                color: getContrastText(ev.color),
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 6
                              }}
                            >
                              <span style={{ fontSize: 12, fontWeight: 600, lineHeight: 1.3, wordBreak: 'break-word' }}>
                                {ev.title}
                              </span>
                              {(ev.isRecurringInstance || ev.spanTotalDays > 1) && (
                                <span className="mono" style={{ fontSize: 10, opacity: 0.85, display: 'inline-flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
                                  {ev.spanTotalDays > 1 && `${ev.spanDayIndex}/${ev.spanTotalDays}`}
                                  {ev.isRecurringInstance && <Repeat size={10} aria-hidden="true" />}
                                </span>
                              )}
                            </Link>
                          );
                        }

                        return (
                          <Link
                            key={`ev_${ev.sourceId}_${ev.occurrenceDate}`}
                            to={`/calendario?event=${encodeURIComponent(ev.sourceId)}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                                e.preventDefault();
                                openEventModal(ev.sourceId, ev.occurrenceDate);
                              }
                            }}
                            style={{
                              borderRadius: 6,
                              padding: '6px 8px',
                              borderLeft: `4px solid ${ev.color}`,
                              background: 'color-mix(in srgb, var(--muted) 20%, var(--card-elevated))',
                              color: 'var(--fg)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 2
                            }}
                          >
                            <span style={{ fontSize: 12, fontWeight: 600, lineHeight: 1.3, wordBreak: 'break-word' }}>
                              {ev.title}
                            </span>
                            <span className="mono" style={{ fontSize: 11, color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <span>{formatExpandedEventTime(ev)}</span>
                              {ev.isRecurringInstance && <Repeat size={10} aria-hidden="true" />}
                            </span>
                          </Link>
                        );
                      }

                      const task = entry.raw;
                      const reminderStatus = entry.isProjectedOccurrence ? 'none' : getReminderStatus(task);
                      const statusClass = reminderStatus !== 'none' ? reminderStatus : '';
                      const taskAccent =
                        reminderStatus === 'overdue'
                          ? 'var(--error)'
                          : reminderStatus === 'past-time'
                            ? 'var(--warning-solid)'
                            : reminderColor;
                      const statusAccentText =
                        reminderStatus === 'overdue'
                          ? 'var(--error-text)'
                          : reminderStatus === 'past-time'
                            ? 'var(--warning-text)'
                            : null;
                      const stats = task.isProject ? getChecklistStats(task) : null;
                      return (
                        <div
                          key={`it_${task.id}_${entry.occurrenceDate}`}
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            borderRadius: 6,
                            padding: '5px 8px',
                            background: `color-mix(in srgb, ${taskAccent} 18%, var(--card-elevated))`,
                            border: `1px solid color-mix(in srgb, ${taskAccent} 35%, transparent)`,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 3
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                            {!entry.isProjectedOccurrence && (
                              <button
                                type="button"
                                className={`check-circle ${statusClass} ${task.completed ? 'done' : ''}`}
                                style={{
                                  width: 15,
                                  height: 15,
                                  marginTop: 1,
                                  borderColor: task.completed ? undefined : taskAccent
                                }}
                                aria-label={task.completed ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
                                aria-pressed={task.completed}
                                onClick={() => toggleItemCompleted(task.id)}
                              >
                                {task.completed && <Check size={10} strokeWidth={3} aria-hidden="true" />}
                              </button>
                            )}
                            <Link
                              to={`/calendario?item=${encodeURIComponent(task.id)}`}
                              onClick={(e) => {
                                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                                  e.preventDefault();
                                  openItemModal(task.id);
                                }
                              }}
                              style={{
                                flex: 1,
                                minWidth: 0,
                                fontSize: 12,
                                fontWeight: 500,
                                lineHeight: 1.35,
                                wordBreak: 'break-word',
                                textDecoration: task.completed ? 'line-through' : 'none',
                                opacity: task.completed ? 0.6 : 1,
                                color: statusAccentText || 'var(--fg)'
                              }}
                            >
                              {task.title}
                            </Link>
                          </div>
                          {(!entry.allDay || entry.isRecurring || (stats && stats.total > 0)) && (
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingLeft: entry.isProjectedOccurrence ? 0 : 21 }}>
                              <span className="mono" style={{ fontSize: 10, color: statusAccentText || 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                {!entry.allDay && (
                                  <>
                                    <Bell size={10} aria-hidden="true" /> {entry.time}
                                  </>
                                )}
                                {entry.isRecurring && <Repeat size={10} aria-hidden="true" />}
                              </span>
                              {stats && stats.total > 0 && (
                                <span className="mono" style={{ fontSize: 10, color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                  <CheckSquare size={10} aria-hidden="true" /> {stats.done}/{stats.total}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // Compact chronological Day view (no empty hours)
  const renderDay = () => {
    const dayStr = toDateStr(cursor);
    const isToday = dayStr === todayStr;
    const entries = getEntriesForDate(dayStr);
    const allDays = entries.filter((e) => e.allDay);
    const timed = entries.filter((e) => !e.allDay);
    const monthShort = MONTHS_PT[cursor.getMonth()].slice(0, 3).toUpperCase();
    const weekdayShort = WEEKDAYS_SHORT[cursor.getDay()].toUpperCase();

    return (
      <div className="view-scroll">
        <div style={{ maxWidth: 760, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {entries.length > 0 && (
            <div className="cal-agenda-wrap cal-agenda-inline">
              <div className={`cal-agenda-day ${isToday ? 'today' : ''}`}>
                <button
                  type="button"
                  className="cal-agenda-date"
                  onClick={() => setQuickDate(dayStr)}
                  title={`Adicionar item em ${cursor.getDate()} de ${MONTHS_PT[cursor.getMonth()]}`}
                >
                  <span className={`cal-agenda-daynum ${isToday ? 'today' : ''}`}>{cursor.getDate()}</span>
                  <span className="cal-agenda-weekday">
                    {monthShort}. {weekdayShort}.
                  </span>
                </button>
                <div className="cal-agenda-items">
                  {allDays.map((entry) => renderAgendaEntry(entry))}
                  {timed.map((entry) => renderAgendaEntry(entry))}
                </div>
              </div>
            </div>
          )}

          {entries.length === 0 && (
            <button
              type="button"
              onClick={() => setQuickDate(dayStr)}
              style={{ width: '100%', borderRadius: 16, border: '1px dashed var(--border-control)', background: 'transparent', padding: 36, textAlign: 'center', cursor: 'pointer' }}
            >
              <div style={{ fontSize: 14, color: 'var(--muted)' }}>Nenhum evento ou lembrete neste dia</div>
              <div style={{ fontSize: 12, color: 'var(--primary-text)', marginTop: 6, fontWeight: 500 }}>Agendar evento ou lembrete</div>
            </button>
          )}
        </div>
      </div>
    );
  };

  const formatEventAgendaTime = (ev: ExpandedCalendarEvent): string => {
    if (ev.spanTotalDays > 1) {
      if (ev.allDay) return `Dia inteiro (${ev.spanDayIndex}/${ev.spanTotalDays})`;
      if (ev.spanDayIndex === 1) return `${ev.startTime} (${ev.spanDayIndex}/${ev.spanTotalDays})`;
      if (ev.spanDayIndex === ev.spanTotalDays) return `Até ${ev.endTime} (${ev.spanDayIndex}/${ev.spanTotalDays})`;
      return `Dia inteiro (${ev.spanDayIndex}/${ev.spanTotalDays})`;
    }
    if (ev.allDay) return 'Dia inteiro';
    return ev.endTime ? `${ev.startTime} – ${ev.endTime}` : ev.startTime;
  };

  const renderAgendaEntry = (entry: CalEntry, onBeforeOpen?: () => void) => {
    if (entry.kind === 'holiday') {
      const h = entry.raw;
      return (
        <div
          key={h.id}
          className="cal-agenda-row"
          title={`${h.name} — ${h.description}`}
        >
          <span className="cal-agenda-dot" style={{ background: holidayColor }} aria-hidden="true" />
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
              onBeforeOpen?.();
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
          {!entry.isProjectedOccurrence && (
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
            to={`/calendario?item=${encodeURIComponent(task.id)}`}
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                e.preventDefault();
                onBeforeOpen?.();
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
              className={`cal-agenda-title ${task.starred ? 'important' : ''}`}
              style={{
                textDecoration: task.completed ? 'line-through' : 'none',
                opacity: task.completed ? 0.6 : 1,
                color: 'var(--fg)'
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
        </div>
      </div>
    );
  };

  const renderAgenda = () => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const monthShort = MONTHS_PT[month].slice(0, 3).toUpperCase();

    const daysWithEntries: Array<{ date: Date; dateStr: string; entries: CalEntry[] }> = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);
      const dateStr = toDateStr(d);
      const entries = getEntriesForDate(dateStr);
      if (entries.length > 0) {
        daysWithEntries.push({ date: d, dateStr, entries });
      }
    }

    return (
      <div ref={agendaScrollRef} className="cal-agenda-wrap">
        {daysWithEntries.length === 0 ? (
          <div style={{ padding: 32, display: 'flex', justifyContent: 'center' }}>
            <button
              type="button"
              onClick={() => setQuickDate(toDateStr(new Date(year, month, 1)))}
              style={{
                width: '100%',
                maxWidth: 520,
                borderRadius: 16,
                border: '1px dashed var(--border-control)',
                background: 'transparent',
                padding: 36,
                textAlign: 'center',
                cursor: 'pointer'
              }}
            >
              <div style={{ fontSize: 14, color: 'var(--muted)' }}>
                Nenhum evento ou lembrete em {MONTHS_PT[month]} de {year}
              </div>
              <div style={{ fontSize: 12, color: 'var(--primary-text)', marginTop: 6, fontWeight: 500 }}>
                Agendar evento ou lembrete
              </div>
            </button>
          </div>
        ) : (
          daysWithEntries.map(({ date, dateStr, entries }) => {
            const isToday = dateStr === todayStr;
            const weekdayShort = WEEKDAYS_SHORT[date.getDay()].toUpperCase();

            return (
              <div
                key={dateStr}
                ref={isToday ? todayAgendaRef : undefined}
                className={`cal-agenda-day ${isToday ? 'today' : ''}`}
              >
                <button
                  type="button"
                  className="cal-agenda-date"
                  onClick={() => handleDayClick(dateStr)}
                  title={`Ver detalhes ou adicionar em ${date.getDate()} de ${MONTHS_PT[month]}`}
                >
                  <span className={`cal-agenda-daynum ${isToday ? 'today' : ''}`}>{date.getDate()}</span>
                  <span className="cal-agenda-weekday">
                    {monthShort}. {weekdayShort}.
                  </span>
                </button>

                <div className="cal-agenda-items">
                  {entries.map((entry) => renderAgendaEntry(entry))}
                </div>
              </div>
            );
          })
        )}
      </div>
    );
  };

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div className="view-header cal-view-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
          <button type="button" className="btn btn-sm" style={{ flexShrink: 0 }} title="Ir para hoje (T)" onClick={() => navigatePeriod('today')}>Hoje</button>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
            <button
              type="button"
              className="btn btn-ghost btn-icon btn-sm"
              aria-label="Período anterior"
              title="Período anterior (,)"
              onClick={() => navigatePeriod('prev')}
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-icon btn-sm"
              aria-label="Próximo período"
              title="Próximo período (.)"
              onClick={() => navigatePeriod('next')}
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
          <h1 className="view-title cal-view-title" style={{ marginLeft: 4 }}>{periodTitle}</h1>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <div className="segmented" role="group" aria-label="Modo de visualização do calendário">
            {(['month', 'week', 'day', 'agenda'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={`segmented-btn ${view === m ? 'active' : ''}`}
                aria-pressed={view === m}
                title={
                  m === 'month'
                    ? 'Visão mensal (M)'
                    : m === 'week'
                      ? 'Visão semanal (W)'
                      : m === 'day'
                        ? 'Visão diária (D)'
                        : 'Visão programação do mês (P)'
                }
                onClick={() => setView(m)}
              >
                {m === 'month' ? 'Mês' : m === 'week' ? 'Semana' : m === 'day' ? 'Dia' : 'Programação'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Mobile-only calendar layers strip (desktop uses LeftNavRail) */}
      <div className="mobile-only-strip" style={{ padding: '8px 14px', borderBottom: '1px solid var(--border)', gap: 6, flexShrink: 0 }}>
        <div className="smart-strip" role="group" aria-label="Camadas do calendário">
          <button
            type="button"
            className={`smart-tab ${showCalendarEvents ? 'active' : ''}`}
            aria-pressed={showCalendarEvents}
            style={{ cursor: 'pointer', border: 0 }}
            onClick={() => setShowCalendarEvents(!showCalendarEvents)}
          >
            <span className="dot" aria-hidden="true" style={{ background: calendarLayers.events.color }} />
            <span>{calendarLayers.events.name}</span>
          </button>
          <button
            type="button"
            className={`smart-tab ${showCalendarReminders ? 'active' : ''}`}
            aria-pressed={showCalendarReminders}
            style={{ cursor: 'pointer', border: 0 }}
            onClick={() => setShowCalendarReminders(!showCalendarReminders)}
          >
            <span className="dot" aria-hidden="true" style={{ background: calendarLayers.reminders.color }} />
            <span>{calendarLayers.reminders.name}</span>
          </button>
          <button
            type="button"
            className={`smart-tab ${showBrazilHolidays ? 'active' : ''}`}
            aria-pressed={showBrazilHolidays}
            style={{ cursor: 'pointer', border: 0 }}
            onClick={() => setShowBrazilHolidays(!showBrazilHolidays)}
          >
            <span className="dot" aria-hidden="true" style={{ background: holidayColor }} />
            <span>{calendarLayers.holidays.name}</span>
          </button>
        </div>
      </div>

      <div
        key={view}
        className="cal-view-transition"
        style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      >
        {view === 'month' ? renderMonth() : view === 'week' ? renderWeek() : view === 'agenda' ? renderAgenda() : renderDay()}
      </div>

      {/* Day items detail modal */}
      <ModalDialog
        open={dayDetailDate !== null}
        onClose={() => setDayDetailDate(null)}
        ariaLabelledBy="cal-day-detail-title"
        boxClassName="modal-box"
        boxStyle={{ maxWidth: 560 }}
      >
        {dayDetailDate && (() => {
          const [y, m, d] = dayDetailDate.split('-').map(Number);
          const dateObj = new Date(y, (m || 1) - 1, d || 1);
          const heading = `${WEEKDAYS_SHORT[dateObj.getDay()]}, ${dateObj.getDate()} de ${MONTHS_PT[dateObj.getMonth()]} ${dateObj.getFullYear()}`;
          const dayEntries = getEntriesForDate(dayDetailDate);

          return (
            <>
              <div className="modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <h2 id="cal-day-detail-title" className="modal-title">
                    {heading}
                  </h2>
                  <span className="badge">{dayEntries.length}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon btn-sm"
                  aria-label="Fechar modal"
                  onClick={() => setDayDetailDate(null)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>

              <div
                className="modal-body"
                style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: '60vh', overflowY: 'auto' }}
              >
                {dayEntries.length === 0 ? (
                  <div style={{ padding: '20px 0', textAlign: 'center', fontSize: 13, color: 'var(--muted)' }}>
                    Nenhum item neste dia.
                  </div>
                ) : (
                  <div className="cal-agenda-wrap cal-agenda-inline" style={{ padding: '8px 10px' }}>
                    <div className="cal-agenda-items">
                      {dayEntries.map((entry) => renderAgendaEntry(entry, () => setDayDetailDate(null)))}
                    </div>
                  </div>
                )}
              </div>

              <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
                <button type="button" className="btn btn-sm" onClick={() => setDayDetailDate(null)}>
                  Fechar
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    const d = dayDetailDate;
                    setDayDetailDate(null);
                    setQuickDate(d);
                  }}
                >
                  <Plus size={14} aria-hidden="true" /> Adicionar neste dia
                </button>
              </div>
            </>
          );
        })()}
      </ModalDialog>

      {/* Day quick create modal */}
      <ModalDialog
        open={quickDate !== null}
        onClose={() => setQuickDate(null)}
        ariaLabelledBy="cal-quick-create-title"
        boxClassName="modal-box sm"
        boxStyle={{ maxWidth: 340 }}
      >
        {quickDate && (
          <>
            <div className="modal-header">
              <h2 id="cal-quick-create-title" className="modal-title">
                Criar em {quickDate.split('-').reverse().join('/')}
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon btn-sm"
                aria-label="Fechar modal"
                onClick={() => setQuickDate(null)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                className="item-card"
                style={{ cursor: 'pointer', textAlign: 'left', flexDirection: 'column', gap: 2 }}
                onClick={() => {
                  const d = quickDate;
                  setQuickDate(null);
                  openNewEventModal(d);
                }}
              >
                <strong style={{ fontSize: '0.8125rem' }}>Novo evento</strong>
                <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>Compromisso com horário na agenda</span>
              </button>
              <button
                type="button"
                className="item-card"
                style={{ cursor: 'pointer', textAlign: 'left', flexDirection: 'column', gap: 2 }}
                onClick={() => {
                  const d = quickDate;
                  setQuickDate(null);
                  openNewItemModal({ isProject: false, reminderEnabled: true, reminderAt: `${d}T09:00` });
                }}
              >
                <strong style={{ fontSize: '0.8125rem' }}>Nova tarefa com lembrete</strong>
                <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>Aparece nas listas e no calendário</span>
              </button>
              <button
                type="button"
                className="item-card"
                style={{ cursor: 'pointer', textAlign: 'left', flexDirection: 'column', gap: 2 }}
                onClick={() => {
                  const d = quickDate;
                  setQuickDate(null);
                  openNewItemModal({ isProject: true, reminderEnabled: true, reminderAt: `${d}T09:00` });
                }}
              >
                <strong style={{ fontSize: '0.8125rem' }}>Novo projeto com lembrete</strong>
                <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>Checklists, comentários e Quadro</span>
              </button>
            </div>
          </>
        )}
      </ModalDialog>
    </div>
  );
}
