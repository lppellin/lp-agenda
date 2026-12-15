import { CalendarClock, CheckCircle2, Pencil, Star, Trash2, X } from 'lucide-react';
import type { TaskItem } from '../../../shared/types';
import { ModalDialog } from '../modals/ModalDialog';

interface MobileTaskActionsSheetProps {
  item: TaskItem | null;
  onClose: () => void;
  onToggleComplete: (item: TaskItem) => void;
  onPostponeTomorrow: (item: TaskItem) => void;
  onToggleStar: (item: TaskItem) => void;
  onEditDetails: (item: TaskItem) => void;
  onDelete: (item: TaskItem) => void;
}

export function MobileTaskActionsSheet({
  item,
  onClose,
  onToggleComplete,
  onPostponeTomorrow,
  onToggleStar,
  onEditDetails,
  onDelete
}: MobileTaskActionsSheetProps) {
  return (
    <ModalDialog
      open={Boolean(item)}
      onClose={onClose}
      ariaLabel={item ? `Ações para ${item.title}` : 'Ações da tarefa'}
      boxClassName="modal-box m2-action-sheet"
    >
      {item && (
        <>
          <div className="m2-sheet-handle" aria-hidden="true" />
          <div className="modal-header">
            <h2 className="modal-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {item.title}
            </h2>
            <button type="button" className="btn btn-icon btn-ghost" aria-label="Fechar" onClick={onClose}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="modal-body m2-action-list">
            <button
              type="button"
              className="m2-action-row"
              onClick={() => {
                onToggleComplete(item);
                onClose();
              }}
            >
              <span>{item.completed ? 'Reabrir tarefa' : 'Concluir tarefa'}</span>
              <CheckCircle2 size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="m2-action-row"
              onClick={() => {
                onPostponeTomorrow(item);
                onClose();
              }}
            >
              <span>Adiar para amanhã (09:00)</span>
              <CalendarClock size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="m2-action-row"
              onClick={() => {
                onToggleStar(item);
                onClose();
              }}
            >
              <span>{item.starred ? 'Remover dos favoritos' : 'Favoritar'}</span>
              <Star size={18} fill={item.starred ? 'currentColor' : 'none'} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="m2-action-row"
              onClick={() => {
                onClose();
                onEditDetails(item);
              }}
            >
              <span>Editar detalhes</span>
              <Pencil size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="m2-action-row danger"
              onClick={() => {
                onDelete(item);
                onClose();
              }}
            >
              <span>Excluir tarefa</span>
              <Trash2 size={18} aria-hidden="true" />
            </button>
          </div>
        </>
      )}
    </ModalDialog>
  );
}
