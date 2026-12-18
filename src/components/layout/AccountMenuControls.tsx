import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Bell,
  BellRing,
  Calendar,
  CheckCheck,
  Flag,
  Keyboard,
  Moon,
  PanelRight,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { useWorkspace, type RightPanelConfig } from '../../context/WorkspaceContext';
import type { KanbanColumn, TaskList } from '../../../shared/types';
import { ModalDialog } from '../modals/ModalDialog';
import { ConfirmDialog } from '../modals/ConfirmDialog';
import { ShortcutsModal } from '../modals/ShortcutsModal';
import { usePresence } from '../../utils/usePresence';

function formatNotificationTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) return `Hoje, ${time}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();
  if (isYesterday) return `Ontem, ${time}`;
  const day = date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  return `${day}, ${time}`;
}

function computePopoverPos(
  el: HTMLElement | null,
  width: number,
  placement: 'sidebar' | 'sidebar-collapsed'
) {
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  const maxLeft = Math.max(12, window.innerWidth - width - 12);
  if (placement === 'sidebar-collapsed') {
    const left = Math.min(rect.right + 12, maxLeft);
    const top = Math.max(12, rect.top);
    const maxHeight = Math.max(200, window.innerHeight - top - 16);
    return { left, top, maxHeight };
  }
  const left = Math.min(Math.max(12, rect.left), maxLeft);
  const top = Math.max(12, rect.bottom + 8);
  const maxHeight = Math.max(200, window.innerHeight - top - 16);
  return { left, top, maxHeight };
}

export function AccountMenuControls({
  placement = 'sidebar',
  trailingAction
}: {
  placement?: 'sidebar' | 'sidebar-collapsed' | 'mobile-header';
  trailingAction?: ReactNode;
}) {
  const {
    items,
    events,
    lists,
    kanbanColumns,
    updateColumn,
    isDemoMode,
    resetDemoData,
    backendMode,
    theme,
    toggleTheme,
    weekStartsOn,
    setWeekStartsOn,
    setLeftSidebarOpen,
    rightPanelOpen,
    setRightPanelOpen,
    rightPanelConfig,
    setRightPanelConfig,
    mobileDrawerOpen,
    setMobileDrawerOpen,
    mobileRightDrawerOpen,
    setMobileRightDrawerOpen,
    showBrazilHolidays,
    setShowBrazilHolidays,
    setSearchOpen,
    setPwaModalOpen,
    setPushModalOpen,
    setImportModalOpen,
    setSyncModalOpen,
    openItemModal,
    clearAllItemsAndEvents,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotificationEntry,
    clearNotificationHistory,
    notify
  } = useWorkspace();

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearHistoryConfirmOpen, setClearHistoryConfirmOpen] = useState(false);
  const [pendingDeleteNotification, setPendingDeleteNotification] = useState<
    ReturnType<typeof useWorkspace>['notifications'][number] | null
  >(null);

  const settingsRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const settingsMenuRef = useRef<HTMLDivElement>(null);
  const notificationsMenuRef = useRef<HTMLDivElement>(null);
  const [settingsPos, setSettingsPos] = useState<{ left: number; top: number; maxHeight: number } | null>(null);
  const [notificationsPos, setNotificationsPos] = useState<{ left: number; top: number; maxHeight: number } | null>(null);
  const settingsPresence = usePresence(settingsOpen, 150);
  const notificationsPresence = usePresence(notificationsOpen, 150);

  const totalDataCount = items.length + events.length;

  const isCollapsedSidebar = placement === 'sidebar-collapsed';
  const isSidebar = placement === 'sidebar' || isCollapsedSidebar;

  const updatePositions = useCallback(() => {
    if (placement === 'mobile-header') return;
    if (settingsPresence.mounted) {
      setSettingsPos(computePopoverPos(settingsRef.current, 248, placement));
    }
    if (notificationsPresence.mounted) {
      setNotificationsPos(computePopoverPos(notificationsRef.current, 316, placement));
    }
  }, [placement, settingsPresence.mounted, notificationsPresence.mounted]);

  useEffect(() => {
    if (!isSidebar || (!settingsPresence.mounted && !notificationsPresence.mounted)) return;
    updatePositions();
    window.addEventListener('resize', updatePositions);
    window.addEventListener('scroll', updatePositions, true);
    return () => {
      window.removeEventListener('resize', updatePositions);
      window.removeEventListener('scroll', updatePositions, true);
    };
  }, [isSidebar, settingsPresence.mounted, notificationsPresence.mounted, updatePositions]);

  useEffect(() => {
    if (!isSidebar) return;
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        settingsRef.current &&
        !settingsRef.current.contains(target) &&
        (!settingsMenuRef.current || !settingsMenuRef.current.contains(target))
      ) {
        setSettingsOpen(false);
      }
      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(target) &&
        (!notificationsMenuRef.current || !notificationsMenuRef.current.contains(target))
      ) {
        setNotificationsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSettingsOpen(false);
        setNotificationsOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isSidebar]);

  const handleToggleWeekStart = () => {
    const next: 0 | 1 = weekStartsOn === 0 ? 1 : 0;
    setWeekStartsOn(next);
    notify('Início da semana atualizado', next === 0 ? 'Domingo a Sábado' : 'Segunda a Domingo', 'success');
  };

  const handleToggleHolidays = () => {
    const next = !showBrazilHolidays;
    setShowBrazilHolidays(next);
    notify('Feriados do Brasil', next ? 'Exibidos no calendário' : 'Ocultados', 'success');
  };

  const handleSelectNotification = (entry: ReturnType<typeof useWorkspace>['notifications'][number]) => {
    if (!entry.read) void markNotificationRead(entry.id);
    if (entry.itemId) {
      openItemModal(entry.itemId);
      setNotificationsOpen(false);
    }
  };

  const settingsItemsProps = {
    isDemoMode,
    backendMode,
    theme,
    weekStartsOn,
    showBrazilHolidays,
    lists,
    kanbanColumns,
    onToggleColumnAgenda: (col: KanbanColumn) => {
      void updateColumn({ ...col, showInAgenda: !col.showInAgenda });
    },
    rightPanelOpen,
    rightPanelConfig,
    onToggleRightPanel: () => setRightPanelOpen(!rightPanelOpen),
    onToggleRightPanelAllTasks: () => {
      setRightPanelConfig((prev) => ({
        ...prev,
        allTasks: !prev.allTasks,
        listIds: !prev.allTasks ? [] : prev.listIds
      }));
    },
    onToggleRightPanelList: (listId: string) => {
      setRightPanelConfig((prev) => {
        const exists = prev.listIds.includes(listId);
        const nextListIds = exists
          ? prev.listIds.filter((id) => id !== listId)
          : [...prev.listIds, listId];
        return {
          ...prev,
          allTasks: false,
          listIds: nextListIds
        };
      });
    },
    onToggleRightPanelColumn: (colId: string) => {
      setRightPanelConfig((prev) => {
        const exists = prev.columnIds.includes(colId);
        const nextColIds = exists
          ? prev.columnIds.filter((id) => id !== colId)
          : [...prev.columnIds, colId];
        return {
          ...prev,
          columnIds: nextColIds
        };
      });
    },
    totalDataCount,
    onClose: () => setSettingsOpen(false),
    onToggleTheme: toggleTheme,
    onToggleWeekStart: handleToggleWeekStart,
    onToggleHolidays: handleToggleHolidays,
    onOpenImport: () => setImportModalOpen(true),
    onOpenSync: () => setSyncModalOpen(true),
    onOpenPush: () => setPushModalOpen(true),
    onOpenShortcuts: () => setShortcutsModalOpen(true),
    onOpenPwa: () => setPwaModalOpen(true),
    onResetDemo: resetDemoData,
    onOpenClear: () => setClearModalOpen(true)
  };

  const popoverStyle: React.CSSProperties = {
    position: 'fixed',
    top: settingsPos?.top ?? 56,
    right: 'auto',
    bottom: 'auto',
    left: settingsPos?.left ?? 12,
    maxHeight: settingsPos?.maxHeight,
    width: 248,
    transformOrigin: 'top left',
    zIndex: 50
  };

  const notifPopoverStyle: React.CSSProperties = {
    position: 'fixed',
    top: notificationsPos?.top ?? 56,
    right: 'auto',
    bottom: 'auto',
    left: notificationsPos?.left ?? 12,
    maxHeight: notificationsPos?.maxHeight,
    width: 316,
    transformOrigin: 'top left',
    zIndex: 50
  };

  return (
    <>
      {isSidebar ? (
        <div
          className={isCollapsedSidebar ? undefined : 'sidebar-footer'}
          style={
            isCollapsedSidebar
              ? { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, width: '100%' }
              : undefined
          }
        >
          {!isCollapsedSidebar && (
            <div className="sidebar-account-brand">
              <button
                type="button"
                className="sidebar-avatar"
                aria-label="Recolher barra lateral"
                title="Recolher barra lateral (Ctrl+B)"
                style={{ border: 0, cursor: 'pointer', padding: 0 }}
                onClick={() =>
                  mobileDrawerOpen && window.innerWidth < 960
                    ? setMobileDrawerOpen(false)
                    : setLeftSidebarOpen(false)
                }
              >
                LP
              </button>
              <Link to="/" className="sidebar-account-info" style={{ textDecoration: 'none', color: 'inherit' }}>
                <span className="sidebar-account-name">LP Agenda</span>
                {(isDemoMode || backendMode !== 'd1') && (
                  <span className="sidebar-account-sub">
                    {isDemoMode ? 'Modo demo' : 'Modo local'}
                  </span>
                )}
              </Link>
            </div>
          )}

          <div ref={notificationsRef} style={{ position: 'relative' }}>
            <button
              type="button"
              className="clean-icon-btn"
              style={isCollapsedSidebar ? { width: 36, height: 36 } : undefined}
              aria-label={unreadNotificationCount > 0 ? `Notificações (${unreadNotificationCount} não lidas)` : 'Notificações'}
              aria-haspopup="dialog"
              aria-expanded={notificationsOpen}
              title="Notificações"
              onClick={() => {
                setSettingsOpen(false);
                setNotificationsOpen((o) => !o);
              }}
            >
              <Bell size={16} aria-hidden="true" />
              {unreadNotificationCount > 0 && (
                <span className="notif-dot-badge">{unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}</span>
              )}
            </button>
            {notificationsPresence.mounted &&
              notificationsPos &&
              createPortal(
                <div
                  ref={notificationsMenuRef}
                  className="dropdown-menu notifications-dropdown"
                  data-state={notificationsPresence.state}
                  role="dialog"
                  aria-label="Histórico de notificações"
                  style={notifPopoverStyle}
                >
                  <NotificationsContent
                    notifications={notifications}
                    unreadNotificationCount={unreadNotificationCount}
                    onMarkAllRead={() => void markAllNotificationsRead()}
                    onClearAll={() => setClearHistoryConfirmOpen(true)}
                    onSelect={handleSelectNotification}
                    onDelete={(entry) => setPendingDeleteNotification(entry)}
                  />
                </div>,
                document.body
              )}
          </div>

          <div ref={settingsRef} style={{ position: 'relative' }}>
            <button
              type="button"
              className="clean-icon-btn"
              style={isCollapsedSidebar ? { width: 36, height: 36 } : undefined}
              aria-label="Configurações e conta"
              aria-haspopup="menu"
              aria-expanded={settingsOpen}
              title="Configurações"
              onClick={() => {
                setNotificationsOpen(false);
                setSettingsOpen((o) => !o);
              }}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
            </button>
            {settingsPresence.mounted &&
              settingsPos &&
              createPortal(
                <div
                  ref={settingsMenuRef}
                  className="dropdown-menu"
                  data-state={settingsPresence.state}
                  role="menu"
                  style={popoverStyle}
                >
                  <SettingsMenuItems {...settingsItemsProps} />
                </div>,
                document.body
              )}
          </div>

          {trailingAction}
        </div>
      ) : (
        <div className="mobile-top-bar-inner">
          <div className="sidebar-account-brand">
            <button
              type="button"
              className="sidebar-avatar"
              style={{ border: 0, cursor: 'pointer', padding: 0 }}
              aria-label={mobileDrawerOpen ? 'Fechar menu lateral' : 'Abrir menu lateral'}
              aria-expanded={mobileDrawerOpen}
              aria-controls="mobile-left-nav-drawer"
              title="Menu lateral"
              onClick={() => setMobileDrawerOpen(!mobileDrawerOpen)}
            >
              LP
            </button>
            <Link to="/" className="sidebar-account-info" style={{ textDecoration: 'none', color: 'inherit' }}>
              <span className="sidebar-account-name">LP Agenda</span>
              {(isDemoMode || backendMode !== 'd1') && (
                <span className="sidebar-account-sub">
                  {isDemoMode ? 'Modo demo' : 'Modo local'}
                </span>
              )}
            </Link>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
            <button
              type="button"
              className="clean-icon-btn"
              style={{ width: 40, height: 40 }}
              aria-label="Pesquisar"
              onClick={() => setSearchOpen(true)}
            >
              <Search size={20} aria-hidden="true" />
            </button>

            <div ref={notificationsRef} style={{ position: 'relative' }}>
              <button
                type="button"
                className="clean-icon-btn"
                style={{ width: 40, height: 40 }}
                aria-label={unreadNotificationCount > 0 ? `Notificações (${unreadNotificationCount} não lidas)` : 'Notificações'}
                aria-haspopup="dialog"
                aria-expanded={notificationsOpen}
                onClick={() => {
                  setSettingsOpen(false);
                  setNotificationsOpen((o) => !o);
                }}
              >
                <Bell size={20} aria-hidden="true" />
                {unreadNotificationCount > 0 && (
                  <span className="notif-dot-badge">{unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}</span>
                )}
              </button>
            </div>

            <div ref={settingsRef} style={{ position: 'relative' }}>
              <button
                type="button"
                className="clean-icon-btn"
                style={{ width: 40, height: 40 }}
                aria-label="Configurações e conta"
                aria-haspopup="menu"
                aria-expanded={settingsOpen}
                onClick={() => {
                  setNotificationsOpen(false);
                  setSettingsOpen((o) => !o);
                }}
              >
                <SlidersHorizontal size={20} aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              className="clean-icon-btn"
              style={{ width: 40, height: 40, WebkitTapHighlightColor: 'transparent' }}
              aria-label={mobileRightDrawerOpen ? 'Fechar painel direito' : 'Abrir painel direito'}
              aria-expanded={mobileRightDrawerOpen}
              aria-controls="mobile-right-side-drawer"
              onClick={() => {
                setSettingsOpen(false);
                setNotificationsOpen(false);
                setMobileDrawerOpen(false);
                setMobileRightDrawerOpen(!mobileRightDrawerOpen);
              }}
            >
              <PanelRight size={20} aria-hidden="true" />
            </button>
          </div>

          <ModalDialog
            open={notificationsOpen}
            onClose={() => setNotificationsOpen(false)}
            ariaLabelledBy="mobile-notifications-sheet-title"
            boxClassName="modal-box"
          >
            <div className="mobile-sheet-handle" aria-hidden="true" />
            <div className="modal-header">
              <h2 id="mobile-notifications-sheet-title" className="modal-title">
                Notificações
              </h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                {unreadNotificationCount > 0 && (
                  <button
                    type="button"
                    className="clean-icon-btn"
                    title="Marcar todas como lidas"
                    aria-label="Marcar todas como lidas"
                    onClick={() => void markAllNotificationsRead()}
                  >
                    <CheckCheck size={15} aria-hidden="true" />
                  </button>
                )}
                {notifications.length > 0 && (
                  <button
                    type="button"
                    className="clean-icon-btn"
                    title="Limpar histórico"
                    aria-label="Limpar histórico"
                    onClick={() => setClearHistoryConfirmOpen(true)}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  className="clean-icon-btn"
                  aria-label="Fechar"
                  onClick={() => setNotificationsOpen(false)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div
              className="modal-body"
              style={{ padding: '6px 10px max(18px, env(safe-area-inset-bottom, 0px))' }}
            >
              <NotificationsList
                notifications={notifications}
                onSelect={handleSelectNotification}
                onDelete={(entry) => setPendingDeleteNotification(entry)}
              />
            </div>
          </ModalDialog>

          <ModalDialog
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            ariaLabelledBy="mobile-account-sheet-title"
            boxClassName="modal-box"
          >
            <div className="mobile-sheet-handle" aria-hidden="true" />
            <div className="modal-header">
              <div>
                <h2 id="mobile-account-sheet-title" className="modal-title">
                  LP Agenda
                </h2>
                <div style={{ fontSize: '0.75rem', color: 'var(--muted)', marginTop: 2 }}>
                  {isDemoMode ? 'Modo Demo · Local' : `${backendMode === 'd1' ? 'Cloudflare D1' : 'Modo local'} · PWA`}
                </div>
              </div>
              <button
                type="button"
                className="clean-icon-btn"
                aria-label="Fechar"
                onClick={() => setSettingsOpen(false)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <div
              className="modal-body"
              role="menu"
              style={{ padding: '8px 10px max(18px, env(safe-area-inset-bottom, 0px))' }}
            >
              <SettingsMenuItems showHeader={false} {...settingsItemsProps} />
            </div>
          </ModalDialog>
        </div>
      )}

      <ShortcutsModal open={shortcutsModalOpen} onClose={() => setShortcutsModalOpen(false)} />

      <ModalDialog
        open={clearModalOpen}
        onClose={() => {
          if (!clearing) setClearModalOpen(false);
        }}
        ariaLabelledBy="clear-all-modal-title"
        boxClassName="modal-box"
        boxStyle={{ maxWidth: 420 }}
      >
        <div className="modal-header">
          <h2 id="clear-all-modal-title" className="modal-title" style={{ color: 'var(--error-text)' }}>
            Apagar todos os eventos e tarefas?
          </h2>
          <button
            type="button"
            className="clean-icon-btn"
            aria-label="Fechar"
            disabled={clearing}
            onClick={() => setClearModalOpen(false)}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ margin: 0, fontSize: '0.875rem', lineHeight: 1.5, color: 'var(--fg-2)' }}>
            Isso vai remover <strong>{events.length}</strong> evento(s) e <strong>{items.length}</strong>{' '}
            tarefa(s)/projeto(s). Suas listas e colunas do Quadro serão mantidas. Você ainda poderá desfazer logo
            depois.
          </p>
        </div>
        <div className="modal-footer">
          <button
            type="button"
            className="clean-btn outline"
            disabled={clearing}
            onClick={() => setClearModalOpen(false)}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="clean-btn primary"
            style={{ background: 'var(--error-solid)' }}
            disabled={clearing}
            onClick={async () => {
              setClearing(true);
              try {
                await clearAllItemsAndEvents();
                setClearModalOpen(false);
              } finally {
                setClearing(false);
              }
            }}
          >
            {clearing ? 'Apagando…' : 'Apagar tudo'}
          </button>
        </div>
      </ModalDialog>

      <ConfirmDialog
        open={pendingDeleteNotification !== null}
        title="Remover notificação?"
        itemName={pendingDeleteNotification?.title}
        confirmLabel="Remover"
        onConfirm={async () => {
          if (!pendingDeleteNotification) return;
          const id = pendingDeleteNotification.id;
          setPendingDeleteNotification(null);
          await deleteNotificationEntry(id);
        }}
        onClose={() => setPendingDeleteNotification(null)}
      />

      <ConfirmDialog
        open={clearHistoryConfirmOpen}
        title="Limpar histórico de notificações?"
        itemName={
          <>
            {notifications.length === 1
              ? '1 notificação'
              : `${notifications.length} notificações`}
          </>
        }
        confirmLabel="Limpar histórico"
        onConfirm={async () => {
          setClearHistoryConfirmOpen(false);
          await clearNotificationHistory();
        }}
        onClose={() => setClearHistoryConfirmOpen(false)}
      />
    </>
  );
}

function NotificationsContent({
  notifications,
  unreadNotificationCount,
  onMarkAllRead,
  onClearAll,
  onSelect,
  onDelete
}: {
  notifications: ReturnType<typeof useWorkspace>['notifications'];
  unreadNotificationCount: number;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  onSelect: (entry: ReturnType<typeof useWorkspace>['notifications'][number]) => void;
  onDelete: (entry: ReturnType<typeof useWorkspace>['notifications'][number]) => void;
}) {
  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '6px 10px 8px',
          borderBottom: '1px solid var(--border)'
        }}
      >
        <span style={{ fontWeight: 600, fontSize: '0.8125rem' }}>Notificações</span>
        <div style={{ display: 'flex', gap: 4 }}>
          {unreadNotificationCount > 0 && (
            <button
              type="button"
              className="clean-icon-btn"
              style={{ width: 26, height: 26 }}
              title="Marcar todas como lidas"
              aria-label="Marcar todas como lidas"
              onClick={onMarkAllRead}
            >
              <CheckCheck size={14} aria-hidden="true" />
            </button>
          )}
          {notifications.length > 0 && (
            <button
              type="button"
              className="clean-icon-btn"
              style={{ width: 26, height: 26 }}
              title="Limpar histórico"
              aria-label="Limpar histórico"
              onClick={onClearAll}
            >
              <Trash2 size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div style={{ maxHeight: 300, overflowY: 'auto', overscrollBehavior: 'contain', padding: '4px 0' }}>
        <NotificationsList notifications={notifications} onSelect={onSelect} onDelete={onDelete} />
      </div>
    </div>
  );
}

function NotificationsList({
  notifications,
  onSelect,
  onDelete
}: {
  notifications: ReturnType<typeof useWorkspace>['notifications'];
  onSelect: (entry: ReturnType<typeof useWorkspace>['notifications'][number]) => void;
  onDelete: (entry: ReturnType<typeof useWorkspace>['notifications'][number]) => void;
}) {
  if (notifications.length === 0) {
    return (
      <div style={{ padding: '24px 12px', textAlign: 'center', color: 'var(--muted)', fontSize: '0.8125rem' }}>
        <BellRing size={18} style={{ opacity: 0.5, marginBottom: 6 }} aria-hidden="true" />
        <div>Nenhuma notificação recente</div>
      </div>
    );
  }

  return (
    <>
      {notifications.map((entry) => (
        <div
          key={entry.id}
          className="dropdown-item"
          style={{ alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, cursor: 'default' }}
        >
          <button
            type="button"
            style={{
              minWidth: 0,
              flex: 1,
              border: 0,
              background: 'transparent',
              padding: 0,
              textAlign: 'left',
              cursor: 'pointer',
              color: 'inherit'
            }}
            onClick={() => onSelect(entry)}
          >
            <div style={{ fontWeight: entry.read ? 400 : 600, fontSize: 13 }}>{entry.title}</div>
            {entry.body && (
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>{entry.body}</div>
            )}
            <div className="tabular" style={{ fontSize: 11, color: 'var(--muted)', marginTop: 3 }}>
              {formatNotificationTime(entry.createdAt)}
            </div>
          </button>
          <button
            type="button"
            className="clean-icon-btn"
            style={{ width: 28, height: 28 }}
            aria-label="Remover notificação"
            onClick={() => onDelete(entry)}
          >
            <X size={12} aria-hidden="true" />
          </button>
        </div>
      ))}
    </>
  );
}

function SettingsMenuItems({
  showHeader = true,
  isDemoMode,
  backendMode,
  theme,
  weekStartsOn,
  showBrazilHolidays,
  lists,
  kanbanColumns,
  onToggleColumnAgenda,
  rightPanelOpen,
  rightPanelConfig,
  onToggleRightPanel,
  onToggleRightPanelAllTasks,
  onToggleRightPanelList,
  onToggleRightPanelColumn,
  totalDataCount,
  onClose,
  onToggleTheme,
  onToggleWeekStart,
  onToggleHolidays,
  onOpenImport,
  onOpenSync,
  onOpenPush,
  onOpenShortcuts,
  onOpenPwa,
  onResetDemo,
  onOpenClear
}: {
  showHeader?: boolean;
  isDemoMode: boolean;
  backendMode: 'd1' | 'local' | 'demo';
  theme: 'dark' | 'light';
  weekStartsOn: 0 | 1;
  showBrazilHolidays: boolean;
  lists: TaskList[];
  kanbanColumns: KanbanColumn[];
  onToggleColumnAgenda: (col: KanbanColumn) => void;
  rightPanelOpen: boolean;
  rightPanelConfig: RightPanelConfig;
  onToggleRightPanel: () => void;
  onToggleRightPanelAllTasks: () => void;
  onToggleRightPanelList: (listId: string) => void;
  onToggleRightPanelColumn: (colId: string) => void;
  totalDataCount: number;
  onClose: () => void;
  onToggleTheme: () => void;
  onToggleWeekStart: () => void;
  onToggleHolidays: () => void;
  onOpenImport: () => void;
  onOpenSync: () => void;
  onOpenPush: () => void;
  onOpenShortcuts: () => void;
  onOpenPwa: () => void;
  onResetDemo: () => void;
  onOpenClear: () => void;
}) {
  return (
    <>
      {showHeader && (
        <div style={{ padding: '6px 10px 8px', borderBottom: '1px solid var(--border)', marginBottom: 4 }}>
          <div style={{ fontWeight: 600, fontSize: '0.8125rem' }}>LP Agenda</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--muted)', marginTop: 1 }}>
            {isDemoMode ? 'Modo Demo · Local' : `${backendMode === 'd1' ? 'Cloudflare D1' : 'Modo local'} · PWA`}
          </div>
        </div>
      )}

      <button
        type="button"
        role="menuitem"
        className="dropdown-item"
        onClick={() => {
          onToggleTheme();
        }}
      >
        {theme === 'dark' ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
        <span style={{ fontWeight: 500, fontSize: 13 }}>
          {theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
        </span>
      </button>

      <button
        type="button"
        role="menuitem"
        className="dropdown-item"
        onClick={() => {
          onClose();
          onOpenImport();
        }}
      >
        <Upload size={15} aria-hidden="true" />
        <span style={{ fontWeight: 500, fontSize: 13 }}>Importar calendário (.ics/.csv)</span>
      </button>

      {!isDemoMode && (
        <>
          <button
            type="button"
            role="menuitem"
            className="dropdown-item"
            onClick={() => {
              onClose();
              onOpenSync();
            }}
          >
            <RefreshCw size={15} aria-hidden="true" />
            <span style={{ fontWeight: 500, fontSize: 13 }}>Sincronizar iPhone / Google</span>
          </button>

          <button
            type="button"
            role="menuitem"
            className="dropdown-item"
            onClick={() => {
              onClose();
              onOpenPush();
            }}
          >
            <Bell size={15} aria-hidden="true" />
            <span style={{ fontWeight: 500, fontSize: 13 }}>Notificações Push</span>
          </button>
        </>
      )}

      <button
        type="button"
        role="menuitem"
        className="dropdown-item"
        onClick={() => {
          onClose();
          onOpenShortcuts();
        }}
      >
        <Keyboard size={15} aria-hidden="true" />
        <span style={{ fontWeight: 500, fontSize: 13 }}>Atalhos de teclado</span>
      </button>

      <button
        type="button"
        role="menuitem"
        className="dropdown-item"
        onClick={() => {
          onClose();
          onOpenPwa();
        }}
      >
        <Smartphone size={15} aria-hidden="true" />
        <span style={{ fontWeight: 500, fontSize: 13 }}>Instalar App (PWA)</span>
      </button>

      <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />

      <button type="button" role="menuitem" className="dropdown-item" onClick={onToggleWeekStart}>
        <Calendar size={15} aria-hidden="true" />
        <div>
          <div style={{ fontWeight: 500, fontSize: 13 }}>Início da semana</div>
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>
            {weekStartsOn === 0 ? 'Domingo (Dom – Sáb)' : 'Segunda (Seg – Dom)'}
          </div>
        </div>
      </button>

      <button type="button" role="menuitem" className="dropdown-item" onClick={onToggleHolidays}>
        <Flag size={15} color={showBrazilHolidays ? 'var(--success)' : 'var(--muted)'} aria-hidden="true" />
        <span style={{ fontWeight: 500, fontSize: 13 }}>
          Feriados (Brasil): {showBrazilHolidays ? 'Ativo' : 'Oculto'}
        </span>
      </button>

      <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
      <div style={{ padding: '4px 10px 2px', fontSize: 11, fontWeight: 600, color: 'var(--muted)' }}>
        Painel lateral direito
      </div>
      <button type="button" role="menuitem" className="dropdown-item" onClick={onToggleRightPanel}>
        <PanelRight size={15} color={rightPanelOpen ? 'var(--primary-text)' : 'var(--muted)'} aria-hidden="true" />
        <span style={{ fontWeight: 500, fontSize: 12.5, flex: 1, textAlign: 'left' }}>
          {rightPanelOpen ? 'Visível' : 'Oculto'}
        </span>
        <kbd className="kbd" style={{ fontSize: 10.5, padding: '1px 5px' }}>Ctrl K</kbd>
      </button>

      <div style={{ padding: '6px 10px 2px', fontSize: 10.5, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
        Tarefas
      </div>
      <label
        className="dropdown-item"
        style={{ cursor: 'pointer', gap: 8, paddingTop: 5, paddingBottom: 5 }}
      >
        <input
          type="checkbox"
          className="checkbox"
          checked={rightPanelConfig.allTasks}
          onChange={onToggleRightPanelAllTasks}
        />
        <span style={{ fontWeight: 500, fontSize: 12.5 }}>Todas as tarefas</span>
      </label>
      {lists.map((list) => (
        <label
          key={list.id}
          className="dropdown-item"
          style={{ cursor: 'pointer', gap: 8, paddingTop: 5, paddingBottom: 5 }}
        >
          <input
            type="checkbox"
            className="checkbox"
            checked={!rightPanelConfig.allTasks && rightPanelConfig.listIds.includes(list.id)}
            onChange={() => onToggleRightPanelList(list.id)}
          />
          <span
            style={{
              fontWeight: 500,
              fontSize: 12.5,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {list.name}
          </span>
        </label>
      ))}

      {kanbanColumns.length > 0 && (
        <>
          <div style={{ padding: '6px 10px 2px', fontSize: 10.5, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Colunas do Quadro
          </div>
          {kanbanColumns.map((col) => (
            <label
              key={col.id}
              className="dropdown-item"
              style={{ cursor: 'pointer', gap: 8, paddingTop: 5, paddingBottom: 5 }}
            >
              <input
                type="checkbox"
                className="checkbox"
                checked={rightPanelConfig.columnIds.includes(col.id)}
                onChange={() => onToggleRightPanelColumn(col.id)}
              />
              <span
                aria-hidden="true"
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: col.color,
                  flexShrink: 0
                }}
              />
              <span
                style={{
                  fontWeight: 500,
                  fontSize: 12.5,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}
              >
                {col.name}
              </span>
            </label>
          ))}
        </>
      )}

      {kanbanColumns.length > 0 && (
        <>
          <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
          <div style={{ padding: '4px 10px 2px', fontSize: 11, fontWeight: 600, color: 'var(--muted)' }}>
            No Hoje / Calendário
          </div>
          {kanbanColumns.map((col) => (
            <label
              key={col.id}
              className="dropdown-item"
              style={{ cursor: 'pointer', gap: 8, paddingTop: 5, paddingBottom: 5 }}
            >
              <input
                type="checkbox"
                className="checkbox"
                checked={Boolean(col.showInAgenda)}
                onChange={() => onToggleColumnAgenda(col)}
              />
              <span
                aria-hidden="true"
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: col.color,
                  flexShrink: 0
                }}
              />
              <span
                style={{
                  fontWeight: 500,
                  fontSize: 12.5,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}
              >
                {col.name}
              </span>
            </label>
          ))}
        </>
      )}

      {isDemoMode ? (
        <>
          <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
          <button
            type="button"
            role="menuitem"
            className="dropdown-item"
            onClick={() => {
              onClose();
              onResetDemo();
            }}
          >
            <RotateCcw size={15} aria-hidden="true" />
            <span style={{ fontWeight: 500, fontSize: 13 }}>Restaurar dados de exemplo</span>
          </button>
        </>
      ) : (
        totalDataCount > 0 && (
          <>
            <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
            <button
              type="button"
              role="menuitem"
              className="dropdown-item"
              style={{ color: 'var(--error-text)' }}
              onClick={() => {
                onClose();
                onOpenClear();
              }}
            >
              <Trash2 size={15} aria-hidden="true" />
              <span style={{ fontWeight: 500, fontSize: 13 }}>Apagar tudo</span>
            </button>
          </>
        )
      )}
    </>
  );
}
