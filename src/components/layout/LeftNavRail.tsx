import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Calendar,
  CheckCircle2,
  CheckSquare,
  FolderKanban,
  Home,
  Inbox,
  Kanban,
  Plus,
  Star,
  Sun
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { SimpleListModal } from '../modals/SimpleListModal';
import { toDateStr } from '../../utils/dates';

const MAIN_NAV_ITEMS = [
  { to: '/', label: 'Home', shortcut: 'Alt+H', icon: Home, match: (p: string) => p === '/' },
  { to: '/calendario', label: 'Calendário', shortcut: '', icon: Calendar, match: (p: string) => p.startsWith('/calendario') },
  { to: '/kanban', label: 'Quadro Kanban', shortcut: '', icon: Kanban, match: (p: string) => p.startsWith('/kanban') }
];

const MOBILE_NAV_ITEMS = [
  { to: '/', mobileLabel: 'Home', icon: Home, match: (p: string) => p === '/' },
  { to: '/calendario', mobileLabel: 'Agenda', icon: Calendar, match: (p: string) => p.startsWith('/calendario') },
  { to: '/tarefas', mobileLabel: 'Tarefas', icon: CheckSquare, match: (p: string) => p.startsWith('/tarefas') },
  { to: '/kanban', mobileLabel: 'Kanban', icon: Kanban, match: (p: string) => p.startsWith('/kanban') }
];

export function LeftNavRail() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { lists, items, setRightPanelOpen, createList, deleteList } = useWorkspace();
  const [newListModalOpen, setNewListModalOpen] = useState(false);

  const todayStr = toDateStr(new Date());

  const taskFilters = [
    {
      id: 'all',
      to: '/tarefas',
      label: 'Todos',
      icon: Inbox,
      iconColor: 'var(--muted)',
      count: items.filter((i) => !i.completed).length
    },
    {
      id: 'today',
      to: '/tarefas/today',
      label: 'Hoje',
      shortcut: 'Alt+T',
      icon: Sun,
      iconColor: 'var(--primary-text)',
      count: items.filter((i) => !i.completed && i.reminderEnabled && i.reminderAt && i.reminderAt.slice(0, 10) <= todayStr).length
    },
    {
      id: 'scheduled',
      to: '/tarefas/scheduled',
      label: 'Agendados',
      shortcut: '',
      icon: Bell,
      iconColor: 'var(--error-text)',
      count: items.filter((i) => !i.completed && i.reminderEnabled && i.reminderAt).length
    },
    {
      id: 'favorites',
      to: '/tarefas/favorites',
      label: 'Favoritos',
      shortcut: 'Alt+J',
      icon: Star,
      iconColor: 'var(--warning)',
      count: items.filter((i) => !i.completed && i.starred).length
    },
    {
      id: 'projects',
      to: '/tarefas/projects',
      label: 'Projetos',
      icon: FolderKanban,
      iconColor: 'var(--primary-text)',
      count: items.filter((i) => !i.completed && i.isProject).length
    },
    {
      id: 'completed',
      to: '/tarefas/completed',
      label: 'Concluídos',
      icon: CheckCircle2,
      iconColor: 'var(--success)',
      count: items.filter((i) => i.completed).length
    }
  ];

  return (
    <>
      <nav className="left-rail" aria-label="Navegação principal">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Principal */}
          <div className="sidebar-section">
            {MAIN_NAV_ITEMS.map((item) => {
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
                  title={item.shortcut ? `${item.label} (${item.shortcut})` : `${item.label} (Ctrl+Click abre em nova aba)`}
                >
                  <span className="nav-item-left">
                    <Icon size={15} strokeWidth={1.9} aria-hidden="true" />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
                  </span>
                </Link>
              );
            })}
          </div>

          {/* Tarefas (Filtros) */}
          <div className="sidebar-section" style={{ borderTop: '1px solid var(--border)', paddingTop: 4 }}>
            <div className="sidebar-label">Tarefas</div>
            {taskFilters.map((filter) => {
              const Icon = filter.icon;
              const active = pathname === filter.to;
              return (
                <Link
                  key={filter.id}
                  to={filter.to}
                  className={`nav-item ${active ? 'active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  title={'shortcut' in filter && filter.shortcut ? `${filter.label} (${filter.shortcut})` : filter.label}
                >
                  <span className="nav-item-left">
                    <Icon
                      size={14}
                      strokeWidth={1.9}
                      aria-hidden="true"
                      style={{ color: filter.iconColor, flexShrink: 0 }}
                    />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{filter.label}</span>
                  </span>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{filter.count}</span>
                </Link>
              );
            })}
          </div>

          {/* Listas Personalizadas */}
          <div className="sidebar-section" style={{ borderTop: '1px solid var(--border)', paddingTop: 4 }}>
            <div className="sidebar-label-row">
              <div className="sidebar-label">Listas</div>
              <button
                type="button"
                className="sidebar-icon-btn"
                aria-label="Nova lista"
                title="Nova lista"
                onClick={() => setNewListModalOpen(true)}
              >
                <Plus size={14} aria-hidden="true" />
              </button>
            </div>
            {lists.length === 0 ? (
              <div style={{ padding: '4px 10px', fontSize: 12, color: 'var(--muted)' }}>
                Nenhuma lista criada
              </div>
            ) : (
              lists.map((list) => {
                const target = `/tarefas/${encodeURIComponent(list.id)}`;
                const active = pathname === target;
                const cnt = items.filter((i) => i.listId === list.id && !i.completed).length;
                return (
                  <div key={list.id} className="sidebar-list-row">
                    <Link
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
                    <button
                      type="button"
                      className="sidebar-list-delete"
                      aria-label={`Excluir lista ${list.name}`}
                      title={`Excluir lista ${list.name}`}
                      onClick={async (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        await deleteList(list.id);
                        if (active) navigate('/tarefas');
                      }}
                    >
                      ×
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </nav>

      <SimpleListModal
        open={newListModalOpen}
        title="Nova Lista Personalizada"
        placeholder="Ex: Casa, Compras, Faculdade…"
        onClose={() => setNewListModalOpen(false)}
        onSubmit={async (name, color) => {
          const created = await createList(name, color);
          navigate(`/tarefas/${encodeURIComponent(created.id)}`);
        }}
      />
    </>
  );
}

export function MobileBottomNav() {
  const { pathname } = useLocation();
  return (
    <nav className="mobile-nav" aria-label="Navegação mobile">
      {MOBILE_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = item.match(pathname);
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
