import { useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  FolderKanban,
  GripVertical,
  Inbox,
  Kanban,
  List,
  Pencil,
  Plus,
  Search,
  Star,
  Sun,
  X
} from 'lucide-react';
import type { TaskList } from '../../../shared/types';
import { useWorkspace, type CalendarLayerConfig } from '../../context/WorkspaceContext';
import { SimpleListModal } from '../modals/SimpleListModal';
import { ConfirmDialog } from '../modals/ConfirmDialog';
import { MobileCreateSheet } from '../modals/MobileCreateSheet';
import { MiniCalendar } from '../ui/MiniCalendar';
import { AccountMenuControls } from './AccountMenuControls';
import { toDateStr } from '../../utils/dates';
import { expandEventsForDate, expandTasksForDate } from '../../utils/recurrence';

const MAIN_NAV_ITEMS = [
  { to: '/', label: 'Hoje', shortcut: 'X', icon: Sun, match: (p: string) => p === '/' },
  { to: '/calendario', label: 'Calendário', shortcut: 'C', icon: Calendar, match: (p: string) => p.startsWith('/calendario') },
  { to: '/tarefas', label: 'Tarefas', shortcut: 'T', icon: Inbox, match: (p: string) => p === '/tarefas' },
  { to: '/kanban', label: 'Quadro', shortcut: 'Q', icon: Kanban, match: (p: string) => p.startsWith('/kanban') }
];

const MOBILE_NAV_ITEMS = [
  { to: '/', mobileLabel: 'Hoje', icon: Sun, match: (p: string) => p === '/' },
  { to: '/calendario', mobileLabel: 'Calendário', icon: Calendar, match: (p: string) => p.startsWith('/calendario') },
  { to: '/tarefas', mobileLabel: 'Tarefas', icon: Inbox, match: (p: string) => p.startsWith('/tarefas') },
  { to: '/kanban', mobileLabel: 'Quadro', icon: Kanban, match: (p: string) => p.startsWith('/kanban') }
];

function handleActiveNavClick(active: boolean, to: string) {
  if (!active) return;
  if (to === '/') {
    window.dispatchEvent(new CustomEvent('lp-home-go-today'));
  } else if (to === '/calendario') {
    window.dispatchEvent(new CustomEvent('lp-calendar-go-today'));
  }
}

export function LeftNavRail() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const {
    lists,
    items,
    events,
    weekStartsOn,
    calendarCursor,
    setCalendarCursor,
    leftSidebarOpen,
    setLeftSidebarOpen,
    mobileDrawerOpen,
    setMobileDrawerOpen,
    setSearchOpen,
    createList,
    updateList,
    reorderLists,
    deleteList,
    showCalendarEvents,
    setShowCalendarEvents,
    showCalendarReminders,
    setShowCalendarReminders,
    showCalendarProjects,
    setShowCalendarProjects,
    showBrazilHolidays,
    setShowBrazilHolidays,
    calendarLayers,
    updateCalendarLayer
  } = useWorkspace();

  const [newListModalOpen, setNewListModalOpen] = useState(false);
  const [editingList, setEditingList] = useState<TaskList | null>(null);
  const [pendingDeleteList, setPendingDeleteList] = useState<TaskList | null>(null);
  const [editingCalLayer, setEditingCalLayer] = useState<CalendarLayerConfig | null>(null);
  const [draggingListId, setDraggingListId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: string; pos: 'before' | 'after' } | null>(null);

  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [pathname, setMobileDrawerOpen]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileDrawerOpen, setMobileDrawerOpen]);

  const [miniCalOpen, setMiniCalOpen] = useState<boolean>(() => {
    return localStorage.getItem('lp_agenda_sidebar_minical_open') !== 'false';
  });
  const [filtersOpen, setFiltersOpen] = useState<boolean>(() => {
    return localStorage.getItem('lp_agenda_sidebar_tasks_open') !== 'false';
  });
  const [customListsOpen, setCustomListsOpen] = useState<boolean>(() => {
    return localStorage.getItem('lp_agenda_sidebar_lists_open') !== 'false';
  });
  const [calendarSectionOpen, setCalendarSectionOpen] = useState<boolean>(() => {
    return localStorage.getItem('lp_agenda_sidebar_calendar_open') !== 'false';
  });

  const toggleMiniCal = () => {
    setMiniCalOpen((prev) => {
      const next = !prev;
      localStorage.setItem('lp_agenda_sidebar_minical_open', String(next));
      return next;
    });
  };

  const toggleFilters = () => {
    setFiltersOpen((prev) => {
      const next = !prev;
      localStorage.setItem('lp_agenda_sidebar_tasks_open', String(next));
      return next;
    });
  };

  const toggleCustomLists = () => {
    setCustomListsOpen((prev) => {
      const next = !prev;
      localStorage.setItem('lp_agenda_sidebar_lists_open', String(next));
      return next;
    });
  };

  const toggleCalendarSection = () => {
    setCalendarSectionOpen((prev) => {
      const next = !prev;
      localStorage.setItem('lp_agenda_sidebar_calendar_open', String(next));
      return next;
    });
  };

  const todayStr = toDateStr(new Date());
  const isCalendarRoute = pathname.startsWith('/calendario');

  const todayCount = useMemo(() => {
    const todayEvents = expandEventsForDate(events, todayStr).length;
    const todayTasks = expandTasksForDate(items, todayStr).filter((t) => !t.item.completed).length;
    return todayEvents + todayTasks;
  }, [events, items, todayStr]);

  const openTasksCount = useMemo(() => items.filter((i) => !i.completed).length, [items]);

  const moveList = (listId: string, delta: -1 | 1) => {
    const ids = lists.map((l) => l.id);
    const idx = ids.indexOf(listId);
    const nextIdx = idx + delta;
    if (idx === -1 || nextIdx < 0 || nextIdx >= ids.length) return;
    [ids[idx], ids[nextIdx]] = [ids[nextIdx], ids[idx]];
    void reorderLists(ids);
  };

  const taskFilters = [
    {
      id: 'favorites',
      to: '/tarefas/favorites',
      label: 'Favoritos',
      shortcut: 'J',
      icon: Star,
      count: items.filter((i) => !i.completed && i.starred).length
    },
    {
      id: 'projects',
      to: '/tarefas/projects',
      label: 'Projetos',
      shortcut: '',
      icon: FolderKanban,
      count: items.filter((i) => !i.completed && i.isProject).length
    },
    {
      id: 'completed',
      to: '/tarefas/completed',
      label: 'Concluídas',
      shortcut: '',
      icon: CheckCircle2,
      count: items.filter((i) => i.completed).length
    }
  ];

  const isExpanded = leftSidebarOpen || mobileDrawerOpen;

  return (
    <>
      <div
        className={`mobile-left-drawer-backdrop ${mobileDrawerOpen ? 'open' : ''}`}
        onClick={() => setMobileDrawerOpen(false)}
        aria-hidden="true"
      />
      <nav
        id="mobile-left-nav-drawer"
        className={`left-rail ${isExpanded ? '' : 'collapsed'} ${mobileDrawerOpen ? 'mobile-open' : ''}`}
        aria-label={isExpanded ? 'Navegação principal' : 'Navegação principal recolhida'}
      >
        {!isExpanded ? (
          <div className="left-rail-collapsed-inner">
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, width: '100%' }}>
              <button
                type="button"
                className="sidebar-avatar"
                aria-label="Expandir barra lateral"
                title="Expandir barra lateral (Ctrl+B)"
                style={{ marginBottom: 2, border: 0, cursor: 'pointer' }}
                onClick={() => setLeftSidebarOpen(true)}
              >
                LP
              </button>
              <AccountMenuControls placement="sidebar-collapsed" />
              <button
                type="button"
                className="nav-item nav-item-icon-only"
                style={{ border: 0, background: 'transparent', cursor: 'pointer' }}
                aria-label="Pesquisar (P)"
                title="Pesquisar (P)"
                onClick={() => setSearchOpen(true)}
              >
                <Search size={16} aria-hidden="true" />
              </button>
              <div aria-hidden="true" style={{ width: '100%', height: 1, background: 'var(--border)', margin: '2px 0' }} />
              {MAIN_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = item.to === '/tarefas' ? pathname.startsWith('/tarefas') : item.match(pathname);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`nav-item nav-item-icon-only ${active ? 'active' : ''}`}
                    aria-label={item.label}
                    aria-current={active ? 'page' : undefined}
                    title={item.shortcut ? `${item.label} (${item.shortcut})` : item.label}
                    onClick={() => handleActiveNavClick(active, item.to)}
                  >
                    <Icon size={17} strokeWidth={active ? 2 : 1.75} aria-hidden="true" />
                  </Link>
                );
              })}
            </div>
          </div>
        ) : (
          <>
            <AccountMenuControls
              placement="sidebar"
              trailingAction={
                mobileDrawerOpen ? (
                  <button
                    type="button"
                    className="clean-icon-btn mobile-only"
                    style={{ width: 34, height: 34, flexShrink: 0 }}
                    aria-label="Fechar menu lateral"
                    onClick={() => setMobileDrawerOpen(false)}
                  >
                    <X size={18} aria-hidden="true" />
                  </button>
                ) : undefined
              }
            />

            <button
              type="button"
              className="sidebar-search-btn"
              onClick={() => {
                setMobileDrawerOpen(false);
                setSearchOpen(true);
              }}
              aria-label="Pesquisar eventos, tarefas e listas"
            >
              <Search size={14} aria-hidden="true" />
              <span>Buscar</span>
              <kbd>P</kbd>
            </button>

            <div className="left-rail-expanded-inner">
              {/* Principal */}
              <div className="sidebar-section" style={{ marginTop: 0 }}>
                {MAIN_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = item.match(pathname);
                  const count = item.to === '/' ? todayCount : item.to === '/tarefas' ? openTasksCount : 0;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      className={`nav-item ${active ? 'active' : ''}`}
                      aria-current={active ? 'page' : undefined}
                      title={item.shortcut ? `${item.label} (${item.shortcut})` : item.label}
                      onClick={() => handleActiveNavClick(active, item.to)}
                    >
                      <span className="nav-item-left">
                        <Icon size={16} strokeWidth={active ? 2 : 1.75} aria-hidden="true" />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {item.label}
                        </span>
                      </span>
                      {count > 0 && <span className="nav-count">{count}</span>}
                    </Link>
                  );
                })}
              </div>

              {/* Mini Calendário (mostrar/ocultar) */}
              {isCalendarRoute && (
                <div className="sidebar-section">
                  <div className="sidebar-label-row">
                    <button
                      type="button"
                      className="sidebar-collapse-btn"
                      aria-expanded={miniCalOpen}
                      onClick={toggleMiniCal}
                    >
                      <ChevronDown
                        size={13}
                        aria-hidden="true"
                        className={`tracking-chevron ${miniCalOpen ? 'open' : ''}`}
                      />
                      <span className="sidebar-label">Mini calendário</span>
                    </button>
                  </div>
                  <div className={`collapsible-grid ${miniCalOpen ? 'open' : ''}`} inert={!miniCalOpen}>
                    <div className="collapsible-inner">
                      <MiniCalendar
                        cursor={calendarCursor}
                        weekStartsOn={weekStartsOn}
                        onSelectDate={(d) => setCalendarCursor(d)}
                        onChangeMonth={(delta) =>
                          setCalendarCursor((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1))
                        }
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Filtros (oculto no Calendário para manter a lateral limpa, ou sempre acessível em outras telas) */}
              {!isCalendarRoute && (
                <div className="sidebar-section">
                  <div className="sidebar-label-row">
                    <button
                      type="button"
                      className="sidebar-collapse-btn"
                      aria-expanded={filtersOpen}
                      onClick={toggleFilters}
                    >
                      <ChevronDown
                        size={13}
                        aria-hidden="true"
                        className={`tracking-chevron ${filtersOpen ? 'open' : ''}`}
                      />
                      <span className="sidebar-label">Filtros</span>
                    </button>
                  </div>
                  <div className={`collapsible-grid ${filtersOpen ? 'open' : ''}`} inert={!filtersOpen}>
                    <div className="collapsible-inner">
                      {taskFilters.map((filter) => {
                        const Icon = filter.icon;
                        const active = pathname === filter.to;
                        return (
                          <Link
                            key={filter.id}
                            to={filter.to}
                            className={`nav-item ${active ? 'active' : ''}`}
                            aria-current={active ? 'page' : undefined}
                            title={filter.shortcut ? `${filter.label} (${filter.shortcut})` : filter.label}
                          >
                            <span className="nav-item-left">
                              <Icon size={15} strokeWidth={active ? 2 : 1.75} aria-hidden="true" />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {filter.label}
                              </span>
                            </span>
                            {filter.count > 0 && <span className="nav-count">{filter.count}</span>}
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Listas Personalizadas (mostrar/ocultar) */}
              <div className="sidebar-section">
                <div className="sidebar-label-row">
                  <button
                    type="button"
                    className="sidebar-collapse-btn"
                    aria-expanded={customListsOpen}
                    onClick={toggleCustomLists}
                  >
                    <ChevronDown
                      size={13}
                      aria-hidden="true"
                      className={`tracking-chevron ${customListsOpen ? 'open' : ''}`}
                    />
                    <span className="sidebar-label">Listas</span>
                  </button>
                  <button
                    type="button"
                    className="sidebar-icon-btn"
                    aria-label="Nova lista"
                    title="Nova lista"
                    onClick={() => setNewListModalOpen(true)}
                  >
                    <Plus size={14} aria-hidden="true" />
                  </button>
                </div>
                <div className={`collapsible-grid ${customListsOpen ? 'open' : ''}`} inert={!customListsOpen}>
                  <div className="collapsible-inner">
                    {lists.length === 0 ? (
                      <div style={{ padding: '4px 10px', fontSize: 12, color: 'var(--muted)' }}>
                        Nenhuma lista criada
                      </div>
                    ) : (
                      lists.map((list, listIdx) => {
                        const target = `/tarefas/${encodeURIComponent(list.id)}`;
                        const active = pathname === target;
                        const cnt = items.filter((i) => i.listId === list.id && !i.completed).length;
                        const isDragging = draggingListId === list.id;
                        const dropClass =
                          dropTarget?.id === list.id
                            ? dropTarget.pos === 'before'
                              ? 'drop-before'
                              : 'drop-after'
                            : '';
                        return (
                          <div
                            key={list.id}
                            className={`sidebar-list-row ${isDragging ? 'dragging' : ''} ${dropClass}`}
                            draggable
                            onDragStart={(e) => {
                              setDraggingListId(list.id);
                              e.dataTransfer.effectAllowed = 'move';
                              e.dataTransfer.setData('text/plain', list.id);
                            }}
                            onDragOver={(e) => {
                              if (!draggingListId || draggingListId === list.id) return;
                              e.preventDefault();
                              e.dataTransfer.dropEffect = 'move';
                              const rect = e.currentTarget.getBoundingClientRect();
                              const pos = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                              setDropTarget({ id: list.id, pos });
                            }}
                            onDragLeave={(e) => {
                              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                                setDropTarget((cur) => (cur?.id === list.id ? null : cur));
                              }
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              const sourceId = draggingListId || e.dataTransfer.getData('text/plain');
                              const pos = dropTarget?.id === list.id ? dropTarget.pos : 'after';
                              setDraggingListId(null);
                              setDropTarget(null);
                              if (!sourceId || sourceId === list.id) return;
                              const ids = lists.map((l) => l.id).filter((id) => id !== sourceId);
                              const targetIdx = ids.indexOf(list.id);
                              if (targetIdx === -1) return;
                              const insertIdx = pos === 'before' ? targetIdx : targetIdx + 1;
                              ids.splice(insertIdx, 0, sourceId);
                              void reorderLists(ids);
                            }}
                            onDragEnd={() => {
                              setDraggingListId(null);
                              setDropTarget(null);
                            }}
                          >
                            <span className="sidebar-list-grip" aria-hidden="true">
                              <GripVertical size={12} />
                            </span>
                            <Link
                              to={target}
                              className={`nav-item ${active ? 'active' : ''}`}
                              aria-current={active ? 'page' : undefined}
                              draggable={false}
                            >
                              <span className="nav-item-left">
                                <List size={14} strokeWidth={1.75} style={{ flexShrink: 0, color: 'var(--muted)' }} aria-hidden="true" />
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {list.name}
                                </span>
                              </span>
                              {cnt > 0 && <span className="nav-count">{cnt}</span>}
                            </Link>
                            <div className="sidebar-list-actions">
                              {lists.length > 1 && (
                                <>
                                  <button
                                    type="button"
                                    className="sidebar-list-action"
                                    disabled={listIdx === 0}
                                    aria-label={`Mover lista ${list.name} para cima`}
                                    title="Mover para cima"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      moveList(list.id, -1);
                                    }}
                                  >
                                    <ArrowUp size={12} aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    className="sidebar-list-action"
                                    disabled={listIdx === lists.length - 1}
                                    aria-label={`Mover lista ${list.name} para baixo`}
                                    title="Mover para baixo"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      moveList(list.id, 1);
                                    }}
                                  >
                                    <ArrowDown size={12} aria-hidden="true" />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                className="sidebar-list-action"
                                aria-label={`Editar lista ${list.name}`}
                                title={`Renomear / editar ${list.name}`}
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setEditingList(list);
                                }}
                              >
                                <Pencil size={12} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="sidebar-list-delete"
                                aria-label={`Excluir lista ${list.name}`}
                                title={`Excluir lista ${list.name}`}
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setPendingDeleteList(list);
                                }}
                              >
                                <X size={13} aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* Calendários (mostrar/ocultar) */}
              <div className="sidebar-section">
                <div className="sidebar-label-row">
                  <button
                    type="button"
                    className="sidebar-collapse-btn"
                    aria-expanded={calendarSectionOpen}
                    onClick={toggleCalendarSection}
                  >
                    <ChevronDown
                      size={13}
                      aria-hidden="true"
                      className={`tracking-chevron ${calendarSectionOpen ? 'open' : ''}`}
                    />
                    <span className="sidebar-label">Calendários</span>
                  </button>
                </div>
                <div className={`collapsible-grid ${calendarSectionOpen ? 'open' : ''}`} inert={!calendarSectionOpen}>
                  <div className="collapsible-inner">
                    {[
                      {
                        layer: calendarLayers.events,
                        checked: showCalendarEvents,
                        onToggle: () => setShowCalendarEvents(!showCalendarEvents)
                      },
                      {
                        layer: calendarLayers.reminders,
                        checked: showCalendarReminders,
                        onToggle: () => setShowCalendarReminders(!showCalendarReminders)
                      },
                      {
                        layer: calendarLayers.projects,
                        checked: showCalendarProjects,
                        onToggle: () => setShowCalendarProjects(!showCalendarProjects)
                      },
                      {
                        layer: calendarLayers.holidays,
                        checked: showBrazilHolidays,
                        onToggle: () => setShowBrazilHolidays(!showBrazilHolidays)
                      }
                    ].map(({ layer, checked, onToggle }) => (
                      <div key={layer.id} className="sidebar-list-row">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          className="nav-item sidebar-cal-toggle"
                          onClick={onToggle}
                          title={checked ? `Ocultar ${layer.name}` : `Exibir ${layer.name}`}
                        >
                          <span className="nav-item-left">
                            <span
                              className={`sidebar-cal-check ${checked ? 'checked' : ''}`}
                              style={{
                                borderColor: layer.color,
                                background: checked ? layer.color : 'transparent'
                              }}
                              aria-hidden="true"
                            >
                              {checked && <Check size={10} strokeWidth={3} color="#ffffff" />}
                            </span>
                            <span
                              style={{
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                                opacity: checked ? 1 : 0.6
                              }}
                            >
                              {layer.name}
                            </span>
                          </span>
                        </button>
                        <div className="sidebar-list-actions">
                          <button
                            type="button"
                            className="sidebar-list-action"
                            aria-label={`Editar calendário ${layer.name}`}
                            title={`Renomear / editar cor de ${layer.name}`}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setEditingCalLayer(layer);
                            }}
                          >
                            <Pencil size={11} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </nav>

      <SimpleListModal
        open={newListModalOpen}
        title="Nova Lista Personalizada"
        placeholder="Ex: Casa, Compras, Faculdade…"
        showColor={false}
        onClose={() => setNewListModalOpen(false)}
        onSubmit={async (name, color) => {
          const created = await createList(name, color);
          navigate(`/tarefas/${encodeURIComponent(created.id)}`);
        }}
      />

      <SimpleListModal
        open={editingList !== null}
        title="Editar Lista"
        placeholder="Nome da lista…"
        submitLabel="Salvar"
        initialName={editingList?.name || ''}
        initialColor={editingList?.color || '#2563eb'}
        showColor={false}
        onClose={() => setEditingList(null)}
        onSubmit={async (name, color) => {
          if (!editingList) return;
          await updateList({ ...editingList, name, color });
        }}
      />

      <SimpleListModal
        open={editingCalLayer !== null}
        title="Editar Calendário"
        placeholder="Nome do calendário…"
        submitLabel="Salvar"
        initialName={editingCalLayer?.name || ''}
        initialColor={editingCalLayer?.color || '#2563eb'}
        onClose={() => setEditingCalLayer(null)}
        onSubmit={(name, color) => {
          if (!editingCalLayer) return;
          updateCalendarLayer(editingCalLayer.id, name, color);
        }}
      />

      <ConfirmDialog
        open={pendingDeleteList !== null}
        title="Excluir lista?"
        description={
          <>
            Tem certeza que deseja excluir a lista <strong>{pendingDeleteList?.name}</strong>? As tarefas
            continuam salvas, mas ficam sem lista. Você ainda poderá desfazer logo depois.
          </>
        }
        confirmLabel="Excluir lista"
        onConfirm={async () => {
          if (!pendingDeleteList) return;
          const targetId = pendingDeleteList.id;
          const isActive = pathname.startsWith(`/tarefas/${encodeURIComponent(targetId)}`);
          setPendingDeleteList(null);
          await deleteList(targetId);
          if (isActive) navigate('/tarefas');
        }}
        onClose={() => setPendingDeleteList(null)}
      />
    </>
  );
}

export function MobileBottomNav() {
  const { pathname } = useLocation();
  const { calendarCursor } = useWorkspace();
  const [createSheetOpen, setCreateSheetOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="mobile-nav-fab mobile-only"
        aria-label="Criar tarefa ou evento"
        aria-haspopup="dialog"
        aria-expanded={createSheetOpen}
        title="Criar novo"
        onClick={() => flushSync(() => setCreateSheetOpen(true))}
      >
        <Plus size={24} strokeWidth={2.2} aria-hidden="true" />
      </button>

      <div className="mobile-nav-dock">
        <nav className="mobile-nav" aria-label="Navegação mobile">
          {MOBILE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.match(pathname);
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={`mobile-nav-item ${active ? 'active' : ''}`}
                onClick={() => handleActiveNavClick(active, item.to)}
              >
                <span className="mobile-nav-pill">
                  <Icon size={20} strokeWidth={active ? 2.1 : 1.75} aria-hidden="true" />
                </span>
                <span>{item.mobileLabel}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <MobileCreateSheet
        open={createSheetOpen}
        onClose={() => setCreateSheetOpen(false)}
        defaultMode={pathname.startsWith('/calendario') ? 'event' : 'task'}
        defaultDateStr={pathname.startsWith('/calendario') ? toDateStr(calendarCursor) : undefined}
      />
    </>
  );
}
