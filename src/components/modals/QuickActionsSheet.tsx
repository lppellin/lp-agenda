import { useState } from 'react';
import { AlertCircle, Clock, Star, Trash2, X } from 'lucide-react';
import type { RecurrenceEditScope } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from './ModalDialog';

export type QuickActionKind =
  | 'complete'
  | 'reopen'
  | 'favorite'
  | 'unfavorite'
  | 'reminder'
  | 'delete';

export interface QuickActionItem {
  kind: QuickActionKind;
  label: string;
  icon: React.ReactNode;
  tone?: 'default' | 'danger';
  /** Handler próprio desta ação. Quando presente, substitui o `onAction` do sheet. */
  onAction?: () => void;
}

export interface QuickActionsSheetProps {
  open: boolean;
  onClose: () => void;
  actions: QuickActionItem[];
  onAction?: (kind: QuickActionKind) => void;
  title?: string;
}

export function QuickActionsSheet({
  open,
  onClose,
  actions,
  onAction,
  title = 'Ações'
}: QuickActionsSheetProps) {
  const { notify } = useWorkspace();
  const [deleting, setDeleting] = useState(false);

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      ariaLabelledBy="quick-actions-title"
      boxClassName="modal-box sm"
    >
      <div className="modal-header">
        <h2 id="quick-actions-title" className="modal-title">{title}</h2>
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm"
          aria-label="Fechar"
          onClick={onClose}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="modal-body" style={{ padding: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {actions.map((action) => {
            const isDelete = action.kind === 'delete';
            return (
              <button
                key={action.kind}
                type="button"
                className={`btn btn-block btn-sm quick-action ${
                  action.tone === 'danger' || isDelete ? 'quick-action-danger' : ''
                } ${deleting && isDelete ? 'opacity-50 pointer-events-none' : ''}`}
                disabled={deleting && isDelete}
                onClick={() => {
                  if (isDelete) {
                    setDeleting(true);
                  }
                  action.onAction?.();
                  onAction?.(action.kind);
                }}
              >
                <span className="quick-action-icon" aria-hidden="true">{action.icon}</span>
                <span className="quick-action-label">{action.label}</span>
                {isDelete && (
                  <span className="quick-action-spinner" aria-hidden="true">
                    {deleting ? <Clock size={14} strokeWidth={2} /> : null}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </ModalDialog>
  );
}

export function buildTaskActions({
  completed,
  starred,
  onComplete,
  onFavorite,
  onReminder,
  onDelete
}: {
  completed: boolean;
  starred: boolean;
  onComplete: () => void;
  onFavorite: () => void;
  onReminder: () => void;
  onDelete: () => void;
}): QuickActionItem[] {
  return [
    {
      kind: 'complete',
      label: completed ? 'Reabrir tarefa' : 'Concluir tarefa',
      icon: completed ? <Clock size={18} strokeWidth={2.2} /> : <Star size={18} strokeWidth={2.2} />,
      onAction: onComplete
    },
    {
      kind: 'favorite',
      label: starred ? 'Remover dos favoritos' : 'Favoritar',
      icon: <Star size={18} strokeWidth={2.2} />,
      onAction: onFavorite
    },
    {
      kind: 'reminder',
      label: 'Editar lembrete',
      icon: <Clock size={18} strokeWidth={2.2} />,
      onAction: onReminder
    },
    {
      kind: 'delete',
      label: 'Excluir tarefa',
      icon: <Trash2 size={18} strokeWidth={2.2} />,
      tone: 'danger',
      onAction: onDelete
    }
  ];
}

export function buildEventActions({
  starred,
  onFavorite,
  onEditDateTime,
  onDelete
}: {
  starred: boolean;
  onFavorite: () => void;
  onEditDateTime: () => void;
  onDelete: (scope: RecurrenceEditScope) => void;
}): QuickActionItem[] {
  return [
    {
      kind: 'favorite',
      label: starred ? 'Remover dos favoritos' : 'Favoritar',
      icon: <Star size={18} strokeWidth={2.2} />,
      onAction: onFavorite
    },
    {
      kind: 'reminder',
      label: 'Editar data e hora',
      icon: <Clock size={18} strokeWidth={2.2} />,
      onAction: onEditDateTime
    },
    {
      kind: 'delete',
      label: 'Excluir evento',
      icon: <Trash2 size={18} strokeWidth={2.2} />,
      tone: 'danger',
      onAction: () => onDelete('single')
    }
  ];
}

export function buildChecklistItemActions({
  done,
  onDone,
  onReminder,
  onDelete
}: {
  done: boolean;
  onDone: () => void;
  onReminder: () => void;
  onDelete: () => void;
}): QuickActionItem[] {
  return [
    {
      kind: 'complete',
      label: done ? 'Reabrir item' : 'Concluir item',
      icon: done ? <Clock size={18} strokeWidth={2.2} /> : <Star size={18} strokeWidth={2.2} />,
      onAction: onDone
    },
    {
      kind: 'reminder',
      label: 'Editar lembrete',
      icon: <Clock size={18} strokeWidth={2.2} />,
      onAction: onReminder
    },
    {
      kind: 'delete',
      label: 'Excluir item',
      icon: <Trash2 size={18} strokeWidth={2.2} />,
      tone: 'danger',
      onAction: onDelete
    }
  ];
}
