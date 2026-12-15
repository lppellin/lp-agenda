import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightLeft, ArrowUpDown, Bell, Check, MessageSquare, Plus, Repeat, Star, X } from 'lucide-react';
import type { KanbanColumn, TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { SimpleListModal } from '../../components/modals/SimpleListModal';
import { ModalDialog } from '../../components/modals/ModalDialog';
import { CustomSelect } from '../../components/ui/CustomSelect';
import { AccountMenuControls } from '../../components/layout/AccountMenuControls';
import { formatReminderShort, getChecklistStats, getReminderSortTimestamp, getReminderStatus } from '../../utils/dates';
import { isRecurringTask } from '../../utils/recurrence';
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
    openNewItemModal,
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

  const kanbanScrollRef = useRef<HTMLDivElement>(null);
  const [movingCard, setMovingCard] = useState<TaskItem | null>(null);
  const [activeMobileColId, setActiveMobileColId] = useState<string>(kanbanColumns[0]?.id || '');

  const jumpToColumn = (colId: string, index: number) => {
    setActiveMobileColId(colId);
    const scroller = kanbanScrollRef.current;
    if (!scroller) return;
    const colEl = scroller.children[index] as HTMLElement | undefined;
    if (colEl) {
      scroller.scrollTo({ left: Math.max(0, colEl.offsetLeft - 12), behavior: 'smooth' });
    }
  };

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <header className="clean-view-head">
        <div>
          <h1>Quadro</h1>
          <p className="clean-view-sub desktop-only">Projetos e tarefas por status</p>
        </div>

        <div className="clean-view-actions">
          <div className="desktop-only">
            <CustomSelect
              size="sm"
              ariaLabel="Filtrar cartões por lista de tarefas"
              value={listFilter}
              onChange={(val) => setListFilter(val)}
              style={{ minWidth: 152 }}
              options={[
                { value: 'all', label: 'Todas as listas' },
                ...lists.map((l) => ({ value: l.id, label: l.name, dotColor: l.color }))
              ]}
            />
          </div>

          <button type="button" className="clean-btn primary desktop-only" onClick={() => setNewColOpen(true)}>
            <Plus size={15} aria-hidden="true" />
            <span>Nova coluna</span>
          </button>

          <AccountMenuControls placement="mobile-header" />
        </div>
      </header>

      {kanbanColumns.length > 1 && (
        <div className="mobile-only-strip kanban-jump-strip" role="tablist" aria-label="Colunas do quadro">
          {kanbanColumns.map((col, idx) => {
            const count = boardItems.filter((i) => i.kanbanColumnId === col.id).length;
            const active = (activeMobileColId || kanbanColumns[0]?.id) === col.id;
            return (
              <button
                key={col.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`smart-tab ${active ? 'active' : ''}`}
                onClick={() => jumpToColumn(col.id, idx)}
              >
                <span className="dot" aria-hidden="true" style={{ background: col.color, width: 7, height: 7 }} />
                <span>{col.name}</span>
                <span className="mono" style={{ opacity: 0.72, fontSize: 11 }}>{count}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="kanban-scroll" ref={kanbanScrollRef}>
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
                  <span className="dot" style={{ background: col.color, width: 9, height: 9 }} />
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
                    title="Clique para editar nome ou cor da coluna"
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
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon btn-sm"
                    style={{ width: 26, minHeight: 26 }}
                    onClick={() => deleteColumn(col.id)}
                    aria-label={`Excluir coluna ${col.name}`}
                    title={`Excluir coluna ${col.name}`}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', overscrollBehavior: 'contain', padding: 10, display: 'flex', flexDirection: 'column', gap: 10, minHeight: 80 }}>
                {cards.length === 0 ? (
                  <div style={{ borderRadius: 12, border: '1px dashed var(--border)', padding: 18, textAlign: 'center', fontSize: 12, color: 'var(--muted)' }}>
                    Nenhum cartão nesta coluna
                  </div>
                ) : (
                  cards.map((card) => {
                    const reminderStatus = getReminderStatus(card);
                    const statusClass = reminderStatus !== 'none' ? reminderStatus : '';
                    const stats = getChecklistStats(card);

                    const dropPosClass =
                      cardDropTarget?.id === card.id
                        ? cardDropTarget.pos === 'before'
                          ? 'drop-before'
                          : 'drop-after'
                        : '';
                    const hasCardMeta = Boolean(
                      (card.reminderEnabled && card.reminderAt) ||
                      (card.isProject && card.comments.length > 0)
                    );

                    return (
                      <div
                        key={card.id}
                        draggable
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
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest('button, select, a, input')) return;
                          if (e.ctrlKey || e.metaKey) {
                            window.open(`/kanban?item=${encodeURIComponent(card.id)}`, '_blank', 'noopener');
                            return;
                          }
                          openItemModal(card.id);
                        }}
                        className={`kanban-card ${draggingId === card.id ? 'dragging' : ''} ${dropPosClass}`}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                          <button
                            type="button"
                            className={`check-circle ${statusClass} ${card.completed ? 'done' : ''}`}
                            style={{ marginTop: 1, width: 16, height: 16 }}
                            aria-label={card.completed ? `Reabrir ${card.title}` : `Concluir ${card.title}`}
                            aria-pressed={card.completed}
                            onClick={(e) => {
                              e.stopPropagation();
                              void toggleItemCompleted(card.id);
                            }}
                          >
                            {card.completed && <Check size={10} strokeWidth={3} aria-hidden="true" />}
                          </button>
                          <Link
                            to={`/kanban?item=${encodeURIComponent(card.id)}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                                e.preventDefault();
                                openItemModal(card.id);
                              }
                            }}
                            style={{
                              flex: 1,
                              minWidth: 0,
                              fontSize: 13,
                              fontWeight: 500,
                              lineHeight: 1.35,
                              wordBreak: 'break-word',
                              textDecoration: card.completed ? 'line-through' : 'none',
                              opacity: card.completed ? 0.6 : 1
                            }}
                          >
                            {card.title}
                          </Link>
                          <button
                            type="button"
                            className={`star-btn star-btn-compact ${card.starred ? 'active' : ''}`}
                            style={{ marginTop: -3, marginRight: -4 }}
                            aria-label={card.starred ? `Remover ${card.title} dos favoritos` : `Marcar ${card.title} como favorito`}
                            aria-pressed={card.starred}
                            title={card.starred ? 'Remover dos favoritos' : 'Favoritar'}
                            onClick={(e) => {
                              e.stopPropagation();
                              void toggleItemStarred(card.id);
                            }}
                          >
                            <Star size={13} fill={card.starred ? 'currentColor' : 'none'} aria-hidden="true" />
                          </button>
                        </div>

                        {card.isProject && stats.total > 0 && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <div className="progress-track">
                              <div className={`progress-fill ${stats.pct === 100 ? 'complete' : ''}`} style={{ width: `${stats.pct}%` }} />
                            </div>
                            <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>
                              {stats.done}/{stats.total}
                            </span>
                          </div>
                        )}

                        {hasCardMeta && (
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: '0.75rem', color: 'var(--muted)' }}>
                            {card.reminderEnabled && card.reminderAt && (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 3,
                                  color:
                                    reminderStatus === 'overdue'
                                      ? 'var(--error-text)'
                                      : reminderStatus === 'past-time'
                                        ? 'var(--warning-text)'
                                        : 'var(--muted)',
                                  fontWeight: reminderStatus !== 'none' ? 600 : 400
                                }}
                              >
                                <Bell size={12} aria-hidden="true" /> {formatReminderShort(card.reminderAt, card.reminderAllDay)}
                                {isRecurringTask(card) && <Repeat size={11} aria-hidden="true" />}
                              </span>
                            )}
                            {card.isProject && card.comments.length > 0 && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                <MessageSquare size={12} aria-hidden="true" /> {card.comments.length}
                              </span>
                            )}
                          </div>
                        )}

                        {kanbanColumns.length > 1 && (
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
                      </div>
                    );
                  })
                )}
              </div>

              <div style={{ padding: 8, borderTop: '1px solid var(--border)', flexShrink: 0 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ width: '100%' }}
                  onClick={() => openNewItemModal({ kanbanColumnId: col.id, isProject: false })}
                >
                  <Plus size={14} aria-hidden="true" /> Adicionar cartão
                </button>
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
        checkboxLabel="Mostrar no Acompanhamento"
        checkboxHelp="Exibe os cartões desta coluna como um bloco no painel lateral."
        initialChecked={false}
        onClose={() => setNewColOpen(false)}
        onSubmit={(name, color, showInTracking) => {
          void createColumn(name, color, showInTracking);
        }}
      />

      <SimpleListModal
        open={editingCol !== null}
        title="Editar coluna do Quadro"
        placeholder="Nome da coluna"
        submitLabel="Salvar"
        initialName={editingCol?.name || ''}
        initialColor={editingCol?.color || '#2563eb'}
        checkboxLabel="Mostrar no Acompanhamento"
        checkboxHelp="Exibe os cartões desta coluna como um bloco no painel lateral."
        initialChecked={Boolean(editingCol?.showInTracking)}
        onClose={() => setEditingCol(null)}
        onSubmit={(name, color, showInTracking) => {
          if (editingCol) {
            void updateColumn({ ...editingCol, name, color, showInTracking });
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
                <span className="dot" aria-hidden="true" style={{ background: col.color, width: 10, height: 10, flexShrink: 0 }} />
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
