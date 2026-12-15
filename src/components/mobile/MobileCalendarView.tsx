import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { toDateStr } from '../../utils/dates';

interface MobileCalendarViewProps {
  onQuickCreateAt: (date: string, time?: string) => void;
}

const WEEKDAYS_PT_SUN = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WEEKDAYS_PT_MON = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const TIMELINE_HOURS = ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00'];

export function MobileCalendarView({ onQuickCreateAt }: MobileCalendarViewProps) {
  const { events, items, weekStartsOn, openEventModal, openItemModal } = useWorkspace();
  const [selectedDate, setSelectedDate] = useState(() => toDateStr(new Date()));
  const [monthExpanded, setMonthExpanded] = useState(false);

  const selectedObj = useMemo(() => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }, [selectedDate]);

  const monthLabel = useMemo(
    () => selectedObj.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }),
    [selectedObj]
  );

  const eventDates = useMemo(() => {
    const set = new Set<string>();
    events.forEach((ev) => set.add(ev.date));
    items.forEach((it) => {
      if (!it.completed && it.reminderEnabled && it.reminderAt) {
        set.add(it.reminderAt.slice(0, 10));
      }
    });
    return set;
  }, [events, items]);

  const weekDays = useMemo(() => {
    const start = new Date(selectedObj);
    const dow = start.getDay();
    const diff = weekStartsOn === 1 ? (dow === 0 ? -6 : 1 - dow) : -dow;
    start.setDate(start.getDate() + diff);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [selectedObj, weekStartsOn]);

  const monthDays = useMemo(() => {
    const y = selectedObj.getFullYear();
    const m = selectedObj.getMonth();
    const first = new Date(y, m, 1);
    const firstDow = first.getDay();
    const lead = weekStartsOn === 1 ? (firstDow === 0 ? 6 : firstDow - 1) : firstDow;
    const gridStart = new Date(y, m, 1 - lead);
    return Array.from({ length: 35 }, (_, i) => {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      return d;
    });
  }, [selectedObj, weekStartsOn]);

  const dayEvents = useMemo(
    () =>
      events
        .filter((ev) => ev.date <= selectedDate && (ev.endDate || ev.date) >= selectedDate)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [events, selectedDate]
  );

  const dayReminders = useMemo(
    () =>
      items.filter(
        (it) => !it.completed && it.reminderEnabled && it.reminderAt.slice(0, 10) === selectedDate
      ),
    [items, selectedDate]
  );

  const shiftPeriod = (dir: -1 | 1) => {
    const next = new Date(selectedObj);
    if (monthExpanded) {
      next.setMonth(next.getMonth() + dir);
    } else {
      next.setDate(next.getDate() + dir * 7);
    }
    setSelectedDate(toDateStr(next));
  };

  const weekdayLabels = weekStartsOn === 1 ? WEEKDAYS_PT_MON : WEEKDAYS_PT_SUN;
  const visibleDays = monthExpanded ? monthDays : weekDays;

  return (
    <div className="m2-view">
      <div className="m2-cal-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button type="button" className="btn btn-icon btn-sm" aria-label="Período anterior" onClick={() => shiftPeriod(-1)}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <span className="m2-cal-month" style={{ textTransform: 'capitalize' }}>
            {monthLabel}
          </span>
          <button type="button" className="btn btn-icon btn-sm" aria-label="Próximo período" onClick={() => shiftPeriod(1)}>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setMonthExpanded((v) => !v)}
        >
          {monthExpanded ? 'Recolher mês' : 'Expandir mês'}
        </button>
      </div>

      <div className="m2-cal-grid">
        {weekdayLabels.map((lbl) => (
          <div key={lbl} className="m2-cal-dow-head">
            {lbl}
          </div>
        ))}
        {visibleDays.map((d) => {
          const ds = toDateStr(d);
          const isSelected = ds === selectedDate;
          const isOtherMonth = monthExpanded && d.getMonth() !== selectedObj.getMonth();
          const hasDot = eventDates.has(ds);
          return (
            <button
              key={ds}
              type="button"
              className={`m2-cal-day ${isSelected ? 'selected' : ''} ${isOtherMonth ? 'muted' : ''}`}
              onClick={() => setSelectedDate(ds)}
            >
              <span className="m2-cal-num">{d.getDate()}</span>
              {hasDot && <span className="m2-cal-dot" aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      {/* All-day & Reminders summary */}
      {(dayEvents.some((e) => e.allDay) || dayReminders.length > 0) && (
        <div className="m2-card-stack">
          {dayEvents
            .filter((e) => e.allDay)
            .map((ev) => (
              <button
                key={ev.id}
                type="button"
                className="m2-event-row"
                style={{ borderLeftColor: ev.color }}
                onClick={() => openEventModal(ev.id, selectedDate)}
              >
                <strong>{ev.title}</strong>
                <span>Dia inteiro</span>
              </button>
            ))}
          {dayReminders.map((it) => (
            <button
              key={it.id}
              type="button"
              className="m2-event-row"
              style={{ borderLeftColor: 'var(--warning)' }}
              onClick={() => openItemModal(it.id)}
            >
              <strong>{it.title}</strong>
              <span>Lembrete · {it.reminderAllDay ? 'Dia todo' : it.reminderAt.slice(11, 16)}</span>
            </button>
          ))}
        </div>
      )}

      {/* Vertical Timeline */}
      <div className="m2-timeline">
        {TIMELINE_HOURS.map((hour) => {
          const hh = hour.slice(0, 2);
          const hourEvents = dayEvents.filter((ev) => !ev.allDay && ev.startTime.slice(0, 2) === hh);
          return (
            <div key={hour} className="m2-time-slot">
              <div className="m2-time-label">{hour}</div>
              <div className="m2-time-lane">
                {hourEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    className="m2-event-row"
                    style={{ borderLeftColor: ev.color }}
                    onClick={() => openEventModal(ev.id, selectedDate)}
                  >
                    <strong>{ev.title}</strong>
                    <span>
                      {ev.startTime} – {ev.endTime}
                    </span>
                  </button>
                ))}
                {hourEvents.length === 0 && (
                  <button
                    type="button"
                    className="m2-time-empty"
                    aria-label={`Agendar às ${hour}`}
                    onClick={() => onQuickCreateAt(selectedDate, hour)}
                  >
                    <Plus size={14} aria-hidden="true" />
                    <span>Agendar às {hour}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
