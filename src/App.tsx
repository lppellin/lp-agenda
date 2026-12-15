import { useEffect, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { X } from 'lucide-react';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { shouldIgnoreSingleKeyShortcut } from './utils/shortcuts';
import { TopSearchBar } from './components/layout/TopSearchBar';
import { LeftNavRail, MobileBottomNav } from './components/layout/LeftNavRail';
import { RightFocusPanel } from './components/layout/RightFocusPanel';
import { PullToRefresh } from './components/layout/PullToRefresh';
import { MobileShell } from './components/mobile/MobileShell';
import { useIsMobile } from './utils/useIsMobile';
import { ItemModal } from './components/modals/ItemModal';
import { EventModal } from './components/modals/EventModal';
import { CommandSearch } from './components/modals/CommandSearch';
import { PwaInstallModal } from './components/modals/PwaInstallModal';
import { PushNotificationsModal } from './components/modals/PushNotificationsModal';
import { CalendarImportModal } from './components/modals/CalendarImportModal';
import { CalendarSyncModal } from './components/modals/CalendarSyncModal';
import { HomeView } from './features/home/HomeView';
import { CalendarView } from './features/calendar/CalendarView';
import { TasksView } from './features/tasks/TasksView';
import { KanbanView } from './features/kanban/KanbanView';

function DeepLinkSync() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { loading, items, events, openItemModal, openEventModal } = useWorkspace();

  useEffect(() => {
    if (loading) return;
    const itemId = searchParams.get('item');
    const eventId = searchParams.get('event');

    if (itemId && items.some((i) => i.id === itemId)) {
      openItemModal(itemId);
      const next = new URLSearchParams(searchParams);
      next.delete('item');
      setSearchParams(next, { replace: true });
    } else if (eventId && events.some((e) => e.id === eventId)) {
      openEventModal(eventId);
      const next = new URLSearchParams(searchParams);
      next.delete('event');
      setSearchParams(next, { replace: true });
    }
  }, [loading, searchParams, items, events, openItemModal, openEventModal, setSearchParams]);

  return null;
}

function ToastStack() {
  const { toasts, dismissToast } = useWorkspace();
  return (
    <div className="toast-stack" role="status" aria-live="polite" aria-atomic="false">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="toast"
          role={t.tone === 'error' ? 'alert' : undefined}
          style={{
            borderColor:
              t.tone === 'error' ? 'var(--error)' : t.tone === 'success' ? 'var(--success)' : 'var(--border-control)'
          }}
        >
          <span
            className="dot"
            aria-hidden="true"
            style={{
              marginTop: 5,
              background:
                t.tone === 'error' ? 'var(--error)' : t.tone === 'success' ? 'var(--success)' : 'var(--primary)'
            }}
          />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontWeight: 600 }}>{t.title}</div>
            {t.subtitle && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{t.subtitle}</div>}
          </div>
          {t.action && (
            <button
              type="button"
              className="btn btn-sm"
              style={{ minHeight: 26, padding: '2px 8px', flexShrink: 0 }}
              onClick={() => {
                t.action?.onClick();
                dismissToast(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
          <button
            type="button"
            className="btn btn-icon btn-sm"
            style={{ border: 0, width: 26, minHeight: 26, flexShrink: 0, color: 'var(--muted)' }}
            aria-label="Fechar notificação"
            onClick={() => dismissToast(t.id)}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

function GlobalShortcuts() {
  const navigate = useNavigate();
  const {
    leftSidebarOpen,
    setLeftSidebarOpen,
    rightPanelOpen,
    setRightPanelOpen,
    mobileDrawerOpen,
    setMobileDrawerOpen,
    openNewItemModal,
    setSearchOpen
  } = useWorkspace();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return;

      const key = e.key.toLowerCase();
      const target = e.target as HTMLElement | null;
      const isEditable =
        target !== null &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          target.closest('[contenteditable="true"]') !== null);

      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.code === 'KeyB' || key === 'b')) {
        if (isEditable) return;
        e.preventDefault();
        setLeftSidebarOpen(!leftSidebarOpen);
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.code === 'KeyB' || key === 'b')) {
        if (isEditable) return;
        e.preventDefault();
        if (window.innerWidth >= 960) {
          setRightPanelOpen(!rightPanelOpen);
        } else {
          setMobileDrawerOpen(!mobileDrawerOpen);
        }
        return;
      }

      if (shouldIgnoreSingleKeyShortcut(e)) return;

      if (key === 'n') {
        e.preventDefault();
        setSearchOpen(false);
        openNewItemModal({ isProject: false });
      } else if (key === 'h') {
        e.preventDefault();
        setSearchOpen(false);
        setRightPanelOpen(true);
        navigate('/');
      } else if (key === 'c') {
        e.preventDefault();
        setSearchOpen(false);
        navigate('/calendario');
      } else if (key === 'a') {
        e.preventDefault();
        setSearchOpen(false);
        navigate('/tarefas');
      } else if (key === 'q') {
        e.preventDefault();
        setSearchOpen(false);
        navigate('/kanban');
      } else if (key === 'j') {
        e.preventDefault();
        setSearchOpen(false);
        navigate('/tarefas/favorites');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    navigate,
    leftSidebarOpen,
    setLeftSidebarOpen,
    rightPanelOpen,
    setRightPanelOpen,
    mobileDrawerOpen,
    setMobileDrawerOpen,
    openNewItemModal,
    setSearchOpen
  ]);

  return null;
}

function RouteTitleSync() {
  const { pathname } = useLocation();
  const { lists } = useWorkspace();

  useEffect(() => {
    let title = 'Home — LP Agenda';
    if (pathname.startsWith('/calendario')) {
      title = 'Calendário — LP Agenda';
    } else if (pathname.startsWith('/kanban')) {
      title = 'Quadro — LP Agenda';
    } else if (pathname.startsWith('/tarefas')) {
      const segment = pathname.split('/')[2];
      const smartLabels: Record<string, string> = {
        today: 'Hoje',
        scheduled: 'Agendados',
        favorites: 'Favoritos',
        projects: 'Projetos',
        completed: 'Concluídos'
      };
      const customName = segment ? lists.find((l) => l.id === decodeURIComponent(segment))?.name : undefined;
      const label = customName || (segment ? smartLabels[segment] : undefined) || 'Tarefas';
      title = `${label} — LP Agenda`;
    }
    document.title = title;
  }, [pathname, lists]);

  return null;
}

function AnimatedRoutes() {
  const { pathname } = useLocation();
  const prevPathRef = useRef(pathname);
  const [animate, setAnimate] = useState(false);

  useEffect(() => {
    if (prevPathRef.current !== pathname) {
      prevPathRef.current = pathname;
      setAnimate(true);
    }
  }, [pathname]);

  return (
    <div key={pathname} className={`page-transition ${animate ? 'animate' : ''}`}>
      <Routes>
        <Route path="/" element={<HomeView />} />
        <Route path="/calendario" element={<CalendarView />} />
        <Route path="/tarefas" element={<TasksView />} />
        <Route path="/tarefas/:listId" element={<TasksView />} />
        <Route path="/kanban" element={<KanbanView />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}

function AppShell() {
  const isMobile = useIsMobile();

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Ir para o conteúdo principal
      </a>
      <RouteTitleSync />
      <DeepLinkSync />
      <GlobalShortcuts />

      {isMobile ? (
        <MobileShell />
      ) : (
        <>
          <TopSearchBar />

          <div className="workspace-body">
            <LeftNavRail />

            <main id="main-content" tabIndex={-1} className="main-panel">
              <PullToRefresh>
                <AnimatedRoutes />
              </PullToRefresh>
            </main>

            <RightFocusPanel />
          </div>

          <MobileBottomNav />
        </>
      )}

      <ItemModal />
      <EventModal />
      <CommandSearch />
      <PwaInstallModal />
      <PushNotificationsModal />
      <CalendarImportModal />
      <CalendarSyncModal />
      <ToastStack />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <WorkspaceProvider>
        <AppShell />
      </WorkspaceProvider>
    </BrowserRouter>
  );
}
