import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { offsetDateTimeISO, toDateStr } from '../../utils/dates';
import { MobileTaskCard } from './MobileTaskCard';
import { MobileTaskActionsSheet } from './MobileTaskActionsSheet';

export function MobileTasksView() {
  const { listId } = useParams<{ listId?: string }>();
  const navigate = useNavigate();
  const {
    items,
    lists,
    toggleItemCompleted,
    toggleItemStarred,
    saveItem,
    deleteItem,
    openItemModal,
    undo,
    notify
  } = useWorkspace();

  const [actionItem, setActionItem] = useState<TaskItem | null>(null);
  const activeFilter = listId || 'all';
  const todayStr = toDateStr(new Date());
  const listMap = useMemo(() => new Map(lists.map((l) => [l.id, l])), [lists]);

  const filteredItems = useMemo(() => {
    switch (activeFilter) {
      case 'today':
        return items.filter((i) => !i.completed && i.reminderEnabled && i.reminderAt.slice(0, 10) === todayStr);
      case 'scheduled':
        return items.filter((i) => !i.completed && i.reminderEnabled);
      case 'favorites':
        return items.filter((i) => !i.completed && i.starred);
      case 'projects':
        return items.filter((i) => !i.completed && i.isProject);
      case 'completed':
        return items.filter((i) => i.completed);
      case 'all':
        return items.filter((i) => !i.completed);
      default:
        return items.filter((i) => !i.completed && i.listId === decodeURIComponent(activeFilter));
    }
  }, [items, activeFilter, todayStr]);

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

  const smartTabs = [
    { id: 'all', label: 'Todas', to: '/tarefas' },
    { id: 'today', label: 'Hoje', to: '/tarefas/today' },
    { id: 'scheduled', label: 'Agendados', to: '/tarefas/scheduled' },
    { id: 'favorites', label: 'Favoritos', to: '/tarefas/favorites' },
    { id: 'projects', label: 'Projetos', to: '/tarefas/projects' },
    { id: 'completed', label: 'Concluídos', to: '/tarefas/completed' }
  ];

  return (
    <div className="m2-view">
      <div className="m2-chips-scroll" role="tablist" aria-label="Filtros de tarefas">
        {smartTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeFilter === tab.id}
            className={`m2-chip ${activeFilter === tab.id ? 'active' : ''}`}
            onClick={() => navigate(tab.to)}
          >
            {tab.label}
          </button>
        ))}
        {lists.map((l) => {
          const active = activeFilter === l.id || decodeURIComponent(activeFilter) === l.id;
          return (
            <button
              key={l.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`m2-chip ${active ? 'active' : ''}`}
              onClick={() => navigate(`/tarefas/${encodeURIComponent(l.id)}`)}
            >
              <span className="m2-dot" style={{ background: l.color }} aria-hidden="true" />
              {l.name}
            </button>
          );
        })}
      </div>

      <div className="m2-card-stack">
        {filteredItems.length > 0 ? (
          filteredItems.map((item) => (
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
          <p className="m2-empty-hint">Nenhuma tarefa neste filtro.</p>
        )}
      </div>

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
