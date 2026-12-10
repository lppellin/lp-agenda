import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Check, MessageSquare, Plus, Star } from 'lucide-react';
import type { KanbanColumn } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { SimpleListModal } from '../../components/modals/SimpleListModal';
import { formatReminderShort, getChecklistStats, isOverdue } from '../../utils/dates';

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
    createColumn,
    updateColumn,
    deleteColumn
  } = useWorkspace();

  const [listFilter, setListFilter] = useState('all');
  const [projectsOnly, setProjectsOnly] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropColId, setDropColId] = useState<string | null>(null);
  const [newColOpen, setNewColOpen] = useState(false);
  const [editingCol, setEditingCol] = useState<KanbanColumn | null>(null);

  const boardItems = items.filter((item) => {
    if (!item.kanbanColumnId) return false;
    if (listFilter !== 'all' && item.listId !== listFilter) return false;
    if (projectsOnly && !item.isProject) return false;
    return true;
  });

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div className="view-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h1 className="view-title">Quadro Kanban</h1>
          <span className="hide-mobile" style={{ fontSize: 12, color: 'var(--muted)' }}>
            Arraste os cartões entre colunas
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <select
            className="select select-sm"
            style={{ width: 'auto' }}
            aria-label="Filtrar cartões por lista de tarefas"
            value={listFilter}
            onChange={(e) => setListFilter(e.target.value)}
          >
            <option value="all">Todas as listas</option>
            {lists.map((l) => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </select>

          <label
            className="btn btn-sm"
            style={{ minHeight: 32, gap: 6, fontWeight: 400, background: 'var(--bg)' }}
          >
            <input
              type="checkbox"
              checked={projectsOnly}
              onChange={(e) => setProjectsOnly(e.target.checked)}
              style={{ accentColor: 'var(--primary)' }}
            />
            <span>Só Projetos</span>
          </label>

          <button type="button" className="btn btn-primary btn-sm" onClick={() => setNewColOpen(true)}>
            <Plus size={14} aria-hidden="true" /> Nova coluna
          </button>
        </div>
      </div>

      <div className="kanban-scroll">
        {kanbanColumns.map((col) => {
          const cards = boardItems.filter((i) => i.kanbanColumnId === col.id);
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
                if (id) moveItemToColumn(id, col.id);
              }}
            >
              <div
                style={{
                  padding: '10px 12px',
                  borderBottom: '1px solid var(--border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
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
                      fontSize: 13,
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
                <button
                  type="button"
                  onClick={() => deleteColumn(col.id)}
                  style={{ border: 0, background: 'transparent', color: 'var(--muted)', cursor: 'pointer', fontSize: 16, padding: '2px 6px', minWidth: 26, minHeight: 26 }}
                  aria-label={`Excluir coluna ${col.name}`}
                  title={`Excluir coluna ${col.name}`}
                >
                  ×
                </button>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', padding: 10, display: 'flex', flexDirection: 'column', gap: 10, minHeight: 80 }}>
                {cards.length === 0 ? (
                  <div style={{ borderRadius: 12, border: '1px dashed var(--border)', padding: 18, textAlign: 'center', fontSize: 12, color: 'var(--muted)' }}>
                    Solte um cartão aqui
                  </div>
                ) : (
                  cards.map((card) => {
                    const overdue = isOverdue(card);
                    const stats = getChecklistStats(card);

                    return (
                      <div
                        key={card.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggingId(card.id);
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', card.id);
                        }}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDropColId(null);
                        }}
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest('button, select, a, input')) return;
                          if (e.ctrlKey || e.metaKey) {
                            window.open(`/kanban?item=${encodeURIComponent(card.id)}`, '_blank', 'noopener');
                            return;
                          }
                          openItemModal(card.id);
                        }}
                        className={`kanban-card ${draggingId === card.id ? 'dragging' : ''}`}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                          <button
                            type="button"
                            className={`check-circle ${overdue ? 'overdue' : ''} ${card.completed ? 'done' : ''}`}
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

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, fontSize: 11, color: 'var(--muted)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, minWidth: 0 }}>
                            {card.reminderEnabled && card.reminderAt && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: overdue ? 'var(--error-text)' : 'var(--muted)', fontWeight: overdue ? 600 : 400 }}>
                                <Bell size={11} aria-hidden="true" /> {formatReminderShort(card.reminderAt)}
                              </span>
                            )}
                            {card.isProject && card.comments.length > 0 && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                <MessageSquare size={11} aria-hidden="true" /> {card.comments.length}
                              </span>
                            )}
                          </div>

                          <select
                            className="select kanban-move-select"
                            value={card.kanbanColumnId}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => moveItemToColumn(card.id, e.target.value)}
                            aria-label={`Mover "${card.title}" para outra coluna`}
                            title="Mover para outra coluna"
                          >
                            {kanbanColumns.map((c) => (
                              <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                          </select>
                        </div>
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
        title="Nova Coluna no Kanban"
        placeholder="Ex: Backlog, Aguardando Cliente…"
        onClose={() => setNewColOpen(false)}
        onSubmit={(name, color) => {
          void createColumn(name, color);
        }}
      />

      <SimpleListModal
        open={editingCol !== null}
        title="Editar Coluna do Kanban"
        placeholder="Nome da coluna"
        submitLabel="Salvar"
        initialName={editingCol?.name || ''}
        initialColor={editingCol?.color || '#2563eb'}
        onClose={() => setEditingCol(null)}
        onSubmit={(name, color) => {
          if (editingCol) {
            void updateColumn({ ...editingCol, name, color });
          }
        }}
      />
    </div>
  );
}
