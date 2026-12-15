import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, CheckSquare, ChevronDown, Clock, Repeat, Star } from 'lucide-react';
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

type HomeViewMode = 'day' | 'list';

const HOME_MODE_STORAGE_KEY = 'lp_agenda_home_view_mode';

function readHomeViewMode(): HomeViewMode {
  try {
    return localStorage.getItem(HOME_MODE_STORAGE_KEY) === 'list' ? 'list' : 'day';
  } catch {
    return 'day';
  }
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
    saveItem,
    toggleItemCompleted,
    toggleItemStarred,
    notify
  } = useWorkspace();

  const now = new Date();
  const todayStr = toDateStr(now);
  const nowTimeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`;

  const [homeMode, setHomeModeState] = useState<HomeViewMode>(readHomeViewMode);
  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr);
  const [overdueOpen, setOverdueOpen] = useState(true);
  const [upcomingOpen, setUpcomingOpen] = useState(true);
  const [untimedOpen, setUntimedOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 960 : true
  );
  const [collapsedLists, setCollapsedLists] = useState<Record<string, boolean>>({});

  const setHomeMode = (mode: HomeViewMode) => {
    setHomeModeState(mode);
    try {
      localStorage.setItem(HOME_MODE_STORAGE_KEY, mode);
    } catch {
      // ignore
    }
  };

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

  const upcomingDays = useMemo(() => {
    const out: Array<{ date: Date; dateStr: string; label: string; entries: AgendaEntry[] }> = [];
    for (let offset = 1; offset <= 3; offset++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
      const str = toDateStr(d);
      const dayEntries = getEntriesForDate(str, events, items, showBrazilHolidays);
      if (dayEntries.length === 0) continue;
      const monthShort = MONTHS_PT[d.getMonth()].slice(0, 3).toLowerCase();
      const dateText = `${WEEKDAYS_SHORT[d.getDay()]}, ${pad(d.getDate())} ${monthShort}`;
      const label = offset === 1 ? `Amanhã · ${dateText}` : dateText;
      out.push({ date: d, dateStr: str, label, entries: dayEntries });
    }
    return out;
  }, [todayStr, events, items, showBrazilHolidays, holidaysVersion]);

  const upcomingTotalCount = useMemo(
    () => upcomingDays.reduce((acc, day) => acc + day.entries.length, 0),
    [upcomingDays]
  );

  const listGroups = useMemo(() => {
    const openItems = items.filter((i) => !i.completed);
    const sortByUrgency = (a: TaskItem, b: TaskItem) => {
      const rank = (t: TaskItem) => {
        const s = getReminderStatus(t);
        if (s === 'overdue') return 0;
        if (s === 'past-time') return 1;
        if (t.reminderEnabled && t.reminderAt && t.reminderAt.slice(0, 10) === todayStr) return 2;
        if (t.reminderEnabled && t.reminderAt) return 3;
        return 4;
      };
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      if (a.reminderEnabled && a.reminderAt && b.reminderEnabled && b.reminderAt) {
        return getReminderSortTimestamp(a) - getReminderSortTimestamp(b);
      }
      if (a.starred !== b.starred) return a.starred ? -1 : 1;
      return a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base' });
    };

    const groups: Array<{
      id: string;
      name: string;
      color: string;
      items: TaskItem[];
      overdueCount: number;
    }> = [];

    for (const list of lists) {
      const listItems = openItems.filter((i) => i.listId === list.id).sort(sortByUrgency);
      if (listItems.length > 0) {
        groups.push({
          id: list.id,
          name: list.name,
          color: list.color,
          items: listItems,
          overdueCount: listItems.filter((i) => isOverdue(i)).length
        });
      }
    }

    const knownListIds = new Set(lists.map((l) => l.id));
    const uncategorized = openItems.filter((i) => !i.listId || !knownListIds.has(i.listId)).sort(sortByUrgency);
    if (uncategorized.length > 0) {
      groups.push({
        id: '__none__',
        name: 'Sem lista',
        color: 'var(--muted)',
        items: uncategorized,
        overdueCount: uncategorized.filter((i) => isOverdue(i)).length
      });
    }

    return groups;
  }, [items, lists, todayStr]);

  const handleRescheduleAllOverdue = async () => {
    if (!overdueItems.length) return;
    for (const task of overdueItems) {
      const timePart = task.reminderAt && task.reminderAt.includes('T') ? task.reminderAt.slice(11, 16) : '12:00';
      await saveItem(
        {
          ...task,
          reminderEnabled: true,
          reminderAt: `${todayStr}T${timePart}`
        },
        false,
        { silent: true }
      );
    }
    notify(
      `${overdueItems.length} ${overdueItems.length === 1 ? 'tarefa reagendada' : 'tarefas reagendadas'}`,
      'Movidas para hoje',
      'success'
    );
  };

  const remainingEventsCount = useMemo(() => {
    if (!isViewingToday) return entries.filter((e) => e.kind === 'event').length;
    return entries.filter((e) => e.kind === 'event' && (e.allDay || (e.raw.endTime || e.time) >= nowTimeStr)).length;
  }, [entries, isViewingToday, nowTimeStr]);

  const nowInsertIndex = useMemo(() => {
    if (!isViewingToday) return -1;
    const idx = entries.findIndex((e) => !e.allDay && e.time > nowTimeStr);
    return idx;
  }, [entries, isViewingToday, nowTimeStr]);

  const pageTitle = isViewingToday
    ? 'Hoje'
    : `${WEEKDAYS_SHORT[selectedDate.getDay()]}, ${selectedDate.getDate()} de ${MONTHS_PT[selectedDate.getMonth()].toLowerCase()}`;
  const pageSubtitle = `${WEEKDAYS_FULL[selectedDate.getDay()]}, ${selectedDate.getDate()} de ${MONTHS_PT[selectedDate.getMonth()].toLowerCase()}`;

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
          {homeMode === 'day' && !isViewingToday && (
            <button type="button" className="clean-btn outline desktop-only" onClick={() => setSelectedDateStr(todayStr)}>
              Voltar para hoje
            </button>
          )}
          <div className="clean-seg desktop-only" role="group" aria-label="Modo de visualização da Home">
            <button type="button" aria-pressed={homeMode === 'day'} onClick={() => setHomeMode('day')}>
              Por dia
            </button>
            <button type="button" aria-pressed={homeMode === 'list'} onClick={() => setHomeMode('list')}>
              Por lista
            </button>
          </div>
          <NewItemMenuButton defaultDateStr={isViewingToday ? undefined : selectedDateStr} />
          <AccountMenuControls placement="mobile-header" />
        </div>
      </header>

      {/* Mobile Por dia / Por lista switcher */}
      <div className="mobile-only" style={{ padding: '0 16px 8px', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div className="clean-seg" role="group" aria-label="Modo de visualização da Home">
          <button type="button" aria-pressed={homeMode === 'day'} onClick={() => setHomeMode('day')}>
            Por dia
          </button>
          <button type="button" aria-pressed={homeMode === 'list'} onClick={() => setHomeMode('list')}>
            Por lista
          </button>
        </div>
        {homeMode === 'day' && !isViewingToday && (
          <button
            type="button"
            className="clean-btn outline"
            style={{ height: 30, fontSize: 12.5, padding: '0 10px' }}
            onClick={() => setSelectedDateStr(todayStr)}
          >
            Hoje
          </button>
        )}
      </div>

      <div className="clean-scroll">
        <div className="clean-narrow">
          {homeMode === 'list' ? (
            <>
              {overdueItems.length > 0 && (
                <div
                  className="mobile-overdue-alert"
                  style={{ cursor: 'default', marginTop: 14 }}
                  role="status"
                >
                  <Clock size={16} aria-hidden="true" />
                  <span>
                    {overdueItems.length} {overdueItems.length === 1 ? 'tarefa atrasada' : 'tarefas atrasadas'}
                  </span>
                  <span style={{ flex: 1 }} />
                  <button
                    type="button"
                    className="clean-group-act"
                    style={{ color: 'var(--error-text)', fontWeight: 600, padding: '2px 6px' }}
                    onClick={() => void handleRescheduleAllOverdue()}
                  >
                    Reagendar para hoje
                  </button>
                </div>
              )}

              {listGroups.length === 0 ? (
                <div style={{ padding: '40px 8px', textAlign: 'center', color: 'var(--muted)', fontSize: '0.875rem' }}>
                  Nenhuma tarefa pendente nas suas listas.
                </div>
              ) : (
                listGroups.map((grp) => {
                  const isCollapsed = Boolean(collapsedLists[grp.id]);
                  return (
                    <section
                      key={grp.id}
                      className={`clean-group ${isCollapsed ? 'collapsed' : ''}`}
                      aria-label={grp.name}
                    >
                      <div className="clean-group-head">
                        <button
                          type="button"
                          className="clean-group-toggle"
                          aria-expanded={!isCollapsed}
                          onClick={() => setCollapsedLists((prev) => ({ ...prev, [grp.id]: !prev[grp.id] }))}
                        >
                          <ChevronDown size={14} className="chev" aria-hidden="true" />
                          <span className="clean-list-dot" style={{ background: grp.color, width: 8, height: 8 }} />
                          <span>{grp.name}</span>
                          <span className="clean-group-cnt">{grp.items.length}</span>
                        </button>
                        {grp.overdueCount > 0 && (
                          <span
                            className="qa-chip red"
                            style={{ marginLeft: 'auto', height: 22, fontSize: 11.5 }}
                          >
                            {grp.overdueCount} {grp.overdueCount === 1 ? 'atrasada' : 'atrasadas'}
                          </span>
                        )}
                      </div>

                      {!isCollapsed && (
                        <div className="clean-rows no-time">
                          {grp.items.map((task) => {
                            const status = getReminderStatus(task);
                            const stats = getChecklistStats(task);
                            const isSelected = editingItemId === task.id;
                            const isTodayRem =
                              task.reminderEnabled && task.reminderAt && task.reminderAt.slice(0, 10) === todayStr;

                            return (
                              <div
                                key={task.id}
                                className={`clean-row ${task.completed ? 'done' : ''} ${isSelected ? 'selected' : ''}`}
                              >
                                <button
                                  type="button"
                                  className={`clean-chk ${task.starred ? 'p-high' : status === 'overdue' ? 'p-med' : ''} ${task.completed ? 'done' : ''}`}
                                  aria-label={task.completed ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
                                  aria-pressed={task.completed}
                                  onClick={() => void toggleItemCompleted(task.id)}
                                >
                                  {task.completed && <Check size={10} strokeWidth={3} aria-hidden="true" />}
                                </button>

                                <Link
                                  to={`/?item=${encodeURIComponent(task.id)}`}
                                  onClick={(e) => {
                                    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                                      e.preventDefault();
                                      openItemModal(task.id);
                                    }
                                  }}
                                  className="clean-row-main"
                                >
                                  <span className="clean-row-title">{task.title}</span>
                                  {stats.total > 0 && (
                                    <span className="clean-row-meta">
                                      <span className="clean-row-meta-item tabular">
                                        <CheckSquare size={11} aria-hidden="true" />
                                        {stats.done}/{stats.total}
                                      </span>
                                    </span>
                                  )}
                                </Link>

                                <span className="clean-row-right">
                                  <button
                                    type="button"
                                    className={`clean-icon-btn ${task.starred ? 'star-active' : 'clean-hover-act'}`}
                                    style={{ width: 26, height: 26 }}
                                    aria-label={task.starred ? 'Remover dos favoritos' : 'Favoritar'}
                                    onClick={() => void toggleItemStarred(task.id)}
                                  >
                                    <Star size={14} fill={task.starred ? 'currentColor' : 'none'} aria-hidden="true" />
                                  </button>
                                  {task.reminderEnabled && task.reminderAt && (
                                    <span className={status === 'overdue' ? 'danger' : isTodayRem ? 'accent' : ''}>
                                      {isTodayRem && !task.reminderAllDay
                                        ? `Hoje, ${task.reminderAt.slice(11, 16)}`
                                        : formatReminderShort(task.reminderAt, Boolean(task.reminderAllDay))}
                                    </span>
                                  )}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  );
                })
              )}
            </>
          ) : (
            <>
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

              {/* Overdue section (Calendar card style) */}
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
                    <button
                      type="button"
                      className="clean-group-act"
                      onClick={() => void handleRescheduleAllOverdue()}
                    >
                      Reagendar para hoje
                    </button>
                  </div>
                  {overdueOpen && (
                    <div className="sched-day-list" style={{ marginTop: 6 }}>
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
                  )}
                </section>
              )}

          {/* Unified Agenda section (Calendar Schedule card design) */}
          <section className="clean-group" aria-label={isViewingToday ? 'Hoje' : 'Agenda'}>
            <div className="clean-group-head">
              <span>{isViewingToday ? 'Hoje' : 'Agenda'}</span>
              <span className="clean-group-cnt">{entries.length}</span>
              {remainingEventsCount > 0 && (
                <span className="clean-group-meta">
                  {remainingEventsCount} {remainingEventsCount === 1 ? 'evento restante' : 'eventos restantes'}
                </span>
              )}
            </div>

            <div className={`sched-day-row ${isViewingToday ? 'today' : ''} home-sched-row`}>
              <div className="sched-day-badge">
                <small>{WEEKDAYS_SHORT[selectedDate.getDay()]}</small>
                <b>{selectedDate.getDate()}</b>
              </div>
              <div className="sched-day-list">
                {entries.length === 0 ? (
                  <div style={{ padding: '10px 4px', color: 'var(--muted)', fontSize: '0.875rem' }}>
                    Dia livre — nenhum evento ou tarefa agendada.
                  </div>
                ) : (
                  entries.map((entry, idx) => (
                    <div
                      key={entry.kind === 'holiday' ? entry.raw.id : entry.kind === 'event' ? `e_${entry.raw.sourceId}_${idx}` : `t_${entry.raw.id}_${idx}`}
                      style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
                    >
                      {isViewingToday && idx === nowInsertIndex && (
                        <div className="sched-now-line" aria-label={`Agora, ${nowTimeStr}`}>
                          <span>{nowTimeStr}</span>
                        </div>
                      )}
                      {renderAgendaEntry(entry, isViewingToday)}
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          {/* Upcoming 3 days section (Calendar Schedule card design) */}
          {isViewingToday && (
            <section
              className={`clean-group ${upcomingOpen ? '' : 'collapsed'}`}
              aria-label="Próximos 3 dias"
            >
              <div className="clean-group-head">
                <button
                  type="button"
                  className="clean-group-toggle"
                  aria-expanded={upcomingOpen}
                  onClick={() => setUpcomingOpen((v) => !v)}
                >
                  <ChevronDown size={14} className="chev" aria-hidden="true" />
                  <span>Próximos 3 dias</span>
                  <span className="clean-group-cnt">{upcomingTotalCount}</span>
                </button>
                <Link to="/calendario" className="clean-group-act">
                  Ver calendário
                </Link>
              </div>

              {upcomingOpen && (
                upcomingDays.length === 0 ? (
                  <div style={{ padding: '16px 4px', color: 'var(--muted)', fontSize: '0.875rem', borderTop: '1px solid var(--border)' }}>
                    Nenhum compromisso nos próximos 3 dias.
                  </div>
                ) : (
                  <div className="home-upcoming-sched">
                    {upcomingDays.map((day) => (
                      <div key={day.dateStr} className="sched-day-row home-sched-row">
                        <div className="sched-day-badge">
                          <small>{WEEKDAYS_SHORT[day.date.getDay()]}</small>
                          <b>{day.date.getDate()}</b>
                        </div>
                        <div className="sched-day-list">
                          {day.entries.map((entry, idx) => (
                            <div
                              key={
                                entry.kind === 'holiday'
                                  ? `${day.dateStr}_${entry.raw.id}`
                                  : entry.kind === 'event'
                                    ? `up_e_${day.dateStr}_${entry.raw.sourceId}_${idx}`
                                    : `up_t_${day.dateStr}_${entry.raw.id}_${idx}`
                              }
                            >
                              {renderAgendaEntry(entry, false)}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )
              )}
            </section>
          )}

          {/* Untimed tasks section (collapsible; Calendar task card style) */}
          {isViewingToday && untimedItems.length > 0 && (
            <section className={`clean-group ${untimedOpen ? '' : 'collapsed'}`} aria-label="Sem horário">
              <div className="clean-group-head">
                <button
                  type="button"
                  className="clean-group-toggle"
                  aria-expanded={untimedOpen}
                  onClick={() => setUntimedOpen((v) => !v)}
                >
                  <ChevronDown size={14} className="chev" aria-hidden="true" />
                  <span>Sem horário</span>
                  <span className="clean-group-cnt">{untimedItems.length}</span>
                </button>
              </div>
              {untimedOpen && (
              <div className="sched-day-list" style={{ marginTop: 6 }}>
                {untimedItems.map((task) => {
                  const list = lists.find((l) => l.id === task.listId);
                  const isSelected = editingItemId === task.id;
                  return (
                    <div key={task.id} className={`sched-block is-task ${isSelected ? 'selected' : ''}`}>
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
                        {list && (
                          <span className="sched-block-meta">
                            <span className="clean-row-meta-item">
                              <i className="clean-list-dot" style={{ background: list.color }} />
                              {list.name}
                            </span>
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
              </div>
              )}
            </section>
          )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
