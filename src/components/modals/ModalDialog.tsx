import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { usePresence } from '../../utils/usePresence';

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
  const isDrawer = dialogClassName.includes('drawer-right');
  const { mounted, state } = usePresence(open, isDrawer ? 200 : 160);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;

    if (mounted) {
      if (open && !triggerRef.current && document.activeElement instanceof HTMLElement) {
        triggerRef.current = document.activeElement;
      }
      if (dialog && !dialog.open) {
        dialog.showModal();
      }
    } else if (dialog?.open) {
      dialog.close();
    }
  }, [mounted, open]);

  useEffect(() => {
    if (open) return;
    if (triggerRef.current && document.contains(triggerRef.current)) {
      const el = triggerRef.current;
      triggerRef.current = null;
      requestAnimationFrame(() => el.focus());
    } else {
      triggerRef.current = null;
    }
  }, [open]);

  if (!mounted) return null;

  return (
    <dialog
      ref={dialogRef}
      className={dialogClassName}
      data-state={state}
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
