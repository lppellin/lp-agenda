import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarPlus,
  CheckCircle2,
  FolderKanban,
  Moon,
  PanelRight,
  Plus,
  Search,
  Smartphone,
  Sun
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { isOverdue } from '../../utils/dates';

export function TopSearchBar() {
  const {
    items,
    backendMode,
    theme,
    toggleTheme,
    rightPanelOpen,
    setRightPanelOpen,
    mobileDrawerOpen,
    setMobileDrawerOpen,
    setSearchOpen,
    setPwaModalOpen,
    openNewItemModal,
    openNewEventModal
  } = useWorkspace();

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const overdueCount = items.filter((i) => isOverdue(i)).length;

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  const handleToggleRight = () => {
    if (window.innerWidth >= 900) {
      setRightPanelOpen(!rightPanelOpen);
    } else {
      setMobileDrawerOpen(!mobileDrawerOpen);
    }
  };

  return (
    <header className="top-bar">
      <Link to="/" className="brand-link" title="Ir para Home (Ctrl+Click abre em nova aba)">
        <div className="brand-badge">LP</div>
        <div className="hide-mobile" style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.2 }}>
          <span className="brand-title">LP Agenda</span>
          <span className="brand-sub">{backendMode === 'd1' ? 'Cloudflare D1' : 'Modo Local'} · PWA</span>
        </div>
      </Link>

      <button
        type="button"
        className="search-trigger"
        onClick={() => setSearchOpen(true)}
        title="Pesquisar na conta inteira (Ctrl+K)"
      >
        <span className="search-trigger-left">
          <Search size={15} style={{ flexShrink: 0 }} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
            Pesquisar eventos, tarefas, projetos, listas...
          </span>
        </span>
        <kbd className="kbd hide-mobile">Ctrl K</kbd>
      </button>

      <div className="top-actions">
        <button
          type="button"
          className="btn btn-sm hide-mobile"
          onClick={() => setPwaModalOpen(true)}
          title="Instalar como Web App no celular"
        >
          <Smartphone size={14} />
          <span>Instalar App</span>
        </button>

        <button
          type="button"
          className="btn btn-icon btn-sm"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
        >
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>

        <div style={{ position: 'relative' }} ref={menuRef}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setMenuOpen((o) => !o)}
          >
            <Plus size={15} />
            <span className="hide-mobile">Novo</span>
          </button>

          {menuOpen && (
            <div className="dropdown-menu">
              <button
                type="button"
                className="dropdown-item"
                onClick={() => {
                  setMenuOpen(false);
                  openNewItemModal({ isProject: false });
                }}
              >
                <CheckCircle2 size={16} color="var(--primary)" />
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Nova Tarefa</div>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>Simples ou com lembrete</div>
                </div>
              </button>
              <button
                type="button"
                className="dropdown-item"
                onClick={() => {
                  setMenuOpen(false);
                  openNewItemModal({ isProject: true });
                }}
              >
                <FolderKanban size={16} color="var(--warning)" />
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Novo Projeto</div>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>Checklists e comentários</div>
                </div>
              </button>
              <button
                type="button"
                className="dropdown-item"
                onClick={() => {
                  setMenuOpen(false);
                  openNewEventModal();
                }}
              >
                <CalendarPlus size={16} color="var(--success)" />
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Novo Evento</div>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>Compromisso na agenda</div>
                </div>
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          className="btn btn-sm"
          onClick={handleToggleRight}
          title="Expandir ou ocultar painel de Acompanhamento"
          style={{ padding: '0 8px' }}
        >
          {overdueCount > 0 && <span className="badge badge-error">{overdueCount}</span>}
          <PanelRight size={16} />
        </button>
      </div>
    </header>
  );
}
