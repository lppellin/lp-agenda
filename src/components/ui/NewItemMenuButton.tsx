import { useEffect, useRef, useState } from 'react';
import { CalendarPlus, CheckCircle2, ChevronDown, FolderKanban, Plus } from 'lucide-react';
import { useWorkspace, type ItemModalDefaults } from '../../context/WorkspaceContext';
import { usePresence } from '../../utils/usePresence';

interface NewItemMenuButtonProps {
  defaultDateStr?: string;
  taskDefaults?: Omit<ItemModalDefaults, 'isProject'>;
  className?: string;
}

export function NewItemMenuButton({
  defaultDateStr,
  taskDefaults,
  className = 'desktop-only'
}: NewItemMenuButtonProps) {
  const { openNewItemModal, openNewEventModal } = useWorkspace();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const { mounted, state } = usePresence(open, 140);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className={className} style={{ position: 'relative' }}>
      <button
        type="button"
        className="clean-btn primary"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Plus size={15} aria-hidden="true" />
        <span>Novo</span>
        <ChevronDown size={13} style={{ opacity: 0.85, marginLeft: -2 }} aria-hidden="true" />
      </button>

      {mounted && (
        <div
          className="dropdown-menu origin-tr"
          data-state={state}
          role="menu"
          aria-label="Criar novo item"
          style={{ top: 40, right: 0, left: 'auto', width: 224 }}
        >
          <button
            type="button"
            role="menuitem"
            className="dropdown-item"
            onClick={() => {
              setOpen(false);
              openNewEventModal(defaultDateStr);
            }}
          >
            <CalendarPlus size={16} color="var(--primary-text)" aria-hidden="true" />
            <div>
              <div style={{ fontWeight: 500, fontSize: 13 }}>Novo evento</div>
              <div style={{ fontSize: 11, color: 'var(--muted)' }}>Compromisso na agenda</div>
            </div>
          </button>

          <button
            type="button"
            role="menuitem"
            className="dropdown-item"
            onClick={() => {
              setOpen(false);
              openNewItemModal({
                ...taskDefaults,
                isProject: false,
                reminderEnabled: taskDefaults?.reminderEnabled ?? Boolean(defaultDateStr),
                reminderAt: taskDefaults?.reminderAt || (defaultDateStr ? `${defaultDateStr}T12:00` : undefined)
              });
            }}
          >
            <CheckCircle2 size={16} color="var(--success)" aria-hidden="true" />
            <div>
              <div style={{ fontWeight: 500, fontSize: 13 }}>Nova tarefa</div>
              <div style={{ fontSize: 11, color: 'var(--muted)' }}>Simples ou com lembrete</div>
            </div>
          </button>

          <button
            type="button"
            role="menuitem"
            className="dropdown-item"
            onClick={() => {
              setOpen(false);
              openNewItemModal({
                ...taskDefaults,
                isProject: true,
                reminderEnabled: taskDefaults?.reminderEnabled ?? Boolean(defaultDateStr),
                reminderAt: taskDefaults?.reminderAt || (defaultDateStr ? `${defaultDateStr}T12:00` : undefined)
              });
            }}
          >
            <FolderKanban size={16} color="var(--warning)" aria-hidden="true" />
            <div>
              <div style={{ fontWeight: 500, fontSize: 13 }}>Novo projeto</div>
              <div style={{ fontSize: 11, color: 'var(--muted)' }}>Checklists, notas e quadro</div>
            </div>
          </button>
        </div>
      )}
    </div>
  );
}
