import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  FolderKanban,
  GripVertical,
  Home,
  Inbox,
  Kanban,
  PanelLeftOpen,
  Pencil,
  Plus,
  Star,
  Sun,
  X
} from 'lucide-react';
import type { TaskList } from '../../../shared/types';
import { useWorkspace, type CalendarLayerConfig } from '../../context/WorkspaceContext';
import { SimpleListModal } from '../modals/SimpleListModal';
import { ModalDialog } from '../modals/ModalDialog';
import { toDateStr } from '../../utils/dates';

const MAIN_NAV_ITEMS = [
  { to: '/', label: 'Home', shortcut: 'H', icon: Home, match: (p: string) => p === '/' },
  { to: '/calendario', label: 'Calendário', shortcut: 'C', icon: Calendar, match: (p: string) => p.startsWith('/calendario') },
  { to: '/tarefas', label: 'Tarefas', shortcut: 'A', icon: CheckSquare, match: (p: string) => p === '/tarefas' },
  { to: '/kanban', label: 'Quadro', shortcut: 'Q', icon: Kanban, match: (p: string) => p.startsWith('/kanban') }
];

const MOBILE_NAV_ITEMS = [
  { to: '/', mobileLabel: 'Home', icon: Home, match: (p: string) => p === '/' },
  { to: '/calendario', mobileLabel: 'Calendário', icon: Calendar, match: (p: string) => p.startsWith('/calendario') },
  { to: '/tarefas', mobileLabel: 'Tarefas', icon: CheckSquare, match: (p: string) => p.startsWith('/tarefas') },
  { to: '/kanban', mobileLabel: 'Quadro', icon: Kanban, match: (p: string) => p.startsWith('/kanban') }
];

export function LeftNavRail() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const {
    lists,
    items,
    leftSidebarOpen,
    setLeftSidebarOpen,
    setRightPanelOpen,
    createList,
    updateList,
    reorderLists,
    deleteList,
    showCalendarEvents,
    setShowCalendarEvents,
    showCalendarReminders,
    setShowCalendarReminders,
    showBrazilHolidays,
    setShowBrazilHolidays,
    calendarLayers,
    updateCalendarLayer
  } = useWorkspace();
  const [newListModalOpen, setNewListModalOpen] = useState(false);
  const [editingList, setEditingList] = useState<TaskList | null>(null);
  const [editingCalLayer, setEditingCalLayer] = useState<CalendarLayerConfig | null>(null);
  const [draggingListId, setDraggingListId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: string; pos: 'before' | 'after' } | null>(null);
  const [taskCategoriesOpen, setTaskCategoriesOpen] = useState<boolean>(() => {
    return localStorage.getItem('lp_agenda_sidebar_tasks_open') !== 'false';
  });
  const [customListsOpen, setCustomListsOpen] = useState<boolean>(() => {
    return localStorage.getItem('lp_agenda_sidebar_lists_open') !== 'false';
  });
  const [calendarSectionOpen, setCalendarSectionOpen] = useState<boolean>(() => {
    return localStorage.getItem('lp_agenda_sidebar_calendar_open') !== 'false';
  });

  const toggleTaskCategories = () => {
    setTaskCategoriesOpen((prev) => {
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
      id: 'all',
      to: '/tarefas',
      label: 'Todos',
      shortcut: 'A',
      icon: Inbox,
      iconColor: 'var(--muted)',
      count: items.filter((i) => !i.completed).length
    },
    {
      id: 'today',
      to: '/tarefas/today',
      label: 'Hoje',
      shortcut: '',
      icon: Sun,
      iconColor: 'var(--primary-text)',
      count: items.filter((i) => !i.completed && i.reminderEnabled && i.reminderAt && i.reminderAt.slice(0, 10) <= todayStr).length
    },
    {
      id: 'scheduled',
      to: '/tarefas/scheduled',
      label: 'Agendados',
      shortcut: '',
      icon: Bell,
      iconColor: 'var(--error-text)',
      count: items.filter((i) => !i.completed && i.reminderEnabled && i.reminderAt).length
    },
    {
      id: 'favorites',
      to: '/tarefas/favorites',
      label: 'Favoritos',
      shortcut: 'J',
      icon: Star,
      iconColor: 'var(--warning)',
      count: items.filter((i) => !i.completed && i.starred).length
    },
    {
      id: 'projects',
      to: '/tarefas/projects',
      label: 'Projetos',
      icon: FolderKanban,
      iconColor: 'var(--primary-text)',
      count: items.filter((i) => !i.completed && i.isProject).length
    },
    {
      id: 'completed',
      to: '/tarefas/completed',
      label: 'Concluídos',
      icon: CheckCircle2,
      iconColor: 'var(--success)',
      count: items.filter((i) => i.completed).length
    }
  ];

  return (
    <>
      <nav
        className={`left-rail ${leftSidebarOpen ? '' : 'collapsed'}`}
        aria-label={leftSidebarOpen ? 'Navegação principal' : 'Navegação principal recolhida'}
      >
        {!leftSidebarOpen ? (
          <div className="left-rail-collapsed-inner">
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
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
                    onClick={() => {
                      if (item.to === '/') setRightPanelOpen(true);
                    }}
                    title={item.shortcut ? `${item.label} (${item.shortcut})` : item.label}
                  >
                    <Icon size={16} strokeWidth={active ? 2 : 1.75} aria-hidden="true" />
                  </Link>
                );
              })}
            </div>
            <button
              type="button"
              className="nav-item nav-item-icon-only"
              style={{ border: 0, background: 'transparent', cursor: 'pointer' }}
              aria-label="Expandir barra lateral"
              title="Expandir barra lateral"
              onClick={() => setLeftSidebarOpen(true)}
            >
              <PanelLeftOpen size={16} aria-hidden="true" />
            </button>
          </div>
        ) : (
        <div className="left-rail-expanded-inner">
          {/* Principal */}
          <div className="sidebar-section">
            {MAIN_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = item.match(pathname);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`nav-item ${active ? 'active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    if (item.to === '/') setRightPanelOpen(true);
                  }}
                  title={item.shortcut ? `${item.label} (${item.shortcut})` : `${item.label} (Ctrl+Click abre em nova aba)`}
                >
                  <span className="nav-item-left">
                    <Icon size={16} strokeWidth={active ? 2 : 1.75} aria-hidden="true" />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
                  </span>
                </Link>
              );
            })}
          </div>

          {/* Tarefas (Categorias) */}
          <div className="sidebar-section" style={{ borderTop: '1px solid var(--border)', paddingTop: 4 }}>
            <div className="sidebar-label-row">
              <button
                type="button"
                className="sidebar-collapse-btn"
                aria-expanded={taskCategoriesOpen}
                onClick={toggleTaskCategories}
              >
                <ChevronDown size={13} aria-hidden="true" className={`tracking-chevron ${taskCategoriesOpen ? 'open' : ''}`} />
                <span className="sidebar-label">Categorias</span>
              </button>
            </div>
            <div className={`collapsible-grid ${taskCategoriesOpen ? 'open' : ''}`} inert={!taskCategoriesOpen}>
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
                      title={'shortcut' in filter && filter.shortcut ? `${filter.label} (${filter.shortcut})` : filter.label}
                    >
                      <span className="nav-item-left">
                        <Icon
                          size={14}
                          strokeWidth={active ? 2 : 1.75}
                          aria-hidden="true"
                          style={{ color: filter.iconColor, flexShrink: 0 }}
                        />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{filter.label}</span>
                      </span>
                      <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{filter.count}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Listas Personalizadas */}
          <div className="sidebar-section" style={{ borderTop: '1px solid var(--border)', paddingTop: 4 }}>
            <div className="sidebar-label-row">
              <button
                type="button"
                className="sidebar-collapse-btn"
                aria-expanded={customListsOpen}
                onClick={toggleCustomLists}
              >
                <ChevronDown size={13} aria-hidden="true" className={`tracking-chevron ${customListsOpen ? 'open' : ''}`} />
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
                            <span className="dot" aria-hidden="true" style={{ background: list.color }} />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{list.name}</span>
                          </span>
                          <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{cnt}</span>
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
                              onClick={async (e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                await deleteList(list.id);
                                if (active) navigate('/tarefas');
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

          {/* Calendário (Camadas exibidas) */}
          <div className="sidebar-section" style={{ borderTop: '1px solid var(--border)', paddingTop: 4 }}>
            <div className="sidebar-label-row">
              <button
                type="button"
                className="sidebar-collapse-btn"
                aria-expanded={calendarSectionOpen}
                onClick={toggleCalendarSection}
              >
                <ChevronDown size={13} aria-hidden="true" className={`tracking-chevron ${calendarSectionOpen ? 'open' : ''}`} />
                <span className="sidebar-label">Calendário</span>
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
                      title={checked ? `Ocultar ${layer.name} no calendário` : `Exibir ${layer.name} no calendário`}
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
        )}
      </nav>

      <SimpleListModal
        open={newListModalOpen}
        title="Nova Lista Personalizada"
        placeholder="Ex: Casa, Compras, Faculdade…"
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
    </>
  );
}

export function MobileBottomNav() {
  const { pathname } = useLocation();
  const { openNewItemModal, openNewEventModal } = useWorkspace();
  const [createSheetOpen, setCreateSheetOpen] = useState(false);

  return (
    <>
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
              >
                <Icon size={19} strokeWidth={active ? 2.1 : 1.75} aria-hidden="true" />
                <span>{item.mobileLabel}</span>
              </Link>
            );
          })}
        </nav>
        <button
          type="button"
          className="mobile-nav-fab"
          aria-label="Criar tarefa, evento ou projeto"
          aria-haspopup="dialog"
          aria-expanded={createSheetOpen}
          title="Criar novo"
          onClick={() => setCreateSheetOpen(true)}
        >
          <Plus size={22} strokeWidth={2.25} aria-hidden="true" />
        </button>
      </div>

      <ModalDialog
        open={createSheetOpen}
        onClose={() => setCreateSheetOpen(false)}
        ariaLabelledBy="mobile-create-sheet-title"
        boxClassName="modal-box"
      >
        <div className="mobile-sheet-handle" aria-hidden="true" />
        <div className="modal-header">
          <h2 id="mobile-create-sheet-title" className="modal-title">
            Criar novo
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            aria-label="Fechar"
            onClick={() => setCreateSheetOpen(false)}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button
            type="button"
            className="mobile-sheet-action"
            onClick={() => {
              setCreateSheetOpen(false);
              openNewItemModal({ isProject: false });
            }}
          >
            <span className="mobile-sheet-action-ico" style={{ color: 'var(--primary-text)' }}>
              <CheckCircle2 size={18} strokeWidth={1.9} aria-hidden="true" />
            </span>
            <span className="mobile-sheet-action-text">
              <strong>Nova tarefa</strong>
              <span>Simples, com lembrete ou checklist</span>
            </span>
          </button>

          <button
            type="button"
            className="mobile-sheet-action"
            onClick={() => {
              setCreateSheetOpen(false);
              openNewEventModal();
            }}
          >
            <span className="mobile-sheet-action-ico" style={{ color: 'var(--success)' }}>
              <CalendarPlus size={18} strokeWidth={1.9} aria-hidden="true" />
            </span>
            <span className="mobile-sheet-action-text">
              <strong>Novo evento</strong>
              <span>Compromisso na agenda com horário</span>
            </span>
          </button>

          <button
            type="button"
            className="mobile-sheet-action"
            onClick={() => {
              setCreateSheetOpen(false);
              openNewItemModal({ isProject: true });
            }}
          >
            <span className="mobile-sheet-action-ico" style={{ color: 'var(--warning)' }}>
              <FolderKanban size={18} strokeWidth={1.9} aria-hidden="true" />
            </span>
            <span className="mobile-sheet-action-text">
              <strong>Novo projeto</strong>
              <span>Notas em Markdown, checklist e comentários</span>
            </span>
          </button>
        </div>
      </ModalDialog>
    </>
  );
}
