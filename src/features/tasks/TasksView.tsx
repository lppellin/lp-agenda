import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Clock,
  FolderKanban,
  Inbox,
  Layers,
  MessageSquare,
  Pencil,
  Plus,
  Repeat,
  Star,
  Sun,
  Trash2
} from 'lucide-react';
import type { TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { SimpleListModal } from '../../components/modals/SimpleListModal';
import { CustomSelect } from '../../components/ui/CustomSelect';
import { NewItemMenuButton } from '../../components/ui/NewItemMenuButton';
import { AccountMenuControls } from '../../components/layout/AccountMenuControls';
import {
  formatReminderShort,
  getChecklistStats,
  getReminderSortTimestamp,
  getReminderStatus,
  offsetDateStr,
  toDateStr
} from '../../utils/dates';
import { isRecurringTask } from '../../utils/recurrence';
import { usePresence } from '../../utils/usePresence';

interface DateGroup {
  id: string;
  label: string;
  danger?: boolean;
  defaultCollapsed?: boolean;
  items: TaskItem[];
}

function SwipeableTaskRow({
  children,
  onSnooze,
  onDelete
}: {
  children: React.ReactNode;
  onSnooze: () => void;
  onDelete: () => void;
}) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const lockedRef = useRef(false);
  const suppressClickRef = useRef(false);

  return (
    <div className="swipe-row-wrap">
      <div className="swipe-row-actions mobile-only" inert={offset === 0}>
        <button
          type="button"
          className="swipe-row-act-btn later"
          onClick={() => {
            setOffset(0);
            onSnooze();
          }}
        >
          <Clock size={16} aria-hidden="true" />
          Adiar
        </button>
        <button
          type="button"
          className="swipe-row-act-btn del"
          onClick={() => {
            setOffset(0);
            onDelete();
          }}
        >
          <Trash2 size={16} aria-hidden="true" />
          Excluir
        </button>
      </div>
      <div
        className={`swipe-row-content ${dragging ? 'is-dragging' : ''}`}
        style={{ transform: offset ? `translateX(${offset}px)` : undefined }}
        onClickCapture={(e) => {
          if (suppressClickRef.current) {
            e.preventDefault();
            e.stopPropagation();
            suppressClickRef.current = false;
          } else if (offset !== 0) {
            e.preventDefault();
            e.stopPropagation();
            setOffset(0);
          }
        }}
        onTouchStart={(e) => {
          if (e.touches.length !== 1) return;
          startXRef.current = e.touches[0].clientX;
          startYRef.current = e.touches[0].clientY;
          lockedRef.current = false;
          setDragging(false);
        }}
        onTouchMove={(e) => {
          if (startXRef.current === null || startYRef.current === null) return;
          const dx = e.touches[0].clientX - startXRef.current;
          const dy = e.touches[0].clientY - startYRef.current;
          if (!lockedRef.current && Math.abs(dy) > Math.abs(dx)) {
            startXRef.current = null;
            return;
          }
          if (dx < -10) {
            lockedRef.current = true;
            setDragging(true);
            setOffset(Math.max(-148, dx));
          } else if (offset < 0 && dx > 10) {
            lockedRef.current = true;
            setDragging(true);
            setOffset(Math.min(0, -148 + dx));
          }
        }}
        onTouchEnd={() => {
          const wasDragged = lockedRef.current;
          startXRef.current = null;
          startYRef.current = null;
          lockedRef.current = false;
          setDragging(false);
          if (wasDragged) {
            suppressClickRef.current = true;
            window.setTimeout(() => {
              suppressClickRef.current = false;
            }, 60);
          }
          setOffset((cur) => (cur < -64 ? -148 : 0));
        }}
      >
        {children}
      </div>
    </div>
  );
}

export function TasksView() {
  const { listId } = useParams<{ listId?: string }>();
  const navigate = useNavigate();
  const {
    items,
    lists,
    editingItemId,
    openItemModal,
    toggleItemCompleted,
    toggleItemStarred,
    saveItem,
    deleteItem,
    createList,
    updateList,
    notify
  } = useWorkspace();

  const activeFilter = listId || 'all';
  const [sortBy, setSortBy] = useState<'default' | 'newest' | 'oldest' | 'title' | 'starred'>('default');
  const [groupByDate, setGroupByDate] = useState(true);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({ nodate: false });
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
  const tomorrowStr = offsetDateStr(1);
  const plus7Str = offsetDateStr(7);

  const smartViews = [
    { id: 'all', label: 'Todas', icon: Inbox, count: items.filter((i) => !i.completed).length },
    {
      id: 'today',
      label: 'Hoje',
      icon: Sun,
      count: items.filter((i) => !i.completed && i.reminderEnabled && i.reminderAt && i.reminderAt.slice(0, 10) <= todayStr).length
    },
    { id: 'favorites', label: 'Favoritos', icon: Star, count: items.filter((i) => !i.completed && i.starred).length },
    { id: 'projects', label: 'Projetos', icon: FolderKanban, count: items.filter((i) => !i.completed && i.isProject).length },
    { id: 'completed', label: 'Concluídas', icon: CheckCircle2, count: items.filter((i) => i.completed).length }
  ];

  const activeCategory = smartViews.find((s) => s.id === activeFilter);
  const activeCustomList = lists.find((l) => l.id === activeFilter);
  const activeTitle =
    activeCustomList?.name ||
    (activeFilter === 'all' ? 'Todas as tarefas' : activeCategory?.label || 'Tarefas');

  const handleSelectView = (targetId: string) => {
    setViewMenuOpen(false);
    if (targetId === 'all') navigate('/tarefas');
    else navigate(`/tarefas/${encodeURIComponent(targetId)}`);
  };

  const filtered = useMemo(() => {
    return items
      .filter((i) => {
        if (activeFilter === 'today')
          return !i.completed && i.reminderEnabled && i.reminderAt && i.reminderAt.slice(0, 10) <= todayStr;
        if (activeFilter === 'scheduled') return !i.completed && i.reminderEnabled && i.reminderAt;
        if (activeFilter === 'favorites') return !i.completed && i.starred;
        if (activeFilter === 'all') return !i.completed;
        if (activeFilter === 'projects') return !i.completed && i.isProject;
        if (activeFilter === 'completed') return i.completed;
        return !i.completed && i.listId === activeFilter;
      })
      .sort((a, b) => {
        if (sortBy === 'newest') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        if (sortBy === 'oldest') return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        if (sortBy === 'title') return a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base' });
        if (sortBy === 'starred') {
          if (a.starred !== b.starred) return a.starred ? -1 : 1;
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        }
        const statusRank = (s: ReturnType<typeof getReminderStatus>) =>
          s === 'overdue' ? 0 : s === 'past-time' ? 1 : 2;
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
  }, [items, activeFilter, todayStr, sortBy]);

  const groups: DateGroup[] = useMemo(() => {
    if (!groupByDate || activeFilter === 'completed') {
      return [{ id: 'flat', label: activeTitle, items: filtered }];
    }
    const overdue: TaskItem[] = [];
    const today: TaskItem[] = [];
    const tomorrow: TaskItem[] = [];
    const next7: TaskItem[] = [];
    const later: TaskItem[] = [];
    const nodate: TaskItem[] = [];

    for (const item of filtered) {
      if (!item.reminderEnabled || !item.reminderAt) {
        nodate.push(item);
        continue;
      }
      const d = item.reminderAt.slice(0, 10);
      if (d < todayStr) overdue.push(item);
      else if (d === todayStr) today.push(item);
      else if (d === tomorrowStr) tomorrow.push(item);
      else if (d <= plus7Str) next7.push(item);
      else later.push(item);
    }

    const out: DateGroup[] = [];
    if (overdue.length) out.push({ id: 'overdue', label: 'Atrasadas', danger: true, items: overdue });
    if (today.length) out.push({ id: 'today', label: 'Hoje', items: today });
    if (tomorrow.length) out.push({ id: 'tomorrow', label: 'Amanhã', items: tomorrow });
    if (next7.length) out.push({ id: 'next7', label: 'Próximos 7 dias', items: next7 });
    if (later.length) out.push({ id: 'later', label: 'Mais tarde', items: later });
    if (nodate.length) out.push({ id: 'nodate', label: 'Sem data', items: nodate });
    return out;
  }, [filtered, groupByDate, activeFilter, activeTitle, todayStr, tomorrowStr, plus7Str]);

  const snoozeToTomorrow = async (task: TaskItem) => {
    const timePart = task.reminderAt && task.reminderAt.includes('T') ? task.reminderAt.slice(11, 16) : '12:00';
    await saveItem(
      { ...task, reminderEnabled: true, reminderAt: `${tomorrowStr}T${timePart}` },
      false,
      { silent: true }
    );
    notify('Tarefa adiada', 'Movida para amanhã', 'success');
  };

  const completedCount = items.filter((i) => i.completed).length;

  const renderTaskRow = (item: TaskItem) => {
    const list = lists.find((l) => l.id === item.listId);
    const stats = getChecklistStats(item);
    const status = getReminderStatus(item);
    const isSelected = editingItemId === item.id;
    const isTodayRem = item.reminderEnabled && item.reminderAt && item.reminderAt.slice(0, 10) === todayStr;

    return (
      <SwipeableTaskRow
        key={item.id}
        onSnooze={() => void snoozeToTomorrow(item)}
        onDelete={() => void deleteItem(item.id)}
      >
        <div className={`clean-row ${item.completed ? 'done' : ''} ${isSelected ? 'selected' : ''}`}>
          <button
            type="button"
            className={`clean-chk ${item.starred ? 'p-high' : status === 'overdue' ? 'p-med' : ''} ${item.completed ? 'done' : ''}`}
            aria-label={item.completed ? `Reabrir ${item.title}` : `Concluir ${item.title}`}
            aria-pressed={item.completed}
            onClick={() => void toggleItemCompleted(item.id)}
          >
            {item.completed && <Check size={10} strokeWidth={3} aria-hidden="true" />}
          </button>

          <Link
            to={`/tarefas?item=${encodeURIComponent(item.id)}`}
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                e.preventDefault();
                openItemModal(item.id);
              }
            }}
            className="clean-row-main"
          >
            <span className="clean-row-title">{item.title}</span>
            <span className="clean-row-meta">
              {list && (
                <span className="clean-row-meta-item">
                  <i className="clean-list-dot" style={{ background: list.color }} />
                  {list.name}
                </span>
              )}
              {stats.total > 0 && (
                <span className="clean-row-meta-item tabular">
                  <CheckSquare size={11} aria-hidden="true" />
                  {stats.done}/{stats.total}
                </span>
              )}
              {item.comments.length > 0 && (
                <span className="clean-row-meta-item tabular">
                  <MessageSquare size={11} aria-hidden="true" />
                  {item.comments.length}
                </span>
              )}
              {isRecurringTask(item) && (
                <span className="clean-row-meta-item">
                  <Repeat size={11} aria-hidden="true" />
                </span>
              )}
            </span>
          </Link>

          <span className="clean-row-right">
            <span className="clean-hover-act">
              {!item.starred && (
                <button
                  type="button"
                  className="clean-icon-btn"
                  style={{ width: 26, height: 26 }}
                  aria-label={`Favoritar ${item.title}`}
                  onClick={() => void toggleItemStarred(item.id)}
                >
                  <Star size={14} aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                className="clean-icon-btn desktop-only"
                style={{ width: 26, height: 26 }}
                aria-label={`Excluir ${item.title}`}
                onClick={() => void deleteItem(item.id)}
              >
                <Trash2 size={13} aria-hidden="true" />
              </button>
            </span>

            {item.starred && (
              <button
                type="button"
                className="clean-icon-btn star-active"
                style={{ width: 26, height: 26 }}
                aria-label={`Remover ${item.title} dos favoritos`}
                onClick={() => void toggleItemStarred(item.id)}
              >
                <Star size={14} fill="currentColor" aria-hidden="true" />
              </button>
            )}

            {item.reminderEnabled && item.reminderAt && (
              <span className={status === 'overdue' ? 'danger' : isTodayRem ? 'accent' : ''}>
                {isTodayRem && !item.reminderAllDay
                  ? item.reminderAt.slice(11, 16)
                  : formatReminderShort(item.reminderAt, Boolean(item.reminderAllDay))}
              </span>
            )}
          </span>
        </div>
      </SwipeableTaskRow>
    );
  };

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <header className="clean-view-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <div ref={viewMenuRef} style={{ position: 'relative' }}>
            <button
              ref={viewTriggerRef}
              type="button"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                border: 0,
                background: 'transparent',
                padding: 0,
                cursor: 'pointer',
                color: 'var(--fg)'
              }}
              aria-haspopup="menu"
              aria-expanded={viewMenuOpen}
              onClick={() => setViewMenuOpen((o) => !o)}
            >
              {activeCustomList && (
                <span className="clean-list-dot" style={{ background: activeCustomList.color, width: 10, height: 10 }} />
              )}
              <h1>{activeTitle}</h1>
              <ChevronDown size={16} color="var(--muted)" aria-hidden="true" />
            </button>

            {viewMenuMounted && (
              <div
                className="dropdown-menu origin-tl tasks-view-dropdown"
                data-state={viewMenuState}
                role="menu"
                aria-label="Selecionar lista"
              >
                <div className="dropdown-section-header">
                  <span>Filtros</span>
                </div>
                {smartViews.map((sc) => {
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
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Icon size={14} aria-hidden="true" />
                        <span>{sc.label}</span>
                      </span>
                      <span className="tabular" style={{ fontSize: 12, color: 'var(--muted)' }}>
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
                    className="clean-btn"
                    style={{ height: 22, padding: '0 6px', fontSize: 12, color: 'var(--primary-text)' }}
                    onClick={() => {
                      setViewMenuOpen(false);
                      setNewListOpen(true);
                    }}
                  >
                    <Plus size={12} aria-hidden="true" /> Nova
                  </button>
                </div>
                {lists.map((l) => {
                  const active = activeFilter === l.id;
                  const cnt = items.filter((i) => i.listId === l.id && !i.completed).length;
                  return (
                    <button
                      key={l.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      className={`dropdown-item ${active ? 'active' : ''}`}
                      style={{ justifyContent: 'space-between', padding: '7px 10px', fontSize: '0.8125rem' }}
                      onClick={() => handleSelectView(l.id)}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="clean-list-dot" style={{ background: l.color, width: 8, height: 8 }} />
                        <span>{l.name}</span>
                      </span>
                      <span className="tabular" style={{ fontSize: 12, color: 'var(--muted)' }}>
                        {cnt}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {activeCustomList && (
            <button
              type="button"
              className="clean-icon-btn"
              style={{ width: 28, height: 28 }}
              aria-label={`Editar lista ${activeCustomList.name}`}
              onClick={() => setEditListOpen(true)}
            >
              <Pencil size={13} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="clean-view-actions">
          {activeFilter !== 'completed' && (
            <button
              type="button"
              className="clean-btn desktop-only"
              aria-pressed={groupByDate}
              onClick={() => setGroupByDate((g) => !g)}
            >
              <Layers size={14} aria-hidden="true" />
              <span>{groupByDate ? 'Agrupar: Data' : 'Sem grupo'}</span>
            </button>
          )}

          <div className="desktop-only">
            <CustomSelect
              size="sm"
              ariaLabel="Ordenar tarefas"
              value={sortBy}
              onChange={(val) => setSortBy(val as typeof sortBy)}
              options={[
                { value: 'default', label: 'Ordenar: Padrão' },
                { value: 'starred', label: 'Favoritas primeiro' },
                { value: 'newest', label: 'Mais recentes' },
                { value: 'oldest', label: 'Mais antigas' },
                { value: 'title', label: 'Título (A–Z)' }
              ]}
            />
          </div>

          <NewItemMenuButton
            taskDefaults={{
              listId: activeCustomList?.id,
              starred: activeFilter === 'favorites',
              reminderEnabled: activeFilter === 'today',
              reminderAt: activeFilter === 'today' ? `${todayStr}T12:00` : undefined
            }}
          />

          <AccountMenuControls placement="mobile-header" />
        </div>
      </header>

      <div className="desktop-only" style={{ padding: '0 32px 10px', marginTop: -8 }}>
        <p className="clean-view-sub" style={{ margin: 0 }}>
          {filtered.length} {filtered.length === 1 ? 'item' : 'itens'} · {completedCount} concluídas
        </p>
      </div>

      {/* Mobile horizontal filter chips (smart views + custom lists) */}
      <div className="mobile-filter-chips mobile-only" role="tablist" aria-label="Filtros e listas">
        {smartViews.map((sv) => {
          const active = activeFilter === sv.id;
          return (
            <button
              key={sv.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`mobile-filter-chip ${active ? 'active' : ''}`}
              onClick={() => handleSelectView(sv.id)}
            >
              <span>{sv.label}</span>
              <span className="tabular" style={{ opacity: 0.72, fontSize: 12 }}>
                {sv.count}
              </span>
            </button>
          );
        })}
        {lists.map((l) => {
          const active = activeFilter === l.id;
          const cnt = items.filter((i) => i.listId === l.id && !i.completed).length;
          return (
            <button
              key={l.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`mobile-filter-chip ${active ? 'active' : ''}`}
              onClick={() => handleSelectView(l.id)}
            >
              <span className="clean-list-dot" style={{ background: l.color }} aria-hidden="true" />
              <span>{l.name}</span>
              <span className="tabular" style={{ opacity: 0.72, fontSize: 12 }}>
                {cnt}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          className="mobile-filter-chip"
          onClick={() => setNewListOpen(true)}
        >
          <Plus size={13} aria-hidden="true" />
          <span>Lista</span>
        </button>
      </div>

      <div className="clean-scroll">
        <div className="clean-narrow">
          {filtered.length === 0 ? (
            <div style={{ padding: '40px 8px', textAlign: 'center', color: 'var(--muted)', fontSize: '0.875rem' }}>
              Nenhuma tarefa nesta visão.
            </div>
          ) : (
            groups.map((grp) => {
              const isCollapsed = Boolean(collapsedGroups[grp.id]);
              return (
                <section
                  key={grp.id}
                  className={`clean-group ${isCollapsed ? 'collapsed' : ''}`}
                  aria-label={grp.label}
                >
                  {groups.length > 1 && (
                    <div className="clean-group-head">
                      <button
                        type="button"
                        className="clean-group-toggle"
                        aria-expanded={!isCollapsed}
                        onClick={() => setCollapsedGroups((prev) => ({ ...prev, [grp.id]: !prev[grp.id] }))}
                      >
                        <ChevronDown size={14} className="chev" aria-hidden="true" />
                        <span style={{ color: grp.danger ? 'var(--error-text)' : undefined }}>{grp.label}</span>
                        <span className={`clean-group-cnt ${grp.danger ? 'danger' : ''}`}>{grp.items.length}</span>
                      </button>
                    </div>
                  )}
                  {!isCollapsed && (
                    <div className="clean-rows no-time">{grp.items.map((item) => renderTaskRow(item))}</div>
                  )}
                </section>
              );
            })
          )}
        </div>
      </div>

      <SimpleListModal
        open={newListOpen}
        title="Nova Lista Personalizada"
        placeholder="Ex: Casa, Compras, Faculdade…"
        onClose={() => setNewListOpen(false)}
        onSubmit={async (name, color) => {
          const created = await createList(name, color);
          navigate(`/tarefas/${encodeURIComponent(created.id)}`);
        }}
      />

      <SimpleListModal
        open={editListOpen && activeCustomList !== undefined}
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
