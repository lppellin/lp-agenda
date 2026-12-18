import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Check, Info, X } from 'lucide-react';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { shouldIgnoreSingleKeyShortcut } from './utils/shortcuts';
import { LeftNavRail, MobileBottomNav } from './components/layout/LeftNavRail';
import { RightSidePanel } from './components/layout/RightSidePanel';
import { AccountMenuControls } from './components/layout/AccountMenuControls';
import { PullToRefresh } from './components/layout/PullToRefresh';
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

  if (toasts.length === 0) return null;

  return (
    <div className="toast-stack" role="status" aria-live="polite" aria-atomic="false">
      {toasts.map((t) => {
        const tone = t.tone || 'info';
        const ToneIcon = tone === 'error' ? AlertCircle : tone === 'success' ? Check : Info;
        return (
          <div
            key={t.id}
            className="toast"
            data-leaving={t.leaving ? '' : undefined}
            role={tone === 'error' ? 'alert' : undefined}
          >
            <span className={`toast-icon-badge is-${tone}`} aria-hidden="true">
              <ToneIcon size={14} strokeWidth={2.25} />
            </span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontWeight: 600, lineHeight: 1.3 }}>{t.title}</div>
              {t.subtitle && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{t.subtitle}</div>}
            </div>
            {t.action && (
              <button
                type="button"
                className="btn btn-sm"
                style={{ minHeight: 28, padding: '2px 10px', flexShrink: 0 }}
                onClick={() => {
                  console.log('[Toast] Botão Desfazer clicado', t.title, t.action?.label);
                  try {
                    t.action?.onClick();
                    console.log('[Toast] Ação Desfazer executada com sucesso');
                  } catch (e) {
                    console.error('[Toast] Erro ao executar ação do toast:', e);
                  }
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
              onClick={() => {
                console.log('[Toast] Botão fechar clicado', t.id);
                dismissToast(t.id);
              }}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

function GlobalShortcuts() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const {
    leftSidebarOpen,
    setLeftSidebarOpen,
    rightPanelOpen,
    setRightPanelOpen,
    openNewItemModal,
    setSearchOpen
  } = useWorkspace();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return;

      // Ctrl/Cmd+Enter: salva na tela atual (modal aberto, editor inline ou formulário focado)
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key === 'Enter') {
        if (e.isComposing) return;
        const dialogs = document.querySelectorAll<HTMLDialogElement>('dialog[open]');
        const dialog = dialogs.length > 0 ? dialogs[dialogs.length - 1] : null;
        const scope: ParentNode = dialog ?? document;
        const primaryBtn = scope.querySelector<HTMLElement>('[data-save-shortcut="primary"]:not(:disabled)');
        if (primaryBtn) {
          e.preventDefault();
          primaryBtn.click();
          return;
        }
        const active = document.activeElement as HTMLElement | null;
        const form = active?.closest('form') ?? null;
        if (form && (!dialog || dialog.contains(form))) {
          e.preventDefault();
          form.requestSubmit();
          return;
        }
        if (!dialog) {
          const inlineBtn = document.querySelector<HTMLElement>('[data-save-shortcut="inline"]:not(:disabled)');
          if (inlineBtn && inlineBtn.getClientRects().length > 0) {
            e.preventDefault();
            inlineBtn.click();
          }
        }
        return;
      }

      // Ctrl/Cmd+Delete: exclui o evento/tarefa/projeto aberto no modal
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key === 'Delete') {
        const dialogs = document.querySelectorAll<HTMLDialogElement>('dialog[open]');
        const dialog = dialogs.length > 0 ? dialogs[dialogs.length - 1] : null;
        const scope: ParentNode = dialog ?? document;
        const deleteBtn = scope.querySelector<HTMLElement>('[data-delete-shortcut]:not(:disabled)');
        if (deleteBtn) {
          e.preventDefault();
          deleteBtn.click();
          return;
        }
      }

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

      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.code === 'KeyK' || key === 'k')) {
        if (isEditable) return;
        e.preventDefault();
        setRightPanelOpen(!rightPanelOpen);
        return;
      }

      if (shouldIgnoreSingleKeyShortcut(e)) return;

      if (key === 'n') {
        e.preventDefault();
        setSearchOpen(false);
        openNewItemModal({ isProject: false });
      } else if (key === 'x') {
        e.preventDefault();
        setSearchOpen(false);
        navigate('/');
      } else if (key === 't') {
        e.preventDefault();
        setSearchOpen(false);
        navigate('/tarefas');
      } else if (key === 'p') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (key === 'h') {
        e.preventDefault();
        setSearchOpen(false);
        if (pathname.startsWith('/calendario')) {
          window.dispatchEvent(new CustomEvent('lp-calendar-go-today'));
        } else if (pathname === '/') {
          window.dispatchEvent(new CustomEvent('lp-home-go-today'));
        } else {
          navigate('/');
        }
      } else if (key === 'c') {
        e.preventDefault();
        setSearchOpen(false);
        navigate('/calendario');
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
    pathname,
    leftSidebarOpen,
    setLeftSidebarOpen,
    rightPanelOpen,
    setRightPanelOpen,
    openNewItemModal,
    setSearchOpen
  ]);

  return null;
}

function RouteTitleSync() {
  const { pathname } = useLocation();
  const { lists } = useWorkspace();

  useEffect(() => {
    let title = 'Home - LP Agenda';
    if (pathname.startsWith('/calendario')) {
      title = 'Calendário - LP Agenda';
    } else if (pathname.startsWith('/kanban')) {
      title = 'Quadro - LP Agenda';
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
      title = `${label} - LP Agenda`;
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
  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Ir para o conteúdo principal
      </a>
      <RouteTitleSync />
      <DeepLinkSync />
      <GlobalShortcuts />

      <div className="mobile-top-bar mobile-only">
        <AccountMenuControls placement="mobile-header" />
      </div>

      <div className="workspace-body">
        <LeftNavRail />

        <main id="main-content" tabIndex={-1} className="main-panel">
          <PullToRefresh>
            <AnimatedRoutes />
          </PullToRefresh>
        </main>

        <RightSidePanel />
      </div>

      <MobileBottomNav />

      <ItemModal />
      <EventModal />
      <CommandSearch />
      <PwaInstallModal />
      <PushNotificationsModal />
      <CalendarImportModal />
      <CalendarSyncModal />
      {createPortal(<ToastStack />, document.body)}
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
