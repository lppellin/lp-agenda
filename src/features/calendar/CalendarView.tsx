import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Plus,
  Repeat,
  X
} from 'lucide-react';
import type { TaskItem } from '../../../shared/types';
import { useWorkspace, type CalViewMode } from '../../context/WorkspaceContext';
import { ModalDialog } from '../../components/modals/ModalDialog';
import { MobileCreateSheet } from '../../components/modals/MobileCreateSheet';
import { MiniCalendar } from '../../components/ui/MiniCalendar';
import { NewItemMenuButton } from '../../components/ui/NewItemMenuButton';
import { AccountMenuControls } from '../../components/layout/AccountMenuControls';
import { getChecklistStats, getReminderStatus, MONTHS_PT, toDateStr, WEEKDAYS_SHORT } from '../../utils/dates';
import { getBrazilHolidaysForDate, type BrazilHoliday } from '../../utils/brazilHolidays';
import { expandEventsForDate, expandTasksForDate, formatExpandedEventTime, type ExpandedCalendarEvent } from '../../utils/recurrence';
import { shouldIgnoreSingleKeyShortcut } from '../../utils/shortcuts';
import { usePresence } from '../../utils/usePresence';

type CalEntry =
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
    showCalendarReminders,
    showBrazilHolidays,
    calendarLayers,
    openEventModal,
    openItemModal,
    toggleItemCompleted
  } = useWorkspace();

  const holidayColor = calendarLayers.holidays.color;

  const [quickDate, setQuickDate] = useState<string | null>(null);
  const [dayDetailDate, setDayDetailDate] = useState<string | null>(null);
  const [selectedMonthDate, setSelectedMonthDate] = useState<string>(() => toDateStr(new Date()));
  const [mobileMiniOpen, setMobileMiniOpen] = useState(false);
  const [mobileViewMenuOpen, setMobileViewMenuOpen] = useState(false);
  const [swipeDragX, setSwipeDragX] = useState(0);
  const [swipeAnim, setSwipeAnim] = useState<'next' | 'prev' | null>(null);
  const swipeTouchRef = useRef<{ x: number; y: number; locked: 'x' | 'y' | null } | null>(null);
  const { mounted: mobileViewMenuMounted, state: mobileViewMenuState } = usePresence(mobileViewMenuOpen, 150);

  const weekScrollRef = useRef<HTMLDivElement>(null);
  const todayColRef = useRef<HTMLDivElement>(null);
  const agendaScrollRef = useRef<HTMLDivElement>(null);
  const todayAgendaRef = useRef<HTMLDivElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const suppressWeekClickRef = useRef(false);
  const weekDragCleanupRef = useRef<(() => void) | null>(null);

  const todayStr = toDateStr(new Date());

  // On mobile, if user never saved a calendar view preference, default to 'agenda'
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 960 && !localStorage.getItem('lp_agenda_cal_view')) {
      setView('agenda');
    }
  }, [setView]);

  useEffect(() => {
    if (!mobileViewMenuOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target as Node)) {
        setMobileViewMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMobileViewMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [mobileViewMenuOpen]);

  const getWeekStart = (d: Date): Date => {
    const start = new Date(d);
    const diff = (d.getDay() - weekStartsOn + 7) % 7;
    start.setDate(d.getDate() - diff);
    return start;
  };

  const getEntriesForDate = useCallback(
    (dateStr: string): CalEntry[] => {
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
    },
    [showBrazilHolidays, showCalendarEvents, showCalendarReminders, events, items]
  );

  const handleDayClick = (dateStr: string) => {
    if (getEntriesForDate(dateStr).length > 0) {
      setDayDetailDate(dateStr);
    } else {
      setQuickDate(dateStr);
    }
  };

  const handleMonthDaySelect = (dateStr: string) => {
    if (typeof window !== 'undefined' && window.innerWidth < 960) {
      setSelectedMonthDate(dateStr);
      return;
    }
    handleDayClick(dateStr);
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
      todayAgendaRef.current?.scrollIntoView({ block: 'start', behavior: 'auto' });
    });
    return () => cancelAnimationFrame(raf);
  }, [view, cursor]);

  const navigatePeriod = useCallback(
    (dir: 'prev' | 'next' | 'today') => {
      if (dir === 'today') {
        setSwipeAnim(null);
        setCursor(new Date());
        setSelectedMonthDate(toDateStr(new Date()));
        return;
      }
      setSwipeAnim(dir);
      const delta = dir === 'next' ? 1 : -1;
      setCursor((prev) => {
        const d = new Date(prev);
        if (view === 'month' || view === 'agenda') {
          d.setDate(1);
          d.setMonth(d.getMonth() + delta);
          const nextMonthStr = toDateStr(d);
          const nowToday = toDateStr(new Date());
          setSelectedMonthDate(
            nextMonthStr.slice(0, 7) === nowToday.slice(0, 7) ? nowToday : nextMonthStr
          );
        } else if (view === 'week') {
          d.setDate(d.getDate() + delta * 7);
        } else {
          d.setDate(d.getDate() + delta);
        }
        return d;
      });
    },
    [view, setCursor]
  );

  const handlePeriodTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    swipeTouchRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      locked: null
    };
    setSwipeDragX(0);
  };

  const handlePeriodTouchMove = (e: React.TouchEvent) => {
    const st = swipeTouchRef.current;
    if (!st || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - st.x;
    const dy = e.touches[0].clientY - st.y;
    if (!st.locked) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      st.locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    if (st.locked === 'x') {
      setSwipeDragX(Math.max(-64, Math.min(64, dx * 0.32)));
    }
  };

  const handlePeriodTouchEnd = (e: React.TouchEvent) => {
    const st = swipeTouchRef.current;
    swipeTouchRef.current = null;
    setSwipeDragX(0);
    if (!st || st.locked !== 'x') return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - st.x;
    if (Math.abs(dx) >= 44) {
      navigatePeriod(dx < 0 ? 'next' : 'prev');
    }
  };

  const handlePeriodTouchCancel = () => {
    swipeTouchRef.current = null;
    setSwipeDragX(0);
  };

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

  const activeMonthDates = useMemo(() => {
    const set = new Set<string>();
    const y = cursor.getFullYear();
    const m = cursor.getMonth();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    for (let d = 1; d <= daysInMonth; d++) {
      const str = toDateStr(new Date(y, m, d));
      if (getEntriesForDate(str).length > 0) set.add(str);
    }
    return set;
  }, [cursor, getEntriesForDate]);

  let periodTitle = `${MONTHS_PT[cursor.getMonth()]} ${cursor.getFullYear()}`;
  if (view === 'day') {
    periodTitle = `${WEEKDAYS_SHORT[cursor.getDay()]}, ${cursor.getDate()} ${MONTHS_PT[cursor.getMonth()].slice(0, 3)} ${cursor.getFullYear()}`;
  } else if (view === 'week') {
    const start = getWeekStart(cursor);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
    periodTitle = sameMonth
      ? `${start.getDate()} – ${end.getDate()} ${MONTHS_PT[end.getMonth()].slice(0, 3).toLowerCase()} ${end.getFullYear()}`
      : `${start.getDate()} ${MONTHS_PT[start.getMonth()].slice(0, 3).toLowerCase()} – ${end.getDate()} ${MONTHS_PT[end.getMonth()].slice(0, 3).toLowerCase()} ${end.getFullYear()}`;
  }

  /* ==================== MONTH VIEW (Google Calendar Clean Style) ==================== */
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

    const selectedDayEntries = getEntriesForDate(selectedMonthDate);
    const [selY, selM, selD] = selectedMonthDate.split('-').map(Number);
    const selectedDayObj = new Date(selY, selM - 1, selD);
    const selectedDayLabel =
      selectedMonthDate === todayStr
        ? `Hoje · ${selD} de ${MONTHS_PT[selM - 1].toLowerCase()}`
        : `${WEEKDAYS_SHORT[selectedDayObj.getDay()]}, ${selD} de ${MONTHS_PT[selM - 1].toLowerCase()}`;

    return (
      <div className="cal-month-shell">
      <div
        key={`month-${year}-${month}`}
        className={`cal-month-clean cal-swipeable ${swipeAnim ? `cal-swipe-${swipeAnim}` : ''}`}
        style={
          swipeDragX !== 0
            ? { transform: `translateX(${swipeDragX}px)`, transition: 'none' }
            : undefined
        }
        onTouchStart={handlePeriodTouchStart}
        onTouchMove={handlePeriodTouchMove}
        onTouchEnd={handlePeriodTouchEnd}
        onTouchCancel={handlePeriodTouchCancel}
      >
        {orderedWeekdays.map((wd) => (
          <div key={wd} className="cal-month-wh">
            {wd}
          </div>
        ))}

        {cells.map((d, idx) => {
          const dateStr = toDateStr(d);
          const isOut = d.getMonth() !== month;
          const isToday = dateStr === todayStr;
          const isSelected = dateStr === selectedMonthDate;
          const dow = d.getDay();
          const isWeekend = dow === 0 || dow === 6;
          const col = idx % 7;
          const entries = getEntriesForDate(dateStr);
          const maxShow = 4;
          const visible = entries.length > maxShow ? entries.slice(0, maxShow - 1) : entries.slice(0, maxShow);
          const dayLabel = d.getDate() === 1 ? `1 ${MONTHS_PT[d.getMonth()].slice(0, 3).toLowerCase()}` : d.getDate();
          const dotColors = entries.slice(0, 3).map((e) =>
            e.kind === 'event' ? e.raw.color : e.kind === 'holiday' ? holidayColor : calendarLayers.reminders.color
          );

          return (
            <div
              key={dateStr}
              role="button"
              tabIndex={0}
              aria-label={`${d.getDate()} de ${MONTHS_PT[d.getMonth()]}, ${entries.length} ${entries.length === 1 ? 'compromisso' : 'compromissos'}`}
              aria-pressed={isSelected}
              className={`cal-month-cell ${isOut ? 'is-out' : ''} ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''} ${isWeekend ? 'is-weekend' : ''}`}
              onClick={() => handleMonthDaySelect(dateStr)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleMonthDaySelect(dateStr);
                }
              }}
            >
              <span className="cal-month-dnum">{dayLabel}</span>

              <span className="cal-month-dots" aria-hidden="true">
                {dotColors.map((c, dotIdx) => (
                  <i key={`${dateStr}_dot_${dotIdx}`} style={{ background: c }} />
                ))}
              </span>

              {visible.map((entry) => {
                if (entry.kind === 'holiday') {
                  const h = entry.raw;
                  return (
                    <div
                      key={h.id}
                      className="cal-ev-line is-allday"
                      style={{ '--ev-c': holidayColor } as React.CSSProperties}
                      title={`${h.name} — ${h.description}`}
                    >
                      <span className="ev-n">{h.name}</span>
                    </div>
                  );
                }

                if (entry.kind === 'event') {
                  const ev = entry.raw;
                  if (ev.allDay || ev.spanTotalDays > 1) {
                    const spanClass =
                      ev.spanTotalDays > 1
                        ? ev.spanDayIndex === 1
                          ? 'span-start'
                          : ev.spanDayIndex === ev.spanTotalDays
                            ? 'span-end'
                            : 'span-mid'
                        : '';
                    const showTitle = ev.spanTotalDays === 1 || ev.spanDayIndex === 1 || col === 0;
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
                        className={`cal-ev-line is-allday ${spanClass}`}
                        style={{ '--ev-c': ev.color } as React.CSSProperties}
                        title={ev.title}
                      >
                        <span className="ev-n" style={{ visibility: showTitle ? 'visible' : 'hidden' }}>
                          {ev.title}
                        </span>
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
                      className="cal-ev-line"
                      title={`${ev.startTime} ${ev.title}`}
                    >
                      <span className="clean-list-dot" style={{ background: ev.color }} aria-hidden="true" />
                      <span className="ev-t">{ev.startTime}</span>
                      <span className="ev-n">{ev.title}</span>
                    </Link>
                  );
                }

                const task = entry.raw;
                const status = entry.isProjectedOccurrence ? 'none' : getReminderStatus(task);
                return (
                  <Link
                    key={`it_${task.id}_${entry.occurrenceDate}`}
                    to={`/calendario?item=${encodeURIComponent(task.id)}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                        e.preventDefault();
                        openItemModal(task.id);
                      }
                    }}
                    className={`cal-ev-line ${status === 'overdue' ? 'is-late' : ''} ${task.completed ? 'is-done' : ''}`}
                    title={task.title}
                  >
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        border: `1.5px solid ${status === 'overdue' ? 'var(--error)' : task.starred ? 'var(--p-high)' : 'var(--muted)'}`,
                        flexShrink: 0,
                        background: task.completed ? 'var(--muted)' : 'transparent'
                      }}
                      aria-hidden="true"
                    />
                    {!entry.allDay && <span className="ev-t">{entry.time}</span>}
                    <span className="ev-n">{task.title}</span>
                  </Link>
                );
              })}

              {entries.length > maxShow && <div className="cal-ev-more">+{entries.length - (maxShow - 1)} mais</div>}
            </div>
          );
        })}
      </div>

      {/* Mobile inline agenda for the selected month day (Google Calendar style) */}
      <div className="cal-month-mobile-agenda">
        <div className="cal-month-mobile-agenda-head">
          <span>{selectedDayLabel}</span>
          <button
            type="button"
            className="clean-group-act"
            onClick={() => setQuickDate(selectedMonthDate)}
          >
            + Novo
          </button>
        </div>
        {selectedDayEntries.length === 0 ? (
          <div className="cal-month-mobile-empty">Dia livre — toque em + Novo para agendar.</div>
        ) : (
          <div className="cal-month-mobile-list">
            {selectedDayEntries.map((entry) => {
              if (entry.kind === 'holiday') {
                return (
                  <div
                    key={entry.raw.id}
                    className="sched-block is-allday"
                    style={{ '--ev-c': holidayColor } as React.CSSProperties}
                  >
                    <span className="sched-block-title">{entry.raw.name}</span>
                  </div>
                );
              }
              if (entry.kind === 'event') {
                const ev = entry.raw;
                return (
                  <button
                    key={`m_ev_${ev.sourceId}_${ev.occurrenceDate}`}
                    type="button"
                    className={`sched-block ${ev.allDay ? 'is-allday' : ''}`}
                    style={{ '--ev-c': ev.color, textAlign: 'left', border: 0, cursor: 'pointer' } as React.CSSProperties}
                    onClick={() => openEventModal(ev.sourceId, ev.occurrenceDate)}
                  >
                    <span className="sched-block-title">{ev.title}</span>
                    {!ev.allDay && <span className="sched-block-time">{formatExpandedEventTime(ev)}</span>}
                  </button>
                );
              }
              const task = entry.raw;
              const status = entry.isProjectedOccurrence ? 'none' : getReminderStatus(task);
              return (
                <div key={`m_it_${task.id}_${entry.occurrenceDate}`} className="sched-block is-task">
                  {!entry.isProjectedOccurrence && (
                    <button
                      type="button"
                      className={`clean-chk ${task.starred ? 'p-high' : status === 'overdue' ? 'p-med' : ''} ${task.completed ? 'done' : ''}`}
                      aria-label={task.completed ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
                      onClick={() => void toggleItemCompleted(task.id)}
                    >
                      {task.completed && <Check size={10} strokeWidth={3} aria-hidden="true" />}
                    </button>
                  )}
                  <button
                    type="button"
                    style={{ flex: 1, minWidth: 0, textAlign: 'left', border: 0, background: 'transparent', cursor: 'pointer', color: 'inherit', padding: 0 }}
                    onClick={() => openItemModal(task.id)}
                  >
                    <div
                      className="sched-block-title"
                      style={{
                        textDecoration: task.completed ? 'line-through' : 'none',
                        opacity: task.completed ? 0.65 : 1
                      }}
                    >
                      {task.title}
                    </div>
                    <div className="sched-block-time" style={{ color: status === 'overdue' ? 'var(--error-text)' : undefined }}>
                      {entry.allDay ? 'Dia inteiro' : entry.time}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
      </div>
    );
  };

  /* ==================== WEEK VIEW (Compact grouped 7 days — NO empty hours!) ==================== */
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
        className="cal-week-clean-scroll"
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
        <div className="cal-week-clean-row">
          {days.map((day) => {
            const entries = getEntriesForDate(day.str);
            return (
              <div
                key={day.str}
                ref={day.isToday ? todayColRef : undefined}
                className={`cal-week-clean-col ${day.isToday ? 'today' : ''}`}
              >
                <div className="cal-week-clean-head">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: '50%',
                        display: 'grid',
                        placeItems: 'center',
                        fontSize: 13,
                        fontWeight: 600,
                        background: day.isToday ? 'var(--primary)' : 'transparent',
                        color: day.isToday ? '#ffffff' : 'var(--fg)',
                        fontVariantNumeric: 'tabular-nums'
                      }}
                    >
                      {day.date.getDate()}
                    </span>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        textTransform: 'uppercase',
                        letterSpacing: '0.03em',
                        color: day.isToday ? 'var(--primary-text)' : 'var(--muted)'
                      }}
                    >
                      {WEEKDAYS_SHORT[day.date.getDay()]}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    {entries.length > 0 && (
                      <span className="tabular" style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                        {entries.length}
                      </span>
                    )}
                    <button
                      type="button"
                      className="clean-icon-btn"
                      style={{ width: 26, height: 26 }}
                      onClick={() => setQuickDate(day.str)}
                      aria-label={`Adicionar em ${day.date.getDate()}/${day.date.getMonth() + 1}`}
                    >
                      <Plus size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div
                  className="cal-week-clean-body"
                  onClick={() => handleDayClick(day.str)}
                  style={{ cursor: 'pointer' }}
                >
                  {entries.length === 0 ? (
                    <div style={{ padding: '20px 0', textAlign: 'center', fontSize: 12.5, color: 'var(--muted)', opacity: 0.7 }}>
                      Livre
                    </div>
                  ) : (
                    entries.map((entry) => {
                      if (entry.kind === 'holiday') {
                        const h = entry.raw;
                        return (
                          <div
                            key={h.id}
                            className="sched-block is-allday"
                            style={{ '--ev-c': holidayColor } as React.CSSProperties}
                            title={h.description}
                          >
                            <span className="sched-block-title">{h.name}</span>
                            <span className="sched-block-time">
                              {h.kind === 'national' ? 'Feriado BR' : 'Ponto facultativo'}
                            </span>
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
                              e.stopPropagation();
                              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                                e.preventDefault();
                                openEventModal(ev.sourceId, ev.occurrenceDate);
                              }
                            }}
                            className={`sched-block ${ev.allDay ? 'is-allday' : ''}`}
                            style={{ '--ev-c': ev.color } as React.CSSProperties}
                          >
                            <span className="sched-block-title">{ev.title}</span>
                            <span className="sched-block-time">
                              {formatExpandedEventTime(ev)}
                              {ev.isRecurringInstance && ' · Recorrente'}
                            </span>
                          </Link>
                        );
                      }

                      const task = entry.raw;
                      const status = entry.isProjectedOccurrence ? 'none' : getReminderStatus(task);
                      const stats = getChecklistStats(task);
                      return (
                        <div
                          key={`it_${task.id}_${entry.occurrenceDate}`}
                          className="sched-block is-task"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {!entry.isProjectedOccurrence && (
                            <button
                              type="button"
                              className={`clean-chk ${task.starred ? 'p-high' : status === 'overdue' ? 'p-med' : ''} ${task.completed ? 'done' : ''}`}
                              style={{ flexShrink: 0 }}
                              aria-label={task.completed ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
                              onClick={() => void toggleItemCompleted(task.id)}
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
                            style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', textDecoration: 'none', color: 'inherit' }}
                          >
                            <span
                              className="sched-block-title"
                              style={{
                                textDecoration: task.completed ? 'line-through' : 'none',
                                opacity: task.completed ? 0.6 : 1
                              }}
                            >
                              {task.title}
                            </span>
                            <span
                              className="sched-block-time"
                              style={{ color: status === 'overdue' ? 'var(--error-text)' : undefined }}
                            >
                              {entry.allDay ? 'Dia todo' : entry.time}
                              {stats.total > 0 && ` · ${stats.done}/${stats.total}`}
                            </span>
                          </Link>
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

  /* ==================== DAY VIEW (Clean compact list without empty hours) ==================== */
  const renderDay = () => {
    const dateStr = toDateStr(cursor);
    const entries = getEntriesForDate(dateStr);
    const isCursorToday = dateStr === todayStr;
    const dayHeading = `${WEEKDAYS_SHORT[cursor.getDay()]}, ${cursor.getDate()} de ${MONTHS_PT[cursor.getMonth()].toLowerCase()}`;
    return (
      <div
        className="clean-scroll cal-swipeable"
        style={{ borderTop: '1px solid var(--border)' }}
        onTouchStart={handlePeriodTouchStart}
        onTouchMove={handlePeriodTouchMove}
        onTouchEnd={handlePeriodTouchEnd}
        onTouchCancel={handlePeriodTouchCancel}
      >
        <div
          key={`day-${dateStr}`}
          className={`clean-narrow ${swipeAnim ? `cal-swipe-${swipeAnim}` : ''}`}
          style={{
            paddingTop: 12,
            ...(swipeDragX !== 0 ? { transform: `translateX(${swipeDragX}px)`, transition: 'none' } : {})
          }}
        >
          <div className="mobile-only cal-day-mobile-bar">
            <span className={isCursorToday ? 'today' : ''}>
              {isCursorToday ? `Hoje · ${dayHeading}` : dayHeading}
            </span>
          </div>
          {entries.length === 0 ? (
            <div style={{ padding: '40px 8px', textAlign: 'center', color: 'var(--muted)' }}>
              Nenhum evento ou tarefa neste dia.
            </div>
          ) : (
            <div className="clean-rows">
              {entries.map((entry) => {
                if (entry.kind === 'holiday') {
                  const h = entry.raw;
                  return (
                    <div key={h.id} className="clean-row">
                      <span className="clean-row-time">Dia todo</span>
                      <span className="clean-ev-bar" style={{ background: holidayColor }} />
                      <div className="clean-row-main">
                        <span className="clean-row-title">{h.name}</span>
                        <span className="clean-row-meta">
                          <span>{h.description}</span>
                        </span>
                      </div>
                      <span />
                    </div>
                  );
                }
                if (entry.kind === 'event') {
                  const ev = entry.raw;
                  return (
                    <div key={`ev_${ev.sourceId}_${ev.occurrenceDate}`} className="clean-row">
                      <span className="clean-row-time">{ev.allDay ? 'Dia todo' : ev.startTime}</span>
                      <span className="clean-ev-bar" style={{ background: ev.color }} />
                      <Link
                        to={`/calendario?event=${encodeURIComponent(ev.sourceId)}`}
                        onClick={(e) => {
                          if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                            e.preventDefault();
                            openEventModal(ev.sourceId, ev.occurrenceDate);
                          }
                        }}
                        className="clean-row-main"
                      >
                        <span className="clean-row-title">{ev.title}</span>
                        <span className="clean-row-meta">
                          <span>{formatExpandedEventTime(ev)}</span>
                          {ev.isRecurringInstance && (
                            <span className="clean-row-meta-item">
                              <Repeat size={11} aria-hidden="true" /> Recorrente
                            </span>
                          )}
                        </span>
                      </Link>
                      <span />
                    </div>
                  );
                }
                const task = entry.raw;
                const status = entry.isProjectedOccurrence ? 'none' : getReminderStatus(task);
                return (
                  <div key={`it_${task.id}_${entry.occurrenceDate}`} className={`clean-row ${task.completed ? 'done' : ''}`}>
                    <span className={`clean-row-time ${status === 'overdue' ? 'danger' : ''}`}>
                      {entry.allDay ? 'Dia todo' : entry.time}
                    </span>
                    <button
                      type="button"
                      className={`clean-chk ${task.starred ? 'p-high' : ''} ${task.completed ? 'done' : ''}`}
                      aria-label={task.completed ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
                      onClick={() => void toggleItemCompleted(task.id)}
                    >
                      {task.completed && <Check size={10} strokeWidth={3} aria-hidden="true" />}
                    </button>
                    <Link
                      to={`/calendario?item=${encodeURIComponent(task.id)}`}
                      onClick={(e) => {
                        if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                          e.preventDefault();
                          openItemModal(task.id);
                        }
                      }}
                      className="clean-row-main"
                    >
                      <span className="clean-row-title">{task.title}</span>
                    </Link>
                    <span />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  /* ==================== AGENDA VIEW (M3 Expressive Tonal Schedule) ==================== */
  const renderAgenda = () => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysWithEntries: Array<{ date: Date; str: string; entries: CalEntry[]; isToday: boolean }> = [];

    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(year, month, d);
      const str = toDateStr(date);
      const entries = getEntriesForDate(str);
      if (entries.length > 0 || str === todayStr) {
        daysWithEntries.push({ date, str, entries, isToday: str === todayStr });
      }
    }

    return (
      <div className="clean-scroll" ref={agendaScrollRef} style={{ borderTop: '1px solid var(--border)' }}>
        <div className="clean-narrow">
          {daysWithEntries.length === 0 ? (
            <div style={{ padding: '40px 8px', textAlign: 'center', color: 'var(--muted)' }}>
              Nenhum compromisso neste mês.
            </div>
          ) : (
            daysWithEntries.map((day) => (
              <div
                key={day.str}
                ref={day.isToday ? todayAgendaRef : undefined}
                className={`sched-day-row ${day.isToday ? 'today' : ''}`}
              >
                <div className="sched-day-badge">
                  <small>{WEEKDAYS_SHORT[day.date.getDay()]}</small>
                  <b>{day.date.getDate()}</b>
                </div>
                <div className="sched-day-list">
                  {day.entries.length === 0 ? (
                    <div style={{ fontSize: 13, color: 'var(--muted)', padding: '10px 4px' }}>Dia livre</div>
                  ) : (
                    day.entries.map((entry) => {
                      if (entry.kind === 'holiday') {
                        const h = entry.raw;
                        return (
                          <div
                            key={h.id}
                            className="sched-block is-allday"
                            style={{ '--ev-c': holidayColor } as React.CSSProperties}
                          >
                            <span className="sched-block-title">{h.name}</span>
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
                            className={`sched-block ${ev.allDay ? 'is-allday' : ''}`}
                            style={{ '--ev-c': ev.color } as React.CSSProperties}
                          >
                            <span className="sched-block-title">{ev.title}</span>
                            {!ev.allDay && <span className="sched-block-time">{formatExpandedEventTime(ev)}</span>}
                          </Link>
                        );
                      }
                      const task = entry.raw;
                      const status = entry.isProjectedOccurrence ? 'none' : getReminderStatus(task);
                      return (
                        <div key={`it_${task.id}_${entry.occurrenceDate}`} className="sched-block is-task">
                          {!entry.isProjectedOccurrence && (
                            <button
                              type="button"
                              className={`clean-chk ${task.starred ? 'p-high' : status === 'overdue' ? 'p-med' : ''} ${task.completed ? 'done' : ''}`}
                              style={{ width: 18, height: 18, flexShrink: 0 }}
                              aria-label={task.completed ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
                              onClick={() => void toggleItemCompleted(task.id)}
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
                            style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', textDecoration: 'none', color: 'inherit' }}
                          >
                            <span
                              className="sched-block-title"
                              style={{
                                textDecoration: task.completed ? 'line-through' : 'none',
                                opacity: task.completed ? 0.6 : 1
                              }}
                            >
                              {task.title}
                            </span>
                            <span className="sched-block-time" style={{ color: status === 'overdue' ? 'var(--error-text)' : undefined }}>
                              {entry.allDay ? 'Dia todo' : entry.time}
                            </span>
                          </Link>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  };

  const dayDetailEntries = dayDetailDate ? getEntriesForDate(dayDetailDate) : [];

  const viewOptions: Array<{ id: CalViewMode; label: string }> = [
    { id: 'day', label: 'Dia' },
    { id: 'week', label: 'Semana' },
    { id: 'month', label: 'Mês' },
    { id: 'agenda', label: 'Agenda' }
  ];

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Desktop Calendar Header */}
      <header className="cal-clean-head desktop-only">
        <button type="button" className="clean-btn outline" onClick={() => navigatePeriod('today')}>
          Hoje
        </button>
        <button
          type="button"
          className="clean-icon-btn"
          aria-label="Período anterior"
          onClick={() => navigatePeriod('prev')}
        >
          <ChevronLeft size={17} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="clean-icon-btn"
          aria-label="Próximo período"
          onClick={() => navigatePeriod('next')}
        >
          <ChevronRight size={17} aria-hidden="true" />
        </button>
        <h1>{periodTitle}</h1>

        <div className="clean-view-actions">
          <div className="clean-seg" role="group" aria-label="Visualização do calendário">
            {viewOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={view === opt.id}
                onClick={() => setView(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <NewItemMenuButton defaultDateStr={toDateStr(cursor)} className="" />
        </div>
      </header>

      {/* Mobile Calendar Header (Tappable month title opens mini-month!) */}
      <header className="cal-clean-head mobile-only" style={{ justifyContent: 'space-between' }}>
        <button
          type="button"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            border: 0,
            background: 'transparent',
            padding: 0,
            color: 'var(--fg)',
            cursor: 'pointer',
            minWidth: 0
          }}
          aria-expanded={mobileMiniOpen}
          onClick={() => setMobileMiniOpen((o) => !o)}
        >
          <h1
            style={{
              margin: 0,
              fontSize: '1.3125rem',
              fontWeight: 700,
              letterSpacing: '-0.025em',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}
          >
            {MONTHS_PT[cursor.getMonth()]}
          </h1>
          <ChevronDown
            size={18}
            color="var(--muted)"
            style={{
              flexShrink: 0,
              transform: mobileMiniOpen ? 'rotate(180deg)' : 'none',
              transition: 'transform 180ms ease-out'
            }}
            aria-hidden="true"
          />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
          <button
            type="button"
            className="clean-icon-btn"
            style={{ width: 38, height: 38 }}
            aria-label="Ir para hoje"
            onClick={() => {
              navigatePeriod('today');
              setSelectedMonthDate(todayStr);
            }}
          >
            <Calendar size={19} aria-hidden="true" />
          </button>

          <div ref={mobileMenuRef} style={{ position: 'relative' }}>
            <button
              type="button"
              className="clean-icon-btn"
              style={{ width: 38, height: 38 }}
              aria-label="Alternar visualização"
              aria-haspopup="menu"
              aria-expanded={mobileViewMenuOpen}
              onClick={() => setMobileViewMenuOpen((o) => !o)}
            >
              <MoreHorizontal size={20} aria-hidden="true" />
            </button>
            {mobileViewMenuMounted && (
              <div
                className="dropdown-menu"
                data-state={mobileViewMenuState}
                style={{ top: 44, right: 0, left: 'auto', width: 168 }}
                role="menu"
              >
                {viewOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={view === opt.id}
                    className={`dropdown-item ${view === opt.id ? 'active' : ''}`}
                    style={{ justifyContent: 'space-between', fontSize: 13 }}
                    onClick={() => {
                      setView(opt.id);
                      setMobileViewMenuOpen(false);
                    }}
                  >
                    <span>{opt.label}</span>
                    {view === opt.id && <Check size={14} aria-hidden="true" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          <AccountMenuControls placement="mobile-header" />
        </div>
      </header>

      {/* Mobile collapsible Mini-Month */}
      <div className={`mobile-mini-cal-drawer ${mobileMiniOpen ? 'open' : ''}`} inert={!mobileMiniOpen}>
        <div style={{ padding: '0 12px 8px', width: '100%' }}>
          <MiniCalendar
            cursor={cursor}
            weekStartsOn={weekStartsOn}
            activeDates={activeMonthDates}
            onSelectDate={(d) => {
              setCursor(d);
              setMobileMiniOpen(false);
            }}
            onChangeMonth={(delta) =>
              setCursor((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1))
            }
          />
        </div>
      </div>

      {view === 'month' && renderMonth()}
      {view === 'week' && renderWeek()}
      {view === 'day' && renderDay()}
      {view === 'agenda' && renderAgenda()}

      {/* Day Detail Modal */}
      <ModalDialog
        open={dayDetailDate !== null}
        onClose={() => setDayDetailDate(null)}
        ariaLabelledBy="cal-day-detail-title"
        boxClassName="modal-box"
        boxStyle={{ maxWidth: 460 }}
      >
        <div className="modal-header">
          <h2 id="cal-day-detail-title" className="modal-title">
            {dayDetailDate ? dayDetailDate.split('-').reverse().join('/') : ''}
          </h2>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="clean-btn primary"
              style={{ height: 30, fontSize: 12.5 }}
              onClick={() => {
                const d = dayDetailDate;
                setDayDetailDate(null);
                if (d) setQuickDate(d);
              }}
            >
              <Plus size={14} aria-hidden="true" /> Novo
            </button>
            <button
              type="button"
              className="clean-icon-btn"
              aria-label="Fechar"
              onClick={() => setDayDetailDate(null)}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {dayDetailEntries.map((entry) => {
            if (entry.kind === 'holiday') {
              return (
                <div
                  key={entry.raw.id}
                  className="sched-block is-allday"
                  style={{ '--ev-c': holidayColor } as React.CSSProperties}
                >
                  <span className="sched-block-title">{entry.raw.name}</span>
                  <span className="sched-block-time">{entry.raw.description}</span>
                </div>
              );
            }
            if (entry.kind === 'event') {
              const ev = entry.raw;
              return (
                <button
                  key={`ev_${ev.sourceId}_${ev.occurrenceDate}`}
                  type="button"
                  className="sched-block"
                  style={{ '--ev-c': ev.color, textAlign: 'left', border: 0, cursor: 'pointer' } as React.CSSProperties}
                  onClick={() => {
                    setDayDetailDate(null);
                    openEventModal(ev.sourceId, ev.occurrenceDate);
                  }}
                >
                  <span className="sched-block-title">{ev.title}</span>
                  <span className="sched-block-time">{formatExpandedEventTime(ev)}</span>
                </button>
              );
            }
            const task = entry.raw;
            return (
              <div key={`it_${task.id}_${entry.occurrenceDate}`} className="sched-block is-task">
                <button
                  type="button"
                  className={`clean-chk ${task.starred ? 'p-high' : ''} ${task.completed ? 'done' : ''}`}
                  onClick={() => void toggleItemCompleted(task.id)}
                  aria-label={task.completed ? 'Reabrir' : 'Concluir'}
                >
                  {task.completed && <Check size={10} strokeWidth={3} aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  style={{ flex: 1, textAlign: 'left', border: 0, background: 'transparent', cursor: 'pointer', color: 'inherit' }}
                  onClick={() => {
                    setDayDetailDate(null);
                    openItemModal(task.id);
                  }}
                >
                  <div className="sched-block-title">{task.title}</div>
                  <div className="sched-block-time">{entry.allDay ? 'Dia todo' : entry.time}</div>
                </button>
              </div>
            );
          })}
        </div>
      </ModalDialog>

      {/* Unified Google-style Create Sheet when clicking empty day or "+ Novo" */}
      <MobileCreateSheet
        open={quickDate !== null}
        onClose={() => setQuickDate(null)}
        defaultMode="event"
        defaultDateStr={quickDate || undefined}
      />
    </div>
  );
}
