import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Bell,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  FolderKanban,
  Inbox,
  MessageSquare,
  Pencil,
  Plus,
  Repeat,
  Star,
  Sun
} from 'lucide-react';
import type { TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { SimpleListModal } from '../../components/modals/SimpleListModal';
import { CustomSelect } from '../../components/ui/CustomSelect';
import {
  formatReminderShort,
  getChecklistStats,
  getReminderSortTimestamp,
  getReminderStatus,
  offsetDateTimeISO,
  toDateStr,
  uid
} from '../../utils/dates';
import { isRecurringTask } from '../../utils/recurrence';
import { stripMarkdown } from '../../utils/markdown';
import { usePresence } from '../../utils/usePresence';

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
    createList,
    updateList
  } = useWorkspace();

  const activeFilter = listId || 'all';
  const [subFilter, setSubFilter] = useState<'all' | 'projects' | 'reminders'>('all');
  const [sortBy, setSortBy] = useState<'default' | 'newest' | 'oldest' | 'title' | 'starred'>('default');
  const [quickTitle, setQuickTitle] = useState('');
  const [editListOpen, setEditListOpen] = useState(false);
  const [newListOpen, setNewListOpen] = useState(false);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const viewMenuRef = useRef<HTMLDivElement>(null);
  const viewTriggerRef = useRef<HTMLButtonElement>(null);
  const { mounted: viewMenuMounted, state: viewMenuState } = usePresence(viewMenuOpen, 150);

  useEffect(() => {
    if (!viewMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (viewMenuRef.current && !viewMenuRef.current.contains(e.target as Node)) {
        setViewMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setViewMenuOpen(false);
        viewTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [viewMenuOpen]);

  const todayStr = toDateStr(new Date());

  const smartCards = [
    { id: 'all', label: 'Todos', icon: Inbox, iconColor: 'var(--muted)', color: 'var(--muted)', count: items.filter((i) => !i.completed).length },
    { id: 'today', label: 'Hoje', icon: Sun, iconColor: 'var(--primary-text)', color: 'var(--primary)', count: items.filter((i) => !i.completed && i.reminderEnabled && i.reminderAt && i.reminderAt.slice(0, 10) <= todayStr).length },
    { id: 'scheduled', label: 'Agendados', icon: Bell, iconColor: 'var(--error-text)', color: 'var(--error)', count: items.filter((i) => !i.completed && i.reminderEnabled && i.reminderAt).length },
    { id: 'favorites', label: 'Favoritos', icon: Star, iconColor: 'var(--warning)', color: 'var(--warning)', count: items.filter((i) => !i.completed && i.starred).length },
    { id: 'projects', label: 'Projetos', icon: FolderKanban, iconColor: 'var(--primary-text)', color: 'var(--primary-text)', count: items.filter((i) => !i.completed && i.isProject).length },
    { id: 'completed', label: 'Concluídos', icon: CheckCircle2, iconColor: 'var(--success)', color: 'var(--success)', count: items.filter((i) => i.completed).length }
  ];

  const activeCategory = smartCards.find((s) => s.id === activeFilter);
  const activeCustomList = lists.find((l) => l.id === activeFilter);
  const activeTitle = activeCustomList?.name || activeCategory?.label || 'Tarefas';
  const ActiveCategoryIcon = activeCategory?.icon || Inbox;

  const handleSelectView = (targetId: string) => {
    setViewMenuOpen(false);
    if (targetId === 'all') {
      navigate('/tarefas');
    } else {
      navigate(`/tarefas/${encodeURIComponent(targetId)}`);
    }
  };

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
      const statusRank = (s: ReturnType<typeof getReminderStatus>) => (s === 'overdue' ? 0 : s === 'past-time' ? 1 : 2);
      const ao = statusRank(getReminderStatus(a));
      const bo = statusRank(getReminderStatus(b));
      if (ao !== bo) return ao - bo;
      if (a.reminderEnabled && a.reminderAt && b.reminderEnabled && b.reminderAt) {
        return getReminderSortTimestamp(a) - getReminderSortTimestamp(b);
      }
      if (a.reminderEnabled && a.reminderAt) return -1;
      if (b.reminderEnabled && b.reminderAt) return 1;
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
          <div ref={viewMenuRef} style={{ position: 'relative' }}>
            <button
              ref={viewTriggerRef}
              type="button"
              className="tasks-view-switcher"
              aria-haspopup="menu"
              aria-expanded={viewMenuOpen}
              aria-label={`Selecionar categoria ou lista (atual: ${activeTitle})`}
              onClick={() => setViewMenuOpen((prev) => !prev)}
            >
              {activeCustomList ? (
                <span className="dot" aria-hidden="true" style={{ background: activeCustomList.color, width: 9, height: 9, flexShrink: 0 }} />
              ) : (
                <ActiveCategoryIcon size={16} aria-hidden="true" style={{ color: activeCategory?.iconColor || 'var(--muted)', flexShrink: 0 }} />
              )}
              <h1 className="view-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {activeTitle}
              </h1>
              <ChevronDown size={15} aria-hidden="true" className="tasks-view-switcher-chevron" />
            </button>

            {viewMenuMounted && (
              <div
                className="dropdown-menu origin-tl tasks-view-dropdown"
                data-state={viewMenuState}
                role="menu"
                aria-label="Categorias e listas de tarefas"
              >
                <div className="dropdown-section-header">
                  <span>Categorias</span>
                </div>
                {smartCards.map((sc) => {
                  const Icon = sc.icon;
                  const active = activeFilter === sc.id;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      className={`dropdown-item ${active ? 'active' : ''}`}
                      style={{ justifyContent: 'space-between', padding: '7px 10px', fontSize: '0.8125rem' }}
                      onClick={() => handleSelectView(sc.id)}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <Icon size={14} aria-hidden="true" style={{ color: active ? 'var(--primary-text)' : sc.iconColor, flexShrink: 0 }} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sc.label}</span>
                      </span>
                      <span className="mono" style={{ fontSize: 11, color: active ? 'var(--primary-text)' : 'var(--muted)' }}>
                        {sc.count}
                      </span>
                    </button>
                  );
                })}

                <div style={{ borderTop: '1px solid var(--border)', margin: '6px 4px' }} />

                <div className="dropdown-section-header">
                  <span>Listas</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '2px 6px', minHeight: 22, fontSize: '0.75rem', color: 'var(--primary-text)', textTransform: 'none', letterSpacing: 0 }}
                    onClick={() => {
                      setViewMenuOpen(false);
                      setNewListOpen(true);
                    }}
                  >
                    <Plus size={12} aria-hidden="true" /> Nova
                  </button>
                </div>

                {lists.length === 0 ? (
                  <div style={{ padding: '6px 10px', fontSize: '0.75rem', color: 'var(--muted)' }}>
                    Nenhuma lista criada
                  </div>
                ) : (
                  lists.map((list) => {
                    const active = activeFilter === list.id;
                    const cnt = items.filter((i) => i.listId === list.id && !i.completed).length;
                    return (
                      <button
                        key={list.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        className={`dropdown-item ${active ? 'active' : ''}`}
                        style={{ justifyContent: 'space-between', padding: '7px 10px', fontSize: '0.8125rem' }}
                        onClick={() => handleSelectView(list.id)}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <span className="dot" aria-hidden="true" style={{ background: list.color, width: 8, height: 8, flexShrink: 0 }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{list.name}</span>
                        </span>
                        <span className="mono" style={{ fontSize: 11, color: active ? 'var(--primary-text)' : 'var(--muted)' }}>
                          {cnt}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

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
          <CustomSelect
            size="sm"
            ariaLabel="Ordenar tarefas"
            value={sortBy}
            onChange={(val) => setSortBy(val as 'default' | 'newest' | 'oldest' | 'title' | 'starred')}
            style={{ minWidth: 158 }}
            options={[
              { value: 'default', label: 'Ordenar: Padrão' },
              { value: 'newest', label: 'Mais recentes' },
              { value: 'oldest', label: 'Mais antigos' },
              { value: 'title', label: 'Título (A–Z)' },
              { value: 'starred', label: 'Favoritos primeiro' }
            ]}
          />
          <CustomSelect
            size="sm"
            ariaLabel="Filtrar por tipo de item"
            value={subFilter}
            onChange={(val) => setSubFilter(val as 'all' | 'projects' | 'reminders')}
            style={{ minWidth: 148 }}
            options={[
              { value: 'all', label: 'Todos os tipos' },
              { value: 'projects', label: 'Somente projetos' },
              { value: 'reminders', label: 'Com lembrete' }
            ]}
          />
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
            <div className="item-list tasks-card-list">
              {filtered.map((item) => {
                const reminderStatus = getReminderStatus(item);
                const statusClass = reminderStatus !== 'none' ? reminderStatus : '';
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
                      className={`check-circle ${statusClass} ${item.completed ? 'done' : ''}`}
                      style={{ marginTop: 2 }}
                      aria-label={item.completed ? `Reabrir ${item.title}` : `Concluir ${item.title}`}
                      aria-pressed={item.completed}
                      onClick={() => toggleItemCompleted(item.id)}
                    >
                      {item.completed && <Check size={11} strokeWidth={3} aria-hidden="true" />}
                    </button>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Link
                        to={itemHref}
                        onClick={(e) => {
                          if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                            e.preventDefault();
                            openItemModal(item.id);
                          }
                        }}
                        style={{ display: 'block' }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span
                            style={{
                              fontSize: '0.875rem',
                              fontWeight: 500,
                              textDecoration: item.completed ? 'line-through' : 'none',
                              color: item.completed ? 'var(--muted)' : 'var(--fg)'
                            }}
                          >
                            {item.title}
                          </span>
                        </div>

                        {snippet && (
                          <div style={{ fontSize: '0.75rem', color: 'var(--muted)', marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {snippet}
                          </div>
                        )}
                      </Link>

                      {hasMeta && (
                        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 6, fontSize: '0.75rem' }}>
                          {item.reminderEnabled && item.reminderAt && (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                color:
                                  reminderStatus === 'overdue'
                                    ? 'var(--error-text)'
                                    : reminderStatus === 'past-time'
                                      ? 'var(--warning-text)'
                                      : 'var(--muted)',
                                fontWeight: reminderStatus !== 'none' ? 600 : 400
                              }}
                              className="mono"
                            >
                              <Bell size={12} aria-hidden="true" /> {formatReminderShort(item.reminderAt, item.reminderAllDay)}
                              {isRecurringTask(item) && <Repeat size={11} aria-hidden="true" />}
                            </span>
                          )}
                          {col && (
                            <Link
                              to="/kanban"
                              className="kanban-col-link"
                              title={`Abrir "${col.name}" no Quadro Kanban`}
                            >
                              {col.name}
                            </Link>
                          )}
                          {item.isProject && stats.total > 0 && (
                            <span className="mono" style={{ color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <CheckSquare size={12} aria-hidden="true" /> {stats.done}/{stats.total}
                            </span>
                          )}
                          {item.isProject && item.comments.length > 0 && (
                            <span style={{ color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <MessageSquare size={12} aria-hidden="true" /> {item.comments.length}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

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

      <SimpleListModal
        open={newListOpen}
        title="Nova Lista"
        placeholder="Nome da lista…"
        submitLabel="Criar lista"
        onClose={() => setNewListOpen(false)}
        onSubmit={async (name, color) => {
          const created = await createList(name, color);
          navigate(`/tarefas/${encodeURIComponent(created.id)}`);
        }}
      />
    </div>
  );
}
