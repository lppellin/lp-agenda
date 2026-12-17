import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Trash2, X } from 'lucide-react';
import { ModalDialog } from './ModalDialog';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Excluir',
  cancelLabel = 'Cancelar',
  onConfirm,
  onClose
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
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
      boxClassName="modal-box sm"
      initialFocusRef={cancelRef}
    >
      <div className="modal-header">
        <h2 id={titleId} className="modal-title danger">
          {title}
        </h2>
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm"
          aria-label="Fechar modal"
          disabled={busy}
          onClick={onClose}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <p style={{ margin: 0, fontSize: '0.8125rem', lineHeight: 1.5 }}>
          {description ?? 'Tem certeza que deseja excluir? Você ainda poderá desfazer logo depois.'}
        </p>
      </div>

      <div className="modal-footer" style={{ justifyContent: 'flex-end', gap: 8 }}>
        <button
          ref={cancelRef}
          type="button"
          className="btn btn-sm"
          disabled={busy}
          onClick={onClose}
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          className="btn btn-danger btn-sm"
          disabled={busy}
          onClick={() => void handleConfirm()}
        >
          <Trash2 size={14} aria-hidden="true" />
          <span>{confirmLabel}</span>
        </button>
      </div>
    </ModalDialog>
  );
}
