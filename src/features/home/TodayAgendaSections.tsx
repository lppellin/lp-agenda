import { useMemo, useState } from 'react';
import { getItemEffectiveColor, type CalendarEvent, type KanbanColumn, type TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { AgendaItemCard } from '../../components/ui/AgendaItemCard';
import {
  formatReminderShort,
  getChecklistItemReminderStatus,
  getReminderSortTimestamp,
  getReminderStatus,
  isOverdue,
  pad,
  toDateStr,
  WEEKDAYS_SHORT
} from '../../utils/dates';
import { getBrazilHolidaysForDate, type BrazilHoliday } from '../../utils/brazilHolidays';
import {
  checklistReminderToCardTask,
  expandAgendaColumnProjectsForDate,
  expandChecklistRemindersForDate,
  expandEventsForDate,
  expandTasksForDate,
  getOverdueChecklistReminders,
  type ExpandedCalendarEvent,
  type ExpandedChecklistReminder
} from '../../utils/recurrence';

export type AgendaEntry =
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
    }
  | {
      kind: 'checklist';
      time: string;
      allDay: boolean;
      raw: ExpandedChecklistReminder;
    };

export function getEntriesForDate(
  dateStr: string,
  events: CalendarEvent[],
  items: TaskItem[],
  showBrazilHolidays: boolean,
  kanbanColumns: KanbanColumn[] = [],
  todayStr: string = toDateStr(new Date())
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
  const includedTaskIds = new Set<string>();
  expandTasksForDate(items, dateStr).forEach((t) => {
    includedTaskIds.add(t.item.id);
    entries.push({
      kind: 'task',
      time: t.time,
      allDay: t.allDay,
      raw: t.item,
      isProjectedOccurrence: t.isProjectedOccurrence,
      isRecurring: t.isRecurring,
      occurrenceDate: t.occurrenceDate
    });
  });
  expandAgendaColumnProjectsForDate(items, kanbanColumns, dateStr, todayStr, includedTaskIds).forEach((project) => {
    entries.push({
      kind: 'task',
      time: '00:00',
      allDay: true,
      raw: project,
      isProjectedOccurrence: false,
      isRecurring: false,
      occurrenceDate: dateStr
    });
  });
  expandChecklistRemindersForDate(items, dateStr).forEach((clRem) =>
    entries.push({
      kind: 'checklist',
      time: clRem.time,
      allDay: clRem.allDay,
      raw: clRem
    })
  );

  entries.sort((a, b) => {
    if (a.kind === 'holiday' && b.kind !== 'holiday') return -1;
    if (b.kind === 'holiday' && a.kind !== 'holiday') return 1;
    return a.allDay === b.allDay ? a.time.localeCompare(b.time) : a.allDay ? -1 : 1;
  });
  return entries;
}

interface TodayAgendaSectionsProps {
  selectedDateStr?: string;
  compact?: boolean;
  onItemNavigate?: () => void;
}

export function TodayAgendaSections({
  selectedDateStr,
  compact = false,
  onItemNavigate
}: TodayAgendaSectionsProps) {
  const {
    events,
    items,
    kanbanColumns,
    showBrazilHolidays,
    holidaysVersion,
    typeColors,
    editingItemId,
    openEventModal,
    openItemModal,
    toggleItemCompleted,
    toggleChecklistItemCompleted,
    toggleItemStarred
  } = useWorkspace();

  const now = new Date();
  const todayStr = toDateStr(now);
  const activeDateStr = selectedDateStr || todayStr;
  const nowTimeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const isViewingToday = activeDateStr === todayStr;

  const [homeFilter, setHomeFilter] = useState<'all' | 'today' | 'overdue'>('today');

  const selectedDate = useMemo(() => {
    const [y, m, d] = activeDateStr.split('-').map(Number);
    return new Date(y, m - 1, d);
  }, [activeDateStr]);

  const entries = useMemo(
    () => getEntriesForDate(activeDateStr, events, items, showBrazilHolidays, kanbanColumns, todayStr),
    [activeDateStr, events, items, showBrazilHolidays, holidaysVersion, kanbanColumns, todayStr]
  );

  const overdueItems = useMemo(
    () =>
      items
        .filter((i) => isOverdue(i))
        .sort((a, b) => getReminderSortTimestamp(a) - getReminderSortTimestamp(b)),
    [items]
  );

  const overdueChecklistReminders = useMemo(() => getOverdueChecklistReminders(items), [items]);
  const totalOverdueCount = overdueItems.length + overdueChecklistReminders.length;

  const untimedItems = useMemo(() => {
    const entryTaskIds = new Set(entries.filter((e) => e.kind === 'task').map((e) => e.raw.id));
    return items
      .filter(
        (i) => !i.completed && !i.isProject && (!i.reminderEnabled || !i.reminderAt) && !entryTaskIds.has(i.id)
      )
      .slice(0, 8);
  }, [items, entries]);

  const nowInsertIndex = useMemo(() => {
    if (!isViewingToday) return -1;
    return entries.findIndex((e) => !e.allDay && e.time > nowTimeStr);
  }, [entries, isViewingToday, nowTimeStr]);

  const totalTodayCount = entries.length + (isViewingToday ? untimedItems.length : 0);

  const renderAgendaEntry = (entry: AgendaEntry, checkPast = isViewingToday) => {
    if (entry.kind === 'holiday') {
      return <AgendaItemCard key={entry.raw.id} variant="holiday" holiday={entry.raw} />;
    }

    if (entry.kind === 'event') {
      const ev = entry.raw;
      const isPast = checkPast && !ev.allDay && (ev.endTime || ev.startTime) < nowTimeStr;
      return (
        <AgendaItemCard
          key={`ev_${ev.sourceId}_${ev.occurrenceDate}`}
          variant="event"
          event={ev}
          isPast={isPast}
          onOpen={() => {
            openEventModal(ev.sourceId, ev.occurrenceDate);
            onItemNavigate?.();
          }}
        />
      );
    }

    if (entry.kind === 'checklist') {
      const { project, checklistId, checklistItem } = entry.raw;
      const status = getChecklistItemReminderStatus(checklistItem);
      const isPast = checkPast && !entry.allDay && entry.time < nowTimeStr && !checklistItem.done;
      const cardTask = checklistReminderToCardTask(entry.raw);
      return (
        <AgendaItemCard
          key={`ci_${project.id}_${checklistItem.id}_${entry.raw.occurrenceDate}`}
          variant="task"
          task={cardTask}
          subtitle={project.title}
          color={getItemEffectiveColor(project, typeColors)}
          timeLabel={entry.allDay ? 'Dia inteiro' : entry.time}
          timeTone={status === 'overdue' ? 'danger' : isPast ? 'warn' : 'default'}
          isSelected={editingItemId === project.id}
          showChecklist={false}
          showComments={false}
          showStar={false}
          onOpen={() => {
            openItemModal(project.id);
            onItemNavigate?.();
          }}
          onToggleComplete={() => void toggleChecklistItemCompleted(project.id, checklistId, checklistItem.id)}
        />
      );
    }

    const task = entry.raw;
    const status = entry.isProjectedOccurrence ? 'none' : getReminderStatus(task);
    const isPast = checkPast && !entry.allDay && entry.time < nowTimeStr && !task.completed;
    const isSelected = editingItemId === task.id;
    const activeCol =
      task.isProject && (!task.reminderEnabled || !task.reminderAt)
        ? kanbanColumns.find((c) => c.id === task.kanbanColumnId)
        : undefined;

    return (
      <AgendaItemCard
        key={`it_${task.id}_${entry.occurrenceDate}`}
        variant="task"
        task={task}
        timeLabel={entry.allDay ? activeCol?.name || 'Dia inteiro' : entry.time}
        timeTone={status === 'overdue' ? 'danger' : isPast ? 'warn' : 'default'}
        isSelected={isSelected}
        isProjectedOccurrence={entry.isProjectedOccurrence}
        isRecurring={entry.isRecurring}
        onOpen={() => {
          openItemModal(task.id);
          onItemNavigate?.();
        }}
        onToggleComplete={() => void toggleItemCompleted(task.id)}
        onToggleStar={() => void toggleItemStarred(task.id)}
      />
    );
  };

  const overdueList = (
    <div className="sched-day-list">
      {overdueItems.map((task) => (
        <AgendaItemCard
          key={task.id}
          variant="task"
          task={task}
          isOverdueTone
          timeLabel={formatReminderShort(task.reminderAt, Boolean(task.reminderAllDay))}
          timeTone="danger"
          isSelected={editingItemId === task.id}
          onOpen={() => {
            openItemModal(task.id);
            onItemNavigate?.();
          }}
          onToggleComplete={() => void toggleItemCompleted(task.id)}
          onToggleStar={() => void toggleItemStarred(task.id)}
        />
      ))}
      {overdueChecklistReminders.map((clRem) => {
        const { project, checklistId, checklistItem } = clRem;
        return (
          <AgendaItemCard
            key={`ov_ci_${project.id}_${checklistItem.id}`}
            variant="task"
            task={checklistReminderToCardTask(clRem)}
            subtitle={project.title}
            color={getItemEffectiveColor(project, typeColors)}
            isOverdueTone
            timeLabel={formatReminderShort(checklistItem.reminderAt || '', Boolean(checklistItem.reminderAllDay))}
            timeTone="danger"
            isSelected={editingItemId === project.id}
            showChecklist={false}
            showComments={false}
            showStar={false}
            onOpen={() => {
              openItemModal(project.id);
              onItemNavigate?.();
            }}
            onToggleComplete={() => void toggleChecklistItemCompleted(project.id, checklistId, checklistItem.id)}
          />
        );
      })}
    </div>
  );

  const todayList = (
    <div className="sched-day-list">
      {totalTodayCount === 0 ? (
        <div style={{ padding: '10px 4px', color: 'var(--muted)', fontSize: '0.875rem' }}>
          Dia livre — nenhum evento ou tarefa agendada.
        </div>
      ) : (
        <>
          {isViewingToday &&
            untimedItems.map((task) => (
              <AgendaItemCard
                key={`untimed_${task.id}`}
                variant="task"
                task={task}
                isSelected={editingItemId === task.id}
                onOpen={() => {
                  openItemModal(task.id);
                  onItemNavigate?.();
                }}
                onToggleComplete={() => void toggleItemCompleted(task.id)}
                onToggleStar={() => void toggleItemStarred(task.id)}
              />
            ))}

          {entries.map((entry, idx) => (
            <div
              key={
                entry.kind === 'holiday'
                  ? entry.raw.id
                  : entry.kind === 'event'
                    ? `e_${entry.raw.sourceId}_${idx}`
                    : entry.kind === 'checklist'
                      ? `ci_${entry.raw.project.id}_${entry.raw.checklistItem.id}_${idx}`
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
      {overdueChecklistReminders.map((clRem) => {
        const { project, checklistId, checklistItem } = clRem;
        return (
          <AgendaItemCard
            key={`ov_ci_${project.id}_${checklistItem.id}`}
            variant="task"
            task={checklistReminderToCardTask(clRem)}
            subtitle={project.title}
            color={getItemEffectiveColor(project, typeColors)}
            isOverdueTone
            timeLabel={formatReminderShort(checklistItem.reminderAt || '', Boolean(checklistItem.reminderAllDay))}
            timeTone="danger"
            isSelected={editingItemId === project.id}
            showChecklist={false}
            showComments={false}
            showStar={false}
            onOpen={() => {
              openItemModal(project.id);
              onItemNavigate?.();
            }}
            onToggleComplete={() => void toggleChecklistItemCompleted(project.id, checklistId, checklistItem.id)}
          />
        );
      })}
    </div>
  );

  if (compact) {
    return (
      <>
        {totalOverdueCount > 0 && (
          <section className="clean-group is-compact" aria-label="Atrasadas">
            <div className="clean-group-head">
              <span style={{ color: 'var(--error-text)' }}>Atrasadas</span>
              <span className="clean-group-cnt danger">{totalOverdueCount}</span>
            </div>
            {overdueList}
          </section>
        )}

        <section className="clean-group is-compact" aria-label={isViewingToday ? 'Hoje' : 'Agenda'}>
          <div className="clean-group-head">
            <span>{isViewingToday ? 'Hoje' : 'Agenda'}</span>
            <span className="clean-group-cnt">{totalTodayCount}</span>
          </div>
          {todayList}
        </section>
      </>
    );
  }

  const hasOverdue = totalOverdueCount > 0;
  const activeFilter = hasOverdue ? homeFilter : 'today';
  const showOverdue = hasOverdue && (activeFilter === 'all' || activeFilter === 'overdue');
  const showToday = activeFilter === 'all' || activeFilter === 'today';

  return (
    <div className="home-agenda-wrap">
      {showOverdue && (
        <section className="home-overdue-section" aria-label="Atrasadas">
          <div className="sched-day-row home-overdue-row">
            <div aria-hidden="true" />
            {overdueList}
          </div>
        </section>
      )}

      {showToday && (
        <section
          className={`clean-group home-today-group ${showOverdue ? 'has-divider' : ''}`}
          aria-label={isViewingToday ? 'Hoje' : 'Agenda'}
        >
          <div className={`sched-day-row ${isViewingToday ? 'today' : ''} home-sched-row`}>
            <div className="sched-day-badge">
              <small>{WEEKDAYS_SHORT[selectedDate.getDay()]}</small>
              <b>{selectedDate.getDate()}</b>
            </div>
            {todayList}
          </div>
        </section>
      )}

      {hasOverdue && (
        <div className="home-seg-control" role="tablist" aria-label="Filtrar agenda">
          <button
            type="button"
            role="tab"
            aria-selected={activeFilter === 'all'}
            className={`home-seg-btn ${activeFilter === 'all' ? 'is-active' : ''}`}
            onClick={() => setHomeFilter('all')}
          >
            Tudo
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeFilter === 'today'}
            className={`home-seg-btn is-today ${activeFilter === 'today' ? 'is-active' : ''}`}
            onClick={() => setHomeFilter('today')}
          >
            {isViewingToday ? 'Hoje' : 'Dia'}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeFilter === 'overdue'}
            className={`home-seg-btn is-overdue ${activeFilter === 'overdue' ? 'is-active' : ''}`}
            onClick={() => setHomeFilter('overdue')}
          >
            <span>Atrasadas</span>
            {hasOverdue && <span className="home-seg-dot" aria-hidden="true" />}
          </button>
        </div>
      )}
      {overdueChecklistReminders.map((clRem) => {
        const { project, checklistId, checklistItem } = clRem;
        return (
          <AgendaItemCard
            key={`ov_ci_${project.id}_${checklistItem.id}`}
            variant="task"
            task={checklistReminderToCardTask(clRem)}
            subtitle={project.title}
            color={getItemEffectiveColor(project, typeColors)}
            isOverdueTone
            timeLabel={formatReminderShort(checklistItem.reminderAt || '', Boolean(checklistItem.reminderAllDay))}
            timeTone="danger"
            isSelected={editingItemId === project.id}
            showChecklist={false}
            showComments={false}
            showStar={false}
            onOpen={() => {
              openItemModal(project.id);
              onItemNavigate?.();
            }}
            onToggleComplete={() => void toggleChecklistItemCompleted(project.id, checklistId, checklistItem.id)}
          />
        );
      })}
    </div>
  );
}
