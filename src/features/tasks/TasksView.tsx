import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Bell, Check, CheckSquare, MessageSquare, Pencil, Plus, Star } from 'lucide-react';
import type { TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { SimpleListModal } from '../../components/modals/SimpleListModal';
import { formatReminderShort, getChecklistStats, isOverdue, offsetDateTimeISO, toDateStr, uid } from '../../utils/dates';
import { stripMarkdown } from '../../utils/markdown';

export function TasksView() {
  const { listId } = useParams<{ listId?: string }>();
  const navigate = useNavigate();
  const {
    items,
    lists,
    kanbanColumns,
    openItemModal,
    openNewItemModal,
    toggleItemCompleted,
    toggleItemStarred,
    saveItem,
    updateList
  } = useWorkspace();

  const activeFilter = listId || 'all';
  const [subFilter, setSubFilter] = useState<'all' | 'projects' | 'reminders'>('all');
  const [sortBy, setSortBy] = useState<'default' | 'newest' | 'oldest' | 'title' | 'starred'>('default');
  const [quickTitle, setQuickTitle] = useState('');
  const [editListOpen, setEditListOpen] = useState(false);

  const todayStr = toDateStr(new Date());

  const smartCards = [
    { id: 'all', label: 'Todos', color: 'var(--muted)', count: items.filter((i) => !i.completed).length },
    { id: 'today', label: 'Hoje', color: 'var(--primary)', count: items.filter((i) => !i.completed && i.reminderEnabled && i.reminderAt && i.reminderAt.slice(0, 10) <= todayStr).length },
    { id: 'scheduled', label: 'Agendados', color: 'var(--error)', count: items.filter((i) => !i.completed && i.reminderEnabled && i.reminderAt).length },
    { id: 'favorites', label: 'Favoritos', color: 'var(--warning)', count: items.filter((i) => !i.completed && i.starred).length },
    { id: 'projects', label: 'Projetos', color: 'var(--primary-text)', count: items.filter((i) => !i.completed && i.isProject).length },
    { id: 'completed', label: 'Concluídos', color: 'var(--success)', count: items.filter((i) => i.completed).length }
  ];

  const activeCustomList = lists.find((l) => l.id === activeFilter);
  const activeTitle = activeCustomList?.name || smartCards.find((s) => s.id === activeFilter)?.label || 'Tarefas';

  const filtered = items
    .filter((i) => {
      if (activeFilter === 'today') return !i.completed && i.reminderEnabled && i.reminderAt && i.reminderAt.slice(0, 10) <= todayStr;
      if (activeFilter === 'scheduled') return !i.completed && i.reminderEnabled && i.reminderAt;
      if (activeFilter === 'favorites') return !i.completed && i.starred;
      if (activeFilter === 'all') return !i.completed;
      if (activeFilter === 'projects') return !i.completed && i.isProject;
      if (activeFilter === 'completed') return i.completed;
      return !i.completed && i.listId === activeFilter;
    })
    .filter((i) => {
      if (subFilter === 'projects') return i.isProject;
      if (subFilter === 'reminders') return i.reminderEnabled && Boolean(i.reminderAt);
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'newest') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortBy === 'oldest') {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (sortBy === 'title') {
        return a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base' });
      }
      if (sortBy === 'starred') {
        if (a.starred !== b.starred) return a.starred ? -1 : 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      const ao = isOverdue(a) ? 0 : 1;
      const bo = isOverdue(b) ? 0 : 1;
      if (ao !== bo) return ao - bo;
      if (a.reminderAt && b.reminderAt) return new Date(a.reminderAt).getTime() - new Date(b.reminderAt).getTime();
      if (a.reminderAt) return -1;
      if (b.reminderAt) return 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    const isProj = activeFilter === 'projects';
    const hasRem = activeFilter === 'today' || activeFilter === 'scheduled';
    const newItem: TaskItem = {
      id: uid('item'),
      title: quickTitle.trim(),
      description: '',
      isProject: isProj,
      completed: false,
      starred: activeFilter === 'favorites',
      reminderEnabled: hasRem,
      reminderAt: hasRem ? offsetDateTimeISO(0, 12, 0) : '',
      listId: activeCustomList ? activeCustomList.id : lists[0]?.id || '',
      kanbanColumnId: hasRem
        ? (kanbanColumns.find((c) => /a fazer|todo/i.test(c.name))?.id || kanbanColumns[0]?.id || '')
        : '',
      kanbanPosition: 0,
      checklists: [],
      comments: [],
      createdAt: new Date().toISOString()
    };
    setQuickTitle('');
    await saveItem(newItem, true);
  };

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Active List Toolbar */}
      <div className="view-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {activeCustomList && <span className="dot" aria-hidden="true" style={{ background: activeCustomList.color, width: 9, height: 9 }} />}
          <h1 className="view-title">{activeTitle}</h1>
          <span className="badge">{filtered.length}</span>
          {activeCustomList && (
            <button
              type="button"
              className="btn btn-ghost btn-icon btn-sm"
              style={{ width: 26, minHeight: 26, color: 'var(--muted)' }}
              aria-label={`Editar lista ${activeCustomList.name}`}
              title="Renomear ou alterar cor da lista"
              onClick={() => setEditListOpen(true)}
            >
              <Pencil size={13} aria-hidden="true" />
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <select
            className="select select-sm"
            style={{ width: 'auto' }}
            aria-label="Ordenar tarefas"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'default' | 'newest' | 'oldest' | 'title' | 'starred')}
          >
            <option value="default">Ordenar: Padrão</option>
            <option value="newest">Mais recentes</option>
            <option value="oldest">Mais antigos</option>
            <option value="title">Título (A–Z)</option>
            <option value="starred">Favoritos primeiro</option>
          </select>
          <select
            className="select select-sm"
            style={{ width: 'auto' }}
            aria-label="Filtrar por tipo de item"
            value={subFilter}
            onChange={(e) => setSubFilter(e.target.value as 'all' | 'projects' | 'reminders')}
          >
            <option value="all">Todos os tipos</option>
            <option value="projects">Somente Projetos</option>
            <option value="reminders">Com Lembrete</option>
          </select>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() =>
              openNewItemModal({
                listId: activeCustomList ? activeCustomList.id : lists[0]?.id || '',
                starred: activeFilter === 'favorites'
              })
            }
          >
            <Plus size={14} aria-hidden="true" /> Nova tarefa
          </button>
        </div>
      </div>

      {/* Mobile-only Filter & Lists Strip (desktop uses LeftNavRail) */}
      <div className="mobile-only-strip" style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
        <div className="smart-strip">
          {smartCards.map((sc) => (
            <Link
              key={sc.id}
              to={sc.id === 'all' ? '/tarefas' : `/tarefas/${sc.id}`}
              className={`smart-tab ${activeFilter === sc.id ? 'active' : ''}`}
            >
              <span className="dot" aria-hidden="true" style={{ background: sc.color }} />
              <span>{sc.label}</span>
              <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{sc.count}</span>
            </Link>
          ))}
          {lists.map((list) => {
            const cnt = items.filter((i) => i.listId === list.id && !i.completed).length;
            return (
              <Link
                key={list.id}
                to={`/tarefas/${encodeURIComponent(list.id)}`}
                className={`smart-tab ${activeFilter === list.id ? 'active' : ''}`}
              >
                <span className="dot" aria-hidden="true" style={{ background: list.color }} />
                <span>{list.name}</span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{cnt}</span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Items + Inline Quick Capture */}
      <div className="view-scroll">
        <div style={{ maxWidth: 820, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form onSubmit={handleQuickAdd} className="quick-capture">
            <Plus size={15} color="var(--muted)" aria-hidden="true" style={{ flexShrink: 0 }} />
            <input
              type="text"
              className="quick-capture-input"
              aria-label={`Adicionar tarefa rápida em ${activeTitle}`}
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder={`Adicionar tarefa rápida em "${activeTitle}" e pressionar Enter…`}
            />
            {quickTitle.trim() && (
              <button type="submit" className="btn btn-primary btn-sm" style={{ minHeight: 26 }}>Adicionar</button>
            )}
          </form>

          {filtered.length === 0 ? (
            <div style={{ borderRadius: 12, border: '1px dashed var(--border)', padding: 36, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <div style={{ fontSize: 14, color: 'var(--muted)' }}>Nenhum item nesta lista</div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() =>
                  openNewItemModal({
                    listId: activeCustomList ? activeCustomList.id : lists[0]?.id || '',
                    starred: activeFilter === 'favorites'
                  })
                }
              >
                Criar nova tarefa ou projeto
              </button>
            </div>
          ) : (
            <div className="item-list">
              {filtered.map((item) => {
                const overdue = isOverdue(item);
                const col = kanbanColumns.find((c) => c.id === item.kanbanColumnId);
                const stats = getChecklistStats(item);
                const snippet = stripMarkdown(item.description);
                const itemHref = `/tarefas${listId ? `/${encodeURIComponent(listId)}` : ''}?item=${encodeURIComponent(item.id)}`;
                const hasMeta = Boolean(
                  (item.reminderEnabled && item.reminderAt) ||
                  col ||
                  (item.isProject && stats.total > 0) ||
                  (item.isProject && item.comments.length > 0)
                );

                return (
                  <div key={item.id} className="item-row">
                    <button
                      type="button"
                      className={`check-circle ${overdue ? 'overdue' : ''} ${item.completed ? 'done' : ''}`}
                      style={{ marginTop: 2 }}
                      aria-label={item.completed ? `Reabrir ${item.title}` : `Concluir ${item.title}`}
                      aria-pressed={item.completed}
                      onClick={() => toggleItemCompleted(item.id)}
                    >
                      {item.completed && <Check size={11} strokeWidth={3} aria-hidden="true" />}
                    </button>

                    <Link
                      to={itemHref}
                      onClick={(e) => {
                        if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                          e.preventDefault();
                          openItemModal(item.id);
                        }
                      }}
                      style={{ flex: 1, minWidth: 0 }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: 14,
                            fontWeight: 500,
                            textDecoration: item.completed ? 'line-through' : 'none',
                            color: item.completed ? 'var(--muted)' : 'var(--fg)'
                          }}
                        >
                          {item.title}
                        </span>
                      </div>

                      {snippet && (
                        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {snippet}
                        </div>
                      )}

                      {hasMeta && (
                        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 6, fontSize: 11 }}>
                          {item.reminderEnabled && item.reminderAt && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: overdue ? 'var(--error-text)' : 'var(--muted)', fontWeight: overdue ? 600 : 400 }} className="mono">
                              <Bell size={11} aria-hidden="true" /> {formatReminderShort(item.reminderAt)}
                            </span>
                          )}
                          {col && (
                            <span
                              role="link"
                              tabIndex={0}
                              className="kanban-col-link"
                              title={`Abrir "${col.name}" no Quadro Kanban`}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                if (e.ctrlKey || e.metaKey) {
                                  window.open('/kanban', '_blank', 'noopener');
                                } else {
                                  navigate('/kanban');
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  navigate('/kanban');
                                }
                              }}
                            >
                              {col.name}
                            </span>
                          )}
                          {item.isProject && stats.total > 0 && (
                            <span className="mono" style={{ color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <CheckSquare size={11} aria-hidden="true" /> {stats.done}/{stats.total}
                            </span>
                          )}
                          {item.isProject && item.comments.length > 0 && (
                            <span style={{ color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <MessageSquare size={11} aria-hidden="true" /> {item.comments.length}
                            </span>
                          )}
                        </div>
                      )}
                    </Link>

                    <button
                      type="button"
                      className={`star-btn star-btn-compact ${item.starred ? 'active' : ''}`}
                      aria-label={item.starred ? `Remover ${item.title} dos favoritos` : `Marcar ${item.title} como favorito`}
                      aria-pressed={item.starred}
                      title={item.starred ? 'Remover dos favoritos' : 'Favoritar'}
                      onClick={() => toggleItemStarred(item.id)}
                    >
                      <Star size={14} fill={item.starred ? 'currentColor' : 'none'} aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <SimpleListModal
        open={editListOpen && Boolean(activeCustomList)}
        title="Editar Lista"
        placeholder="Nome da lista…"
        submitLabel="Salvar"
        initialName={activeCustomList?.name || ''}
        initialColor={activeCustomList?.color || '#2563eb'}
        onClose={() => setEditListOpen(false)}
        onSubmit={async (name, color) => {
          if (!activeCustomList) return;
          await updateList({ ...activeCustomList, name, color });
        }}
      />
    </div>
  );
}
