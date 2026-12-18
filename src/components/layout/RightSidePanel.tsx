import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowUpDown,
  Check,
  Inbox,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  X
} from 'lucide-react';
import type { TaskItem } from '../../../shared/types';
import { sortTaskItems, TASK_SORT_OPTIONS, useWorkspace, type TaskSortMode } from '../../context/WorkspaceContext';
import { ModalDialog } from '../modals/ModalDialog';
import { AgendaItemCard } from '../ui/AgendaItemCard';
import {
  formatReminderShort,
  getReminderStatus
} from '../../utils/dates';
import { usePresence } from '../../utils/usePresence';

const EDGE_SWIPE_ZONE_PX = 32;
const SWIPE_OPEN_THRESHOLD_PX = 42;
const SWIPE_CLOSE_THRESHOLD_PX = 48;

interface PanelSection {
  id: string;
  title: string;
  dotColor?: string;
  route: string;
  items: TaskItem[];
}

function sortKanbanItemsForPanel(items: TaskItem[]): TaskItem[] {
  return [...items].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (a.kanbanPosition !== b.kanbanPosition) return a.kanbanPosition - b.kanbanPosition;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

function buildPanelSections(
  items: TaskItem[],
  lists: ReturnType<typeof useWorkspace>['lists'],
  kanbanColumns: ReturnType<typeof useWorkspace>['kanbanColumns'],
  config: ReturnType<typeof useWorkspace>['rightPanelConfig'],
  taskSortBy: TaskSortMode
): PanelSection[] {
  const sections: PanelSection[] = [];

  if (config.allTasks) {
    sections.push({
      id: 'tasks:all',
      title: 'Tarefas',
      route: '/tarefas',
      items: sortTaskItems(items.filter((i) => !i.completed), taskSortBy)
    });
  } else if (config.listIds.length > 0) {
    const selected = new Set(config.listIds);
    for (const list of lists) {
      if (!selected.has(list.id)) continue;
      sections.push({
        id: `list:${list.id}`,
        title: list.name,
        route: `/tarefas/${encodeURIComponent(list.id)}`,
        items: sortTaskItems(items.filter((i) => !i.completed && i.listId === list.id), taskSortBy)
      });
    }
  }

  if (config.columnIds.length > 0) {
    const selected = new Set(config.columnIds);
    for (const col of kanbanColumns) {
      if (!selected.has(col.id)) continue;
      sections.push({
        id: `kanban:${col.id}`,
        title: col.name,
        dotColor: col.color,
        route: '/kanban',
        items: sortKanbanItemsForPanel(items.filter((i) => i.kanbanColumnId === col.id))
      });
    }
  }

  return sections;
}

function PanelSortButton({
  sortBy,
  onSelect
}: {
  sortBy: TaskSortMode;
  onSelect: (mode: TaskSortMode) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const { mounted, state } = usePresence(open, 150);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const currentLabel = TASK_SORT_OPTIONS.find((o) => o.value === sortBy)?.label ?? 'Padrão';

  return (
    <div ref={wrapRef} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
      <button
        type="button"
        className={`clean-icon-btn ${open ? 'active' : ''}`}
        aria-label={`Ordenar tarefas do painel (${currentLabel})`}
        aria-expanded={open}
        aria-haspopup="menu"
        title={`Ordenar: ${currentLabel}`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        <ArrowUpDown size={14} aria-hidden="true" />
      </button>

      {mounted && (
        <div
          className="ui-popover kanban-sort-menu"
          data-state={state}
          role="menu"
          aria-label="Ordenação das tarefas do painel"
          style={{ right: 0, left: 'auto', top: 'calc(100% + 4px)', minWidth: 180 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="tracking-config-title">Ordenar tarefas</div>
          {TASK_SORT_OPTIONS.map((opt) => {
            const selected = sortBy === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                className={`ui-select-option ${selected ? 'selected' : ''}`}
                onClick={() => {
                  onSelect(opt.value);
                  setOpen(false);
                }}
              >
                <span>{opt.label}</span>
                {selected && (
                  <Check size={14} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" className="ui-select-check" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function RightSidePanelContent({
  sections,
  onClose,
  isMobile = false
}: {
  sections: PanelSection[];
  onClose: () => void;
  isMobile?: boolean;
}) {
  const {
    lists,
    rightPanelConfig,
    rightPanelSortBy,
    setRightPanelSortBy,
    openItemModal,
    openNewItemModal,
    toggleItemCompleted,
    toggleItemStarred
  } = useWorkspace();

  const listNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of lists) map.set(l.id, l.name);
    return map;
  }, [lists]);

  const handleNewItem = () => {
    if (isMobile) onClose();
    if (!rightPanelConfig.allTasks && rightPanelConfig.listIds.length === 0 && rightPanelConfig.columnIds.length === 1) {
      openNewItemModal({ kanbanColumnId: rightPanelConfig.columnIds[0] });
    } else if (!rightPanelConfig.allTasks && rightPanelConfig.listIds.length === 1 && rightPanelConfig.columnIds.length === 0) {
      openNewItemModal({ listId: rightPanelConfig.listIds[0] });
    } else {
      openNewItemModal();
    }
  };

  const singleSection = sections.length === 1 ? sections[0] : null;
  const headerTitle = singleSection ? singleSection.title : 'Painel';

  return (
    <>
      <div className="right-today-head">
        <div className="right-today-title-link">
          {singleSection?.dotColor ? (
            <span
              aria-hidden="true"
              style={{
                width: 9,
                height: 9,
                borderRadius: '50%',
                background: singleSection.dotColor,
                flexShrink: 0
              }}
            />
          ) : (
            <Inbox size={16} strokeWidth={1.9} aria-hidden="true" />
          )}
          <div className="right-today-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {headerTitle}
          </div>
        </div>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
          <PanelSortButton sortBy={rightPanelSortBy} onSelect={setRightPanelSortBy} />
          <button
            type="button"
            className="clean-icon-btn"
            aria-label={isMobile ? 'Fechar painel direito' : 'Recolher painel direito (Ctrl+K)'}
            title={isMobile ? 'Fechar painel' : 'Recolher painel (Ctrl+K)'}
            onClick={onClose}
          >
            {isMobile ? <X size={16} aria-hidden="true" /> : <PanelRightClose size={15} aria-hidden="true" />}
          </button>
        </div>
      </div>

      <div className="right-today-scroll">
        {sections.length === 0 ? (
          <div className="right-panel-empty">
            <Inbox size={20} strokeWidth={1.6} aria-hidden="true" style={{ opacity: 0.45 }} />
            <span>Selecione tarefas, listas ou colunas do Quadro em Configurações.</span>
          </div>
        ) : (
          <div className="right-panel-sections">
            {sections.map((section) => (
              <section key={section.id} className="right-panel-section" aria-label={section.title}>
                <Link
                  to={section.route}
                  className="right-panel-section-title"
                  onClick={isMobile ? onClose : undefined}
                >
                  {section.dotColor && (
                    <span
                      aria-hidden="true"
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        background: section.dotColor,
                        flexShrink: 0
                      }}
                    />
                  )}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {section.title}
                  </span>
                </Link>

                {section.items.length === 0 ? (
                  <div className="right-panel-section-empty">Nenhum item</div>
                ) : (
                  <div className="right-panel-items">
                    {section.items.map((task) => {
                      const status = getReminderStatus(task);
                      const timeLabel =
                        task.reminderEnabled && task.reminderAt
                          ? formatReminderShort(task.reminderAt, task.reminderAllDay)
                          : null;
                      const timeTone =
                        status === 'overdue' ? 'danger' : status === 'past-time' ? 'warn' : 'default';
                      const showListSub =
                        section.id === 'tasks:all' && task.listId ? listNameById.get(task.listId) : undefined;
                      return (
                        <AgendaItemCard
                          key={task.id}
                          variant="task"
                          task={task}
                          subtitle={showListSub}
                          timeLabel={timeLabel}
                          timeTone={timeTone}
                          isOverdueTone={status === 'overdue'}
                          showChecklist
                          showStar
                          onOpen={() => {
                            if (isMobile) onClose();
                            openItemModal(task.id);
                          }}
                          onToggleComplete={() => void toggleItemCompleted(task.id)}
                          onToggleStar={() => void toggleItemStarred(task.id)}
                        />
                      );
                    })}
                  </div>
                )}
              </section>
            ))}
          </div>
        )}
      </div>

      <div className="right-today-foot">
        <button
          type="button"
          className="clean-btn outline"
          style={{ width: '100%', justifyContent: 'center' }}
          onClick={handleNewItem}
        >
          <Plus size={14} aria-hidden="true" />
          <span>Nova tarefa</span>
        </button>
      </div>
    </>
  );
}

export function RightSidePanel() {
  const { pathname } = useLocation();
  const {
    items,
    lists,
    kanbanColumns,
    rightPanelOpen,
    setRightPanelOpen,
    rightPanelConfig,
    rightPanelSortBy,
    mobileRightDrawerOpen,
    setMobileRightDrawerOpen
  } = useWorkspace();

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileRightDrawerOpen(false);
  }, [pathname, setMobileRightDrawerOpen]);

  const sections = useMemo(
    () => buildPanelSections(items, lists, kanbanColumns, rightPanelConfig, rightPanelSortBy),
    [items, lists, kanbanColumns, rightPanelConfig, rightPanelSortBy]
  );

  // Mobile right-edge swipe to open drawer
  const edgeSwipeRef = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (mobileRightDrawerOpen) return;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || window.innerWidth >= 960) return;
      const touch = e.touches[0];
      if (touch.clientX >= window.innerWidth - EDGE_SWIPE_ZONE_PX) {
        edgeSwipeRef.current = { x: touch.clientX, y: touch.clientY };
      } else {
        edgeSwipeRef.current = null;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      const start = edgeSwipeRef.current;
      if (!start || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (dx <= -SWIPE_OPEN_THRESHOLD_PX && Math.abs(dx) > Math.abs(dy) * 1.2) {
        edgeSwipeRef.current = null;
        setMobileRightDrawerOpen(true);
      } else if (Math.abs(dy) > 36 && Math.abs(dy) > Math.abs(dx)) {
        edgeSwipeRef.current = null;
      }
    };

    const onTouchEnd = () => {
      edgeSwipeRef.current = null;
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [mobileRightDrawerOpen, setMobileRightDrawerOpen]);

  // Swipe right inside drawer to close
  const drawerSwipeRef = useRef<{ x: number; y: number } | null>(null);
  const handleDrawerTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    drawerSwipeRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const handleDrawerTouchMove = (e: React.TouchEvent) => {
    const start = drawerSwipeRef.current;
    if (!start || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;
    if (dx >= SWIPE_CLOSE_THRESHOLD_PX && Math.abs(dx) > Math.abs(dy) * 1.2) {
      drawerSwipeRef.current = null;
      setMobileRightDrawerOpen(false);
    }
  };
  const handleDrawerTouchEnd = () => {
    drawerSwipeRef.current = null;
  };

  return (
    <>
      {/* Desktop animated collapsible right rail */}
      <button
        type="button"
        className={`right-today-float-btn desktop-only ${rightPanelOpen ? 'is-hidden' : ''}`}
        aria-label="Expandir painel direito (Ctrl+K)"
        aria-hidden={rightPanelOpen}
        tabIndex={rightPanelOpen ? -1 : 0}
        title="Expandir painel direito (Ctrl+K)"
        onClick={() => setRightPanelOpen(true)}
      >
        <PanelRightOpen size={16} aria-hidden="true" />
      </button>

      <aside
        className={`right-today-rail desktop-only ${rightPanelOpen ? 'open' : 'collapsed'}`}
        aria-label="Painel lateral direito"
        aria-hidden={!rightPanelOpen}
        inert={!rightPanelOpen}
      >
        <div className="right-today-rail-inner">
          <RightSidePanelContent sections={sections} onClose={() => setRightPanelOpen(false)} />
        </div>
      </aside>

      {/* Mobile slide-over drawer from right (opened via header icon or right-edge swipe) */}
      <ModalDialog
        open={mobileRightDrawerOpen}
        onClose={() => setMobileRightDrawerOpen(false)}
        ariaLabel="Painel lateral direito"
        dialogClassName="modal-dialog drawer-right"
        boxClassName="mobile-drawer"
      >
        <div
          id="mobile-right-side-drawer"
          className="right-today-drawer-inner"
          onTouchStart={handleDrawerTouchStart}
          onTouchMove={handleDrawerTouchMove}
          onTouchEnd={handleDrawerTouchEnd}
          onTouchCancel={handleDrawerTouchEnd}
        >
          <RightSidePanelContent sections={sections} onClose={() => setMobileRightDrawerOpen(false)} isMobile />
        </div>
      </ModalDialog>
    </>
  );
}
