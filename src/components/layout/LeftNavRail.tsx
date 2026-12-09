import { Link, useLocation } from 'react-router-dom';
import { Calendar, CheckSquare, Home, Kanban } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';

const NAV_ITEMS = [
  { to: '/', label: 'Home', mobileLabel: 'Home', icon: Home, match: (p: string) => p === '/' },
  { to: '/calendario', label: 'Calendário', mobileLabel: 'Agenda', icon: Calendar, match: (p: string) => p.startsWith('/calendario') },
  { to: '/tarefas', label: 'Tarefas e Projetos', mobileLabel: 'Tarefas', icon: CheckSquare, match: (p: string) => p === '/tarefas' || p.startsWith('/tarefas/today') || p.startsWith('/tarefas/scheduled') || p.startsWith('/tarefas/projects') || p.startsWith('/tarefas/completed') },
  { to: '/kanban', label: 'Quadro Kanban', mobileLabel: 'Kanban', icon: Kanban, match: (p: string) => p.startsWith('/kanban') }
];

export function LeftNavRail() {
  const { pathname } = useLocation();
  const { lists, items, setRightPanelOpen } = useWorkspace();

  return (
    <nav className="left-rail" aria-label="Navegação principal">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="sidebar-section">
          {NAV_ITEMS.map((item) => {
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
                title={`${item.label} (Ctrl+Click abre em nova aba)`}
              >
                <span className="nav-item-left">
                  <Icon size={15} strokeWidth={1.9} aria-hidden="true" />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
                </span>
              </Link>
            );
          })}
        </div>

        {lists.length > 0 && (
          <div className="sidebar-section" style={{ borderTop: '1px solid var(--border)', paddingTop: 6 }}>
            <div className="sidebar-label">Listas</div>
            {lists.map((list) => {
              const target = `/tarefas/${encodeURIComponent(list.id)}`;
              const active = pathname === target;
              const cnt = items.filter((i) => i.listId === list.id && !i.completed).length;
              return (
                <Link
                  key={list.id}
                  to={target}
                  className={`nav-item ${active ? 'active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                >
                  <span className="nav-item-left">
                    <span className="dot" aria-hidden="true" style={{ background: list.color }} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{list.name}</span>
                  </span>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{cnt}</span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </nav>
  );
}

export function MobileBottomNav() {
  const { pathname } = useLocation();
  return (
    <nav className="mobile-nav" aria-label="Navegação mobile">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = item.to === '/tarefas' ? pathname.startsWith('/tarefas') : item.match(pathname);
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={active ? 'page' : undefined}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 3,
              fontSize: 11,
              fontWeight: active ? 600 : 500,
              color: active ? 'var(--fg)' : 'var(--muted)'
            }}
          >
            <Icon size={19} strokeWidth={active ? 2.2 : 1.7} aria-hidden="true" />
            <span>{item.mobileLabel}</span>
          </Link>
        );
      })}
    </nav>
  );
}
