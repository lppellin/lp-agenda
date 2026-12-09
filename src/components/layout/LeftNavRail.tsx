import { Link, useLocation } from 'react-router-dom';
import { Bell, Calendar, CheckSquare, Home, Kanban } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';

const NAV_ITEMS = [
  { to: '/', label: 'Home', mobileLabel: 'Home', icon: Home, match: (p: string) => p === '/' },
  { to: '/calendario', label: 'Calendário', mobileLabel: 'Agenda', icon: Calendar, match: (p: string) => p.startsWith('/calendario') },
  { to: '/tarefas', label: 'Tarefas e\nProjetos', mobileLabel: 'Tarefas', icon: CheckSquare, match: (p: string) => p.startsWith('/tarefas') },
  { to: '/kanban', label: 'Quadro\nKanban', mobileLabel: 'Kanban', icon: Kanban, match: (p: string) => p.startsWith('/kanban') }
];

export function LeftNavRail() {
  const { pathname } = useLocation();
  const { setRightPanelOpen, notify } = useWorkspace();

  const requestPushPermission = async () => {
    if (!('Notification' in window)) {
      notify('Notificações indisponíveis neste navegador', undefined, 'error');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      notify('Notificações ativadas!', 'Você receberá alertas dos lembretes agendados.', 'success');
    } else {
      notify('Permissão de notificação não concedida', undefined, 'error');
    }
  };

  return (
    <nav className="left-rail" aria-label="Navegação principal">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = item.match(pathname);
        return (
          <Link
            key={item.to}
            to={item.to}
            className={`nav-card ${active ? 'active' : ''}`}
            onClick={() => {
              if (item.to === '/') setRightPanelOpen(true);
            }}
            title={`${item.mobileLabel} (Ctrl+Click ou botão do meio abre em nova aba)`}
          >
            <Icon size={20} strokeWidth={1.9} />
            <span style={{ whiteSpace: 'pre-line' }}>{item.label}</span>
          </Link>
        );
      })}

      <button
        type="button"
        className="nav-card"
        style={{ marginTop: 'auto', padding: '10px 6px', fontSize: 11, color: 'var(--muted)' }}
        onClick={requestPushPermission}
        title="Ativar notificações do navegador para lembretes"
      >
        <Bell size={16} />
        <span>Alertas</span>
      </button>
    </nav>
  );
}

export function MobileBottomNav() {
  const { pathname } = useLocation();
  return (
    <nav className="mobile-nav" aria-label="Navegação mobile">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = item.match(pathname);
        return (
          <Link
            key={item.to}
            to={item.to}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 3,
              fontSize: 11,
              fontWeight: active ? 600 : 500,
              color: active ? 'var(--primary)' : 'var(--muted)'
            }}
          >
            <Icon size={19} strokeWidth={active ? 2.2 : 1.8} />
            <span>{item.mobileLabel}</span>
          </Link>
        );
      })}
    </nav>
  );
}
