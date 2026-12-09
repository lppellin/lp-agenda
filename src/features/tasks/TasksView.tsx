import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Bell, Check, MessageSquare, Plus } from 'lucide-react';
import { AVAILABLE_TAGS, type TaskItem } from '../../../shared/types';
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
    saveItem,
    createList,
    deleteList
  } = useWorkspace();

  const activeFilter = listId || 'all';
  const [subFilter, setSubFilter] = useState<'all' | 'projects' | 'reminders'>('all');
  const [quickTitle, setQuickTitle] = useState('');
  const [newListModalOpen, setNewListModalOpen] = useState(false);

  const todayStr = toDateStr(new Date());

  const smartCards = [
    { id: 'today', label: 'Hoje', color: '#2563eb', count: items.filter((i) => !i.completed && i.reminderEnabled && i.reminderAt && i.reminderAt.slice(0, 10) <= todayStr).length },
    { id: 'scheduled', label: 'Agendados', color: '#e11d48', count: items.filter((i) => !i.completed && i.reminderEnabled && i.reminderAt).length },
    { id: 'all', label: 'Todos', color: '#475569', count: items.filter((i) => !i.completed).length },
    { id: 'projects', label: 'Projetos', color: '#d97706', count: items.filter((i) => !i.completed && i.isProject).length },
    { id: 'completed', label: 'Concluídos', color: '#059669', count: items.filter((i) => i.completed).length }
  ];

  const activeCustomList = lists.find((l) => l.id === activeFilter);
  const activeTitle = activeCustomList?.name || smartCards.find((s) => s.id === activeFilter)?.label || 'Tarefas';

  const filtered = items
    .filter((i) => {
      if (activeFilter === 'today') return !i.completed && i.reminderEnabled && i.reminderAt && i.reminderAt.slice(0, 10) <= todayStr;
      if (activeFilter === 'scheduled') return !i.completed && i.reminderEnabled && i.reminderAt;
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
      priority: 'medium',
      reminderEnabled: hasRem,
      reminderAt: hasRem ? offsetDateTimeISO(0, 18, 0) : '',
      listId: activeCustomList ? activeCustomList.id : lists[0]?.id || '',
      kanbanColumnId: isProj ? kanbanColumns[0]?.id || '' : '',
      kanbanPosition: 0,
      tags: [],
      checklists: [],
      comments: [],
      createdAt: new Date().toISOString()
    };
    setQuickTitle('');
    await saveItem(newItem, true);
  };

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Smart & Custom Lists */}
      <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 12, flexShrink: 0 }}>
        <div className="smart-grid">
          {smartCards.map((sc) => (
            <Link
              key={sc.id}
              to={sc.id === 'all' ? '/tarefas' : `/tarefas/${sc.id}`}
              className={`smart-card ${activeFilter === sc.id ? 'active' : ''}`}
            >
              <div style={{ minWidth: 0 }}>
                <span className="dot" style={{ background: sc.color, marginBottom: 6 }} />
                <div style={{ fontSize: 12, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {sc.label}
                </div>
              </div>
              <span style={{ fontSize: 18, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{sc.count}</span>
            </Link>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
          <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--muted)', flexShrink: 0, marginRight: 4 }}>
            Minhas Listas:
          </span>
          {lists.map((list) => {
            const active = activeFilter === list.id;
            const cnt = items.filter((i) => i.listId === list.id && !i.completed).length;
            return (
              <div
                key={list.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  borderRadius: 999,
                  border: `1px solid ${active ? 'var(--primary)' : 'var(--border)'}`,
                  background: active ? 'var(--accent)' : 'var(--bg)',
                  flexShrink: 0
                }}
              >
                <Link
                  to={`/tarefas/${encodeURIComponent(list.id)}`}
                  style={{ padding: '4px 8px 4px 10px', fontSize: 12, fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <span className="dot" style={{ background: list.color }} />
                  <span>{list.name}</span>
                  <span style={{ color: 'var(--muted)' }}>{cnt}</span>
                </Link>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteList(list.id);
                    if (active) navigate('/tarefas');
                  }}
                  style={{ border: 0, background: 'transparent', color: 'var(--muted)', padding: '2px 8px 2px 2px', cursor: 'pointer', fontSize: 14 }}
                  title="Excluir lista"
                >
                  ×
                </button>
              </div>
            );
          })}
          <button
            type="button"
            className="btn btn-sm"
            style={{ borderStyle: 'dashed', borderRadius: 999, height: 28, fontSize: 12 }}
            onClick={() => setNewListModalOpen(true)}
          >
            + Nova lista
          </button>
        </div>
      </div>

      {/* Active List Toolbar */}
      <div className="view-header" style={{ background: 'color-mix(in srgb, var(--sidebar) 60%, var(--card))' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {activeCustomList && <span className="dot" style={{ background: activeCustomList.color, width: 10, height: 10 }} />}
          <h1 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{activeTitle}</h1>
          <span className="badge">{filtered.length}</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <select
            className="select"
            style={{ width: 'auto', height: 32, fontSize: 12 }}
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
            onClick={() => openNewItemModal({ listId: activeCustomList ? activeCustomList.id : lists[0]?.id || '' })}
          >
            <Plus size={14} /> Nova tarefa
          </button>
        </div>
      </div>

      {/* Quick Add */}
      <form
        onSubmit={handleQuickAdd}
        style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 8, flexShrink: 0 }}
      >
        <input
          type="text"
          className="input"
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder={`Adicionar tarefa rápida em "${activeTitle}" e pressionar Enter...`}
        />
        <button type="submit" className="btn btn-sm">Adicionar</button>
      </form>

      {/* Items */}
      <div className="view-scroll" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {filtered.length === 0 ? (
          <div style={{ borderRadius: 16, border: '1px dashed var(--border)', padding: 36, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <div style={{ fontSize: 14, color: 'var(--muted)' }}>Nenhum item nesta lista</div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => openNewItemModal({ listId: activeCustomList ? activeCustomList.id : lists[0]?.id || '' })}
            >
              Criar nova tarefa ou projeto
            </button>
          </div>
        ) : (
          filtered.map((item) => {
            const overdue = isOverdue(item);
            const list = lists.find((l) => l.id === item.listId);
            const col = kanbanColumns.find((c) => c.id === item.kanbanColumnId);
            const stats = getChecklistStats(item);
            const snippet = stripMarkdown(item.description);
            const itemHref = `/tarefas${listId ? `/${encodeURIComponent(listId)}` : ''}?item=${encodeURIComponent(item.id)}`;

            return (
              <div key={item.id} className={`item-card ${overdue ? 'overdue' : ''}`}>
                <button
                  type="button"
                  className={`check-circle ${overdue ? 'overdue' : ''} ${item.completed ? 'done' : ''}`}
                  style={{ marginTop: 2 }}
                  onClick={() => toggleItemCompleted(item.id)}
                >
                  {item.completed && <Check size={11} strokeWidth={3} />}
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
                    {item.isProject && <span className="badge badge-primary">Projeto</span>}
                    {item.priority === 'high' && <span className="badge badge-error-soft">Alta</span>}
                  </div>

                  {snippet && (
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {snippet}
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 8, fontSize: 11 }}>
                    {item.reminderEnabled && item.reminderAt && (
                      <span className={`badge ${overdue ? 'badge-error-soft' : ''}`} style={{ borderRadius: 6 }}>
                        <Bell size={11} /> {formatReminderShort(item.reminderAt)}
                      </span>
                    )}
                    {list && (
                      <span style={{ color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <span className="dot" style={{ background: list.color }} /> {list.name}
                      </span>
                    )}
                    {col && (
                      <span style={{ color: 'var(--muted)', border: '1px solid var(--border)', borderRadius: 6, padding: '1px 6px' }}>
                        Kanban: {col.name}
                      </span>
                    )}
                    {item.isProject && stats.total > 0 && (
                      <span className="mono" style={{ color: 'var(--muted)' }}>☑ {stats.done}/{stats.total}</span>
                    )}
                    {item.isProject && item.comments.length > 0 && (
                      <span style={{ color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        <MessageSquare size={11} /> {item.comments.length}
                      </span>
                    )}
                    {item.tags.map((tid) => {
                      const t = AVAILABLE_TAGS.find((x) => x.id === tid);
                      return t ? (
                        <span
                          key={tid}
                          style={{
                            padding: '1px 6px',
                            borderRadius: 5,
                            fontWeight: 500,
                            background: `color-mix(in srgb, ${t.hex} 18%, transparent)`,
                            color: t.hex
                          }}
                        >
                          {t.label}
                        </span>
                      ) : null;
                    })}
                  </div>
                </Link>
              </div>
            );
          })
        )}
      </div>

      <SimpleListModal
        open={newListModalOpen}
        title="Nova Lista Personalizada"
        placeholder="Ex: Casa, Compras, Faculdade..."
        onClose={() => setNewListModalOpen(false)}
        onSubmit={async (name, color) => {
          const created = await createList(name, color);
          navigate(`/tarefas/${encodeURIComponent(created.id)}`);
        }}
      />
    </div>
  );
}
