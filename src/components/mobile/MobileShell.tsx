import { useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import {
  Bell,
  BellRing,
  Calendar,
  CheckCheck,
  CheckSquare,
  Home,
  Kanban,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Upload,
  X
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { PullToRefresh } from '../layout/PullToRefresh';
import { ModalDialog } from '../modals/ModalDialog';
import { MobileHomeView } from './MobileHomeView';
import { MobileCalendarView } from './MobileCalendarView';
import { MobileTasksView } from './MobileTasksView';
import { MobileKanbanView } from './MobileKanbanView';
import { MobileQuickComposer } from './MobileQuickComposer';

const MOBILE_TABS = [
  { to: '/', label: 'Hoje', icon: Home, match: (p: string) => p === '/' },
  { to: '/calendario', label: 'Calendário', icon: Calendar, match: (p: string) => p.startsWith('/calendario') },
  { to: '/tarefas', label: 'Tarefas', icon: CheckSquare, match: (p: string) => p.startsWith('/tarefas') },
  { to: '/kanban', label: 'Quadro', icon: Kanban, match: (p: string) => p.startsWith('/kanban') }
];

function getMobileHeaderTitle(pathname: string): string {
  if (pathname.startsWith('/calendario')) return 'Calendário';
  if (pathname.startsWith('/tarefas')) return 'Tarefas';
  if (pathname.startsWith('/kanban')) return 'Quadro';
  return 'Hoje';
}

export function MobileShell() {
  const { pathname } = useLocation();
  const {
    theme,
    toggleTheme,
    isDemoMode,
    resetDemoData,
    setSearchOpen,
    setPwaModalOpen,
    setPushModalOpen,
    setImportModalOpen,
    setSyncModalOpen,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    openItemModal
  } = useWorkspace();

  const [composerOpen, setComposerOpen] = useState(false);
  const [composerDate, setComposerDate] = useState<string | undefined>(undefined);
  const [composerTime, setComposerTime] = useState<string | undefined>(undefined);
  const [notifOpen, setNotifOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const openQuickCreate = (date?: string, time?: string) => {
    setComposerDate(date);
    setComposerTime(time);
    setComposerOpen(true);
  };

  return (
    <div className="m2-shell">
      {/* Minimal Native Top Bar */}
      <header className="m2-topbar">
        <h1 className="m2-topbar-title">{getMobileHeaderTitle(pathname)}</h1>
        <div className="m2-topbar-actions">
          <button
            type="button"
            className="btn btn-icon"
            aria-label="Buscar"
            onClick={() => setSearchOpen(true)}
          >
            <Search size={19} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn btn-icon"
            style={{ position: 'relative' }}
            aria-label={
              unreadNotificationCount > 0
                ? `Notificações (${unreadNotificationCount} não lidas)`
                : 'Notificações'
            }
            onClick={() => setNotifOpen(true)}
          >
            <Bell size={19} aria-hidden="true" />
            {unreadNotificationCount > 0 && (
              <span className="m2-badge">
                {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
              </span>
            )}
          </button>
          <button
            type="button"
            className="btn btn-icon"
            aria-label="Mais opções e ajustes"
            onClick={() => setMoreOpen(true)}
          >
            <SlidersHorizontal size={19} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Scrollable Mobile Content */}
      <main id="main-content" tabIndex={-1} className="m2-main">
        <PullToRefresh>
          <div className="m2-scroll">
            <Routes>
              <Route path="/" element={<MobileHomeView />} />
              <Route
                path="/calendario"
                element={<MobileCalendarView onQuickCreateAt={(date, time) => openQuickCreate(date, time)} />}
              />
              <Route path="/tarefas" element={<MobileTasksView />} />
              <Route path="/tarefas/:listId" element={<MobileTasksView />} />
              <Route path="/kanban" element={<MobileKanbanView />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        </PullToRefresh>
      </main>

      {/* Bottom Floating Tab Bar + Thumb FAB */}
      <div className="mobile-nav-dock">
        <nav className="mobile-nav" aria-label="Navegação mobile">
          {MOBILE_TABS.map((item) => {
            const Icon = item.icon;
            const active = item.match(pathname);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`mobile-nav-item ${active ? 'active' : ''}`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          className="mobile-nav-fab"
          aria-label="Captura rápida"
          onClick={() => openQuickCreate(undefined, undefined)}
        >
          <Plus size={24} aria-hidden="true" />
        </button>
      </div>

      {/* 1-Tap Quick Composer Sheet */}
      <MobileQuickComposer
        open={composerOpen}
        initialDate={composerDate}
        initialTime={composerTime}
        onClose={() => setComposerOpen(false)}
      />

      {/* Notifications Bottom Sheet */}
      <ModalDialog
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        ariaLabel="Notificações"
        boxClassName="modal-box m2-action-sheet"
      >
        <div className="m2-sheet-handle" aria-hidden="true" />
        <div className="modal-header">
          <h2 className="modal-title">Notificações</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {unreadNotificationCount > 0 && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => void markAllNotificationsRead()}
              >
                <CheckCheck size={14} aria-hidden="true" />
                Ler todas
              </button>
            )}
            <button
              type="button"
              className="btn btn-icon btn-ghost"
              aria-label="Fechar"
              onClick={() => setNotifOpen(false)}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="modal-body m2-action-list">
          {notifications.length > 0 ? (
            notifications.slice(0, 15).map((n) => (
              <button
                key={n.id}
                type="button"
                className="m2-notif-row"
                style={{ opacity: n.read ? 0.65 : 1 }}
                onClick={() => {
                  void markNotificationRead(n.id);
                  if (n.itemId) {
                    setNotifOpen(false);
                    openItemModal(n.itemId);
                  }
                }}
              >
                <strong>{n.title}</strong>
                {n.body && <span>{n.body}</span>}
              </button>
            ))
          ) : (
            <p className="m2-empty-hint">Nenhuma notificação por enquanto.</p>
          )}
        </div>
      </ModalDialog>

      {/* More / Settings Bottom Sheet */}
      <ModalDialog
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        ariaLabel="Ajustes e ferramentas"
        boxClassName="modal-box m2-action-sheet"
      >
        <div className="m2-sheet-handle" aria-hidden="true" />
        <div className="modal-header">
          <h2 className="modal-title">Ajustes e Ferramentas</h2>
          <button
            type="button"
            className="btn btn-icon btn-ghost"
            aria-label="Fechar"
            onClick={() => setMoreOpen(false)}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="modal-body m2-action-list">
          <button
            type="button"
            className="m2-action-row"
            onClick={toggleTheme}
          >
            <span>{theme === 'dark' ? 'Mudar para Tema Claro' : 'Mudar para Tema Escuro'}</span>
            {theme === 'dark' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="m2-action-row"
            onClick={() => {
              setMoreOpen(false);
              setPushModalOpen(true);
            }}
          >
            <span>Notificações Push</span>
            <BellRing size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="m2-action-row"
            onClick={() => {
              setMoreOpen(false);
              setSyncModalOpen(true);
            }}
          >
            <span>Sincronizar Calendário</span>
            <RefreshCw size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="m2-action-row"
            onClick={() => {
              setMoreOpen(false);
              setImportModalOpen(true);
            }}
          >
            <span>Importar .ics</span>
            <Upload size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="m2-action-row"
            onClick={() => {
              setMoreOpen(false);
              setPwaModalOpen(true);
            }}
          >
            <span>Instalar App (PWA)</span>
            <Smartphone size={18} aria-hidden="true" />
          </button>
          {isDemoMode && (
            <button
              type="button"
              className="m2-action-row"
              onClick={() => {
                setMoreOpen(false);
                resetDemoData();
              }}
            >
              <span>Restaurar dados demo</span>
              <RotateCcw size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      </ModalDialog>
    </div>
  );
}
