import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  FolderKanban,
  Inbox,
  Pencil,
  Plus,
  Star,
  Sun,
  Trash2,
  X
} from 'lucide-react';
import type { TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { SimpleListModal } from '../../components/modals/SimpleListModal';
import { ConfirmDialog } from '../../components/modals/ConfirmDialog';
import { AgendaItemCard } from '../../components/ui/AgendaItemCard';
import { CustomSelect } from '../../components/ui/CustomSelect';
import { NewItemMenuButton } from '../../components/ui/NewItemMenuButton';
import { SwipeableRow } from '../../components/ui/SwipeableRow';
import { ReminderModal } from '../../components/ui/ReminderModal';
import { useLongPress } from '../../utils/useLongPress';
import { QuickActionsSheet } from '../../components/modals/QuickActionsSheet';
import { buildTaskActions } from '../../components/modals/QuickActionsSheet';
import {
  formatReminderShort,
  getReminderSortTimestamp,
  getReminderStatus,
  offsetDateStr,
  toDateStr
} from '../../utils/dates';
import { usePresence } from '../../utils/usePresence';

const GROUP_BY_OPTIONS = [
  { value: 'date', label: 'Agrupar: Data' },
  { value: 'list', label: 'Agrupar: Lista' },
  { value: 'none', label: 'Agrupar: Nenhum' }
];

const SORT_BY_OPTIONS = [
  { value: 'default', label: 'Ordenar: Padrão' },
  { value: 'starred', label: 'Favoritas primeiro' },
  { value: 'newest', label: 'Mais recentes' },
  { value: 'oldest', label: 'Mais antigas' },
  { value: 'title', label: 'Título (A–Z)' }
];

interface DateGroup {
  id: string;
  label: string;
  danger?: boolean;
  defaultCollapsed?: boolean;
  items: TaskItem[];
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
  const [groupBy, setGroupBy] = useState<'date' | 'list' | 'none'>('list');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({ nodate: false });
  const [editListOpen, setEditListOpen] = useState(false);
  const [newListOpen, setNewListOpen] = useState(false);
  const [pendingDeleteItem, setPendingDeleteItem] = useState<TaskItem | null>(null);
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

  /* Long press — ações rápidas. A ref rastreia qual tarefa está sendo pressionada,
   * já que o hook é criado uma vez para a lista inteira. */
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);
  const [quickActionsItem, setQuickActionsItem] = useState<TaskItem | null>(null);
  const currentTaskItemRef = useRef<TaskItem | null>(null);
  const { onPressStart: taskPressStart, onPressMove: taskPressMove, onPressEnd: taskPressEnd, onClickCapture: taskClickCapture } =
    useLongPress({
      delay: 350,
      distanceThreshold: 10,
      onLongPress: () => {
        const item = currentTaskItemRef.current;
        if (item) {
          setQuickActionsItem(item);
          setQuickActionsOpen(true);
        }
      }
    });

  /* Modal de editar lembrete (reutilizado pelo swipe Adiar e pelo long press) */
  const [reminderItem, setReminderItem] = useState<TaskItem | null>(null);
  const [reminderModalTitle, setReminderModalTitle] = useState('Editar lembrete');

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
    if (groupBy === 'none' || activeFilter === 'completed') {
      return [{ id: 'flat', label: activeTitle, items: filtered }];
    }
    if (groupBy === 'list') {
      const byList = new Map<string, TaskItem[]>();
      const noList: TaskItem[] = [];
      const validListIds = new Set(lists.map((l) => l.id));

      for (const item of filtered) {
        if (item.listId && validListIds.has(item.listId)) {
          const bucket = byList.get(item.listId);
          if (bucket) bucket.push(item);
          else byList.set(item.listId, [item]);
        } else {
          noList.push(item);
        }
      }

      const out: DateGroup[] = [];
      for (const l of lists) {
        const listItems = byList.get(l.id);
        if (listItems && listItems.length > 0) {
          out.push({ id: `list-${l.id}`, label: l.name, items: listItems });
        }
      }
      if (noList.length > 0) {
        out.push({ id: 'list-none', label: 'Sem lista', items: noList });
      }
      return out;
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
  }, [filtered, groupBy, activeFilter, activeTitle, lists, todayStr, tomorrowStr, plus7Str]);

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
    const status = getReminderStatus(item);
    const isSelected = editingItemId === item.id;
    const isTodayRem = item.reminderEnabled && item.reminderAt && item.reminderAt.slice(0, 10) === todayStr;
    const timeLabel =
      item.reminderEnabled && item.reminderAt
        ? isTodayRem && !item.reminderAllDay
          ? item.reminderAt.slice(11, 16)
          : formatReminderShort(item.reminderAt, Boolean(item.reminderAllDay))
        : null;

    const handleTaskSnooze = () => {
      setPendingDeleteItem(null);
      setReminderModalTitle('Adiar tarefa');
      setReminderItem(item);
    };
    const handleTaskDelete = () => {
      setPendingDeleteItem(item);
    };
    const handleTaskReminder = () => {
      setReminderItem(item);
    };
    const handleTaskToggleComplete = () => void toggleItemCompleted(item.id);
    const handleTaskToggleStar = () => void toggleItemStarred(item.id);
    const handleTaskOpen = () => openItemModal(item.id);

    const quickActions = buildTaskActions({
      completed: item.completed,
      starred: item.starred,
      onComplete: handleTaskToggleComplete,
      onFavorite: handleTaskToggleStar,
      onReminder: handleTaskReminder,
      onDelete: handleTaskDelete
    });

    return (
      <div
        onTouchStart={(e) => {
          currentTaskItemRef.current = item;
          taskPressStart(e);
        }}
        onTouchMove={taskPressMove}
        onTouchEnd={taskPressEnd}
        onClickCapture={taskClickCapture}
      >
        <SwipeableRow
          key={item.id}
          maxOffset={148}
          leftActions={
            <>
              <button
                type="button"
                className="swipe-row-act-btn later"
                onClick={(e) => {
                  e.stopPropagation();
                  handleTaskSnooze();
                }}
              >
                <Clock size={16} aria-hidden="true" />
                Adiar
              </button>
              <button
                type="button"
                className="swipe-row-act-btn del"
                onClick={(e) => {
                  e.stopPropagation();
                  handleTaskDelete();
                }}
              >
                <Trash2 size={16} aria-hidden="true" />
                Excluir
              </button>
            </>
          }
        >
          <AgendaItemCard
            variant="task"
            task={item}
            to={`/tarefas?item=${encodeURIComponent(item.id)}`}
            timeLabel={timeLabel}
            timeTone={status === 'overdue' ? 'danger' : status === 'past-time' ? 'warn' : 'default'}
            isOverdueTone={status === 'overdue'}
            isSelected={isSelected}
            showComments
            onOpen={handleTaskOpen}
            onToggleComplete={handleTaskToggleComplete}
            onToggleStar={handleTaskToggleStar}
            extraActions={
              <button
                type="button"
                className="clean-icon-btn clean-hover-act desktop-only"
                style={{ width: 28, height: 28, flexShrink: 0 }}
                aria-label={`Excluir ${item.title}`}
                onClick={handleTaskDelete}
              >
                <Trash2 size={13} aria-hidden="true" />
              </button>
            }
          />
        </SwipeableRow>
      </div>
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
            <div className="desktop-only">
              <CustomSelect
                size="sm"
                ariaLabel="Agrupar tarefas"
                value={groupBy}
                onChange={(val) => setGroupBy(val as typeof groupBy)}
                options={GROUP_BY_OPTIONS}
              />
            </div>
          )}

          <div className="desktop-only">
            <CustomSelect
              size="sm"
              ariaLabel="Ordenar tarefas"
              value={sortBy}
              onChange={(val) => setSortBy(val as typeof sortBy)}
              options={SORT_BY_OPTIONS}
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
        </div>
      </header>

      <div className="desktop-only" style={{ padding: '0 32px 10px', marginTop: -8 }}>
        <p className="clean-view-sub" style={{ margin: 0 }}>
          {filtered.length} {filtered.length === 1 ? 'item' : 'itens'} · {completedCount} concluídas
        </p>
      </div>

      {/* Mobile group & sort controls */}
      <div
        className="mobile-only"
        style={{ padding: '0 16px 10px', gap: 8, alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}
      >
        {activeFilter !== 'completed' && (
          <CustomSelect
            size="sm"
            ariaLabel="Agrupar tarefas"
            value={groupBy}
            onChange={(val) => setGroupBy(val as typeof groupBy)}
            options={GROUP_BY_OPTIONS}
          />
        )}
        <CustomSelect
          size="sm"
          ariaLabel="Ordenar tarefas"
          value={sortBy}
          onChange={(val) => setSortBy(val as typeof sortBy)}
          options={SORT_BY_OPTIONS}
        />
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
                    <div className="sched-day-list">{grp.items.map((item) => renderTaskRow(item))}</div>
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
        showColor={false}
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
        showColor={false}
        onClose={() => setEditListOpen(false)}
        onSubmit={async (name, color) => {
          if (!activeCustomList) return;
          await updateList({ ...activeCustomList, name, color });
        }}
      />

      <ConfirmDialog
        open={pendingDeleteItem !== null}
        title={pendingDeleteItem?.isProject ? 'Excluir projeto?' : 'Excluir tarefa?'}
        description={
          <>
            Tem certeza que deseja excluir{' '}
            <strong>{pendingDeleteItem?.title || 'sem título'}</strong>? Você ainda poderá desfazer logo depois.
          </>
        }
        confirmLabel={pendingDeleteItem?.isProject ? 'Excluir projeto' : 'Excluir tarefa'}
        onConfirm={async () => {
          if (!pendingDeleteItem) return;
          await deleteItem(pendingDeleteItem.id);
          setPendingDeleteItem(null);
        }}
        onClose={() => setPendingDeleteItem(null)}
      />

      <ReminderModal
        open={reminderItem !== null}
        onClose={() => setReminderItem(null)}
        title={reminderModalTitle}
        reminderEnabled={reminderItem?.reminderEnabled ?? false}
        reminderAt={reminderItem?.reminderAt ?? ''}
        reminderAllDay={reminderItem?.reminderAllDay ?? false}
        onSave={(enabled, at, allDay) => {
          if (!reminderItem) return;
          void saveItem(
            { ...reminderItem, reminderEnabled: enabled, reminderAt: at || '', reminderAllDay: allDay },
            false,
            { silent: true }
          );
          const wasSnooze = reminderModalTitle === 'Adiar tarefa';
          notify(
            wasSnooze ? (enabled ? 'Tarefa adiada' : 'Sem data e horário') : enabled ? 'Lembrete atualizado' : 'Lembrete removido',
            enabled ? `Nova data: ${at.slice(0, 16).replace('T', ' ')}` : 'Sem data e horário',
            'success'
          );
          setReminderItem(null);
          setReminderModalTitle('Editar lembrete');
        }}
      />

      <QuickActionsSheet
        open={quickActionsOpen}
        onClose={() => setQuickActionsOpen(false)}
        actions={quickActionsItem ? buildTaskActions({
          completed: quickActionsItem.completed,
          starred: quickActionsItem.starred,
          onComplete: () => {
            void toggleItemCompleted(quickActionsItem!.id);
            setQuickActionsOpen(false);
          },
          onFavorite: () => {
            void toggleItemStarred(quickActionsItem!.id);
            setQuickActionsOpen(false);
          },
          onReminder: () => {
            setQuickActionsOpen(false);
            setReminderItem(quickActionsItem!);
          },
          onDelete: () => {
            setQuickActionsOpen(false);
            setPendingDeleteItem(quickActionsItem!);
          }
        }) : []}
        title="Ações da tarefa"
      />

    </div>
  );
}
