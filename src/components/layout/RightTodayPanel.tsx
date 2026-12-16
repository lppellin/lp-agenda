import { useEffect, useMemo, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronLeft, PanelRightClose, PanelRightOpen, Plus, Sun, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from '../modals/ModalDialog';
import { TodayAgendaSections } from '../../features/home/TodayAgendaSections';
import { isOverdue, MONTHS_PT, toDateStr, WEEKDAYS_SHORT } from '../../utils/dates';
import {
  expandAgendaColumnProjectsForDate,
  expandChecklistRemindersForDate,
  expandEventsForDate,
  expandTasksForDate,
  getOverdueChecklistReminders
} from '../../utils/recurrence';

const EDGE_SWIPE_ZONE_PX = 32;
const SWIPE_OPEN_THRESHOLD_PX = 42;
const SWIPE_CLOSE_THRESHOLD_PX = 48;

export function RightTodayPanel() {
  const { pathname } = useLocation();
  const {
    events,
    items,
    kanbanColumns,
    rightPanelOpen,
    setRightPanelOpen,
    mobileDrawerOpen,
    setMobileDrawerOpen,
    openNewItemModal
  } = useWorkspace();

  const isHomeRoute = pathname === '/';

  // Close mobile drawer automatically if user navigates to Hoje
  useEffect(() => {
    if (isHomeRoute && mobileDrawerOpen) {
      setMobileDrawerOpen(false);
    }
  }, [isHomeRoute, mobileDrawerOpen, setMobileDrawerOpen]);

  // Mobile right-edge swipe to open Hoje drawer on all routes except Hoje
  const edgeSwipeRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (isHomeRoute || mobileDrawerOpen) return;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      if (window.innerWidth >= 960) return;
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
        setMobileDrawerOpen(true);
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
  }, [isHomeRoute, mobileDrawerOpen, setMobileDrawerOpen]);

  // Swipe right inside mobile drawer to close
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
      setMobileDrawerOpen(false);
    }
  };
  const handleDrawerTouchEnd = () => {
    drawerSwipeRef.current = null;
  };

  const today = new Date();
  const todayStr = toDateStr(today);
  const todayLabel = `${WEEKDAYS_SHORT[today.getDay()]}, ${today.getDate()} de ${MONTHS_PT[today.getMonth()].toLowerCase()}`;

  const todayBadgeCount = useMemo(() => {
    const todayEvents = expandEventsForDate(events, todayStr).length;
    const todayTaskOccurrences = expandTasksForDate(items, todayStr).filter((t) => !t.item.completed);
    const todayTasks = todayTaskOccurrences.length;
    const includedTaskIds = new Set(todayTaskOccurrences.map((t) => t.item.id));
    const todayAgendaProjects = expandAgendaColumnProjectsForDate(
      items,
      kanbanColumns,
      todayStr,
      todayStr,
      includedTaskIds
    ).length;
    const todayChecklistItems = expandChecklistRemindersForDate(items, todayStr).filter(
      (c) => !c.checklistItem.done
    ).length;
    const overdueCount = items.filter((i) => isOverdue(i)).length;
    const overdueChecklistCount = getOverdueChecklistReminders(items, today).length;
    return todayEvents + todayTasks + todayAgendaProjects + todayChecklistItems + overdueCount + overdueChecklistCount;
  }, [events, items, kanbanColumns, todayStr]);

  if (isHomeRoute) return null;

  return (
    <>
      {/* Desktop Collapsible Right Panel */}
      {!rightPanelOpen ? (
        <button
          type="button"
          className="right-today-float-btn desktop-only"
          aria-label="Expandir painel Hoje"
          title="Expandir painel Hoje (Alt+B)"
          onClick={() => setRightPanelOpen(true)}
        >
          <PanelRightOpen size={16} aria-hidden="true" />
        </button>
      ) : (
        <aside className="right-today-rail desktop-only" aria-label="Painel Hoje">
          <div className="right-today-head">
            <Link to="/" className="right-today-title-link" title="Ir para a aba Hoje (H)">
              <Sun size={16} strokeWidth={1.9} aria-hidden="true" />
              <div style={{ minWidth: 0 }}>
                <div className="right-today-title">Hoje</div>
                <div className="right-today-sub">{todayLabel}</div>
              </div>
            </Link>
            <button
              type="button"
              className="clean-icon-btn"
              aria-label="Recolher painel Hoje"
              title="Recolher painel Hoje (Alt+B)"
              onClick={() => setRightPanelOpen(false)}
            >
              <PanelRightClose size={15} aria-hidden="true" />
            </button>
          </div>

          <div className="right-today-scroll">
            <TodayAgendaSections compact />
          </div>

          <div className="right-today-foot">
            <button
              type="button"
              className="clean-btn outline"
              style={{ width: '100%', justifyContent: 'center' }}
              onClick={() => openNewItemModal()}
            >
              <Plus size={14} aria-hidden="true" />
              <span>Nova tarefa / projeto</span>
            </button>
          </div>
        </aside>
      )}

      {/* Mobile Edge Indicator Button */}
      {!mobileDrawerOpen && (
        <button
          type="button"
          className="mobile-today-edge-btn mobile-only"
          aria-label="Abrir painel Hoje"
          title="Abrir Hoje"
          onClick={() => setMobileDrawerOpen(true)}
        >
          <ChevronLeft size={13} strokeWidth={2.2} aria-hidden="true" />
          <Sun size={15} strokeWidth={1.9} aria-hidden="true" />
          {todayBadgeCount > 0 && <span className="mobile-today-edge-dot" aria-hidden="true" />}
        </button>
      )}

      {/* Mobile Slide-Over Drawer from Right */}
      <ModalDialog
        open={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        ariaLabel="Hoje"
        dialogClassName="modal-dialog drawer-right"
        boxClassName="mobile-drawer"
      >
        <div
          className="right-today-drawer-inner"
          onTouchStart={handleDrawerTouchStart}
          onTouchMove={handleDrawerTouchMove}
          onTouchEnd={handleDrawerTouchEnd}
          onTouchCancel={handleDrawerTouchEnd}
        >
          <div className="right-today-head">
            <Link
              to="/"
              className="right-today-title-link"
              onClick={() => setMobileDrawerOpen(false)}
            >
              <Sun size={16} strokeWidth={1.9} aria-hidden="true" />
              <div style={{ minWidth: 0 }}>
                <div className="right-today-title">Hoje</div>
                <div className="right-today-sub">{todayLabel}</div>
              </div>
            </Link>
            <button
              type="button"
              className="clean-icon-btn"
              aria-label="Fechar painel Hoje"
              onClick={() => setMobileDrawerOpen(false)}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="right-today-scroll">
            <TodayAgendaSections compact onItemNavigate={() => setMobileDrawerOpen(false)} />
          </div>

          <div className="right-today-foot">
            <button
              type="button"
              className="clean-btn outline"
              style={{ width: '100%', justifyContent: 'center' }}
              onClick={() => {
                setMobileDrawerOpen(false);
                openNewItemModal();
              }}
            >
              <Plus size={14} aria-hidden="true" />
              <span>Nova tarefa / projeto</span>
            </button>
          </div>
        </div>
      </ModalDialog>
    </>
  );
}
