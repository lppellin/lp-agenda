import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { TopSearchBar } from './components/layout/TopSearchBar';
import { LeftNavRail, MobileBottomNav } from './components/layout/LeftNavRail';
import { RightFocusPanel } from './components/layout/RightFocusPanel';
import { ItemModal } from './components/modals/ItemModal';
import { EventModal } from './components/modals/EventModal';
import { CommandSearch } from './components/modals/CommandSearch';
import { PwaInstallModal } from './components/modals/PwaInstallModal';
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
  const { toasts } = useWorkspace();
  if (toasts.length === 0) return null;
  return (
    <div className="toast-stack">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="toast"
          style={{
            borderColor:
              t.tone === 'error' ? 'var(--error)' : t.tone === 'success' ? 'var(--success)' : 'var(--border)'
          }}
        >
          <span
            className="dot"
            style={{
              marginTop: 5,
              background:
                t.tone === 'error' ? 'var(--error)' : t.tone === 'success' ? 'var(--success)' : 'var(--primary)'
            }}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600 }}>{t.title}</div>
            {t.subtitle && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{t.subtitle}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}

function AppShell() {
  return (
    <div className="app-shell">
      <DeepLinkSync />
      <TopSearchBar />

      <div className="workspace-body">
        <LeftNavRail />

        <main className="main-panel">
          <Routes>
            <Route path="/" element={<HomeView />} />
            <Route path="/calendario" element={<CalendarView />} />
            <Route path="/tarefas" element={<TasksView />} />
            <Route path="/tarefas/:listId" element={<TasksView />} />
            <Route path="/kanban" element={<KanbanView />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>

        <RightFocusPanel />
      </div>

      <MobileBottomNav />

      <ItemModal />
      <EventModal />
      <CommandSearch />
      <PwaInstallModal />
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
