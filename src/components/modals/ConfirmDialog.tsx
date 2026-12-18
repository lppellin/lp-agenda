import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Trash2, X } from 'lucide-react';
import { ModalDialog } from './ModalDialog';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  itemName?: ReactNode;
  hint?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  busyLabel?: string;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}

export function ConfirmDialog({
  open,
  title,
  itemName,
  hint = 'Você ainda poderá desfazer logo depois.',
  confirmLabel = 'Excluir',
  cancelLabel = 'Cancelar',
  busyLabel,
  onConfirm,
  onClose
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const bodyId = useId();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setBusy(false);
  }, [open]);

  const handleConfirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      ariaLabelledBy={titleId}
      ariaDescribedBy={itemName ? bodyId : undefined}
      boxClassName="modal-box sm confirm-modal"
      initialFocusRef={cancelRef}
    >
      <div className="modal-header">
        <h2 id={titleId} className="modal-title">
          {title}
        </h2>
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm"
          aria-label="Fechar modal"
          disabled={busy}
          onClick={onClose}
        >
          <X size={16} strokeWidth={1.75} stroke="currentColor" aria-hidden="true" />
        </button>
      </div>

      <div className="modal-body">
        {itemName && (
          <p id={bodyId} className="confirm-name" style={{ margin: 0 }}>
            {itemName}
          </p>
        )}
        <p className="confirm-hint" style={{ margin: 0 }}>{hint}</p>
      </div>

      <div className="modal-footer">
        <button
          ref={cancelRef}
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={busy}
          onClick={onClose}
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          className="btn btn-sm confirm-danger"
          disabled={busy}
          onClick={() => void handleConfirm()}
        >
          <Trash2 size={14} strokeWidth={1.75} stroke="currentColor" aria-hidden="true" />
          <span>{busyLabel ?? confirmLabel}</span>
        </button>
      </div>
    </ModalDialog>
  );
}