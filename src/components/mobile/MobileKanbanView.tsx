import { useMemo, useState } from 'react';
import { ArrowRight, Check, X } from 'lucide-react';
import type { TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { formatReminderShort } from '../../utils/dates';
import { ModalDialog } from '../modals/ModalDialog';

export function MobileKanbanView() {
  const { kanbanColumns, items, lists, moveItemToColumn, openItemModal, notify } = useWorkspace();

  const sortedCols = useMemo(
    () => [...kanbanColumns].sort((a, b) => a.position - b.position),
    [kanbanColumns]
  );

  const [selectedColId, setSelectedColId] = useState<string>('');
  const [movingItem, setMovingItem] = useState<TaskItem | null>(null);

  const activeColId = useMemo(() => {
    if (selectedColId && sortedCols.some((c) => c.id === selectedColId)) return selectedColId;
    return sortedCols[0]?.id ?? '';
  }, [selectedColId, sortedCols]);

  const listMap = useMemo(() => new Map(lists.map((l) => [l.id, l])), [lists]);

  const itemsByCol = useMemo(() => {
    const map = new Map<string, TaskItem[]>();
    sortedCols.forEach((c) => map.set(c.id, []));
    items
      .filter((i) => !i.completed)
      .sort((a, b) => a.kanbanPosition - b.kanbanPosition)
      .forEach((i) => {
        const bucket = map.get(i.kanbanColumnId);
        if (bucket) bucket.push(i);
      });
    return map;
  }, [items, sortedCols]);

  const activeItems = itemsByCol.get(activeColId) ?? [];

  const handleMove = async (targetColId: string, targetName: string) => {
    if (!movingItem) return;
    await moveItemToColumn(movingItem.id, targetColId);
    notify(`Movido para ${targetName}`, movingItem.title, 'success');
    setMovingItem(null);
  };

  return (
    <div className="m2-view">
      {/* Column Selector Tabs */}
      <div className="m2-chips-scroll" role="tablist" aria-label="Colunas do quadro">
        {sortedCols.map((col) => {
          const count = itemsByCol.get(col.id)?.length ?? 0;
          const active = col.id === activeColId;
          return (
            <button
              key={col.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`m2-chip ${active ? 'active' : ''}`}
              onClick={() => setSelectedColId(col.id)}
            >
              <span className="m2-dot" style={{ background: col.color }} aria-hidden="true" />
              <span>{col.name}</span>
              <span className="m2-tab-count">({count})</span>
            </button>
          );
        })}
      </div>

      {/* 100%-width Vertical Column List */}
      <div className="m2-card-stack">
        {activeItems.length > 0 ? (
          activeItems.map((item) => {
            const list = listMap.get(item.listId);
            const reminder =
              item.reminderEnabled && item.reminderAt
                ? formatReminderShort(item.reminderAt, Boolean(item.reminderAllDay))
                : null;
            return (
              <div key={item.id} className="m2-kanban-card">
                <button
                  type="button"
                  className="m2-kanban-card-main"
                  onClick={() => openItemModal(item.id)}
                >
                  <strong className="m2-task-title">{item.title}</strong>
                  {(list || reminder) && (
                    <span className="m2-task-meta">
                      {reminder && <span className="m2-pill-tag">{reminder}</span>}
                      {list && (
                        <span className="m2-list-dot-wrap">
                          <span className="m2-dot" style={{ background: list.color }} aria-hidden="true" />
                          <span>{list.name}</span>
                        </span>
                      )}
                    </span>
                  )}
                </button>
                <div className="m2-kanban-card-foot">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setMovingItem(item)}
                  >
                    <span>Mover</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })
        ) : (
          <p className="m2-empty-hint">Nenhum card nesta coluna.</p>
        )}
      </div>

      {/* Action Sheet: Move to Column */}
      <ModalDialog
        open={Boolean(movingItem)}
        onClose={() => setMovingItem(null)}
        ariaLabel="Mover card para coluna"
        boxClassName="modal-box m2-action-sheet"
      >
        {movingItem && (
          <>
            <div className="m2-sheet-handle" aria-hidden="true" />
            <div className="modal-header">
              <h2 className="modal-title">Mover para…</h2>
              <button
                type="button"
                className="btn btn-icon btn-ghost"
                aria-label="Fechar"
                onClick={() => setMovingItem(null)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="modal-body m2-action-list">
              {sortedCols.map((col) => {
                const isCurrent = col.id === movingItem.kanbanColumnId;
                return (
                  <button
                    key={col.id}
                    type="button"
                    className="m2-action-row"
                    disabled={isCurrent}
                    style={{ opacity: isCurrent ? 0.55 : 1 }}
                    onClick={() => void handleMove(col.id, col.name)}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                      <span className="m2-dot" style={{ background: col.color }} aria-hidden="true" />
                      {col.name}
                    </span>
                    {isCurrent ? <Check size={17} aria-hidden="true" /> : <ArrowRight size={17} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </ModalDialog>
    </div>
  );
}
