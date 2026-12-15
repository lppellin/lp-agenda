import { CalendarPlus, CheckCircle2, FolderKanban, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from './ModalDialog';

interface MobileCreateSheetProps {
  open: boolean;
  onClose: () => void;
  defaultMode?: 'task' | 'event';
  defaultDateStr?: string;
}

export function MobileCreateSheet({ open, onClose, defaultDateStr }: MobileCreateSheetProps) {
  const { openNewItemModal, openNewEventModal } = useWorkspace();

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      ariaLabelledBy="mobile-create-sheet-title"
      boxClassName="modal-box"
    >
      <div className="mobile-sheet-handle" aria-hidden="true" />
      <div className="modal-header">
        <h2 id="mobile-create-sheet-title" className="modal-title">
          Criar novo
        </h2>
        <button
          type="button"
          className="clean-icon-btn"
          aria-label="Fechar"
          onClick={onClose}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <button
          type="button"
          className="mobile-sheet-action"
          onClick={() => {
            onClose();
            openNewEventModal(defaultDateStr);
          }}
        >
          <span className="mobile-sheet-action-ico" style={{ color: 'var(--primary-text)' }}>
            <CalendarPlus size={18} strokeWidth={1.9} aria-hidden="true" />
          </span>
          <span className="mobile-sheet-action-text">
            <strong>Novo evento</strong>
            <span>Compromisso na agenda com horário</span>
          </span>
        </button>

        <button
          type="button"
          className="mobile-sheet-action"
          onClick={() => {
            onClose();
            openNewItemModal({
              isProject: false,
              reminderEnabled: Boolean(defaultDateStr),
              reminderAt: defaultDateStr ? `${defaultDateStr}T12:00` : undefined
            });
          }}
        >
          <span className="mobile-sheet-action-ico" style={{ color: 'var(--success)' }}>
            <CheckCircle2 size={18} strokeWidth={1.9} aria-hidden="true" />
          </span>
          <span className="mobile-sheet-action-text">
            <strong>Nova tarefa</strong>
            <span>Simples, com lembrete ou recorrência</span>
          </span>
        </button>

        <button
          type="button"
          className="mobile-sheet-action"
          onClick={() => {
            onClose();
            openNewItemModal({
              isProject: true,
              reminderEnabled: Boolean(defaultDateStr),
              reminderAt: defaultDateStr ? `${defaultDateStr}T12:00` : undefined
            });
          }}
        >
          <span className="mobile-sheet-action-ico" style={{ color: 'var(--warning)' }}>
            <FolderKanban size={18} strokeWidth={1.9} aria-hidden="true" />
          </span>
          <span className="mobile-sheet-action-text">
            <strong>Novo projeto</strong>
            <span>Notas em Markdown, checklist e comentários</span>
          </span>
        </button>
      </div>
    </ModalDialog>
  );
}
