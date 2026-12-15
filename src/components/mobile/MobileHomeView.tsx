import { useMemo, useState } from 'react';
import { Calendar, Check, ChevronDown, ChevronRight, Sparkles } from 'lucide-react';
import type { TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { isOverdue, offsetDateTimeISO, toDateStr } from '../../utils/dates';
import { MobileTaskCard } from './MobileTaskCard';
import { MobileTaskActionsSheet } from './MobileTaskActionsSheet';

export function MobileHomeView() {
  const {
    items,
    events,
    lists,
    toggleItemCompleted,
    toggleItemStarred,
    saveItem,
    deleteItem,
    openItemModal,
    openEventModal,
    undo,
    notify
  } = useWorkspace();

  const [overdueOpen, setOverdueOpen] = useState(true);
  const [todayOpen, setTodayOpen] = useState(true);
  const [eventsOpen, setEventsOpen] = useState(true);
  const [actionItem, setActionItem] = useState<TaskItem | null>(null);

  const todayStr = toDateStr(new Date());
  const listMap = useMemo(() => new Map(lists.map((l) => [l.id, l])), [lists]);

  const overdueItems = useMemo(
    () => items.filter((i) => !i.completed && isOverdue(i)),
    [items]
  );

  const todayItems = useMemo(
    () =>
      items.filter(
        (i) =>
          !i.completed &&
          !isOverdue(i) &&
          i.reminderEnabled &&
          i.reminderAt.slice(0, 10) === todayStr
      ),
    [items, todayStr]
  );

  const todayEvents = useMemo(
    () =>
      events
        .filter((ev) => ev.date <= todayStr && (ev.endDate || ev.date) >= todayStr)
        .sort((a, b) => (a.allDay ? -1 : b.allDay ? 1 : a.startTime.localeCompare(b.startTime))),
    [events, todayStr]
  );

  const heroEvent = todayEvents[0];
  const heroTask = overdueItems[0] || todayItems[0] || items.find((i) => !i.completed && i.starred);

  const handleToggleComplete = async (item: TaskItem) => {
    await toggleItemCompleted(item.id);
    notify(
      item.completed ? 'Tarefa reaberta' : 'Tarefa concluída',
      item.title,
      'success',
      { label: 'Desfazer', onClick: () => void undo() }
    );
  };

  const handlePostponeTomorrow = async (item: TaskItem) => {
    await saveItem(
      {
        ...item,
        reminderEnabled: true,
        reminderAt: offsetDateTimeISO(1, 9, 0),
        reminderAllDay: false
      },
      false,
      { silent: true }
    );
    notify('Adiada para amanhã', item.title, 'default', {
      label: 'Desfazer',
      onClick: () => void undo()
    });
  };

  return (
    <div className="m2-view">
      {/* Hero Card: Agora / Próximo */}
      {(heroEvent || heroTask) && (
        <section className="m2-hero" aria-label="Destaque de agora">
          <div className="m2-hero-eyebrow">
            <span>
              <Sparkles size={13} style={{ marginRight: 5, verticalAlign: '-2px' }} aria-hidden="true" />
              {heroEvent ? 'Próximo evento' : 'Foco prioritário'}
            </span>
            <span>{heroEvent ? (heroEvent.allDay ? 'Dia todo' : heroEvent.startTime) : 'Hoje'}</span>
          </div>
          <h2 className="m2-hero-title">{heroEvent ? heroEvent.title : heroTask?.title}</h2>
          <p className="m2-hero-meta">
            {heroEvent
              ? `${heroEvent.allDay ? 'Evento de dia inteiro' : `${heroEvent.startTime} – ${heroEvent.endTime}`}`
              : heroTask?.listId && listMap.get(heroTask.listId)?.name
                ? listMap.get(heroTask.listId)?.name
                : 'Toque para abrir ou concluir'}
          </p>
          <div className="m2-hero-actions">
            {heroEvent ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openEventModal(heroEvent.id, todayStr)}
              >
                <Calendar size={16} aria-hidden="true" />
                Abrir evento
              </button>
            ) : (
              heroTask && (
                <>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void handleToggleComplete(heroTask)}
                  >
                    <Check size={16} aria-hidden="true" />
                    Concluir
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => openItemModal(heroTask.id)}
                  >
                    Detalhes
                  </button>
                </>
              )
            )}
          </div>
        </section>
      )}

      {/* Atrasadas */}
      {overdueItems.length > 0 && (
        <section>
          <button
            type="button"
            className="m2-sec-toggle"
            aria-expanded={overdueOpen}
            onClick={() => setOverdueOpen((v) => !v)}
          >
            <span className="m2-sec-label">
              {overdueOpen ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
              Atrasadas
            </span>
            <span className="m2-sec-count danger">{overdueItems.length}</span>
          </button>
          {overdueOpen && (
            <div className="m2-card-stack">
              {overdueItems.map((item) => (
                <MobileTaskCard
                  key={item.id}
                  item={item}
                  list={listMap.get(item.listId)}
                  onToggleComplete={(it) => void handleToggleComplete(it)}
                  onPostponeTomorrow={(it) => void handlePostponeTomorrow(it)}
                  onOpenDetails={(it) => openItemModal(it.id)}
                  onOpenActions={setActionItem}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Para Hoje */}
      <section>
        <button
          type="button"
          className="m2-sec-toggle"
          aria-expanded={todayOpen}
          onClick={() => setTodayOpen((v) => !v)}
        >
          <span className="m2-sec-label">
            {todayOpen ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
            Para Hoje
          </span>
          <span className="m2-sec-count">{todayItems.length}</span>
        </button>
        {todayOpen && (
          <div className="m2-card-stack">
            {todayItems.length > 0 ? (
              todayItems.map((item) => (
                <MobileTaskCard
                  key={item.id}
                  item={item}
                  list={listMap.get(item.listId)}
                  onToggleComplete={(it) => void handleToggleComplete(it)}
                  onPostponeTomorrow={(it) => void handlePostponeTomorrow(it)}
                  onOpenDetails={(it) => openItemModal(it.id)}
                  onOpenActions={setActionItem}
                />
              ))
            ) : (
              <p className="m2-empty-hint">Nenhuma tarefa pendente para hoje. Use o botão + para criar.</p>
            )}
          </div>
        )}
      </section>

      {/* Eventos de Hoje */}
      {todayEvents.length > 0 && (
        <section>
          <button
            type="button"
            className="m2-sec-toggle"
            aria-expanded={eventsOpen}
            onClick={() => setEventsOpen((v) => !v)}
          >
            <span className="m2-sec-label">
              {eventsOpen ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
              Agenda de Hoje
            </span>
            <span className="m2-sec-count">{todayEvents.length}</span>
          </button>
          {eventsOpen && (
            <div className="m2-card-stack">
              {todayEvents.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  className="m2-event-row"
                  style={{ borderLeftColor: ev.color }}
                  onClick={() => openEventModal(ev.id, todayStr)}
                >
                  <strong>{ev.title}</strong>
                  <span>{ev.allDay ? 'Dia inteiro' : `${ev.startTime} – ${ev.endTime}`}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      <MobileTaskActionsSheet
        item={actionItem}
        onClose={() => setActionItem(null)}
        onToggleComplete={(it) => void handleToggleComplete(it)}
        onPostponeTomorrow={(it) => void handlePostponeTomorrow(it)}
        onToggleStar={(it) => void toggleItemStarred(it.id)}
        onEditDetails={(it) => openItemModal(it.id)}
        onDelete={(it) => void deleteItem(it.id)}
      />
    </div>
  );
}
