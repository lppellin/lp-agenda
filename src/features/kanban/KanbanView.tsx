import { useEffect, useRef, useState } from 'react';
import { ArrowRightLeft, ArrowUpDown, Check, Plus, X } from 'lucide-react';
import type { KanbanColumn, TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { SimpleListModal } from '../../components/modals/SimpleListModal';
import { ModalDialog } from '../../components/modals/ModalDialog';
import { AgendaItemCard } from '../../components/ui/AgendaItemCard';
import { CustomSelect } from '../../components/ui/CustomSelect';
import { NewItemMenuButton } from '../../components/ui/NewItemMenuButton';
import { formatReminderShort, getChecklistStats, getReminderSortTimestamp, getReminderStatus } from '../../utils/dates';
import { usePresence } from '../../utils/usePresence';

type KanbanSortMode = 'manual' | 'reminder' | 'starred' | 'title' | 'newest';

const KANBAN_SORT_OPTIONS: { value: KanbanSortMode; label: string }[] = [
  { value: 'manual', label: 'Ordem manual (arrastar)' },
  { value: 'reminder', label: 'Prazo / lembrete' },
  { value: 'starred', label: 'Favoritos primeiro' },
  { value: 'title', label: 'Título (A–Z)' },
  { value: 'newest', label: 'Mais recentes' }
];

function KanbanSortPopover({
  open,
  colName,
  sortMode,
  onSelect
}: {
  open: boolean;
  colName: string;
  sortMode: KanbanSortMode;
  onSelect: (mode: KanbanSortMode) => void;
}) {
  const { mounted, state } = usePresence(open, 150);
  if (!mounted) return null;
  return (
    <div
      className="ui-popover kanban-sort-menu"
      data-state={state}
      role="menu"
      aria-label={`Ordenação de ${colName}`}
    >
      <div className="tracking-config-title">Ordenar coluna</div>
      {KANBAN_SORT_OPTIONS.map((opt) => {
        const selected = sortMode === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="menuitemradio"
            aria-checked={selected}
            className={`ui-select-option ${selected ? 'selected' : ''}`}
            onClick={() => onSelect(opt.value)}
          >
            <span>{opt.label}</span>
            {selected && (
              <Check size={14} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" className="ui-select-check" />
            )}
          </button>
        );
      })}
    </div>
  );
}

const KANBAN_SORT_STORAGE_KEY = 'lp_agenda_kanban_col_sort_v1';

function readColSortMap(): Record<string, KanbanSortMode> {
  try {
    const raw = localStorage.getItem(KANBAN_SORT_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, KanbanSortMode>) : {};
  } catch {
    return {};
  }
}

function sortKanbanCards(cards: TaskItem[], mode: KanbanSortMode): TaskItem[] {
  const arr = [...cards];
  if (mode === 'manual') {
    return arr.sort((a, b) => {
      if (a.kanbanPosition !== b.kanbanPosition) return a.kanbanPosition - b.kanbanPosition;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }
  if (mode === 'title') {
    return arr.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base' }));
  }
  if (mode === 'newest') {
    return arr.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }
  if (mode === 'starred') {
    return arr.sort((a, b) => {
      if (a.starred !== b.starred) return a.starred ? -1 : 1;
      return a.kanbanPosition - b.kanbanPosition;
    });
  }
  // reminder
  const statusRank = (s: ReturnType<typeof getReminderStatus>) =>
    s === 'overdue' ? 0 : s === 'past-time' ? 1 : 2;
  return arr.sort((a, b) => {
    const ar = statusRank(getReminderStatus(a));
    const br = statusRank(getReminderStatus(b));
    if (ar !== br) return ar - br;
    if (a.reminderEnabled && a.reminderAt && b.reminderEnabled && b.reminderAt) {
      return getReminderSortTimestamp(a) - getReminderSortTimestamp(b);
    }
    if (a.reminderEnabled && a.reminderAt) return -1;
    if (b.reminderEnabled && b.reminderAt) return 1;
    return a.kanbanPosition - b.kanbanPosition;
  });
}

export function KanbanView() {
  const {
    items,
    lists,
    kanbanColumns,
    openItemModal,
    toggleItemCompleted,
    toggleItemStarred,
    moveItemToColumn,
    reorderKanbanColumnItems,
    createColumn,
    updateColumn,
    deleteColumn
  } = useWorkspace();

  const [listFilter, setListFilter] = useState('all');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropColId, setDropColId] = useState<string | null>(null);
  const [cardDropTarget, setCardDropTarget] = useState<{ id: string; pos: 'before' | 'after' } | null>(null);
  const [colSortBy, setColSortBy] = useState<Record<string, KanbanSortMode>>(readColSortMap);
  const [openSortColId, setOpenSortColId] = useState<string | null>(null);
  const [newColOpen, setNewColOpen] = useState(false);
  const [editingCol, setEditingCol] = useState<KanbanColumn | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const boardScrollRef = useRef<HTMLDivElement>(null);
  const panRef = useRef<{ startX: number; startScrollLeft: number; active: boolean } | null>(null);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      const pan = panRef.current;
      const el = boardScrollRef.current;
      if (!pan || !el) return;
      const dx = e.clientX - pan.startX;
      if (!pan.active && Math.abs(dx) < 4) return;
      if (!pan.active) {
        pan.active = true;
        setIsPanning(true);
      }
      el.scrollLeft = pan.startScrollLeft - dx;
    };
    const stopPan = () => {
      if (!panRef.current) return;
      panRef.current = null;
      setIsPanning(false);
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', stopPan);
    window.addEventListener('blur', stopPan);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', stopPan);
      window.removeEventListener('blur', stopPan);
    };
  }, []);

  useEffect(() => {
    if (!openSortColId) return;
    const onDocClick = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('.kanban-sort-wrap')) {
        setOpenSortColId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenSortColId(null);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openSortColId]);

  const setColumnSort = (colId: string, mode: KanbanSortMode) => {
    setColSortBy((prev) => {
      const next = { ...prev, [colId]: mode };
      try {
        localStorage.setItem(KANBAN_SORT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    setOpenSortColId(null);
  };

  const boardItems = items.filter((item) => {
    if (!item.kanbanColumnId) return false;
    if (listFilter !== 'all' && item.listId !== listFilter) return false;
    return true;
  });

  const [movingCard, setMovingCard] = useState<TaskItem | null>(null);

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <header className="clean-view-head">
        <div>
          <h1>Quadro</h1>
          <p className="clean-view-sub desktop-only">Projetos e tarefas por status</p>
        </div>

        <div className="clean-view-actions">
          <CustomSelect
            size="sm"
            ariaLabel="Filtrar cartões por lista de tarefas"
            value={listFilter}
            onChange={(val) => setListFilter(val)}
            style={{ minWidth: 140, maxWidth: '52vw' }}
            options={[
              { value: 'all', label: 'Todas as listas' },
              ...lists.map((l) => ({ value: l.id, label: l.name }))
            ]}
          />

          <NewItemMenuButton
            taskDefaults={{
              listId: listFilter !== 'all' ? listFilter : undefined
            }}
          />
        </div>
      </header>

      <div
        ref={boardScrollRef}
        className={`kanban-scroll ${isPanning ? 'is-panning' : ''}`}
        onMouseDown={(e) => {
          if (e.button !== 0) return;
          const target = e.target as HTMLElement;
          if (target.closest('.kanban-card, button, a, input, select, textarea, [role="button"], .kanban-sort-wrap, .ui-popover')) {
            return;
          }
          const el = boardScrollRef.current;
          if (!el || el.scrollWidth <= el.clientWidth) return;
          panRef.current = {
            startX: e.clientX,
            startScrollLeft: el.scrollLeft,
            active: false
          };
        }}
      >
        {kanbanColumns.map((col) => {
          const sortMode = colSortBy[col.id] || 'manual';
          const cards = sortKanbanCards(
            boardItems.filter((i) => i.kanbanColumnId === col.id),
            sortMode
          );
          return (
            <div
              key={col.id}
              className={`kanban-col ${dropColId === col.id ? 'drop-active' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDropColId(col.id);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setDropColId((cur) => (cur === col.id ? null : cur));
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                const id = draggingId || e.dataTransfer.getData('text/plain');
                setDropColId(null);
                setDraggingId(null);
                setCardDropTarget(null);
                if (!id) return;
                const colCardIds = cards.map((c) => c.id).filter((cid) => cid !== id);
                if (colCardIds.length === cards.length) {
                  void reorderKanbanColumnItems(col.id, [...colCardIds, id]);
                } else {
                  void moveItemToColumn(id, col.id);
                }
              }}
            >
              <div
                style={{
                  padding: '10px 12px',
                  borderBottom: '1px solid var(--border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                  flexShrink: 0
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                  <button
                    type="button"
                    onClick={() => setEditingCol(col)}
                    style={{
                      border: 0,
                      background: 'transparent',
                      padding: 0,
                      fontWeight: 600,
                      fontSize: '0.8125rem',
                      cursor: 'pointer',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                    title="Clique para editar coluna"
                  >
                    {col.name}
                  </button>
                  <span className="badge">{cards.length}</span>
                </div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
                  <div className="kanban-sort-wrap">
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon btn-sm"
                      style={{
                        width: 26,
                        minHeight: 26,
                        color: sortMode !== 'manual' || openSortColId === col.id ? 'var(--primary-text)' : 'var(--muted)'
                      }}
                      aria-label={`Ordenar itens de ${col.name}`}
                      aria-expanded={openSortColId === col.id}
                      aria-haspopup="menu"
                      title={`Ordenar: ${KANBAN_SORT_OPTIONS.find((o) => o.value === sortMode)?.label}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenSortColId((cur) => (cur === col.id ? null : col.id));
                      }}
                    >
                      <ArrowUpDown size={13} strokeWidth={1.75} absoluteStrokeWidth aria-hidden="true" />
                    </button>
                    <KanbanSortPopover
                      open={openSortColId === col.id}
                      colName={col.name}
                      sortMode={sortMode}
                      onSelect={(mode) => setColumnSort(col.id, mode)}
                    />
                  </div>
                </div>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', overscrollBehavior: 'contain', padding: 10, display: 'flex', flexDirection: 'column', gap: 8, minHeight: 80 }}>
                {cards.length === 0 ? (
                  <div style={{ borderRadius: 12, border: '1px dashed var(--border)', padding: 18, textAlign: 'center', fontSize: 12, color: 'var(--muted)' }}>
                    Nenhum cartão nesta coluna
                  </div>
                ) : (
                  cards.map((card) => {
                    const reminderStatus = getReminderStatus(card);
                    const stats = getChecklistStats(card);
                    const timeLabel =
                      card.reminderEnabled && card.reminderAt
                        ? formatReminderShort(card.reminderAt, Boolean(card.reminderAllDay))
                        : null;
                    const showProgress = card.isProject && stats.total > 0;
                    const showMobileMove = kanbanColumns.length > 1;
                    const footer =
                      showProgress || showMobileMove ? (
                        <>
                          {showProgress && (
                            <div className="progress-track">
                              <div
                                className={`progress-fill ${stats.pct === 100 ? 'complete' : ''}`}
                                style={{ width: `${stats.pct}%` }}
                              />
                            </div>
                          )}
                          {showMobileMove && (
                            <div className="kanban-card-mobile-actions">
                              <button
                                type="button"
                                className="kanban-move-pill"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMovingCard(card);
                                }}
                              >
                                <ArrowRightLeft size={12} aria-hidden="true" />
                                <span>Mover</span>
                              </button>
                            </div>
                          )}
                        </>
                      ) : undefined;

                    return (
                      <AgendaItemCard
                        key={card.id}
                        variant="task"
                        task={card}
                        to={`/kanban?item=${encodeURIComponent(card.id)}`}
                        timeLabel={timeLabel}
                        timeTone={
                          reminderStatus === 'overdue'
                            ? 'danger'
                            : reminderStatus === 'past-time'
                              ? 'warn'
                              : 'default'
                        }
                        isOverdueTone={reminderStatus === 'overdue'}
                        showComments={card.isProject}
                        clickableContainer
                        className="kanban-sched-card"
                        draggable
                        isDragging={draggingId === card.id}
                        dropPosition={cardDropTarget?.id === card.id ? cardDropTarget.pos : null}
                        onDragStart={(e) => {
                          setDraggingId(card.id);
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', card.id);
                        }}
                        onDragOver={(e) => {
                          if (!draggingId || draggingId === card.id) return;
                          e.preventDefault();
                          e.stopPropagation();
                          setDropColId(col.id);
                          const rect = e.currentTarget.getBoundingClientRect();
                          const pos = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                          setCardDropTarget({ id: card.id, pos });
                        }}
                        onDragLeave={(e) => {
                          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                            setCardDropTarget((cur) => (cur?.id === card.id ? null : cur));
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          const sourceId = draggingId || e.dataTransfer.getData('text/plain');
                          const pos = cardDropTarget?.id === card.id ? cardDropTarget.pos : 'after';
                          setDraggingId(null);
                          setDropColId(null);
                          setCardDropTarget(null);
                          if (!sourceId || sourceId === card.id) return;
                          const ids = cards.map((c) => c.id).filter((id) => id !== sourceId);
                          const targetIdx = ids.indexOf(card.id);
                          if (targetIdx === -1) return;
                          const insertIdx = pos === 'before' ? targetIdx : targetIdx + 1;
                          ids.splice(insertIdx, 0, sourceId);
                          if (sortMode !== 'manual') {
                            setColumnSort(col.id, 'manual');
                          }
                          void reorderKanbanColumnItems(col.id, ids);
                        }}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDropColId(null);
                          setCardDropTarget(null);
                        }}
                        onOpen={() => openItemModal(card.id)}
                        onToggleComplete={() => void toggleItemCompleted(card.id)}
                        onToggleStar={() => void toggleItemStarred(card.id)}
                        footer={footer}
                      />
                    );
                  })
                )}
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => setNewColOpen(true)}
          style={{
            width: 248,
            flexShrink: 0,
            height: 46,
            borderRadius: 12,
            border: '1px dashed var(--border-control)',
            background: 'transparent',
            color: 'var(--muted)',
            fontSize: 13,
            fontWeight: 500,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            cursor: 'pointer'
          }}
        >
          <Plus size={15} aria-hidden="true" /> Adicionar nova coluna
        </button>
      </div>

      <SimpleListModal
        open={newColOpen}
        title="Nova coluna no Quadro"
        placeholder="Ex: Backlog, Aguardando Cliente…"
        showColor={false}
        onClose={() => setNewColOpen(false)}
        onSubmit={(name) => {
          void createColumn(name, '#475569');
        }}
      />

      <SimpleListModal
        open={editingCol !== null}
        title="Editar coluna do Quadro"
        placeholder="Nome da coluna"
        submitLabel="Salvar"
        initialName={editingCol?.name || ''}
        showColor={false}
        deleteLabel="Excluir coluna"
        onDelete={
          editingCol
            ? () => {
                void deleteColumn(editingCol.id);
              }
            : undefined
        }
        onClose={() => setEditingCol(null)}
        onSubmit={(name) => {
          if (editingCol) {
            void updateColumn({ ...editingCol, name });
          }
        }}
      />

      <ModalDialog
        open={movingCard !== null}
        onClose={() => setMovingCard(null)}
        ariaLabelledBy="kanban-move-sheet-title"
        boxClassName="modal-box"
      >
        <div className="mobile-sheet-handle" aria-hidden="true" />
        <div className="modal-header">
          <h2 id="kanban-move-sheet-title" className="modal-title">
            Mover cartão para…
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            aria-label="Fechar"
            onClick={() => setMovingCard(null)}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {movingCard && (
            <div style={{ fontSize: '0.8125rem', color: 'var(--muted)', marginBottom: 4 }}>
              {movingCard.title}
            </div>
          )}
          {kanbanColumns.map((col) => {
            const isCurrent = movingCard?.kanbanColumnId === col.id;
            return (
              <button
                key={col.id}
                type="button"
                className={`mobile-sheet-action ${isCurrent ? 'active' : ''}`}
                disabled={isCurrent}
                onClick={() => {
                  if (!movingCard) return;
                  void moveItemToColumn(movingCard.id, col.id);
                  setMovingCard(null);
                }}
              >
                <span style={{ flex: 1, fontWeight: 600, fontSize: '0.9rem', textAlign: 'left' }}>{col.name}</span>
                {isCurrent && <Check size={16} color="var(--primary-text)" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </ModalDialog>
    </div>
  );
}
