import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CalendarPlus, Check, CheckSquare, Plus, Star } from 'lucide-react';
import type { CalendarEvent, TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { getChecklistStats, isOverdue, MONTHS_PT, toDateStr, WEEKDAYS_SHORT } from '../../utils/dates';
import { stripMarkdown } from '../../utils/markdown';

type TodayEntry =
  | { kind: 'event'; time: string; allDay: boolean; raw: CalendarEvent }
  | { kind: 'task'; time: string; allDay: false; raw: TaskItem };

export function HomeView() {
  const {
    events,
    items,
    lists,
    setRightPanelOpen,
    openEventModal,
    openItemModal,
    openNewEventModal,
    openNewItemModal,
    toggleItemCompleted,
    toggleItemStarred
  } = useWorkspace();

  // Keep right Acompanhamento panel expanded by default when entering Home
  useEffect(() => {
    setRightPanelOpen(true);
  }, [setRightPanelOpen]);

  const now = new Date();
  const todayStr = toDateStr(now);
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const fullDateLabel = `${WEEKDAYS_SHORT[now.getDay()]}, ${now.getDate()} de ${MONTHS_PT[now.getMonth()]} de ${now.getFullYear()}`;

  const entries: TodayEntry[] = [];
  events
    .filter((e) => e.date === todayStr)
    .forEach((e) => entries.push({ kind: 'event', time: e.allDay ? '00:00' : e.startTime || '09:00', allDay: e.allDay, raw: e }));
  items
    .filter((i) => i.reminderEnabled && i.reminderAt && i.reminderAt.slice(0, 10) === todayStr)
    .forEach((i) => entries.push({ kind: 'task', time: i.reminderAt.slice(11, 16) || '09:00', allDay: false, raw: i }));

  entries.sort((a, b) => (a.allDay === b.allDay ? a.time.localeCompare(b.time) : a.allDay ? -1 : 1));

  const allDayEntries = entries.filter((e) => e.allDay);
  const timedEntries = entries.filter((e) => !e.allDay);

  const renderEntry = (entry: TodayEntry) => {
    if (entry.kind === 'event') {
      const ev = entry.raw;
      const snippet = stripMarkdown(ev.description);
      return (
        <Link
          key={`ev_${ev.id}`}
          to={`/calendario?event=${encodeURIComponent(ev.id)}`}
          onClick={(e) => {
            if (!e.ctrlKey && !e.metaKey && e.button === 0) {
              e.preventDefault();
              openEventModal(ev.id);
            }
          }}
          className="item-row"
        >
          <div className="mono" style={{ width: 58, flexShrink: 0, fontSize: 12, paddingTop: 2 }}>
            <div style={{ fontWeight: 500 }}>{ev.allDay ? 'Dia todo' : ev.startTime}</div>
            {!ev.allDay && ev.endTime && <div style={{ color: 'var(--muted)' }}>{ev.endTime}</div>}
          </div>
          <div aria-hidden="true" style={{ width: 2, alignSelf: 'stretch', borderRadius: 999, background: ev.color, flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 14, fontWeight: 500 }}>{ev.title}</span>
              <span className="badge badge-primary">Evento</span>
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
    const overdue = isOverdue(task);
    const list = lists.find((l) => l.id === task.listId);
    const stats = getChecklistStats(task);
    const snippet = stripMarkdown(task.description);

    return (
      <div key={`it_${task.id}`} className="item-row">
        <div
          className="mono"
          style={{
            width: 58,
            flexShrink: 0,
            fontSize: 12,
            paddingTop: 2,
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            color: overdue ? 'var(--error-text)' : 'var(--muted)',
            fontWeight: overdue ? 600 : 400
          }}
        >
          <Bell size={11} aria-hidden="true" />
          {entry.time}
        </div>
        <button
          type="button"
          className={`check-circle ${overdue ? 'overdue' : ''} ${task.completed ? 'done' : ''}`}
          style={{ marginTop: 2 }}
          aria-label={task.completed ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
          aria-pressed={task.completed}
          onClick={() => toggleItemCompleted(task.id)}
        >
          {task.completed && <Check size={11} strokeWidth={3} aria-hidden="true" />}
        </button>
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
                color: overdue ? 'var(--error-text)' : 'var(--fg)'
              }}
            >
              {task.title}
            </span>
            {task.isProject && <span className="badge badge-primary">Projeto</span>}
            {list && (
              <span style={{ fontSize: 11, color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <span className="dot" style={{ background: list.color }} />
                {list.name}
              </span>
            )}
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
        <div>
          <h1 className="view-title-lg">{greeting}</h1>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>{fullDateLabel}</div>
        </div>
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
        <div style={{ maxWidth: 740, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>Agenda de hoje</h2>
              <span className="badge">{entries.length}</span>
            </div>
            <Link to="/calendario" style={{ fontSize: 12, fontWeight: 500, color: 'var(--primary-text)' }}>
              Ver calendário →
            </Link>
          </div>

          {allDayEntries.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)' }}>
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
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)' }}>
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
        </div>
      </div>
    </div>
  );
}
