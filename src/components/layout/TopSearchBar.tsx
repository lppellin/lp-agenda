import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  BellRing,
  Calendar,
  CalendarPlus,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Eye,
  Flag,
  FolderKanban,
  Home,
  Keyboard,
  Moon,
  PanelLeft,
  PanelRight,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { isOverdue, isPastReminderTime } from '../../utils/dates';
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

export function TopSearchBar() {
  const {
    items,
    events,
    isDemoMode,
    resetDemoData,
    backendMode,
    theme,
    toggleTheme,
    weekStartsOn,
    setWeekStartsOn,
    showBrazilHolidays,
    setShowBrazilHolidays,
    leftSidebarOpen,
    setLeftSidebarOpen,
    rightPanelOpen,
    setRightPanelOpen,
    mobileDrawerOpen,
    setMobileDrawerOpen,
    setSearchOpen,
    setPwaModalOpen,
    setPushModalOpen,
    setImportModalOpen,
    setSyncModalOpen,
    openItemModal,
    openNewItemModal,
    openNewEventModal,
    clearAllItemsAndEvents,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotificationEntry,
    clearNotificationHistory,
    notify
  } = useWorkspace();

  const [menuOpen, setMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearHistoryConfirmOpen, setClearHistoryConfirmOpen] = useState(false);
  const [pendingDeleteNotification, setPendingDeleteNotification] = useState<
    ReturnType<typeof useWorkspace>['notifications'][number] | null
  >(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const userMenuPresence = usePresence(userMenuOpen, 150);
  const menuPresence = usePresence(menuOpen, 150);
  const notificationsPresence = usePresence(notificationsOpen, 150);

  const overdueCount = items.filter((i) => isOverdue(i)).length;
  const pastTimeCount = items.filter((i) => isPastReminderTime(i)).length;
  const totalDataCount = items.length + events.length;

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
      if (notificationsRef.current && !notificationsRef.current.contains(e.target as Node)) {
        setNotificationsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setUserMenuOpen(false);
        setNotificationsOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleToggleRight = () => {
    if (window.innerWidth >= 960) {
      setRightPanelOpen(!rightPanelOpen);
    } else {
      setMobileDrawerOpen(!mobileDrawerOpen);
    }
  };

  const openPushSettings = () => {
    setUserMenuOpen(false);
    setPushModalOpen(true);
  };

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const itemsEls = Array.from(
      e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])')
    );
    if (!itemsEls.length) return;
    const idx = itemsEls.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      itemsEls[(idx + 1) % itemsEls.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      itemsEls[(idx - 1 + itemsEls.length) % itemsEls.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      itemsEls[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      itemsEls[itemsEls.length - 1]?.focus();
    }
  };

  return (
    <header className="top-bar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm hide-mobile"
          onClick={() => setLeftSidebarOpen(!leftSidebarOpen)}
          aria-label={leftSidebarOpen ? 'Retrair barra lateral esquerda' : 'Expandir barra lateral esquerda'}
          aria-expanded={leftSidebarOpen}
          title={leftSidebarOpen ? 'Retrair barra lateral (Ctrl+B)' : 'Expandir barra lateral (Ctrl+B)'}
          style={{ color: 'var(--muted)' }}
        >
          <PanelLeft size={16} aria-hidden="true" />
        </button>

        <div style={{ position: 'relative', flexShrink: 0 }} ref={userMenuRef}>
        <button
          type="button"
          className="brand-link"
          style={{
            border: 0,
            background: userMenuOpen ? 'var(--hover)' : 'transparent',
            padding: '4px 6px 4px 4px',
            cursor: 'pointer'
          }}
          aria-label="Menu do usuário LP Agenda"
          aria-haspopup="menu"
          aria-expanded={userMenuOpen}
          title="Menu do usuário"
          onClick={() => {
            setMenuOpen(false);
            setNotificationsOpen(false);
            setUserMenuOpen((o) => !o);
          }}
        >
          <div className="brand-badge">LP</div>
          <span className="brand-title hide-mobile">LP Agenda</span>
          <ChevronDown size={13} color="var(--muted)" aria-hidden="true" className="hide-mobile" />
        </button>

        {userMenuPresence.mounted && (
          <div className="dropdown-menu origin-tl" data-state={userMenuPresence.state} role="menu" onKeyDown={handleMenuKeyDown} style={{ left: 0, right: 'auto', width: 248 }}>
            <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--border)', marginBottom: 4 }}>
              <div style={{ fontWeight: 600, fontSize: '0.8125rem' }}>LP Agenda</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--muted)', marginTop: 1 }}>
                {isDemoMode ? 'Modo Demo · Salvo no navegador' : `${backendMode === 'd1' ? 'Cloudflare D1' : 'Modo local'} · PWA`}
              </div>
            </div>

            <Link
              to="/"
              role="menuitem"
              className="dropdown-item"
              onClick={() => setUserMenuOpen(false)}
            >
              <Home size={15} aria-hidden="true" />
              <span style={{ fontWeight: 500, fontSize: 13 }}>Ir para Home</span>
            </Link>

            <button
              type="button"
              role="menuitem"
              className="dropdown-item"
              onClick={() => {
                setUserMenuOpen(false);
                setImportModalOpen(true);
              }}
            >
              <Upload size={15} color="var(--primary-text)" aria-hidden="true" />
              <div>
                <div style={{ fontWeight: 500, fontSize: 13 }}>Importar calendário</div>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>Arquivos .ics e .csv</div>
              </div>
            </button>

            {!isDemoMode && (
              <button
                type="button"
                role="menuitem"
                className="dropdown-item"
                onClick={() => {
                  setUserMenuOpen(false);
                  setSyncModalOpen(true);
                }}
              >
                <RefreshCw size={15} color="var(--primary-text)" aria-hidden="true" />
                <div>
                  <div style={{ fontWeight: 500, fontSize: 13 }}>Sincronizar iPhone / Google</div>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>Feed .ics e widget iOS</div>
                </div>
              </button>
            )}

            {!isDemoMode && (
              <button
                type="button"
                role="menuitem"
                className="dropdown-item"
                onClick={openPushSettings}
              >
                <Bell size={15} aria-hidden="true" />
                <div>
                  <div style={{ fontWeight: 500, fontSize: 13 }}>Notificações Push</div>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>iOS, Android e Desktop</div>
                </div>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              className="dropdown-item"
              onClick={() => {
                setUserMenuOpen(false);
                setShortcutsModalOpen(true);
              }}
            >
              <Keyboard size={15} aria-hidden="true" />
              <div>
                <div style={{ fontWeight: 500, fontSize: 13 }}>Atalhos de teclado</div>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>Navegação e calendário</div>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              className="dropdown-item"
              onClick={() => {
                setUserMenuOpen(false);
                setPwaModalOpen(true);
              }}
            >
              <Smartphone size={15} aria-hidden="true" />
              <div>
                <div style={{ fontWeight: 500, fontSize: 13 }}>Instalar App (PWA)</div>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>Adicionar à tela inicial</div>
              </div>
            </button>

            <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />

            <button
              type="button"
              role="menuitem"
              className="dropdown-item"
              onClick={() => {
                const next: 0 | 1 = weekStartsOn === 0 ? 1 : 0;
                setWeekStartsOn(next);
                notify(
                  'Início da semana atualizado',
                  next === 0 ? 'Exibição de Domingo a Sábado' : 'Exibição de Segunda a Domingo',
                  'success'
                );
              }}
            >
              <Calendar size={15} aria-hidden="true" />
              <div>
                <div style={{ fontWeight: 500, fontSize: 13 }}>Início da semana</div>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                  {weekStartsOn === 0 ? 'Domingo (Dom – Sáb)' : 'Segunda-feira (Seg – Dom)'}
                </div>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              className="dropdown-item"
              onClick={() => {
                const next = !showBrazilHolidays;
                setShowBrazilHolidays(next);
                notify(
                  'Feriados do Brasil',
                  next ? 'Exibindo feriados nacionais no calendário' : 'Feriados ocultados',
                  'success'
                );
              }}
            >
              <Flag size={15} color={showBrazilHolidays ? 'var(--success)' : 'var(--muted)'} aria-hidden="true" />
              <div>
                <div style={{ fontWeight: 500, fontSize: 13 }}>Feriados (Brasil)</div>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                  {showBrazilHolidays ? 'Ativado no calendário' : 'Oculto'}
                </div>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              className="dropdown-item"
              onClick={() => {
                setUserMenuOpen(false);
                toggleTheme();
              }}
            >
              {theme === 'dark' ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
              <span style={{ fontWeight: 500, fontSize: 13 }}>
                {theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
              </span>
            </button>

            <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />

            {isDemoMode && (
              <button
                type="button"
                role="menuitem"
                className="dropdown-item"
                onClick={() => {
                  setUserMenuOpen(false);
                  resetDemoData();
                }}
              >
                <RotateCcw size={15} color="var(--primary-text)" aria-hidden="true" />
                <div>
                  <div style={{ fontWeight: 500, fontSize: 13 }}>Restaurar dados de exemplo</div>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>Reiniciar ambiente demo</div>
                </div>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              className="dropdown-item"
              disabled={totalDataCount === 0}
              style={{
                opacity: totalDataCount === 0 ? 0.5 : 1,
                cursor: totalDataCount === 0 ? 'not-allowed' : 'pointer'
              }}
              onClick={() => {
                setUserMenuOpen(false);
                setClearModalOpen(true);
              }}
            >
              <Trash2 size={15} color="var(--error-text)" aria-hidden="true" />
              <div>
                <div style={{ fontWeight: 500, fontSize: 13, color: 'var(--error-text)' }}>
                  Apagar eventos e tarefas
                </div>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                  {totalDataCount === 0
                    ? 'Nenhum item para apagar'
                    : `${items.length} ${items.length === 1 ? 'tarefa' : 'tarefas'} · ${events.length} ${events.length === 1 ? 'evento' : 'eventos'}`}
                </div>
              </div>
            </button>
          </div>
        )}
        </div>
      </div>

      <button
        type="button"
        className="search-trigger"
        onClick={() => setSearchOpen(true)}
        title="Pesquisar na conta inteira (P)"
      >
        <span className="search-trigger-left">
          <Search size={14} aria-hidden="true" style={{ flexShrink: 0 }} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
            Pesquisar eventos, tarefas, projetos, listas…
          </span>
        </span>
        <kbd className="kbd hide-mobile">P</kbd>
      </button>

      <div className="top-actions">
        {isDemoMode && (
          <span
            className="badge hide-mobile"
            title="Modo Demonstração — suas alterações ficam salvas apenas no seu navegador"
            style={{
              background: 'color-mix(in srgb, var(--primary) 14%, transparent)',
              color: 'var(--primary-text)',
              border: '1px solid color-mix(in srgb, var(--primary) 30%, transparent)',
              fontWeight: 600,
              fontSize: 11,
              padding: '4px 10px',
              whiteSpace: 'nowrap'
            }}
          >
            <Eye size={12} aria-hidden="true" style={{ marginRight: 5 }} />
            <span>Modo Demo</span>
          </span>
        )}
        <div className="hide-mobile" style={{ position: 'relative' }} ref={menuRef}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            aria-label="Criar novo item"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => {
              setUserMenuOpen(false);
              setNotificationsOpen(false);
              setMenuOpen((o) => !o);
            }}
          >
            <Plus size={14} aria-hidden="true" />
            <span className="hide-mobile">Novo</span>
          </button>

          {menuPresence.mounted && (
            <div className="dropdown-menu" data-state={menuPresence.state} role="menu" onKeyDown={handleMenuKeyDown}>
              <button
                type="button"
                role="menuitem"
                className="dropdown-item"
                onClick={() => {
                  setMenuOpen(false);
                  openNewItemModal({ isProject: false });
                }}
              >
                <CheckCircle2 size={16} strokeWidth={1.75} color="var(--primary-text)" aria-hidden="true" />
                <div>
                  <div style={{ fontWeight: 500, fontSize: '0.8125rem' }}>Nova tarefa</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>Simples ou com lembrete</div>
                </div>
              </button>
              <button
                type="button"
                role="menuitem"
                className="dropdown-item"
                onClick={() => {
                  setMenuOpen(false);
                  openNewItemModal({ isProject: true });
                }}
              >
                <FolderKanban size={16} strokeWidth={1.75} color="var(--warning)" aria-hidden="true" />
                <div>
                  <div style={{ fontWeight: 500, fontSize: '0.8125rem' }}>Novo projeto</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>Checklists e comentários</div>
                </div>
              </button>
              <button
                type="button"
                role="menuitem"
                className="dropdown-item"
                onClick={() => {
                  setMenuOpen(false);
                  openNewEventModal();
                }}
              >
                <CalendarPlus size={16} strokeWidth={1.75} color="var(--success)" aria-hidden="true" />
                <div>
                  <div style={{ fontWeight: 500, fontSize: '0.8125rem' }}>Novo evento</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>Compromisso na agenda</div>
                </div>
              </button>
            </div>
          )}
        </div>

        <div style={{ position: 'relative' }} ref={notificationsRef}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setMenuOpen(false);
              setUserMenuOpen(false);
              setNotificationsOpen((o) => !o);
            }}
            aria-label={`Histórico de notificações${
              unreadNotificationCount > 0 ? ` (${unreadNotificationCount} não lidas)` : ''
            }`}
            aria-haspopup="dialog"
            aria-expanded={notificationsOpen}
            title="Histórico de notificações"
            style={{ padding: '0 8px', position: 'relative' }}
          >
            <Bell size={16} aria-hidden="true" />
            {unreadNotificationCount > 0 && (
              <span className="badge badge-primary" aria-hidden="true">
                {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
              </span>
            )}
          </button>

          {notificationsPresence.mounted && (
            <div
              className="dropdown-menu notifications-dropdown"
              data-state={notificationsPresence.state}
              role="dialog"
              aria-label="Histórico de notificações"
            >
              <div className="notifications-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  <span style={{ fontWeight: 600, fontSize: '0.8125rem' }}>Notificações</span>
                  {unreadNotificationCount > 0 && (
                    <span className="badge badge-primary" style={{ fontSize: 10 }}>
                      {unreadNotificationCount}
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  {unreadNotificationCount > 0 && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon btn-sm"
                      title="Marcar todas como lidas"
                      aria-label="Marcar todas como lidas"
                      onClick={() => void markAllNotificationsRead()}
                    >
                      <CheckCheck size={14} aria-hidden="true" />
                    </button>
                  )}
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon btn-sm"
                      title="Limpar histórico"
                      aria-label="Limpar histórico de notificações"
                      onClick={() => setClearHistoryConfirmOpen(true)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon btn-sm"
                    title="Configurar notificações push"
                    aria-label="Configurar notificações push"
                    onClick={() => {
                      setNotificationsOpen(false);
                      setPushModalOpen(true);
                    }}
                  >
                    <BellRing size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="notifications-list">
                {notifications.length === 0 ? (
                  <div
                    style={{
                      padding: '24px 12px',
                      textAlign: 'center',
                      color: 'var(--muted)',
                      fontSize: '0.75rem',
                      lineHeight: 1.5
                    }}
                  >
                    <Bell size={20} style={{ opacity: 0.45, marginBottom: 6 }} aria-hidden="true" />
                    <div style={{ fontWeight: 500, color: 'var(--fg)', marginBottom: 2 }}>
                      Nenhuma notificação no histórico
                    </div>
                    <div>Lembretes e notificações push aparecerão aqui.</div>
                  </div>
                ) : (
                  notifications.map((entry) => {
                    const isPushTest = entry.source === 'push_test';
                    const targetItemExists = Boolean(entry.itemId && items.some((i) => i.id === entry.itemId));
                    return (
                      <div key={entry.id} className={`notification-row ${entry.read ? '' : 'unread'}`}>
                        <button
                          type="button"
                          className="notification-row-main"
                          onClick={() => {
                            if (!entry.read) void markNotificationRead(entry.id);
                            if (entry.itemId && targetItemExists) {
                              setNotificationsOpen(false);
                              openItemModal(entry.itemId);
                            }
                          }}
                        >
                          {isPushTest ? (
                            <BellRing
                              size={15}
                              color="var(--primary-text)"
                              style={{ flexShrink: 0, marginTop: 2 }}
                              aria-hidden="true"
                            />
                          ) : (
                            <Bell
                              size={15}
                              color={entry.read ? 'var(--muted)' : 'var(--warning)'}
                              style={{ flexShrink: 0, marginTop: 2 }}
                              aria-hidden="true"
                            />
                          )}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: '0.8125rem',
                                fontWeight: entry.read ? 500 : 600,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap'
                              }}
                            >
                              {entry.title}
                            </div>
                            {entry.body && (
                              <div style={{ fontSize: '0.75rem', color: 'var(--muted)', marginTop: 1 }}>
                                {entry.body}
                              </div>
                            )}
                            <div style={{ fontSize: '0.6875rem', color: 'var(--muted)', marginTop: 3 }}>
                              {formatNotificationTime(entry.createdAt)}
                              {entry.itemId && !targetItemExists ? ' · Item removido' : ''}
                            </div>
                          </div>
                          {!entry.read && <span className="notification-unread-dot" aria-hidden="true" />}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon btn-sm notification-delete-btn"
                          aria-label={`Remover notificação ${entry.title}`}
                          title="Remover"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPendingDeleteNotification(entry);
                          }}
                        >
                          <X size={13} aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={handleToggleRight}
          aria-label={`Alternar painel Hoje${
            overdueCount > 0 && pastTimeCount > 0
              ? ` (${overdueCount} atrasadas, ${pastTimeCount} com horário vencido)`
              : overdueCount > 0
                ? ` (${overdueCount} atrasadas)`
                : pastTimeCount > 0
                  ? ` (${pastTimeCount} com horário vencido)`
                  : ''
          }`}
          aria-expanded={rightPanelOpen || mobileDrawerOpen}
          title="Expandir ou ocultar painel Hoje (Alt+B)"
          style={{ padding: '0 8px' }}
        >
          {overdueCount > 0 ? (
            <span className="badge badge-error" aria-hidden="true">{overdueCount}</span>
          ) : pastTimeCount > 0 ? (
            <span className="badge badge-warning" aria-hidden="true">{pastTimeCount}</span>
          ) : null}
          <PanelRight size={16} aria-hidden="true" />
        </button>
      </div>

      <ModalDialog
        open={clearModalOpen}
        onClose={() => {
          if (!clearing) setClearModalOpen(false);
        }}
        ariaLabelledBy="clear-all-modal-title"
        boxClassName="modal-box sm"
      >
        <div className="modal-header">
          <h2 id="clear-all-modal-title" className="modal-title danger">
            Apagar todos os eventos e tarefas
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            aria-label="Fechar modal"
            disabled={clearing}
            onClick={() => setClearModalOpen(false)}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p style={{ margin: 0, fontSize: '0.8125rem', lineHeight: 1.5 }}>
            Esta ação apaga permanentemente{' '}
            <strong>
              {items.length} {items.length === 1 ? 'tarefa/projeto' : 'tarefas e projetos'}
            </strong>{' '}
            e{' '}
            <strong>
              {events.length} {events.length === 1 ? 'evento' : 'eventos'}
            </strong>
            .
          </p>
          <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--muted)', lineHeight: 1.5 }}>
            Você ainda poderá desfazer logo depois. Suas listas personalizadas e colunas do Quadro serão mantidas.
          </p>
        </div>

        <div className="modal-footer" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button
            type="button"
            className="btn btn-sm"
            disabled={clearing}
            onClick={() => setClearModalOpen(false)}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-danger btn-sm"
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
            <Trash2 size={14} aria-hidden="true" />
            <span>{clearing ? 'Apagando…' : 'Apagar tudo'}</span>
          </button>
        </div>
      </ModalDialog>

      <ConfirmDialog
        open={pendingDeleteNotification !== null}
        title="Remover notificação?"
        description={
          <>
            Tem certeza que deseja remover a notificação{' '}
            <strong>{pendingDeleteNotification?.title}</strong>? Você ainda poderá desfazer logo depois.
          </>
        }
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
        description={
          <>
            Isso vai remover as <strong>{notifications.length}</strong> notificações do histórico. Você ainda
            poderá desfazer logo depois.
          </>
        }
        confirmLabel="Limpar histórico"
        onConfirm={async () => {
          setClearHistoryConfirmOpen(false);
          await clearNotificationHistory();
        }}
        onClose={() => setClearHistoryConfirmOpen(false)}
      />
      <ShortcutsModal open={shortcutsModalOpen} onClose={() => setShortcutsModalOpen(false)} />
    </header>
  );
}
