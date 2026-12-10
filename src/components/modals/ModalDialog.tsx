import React, { useEffect, useRef } from 'react';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  ariaLabelledBy?: string;
  ariaLabel?: string;
  dialogClassName?: string;
  boxClassName?: string;
  boxStyle?: React.CSSProperties;
  children: React.ReactNode;
}

export function ModalDialog({
  open,
  onClose,
  ariaLabelledBy,
  ariaLabel,
  dialogClassName = 'modal-dialog',
  boxClassName = 'modal-box',
  boxStyle,
  children
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (open) {
      if (!triggerRef.current && document.activeElement instanceof HTMLElement) {
        triggerRef.current = document.activeElement;
      }
      if (dialog && !dialog.open) {
        dialog.showModal();
      }
      return () => {
        if (dialog?.open) {
          dialog.close();
        }
        if (triggerRef.current && document.contains(triggerRef.current)) {
          const el = triggerRef.current;
          triggerRef.current = null;
          requestAnimationFrame(() => el.focus());
        } else {
          triggerRef.current = null;
        }
      };
    }

    if (dialog?.open) {
      dialog.close();
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className={dialogClassName}
      aria-labelledby={ariaLabelledBy}
      aria-label={ariaLabel}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          onClose();
        }
      }}
    >
      <div className={boxClassName} style={boxStyle} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </dialog>
  );
}
