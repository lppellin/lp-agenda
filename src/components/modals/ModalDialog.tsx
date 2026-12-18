import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { usePresence } from '../../utils/usePresence';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  ariaLabelledBy?: string;
  ariaDescribedBy?: string;
  ariaLabel?: string;
  dialogClassName?: string;
  boxClassName?: string;
  boxStyle?: React.CSSProperties;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}

export function ModalDialog({
  open,
  onClose,
  ariaLabelledBy,
  ariaDescribedBy,
  ariaLabel,
  dialogClassName = 'modal-dialog',
  boxClassName = 'modal-box',
  boxStyle,
  initialFocusRef,
  children
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const prevOpenRef = useRef(false);
  const isDrawer = dialogClassName.includes('drawer-right');
  const { mounted, state } = usePresence(open, isDrawer ? 200 : 160);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;

    if (mounted) {
      if (open && !triggerRef.current && document.activeElement instanceof HTMLElement) {
        triggerRef.current = document.activeElement;
      }
      if (dialog && !dialog.open) {
        dialog.showModal();
      }
      // Focus after showModal() synchronously inside the tap/flushSync commit so iOS/Android open the keyboard
      if (justOpened && initialFocusRef?.current) {
        initialFocusRef.current.focus();
      }
    } else if (dialog?.open) {
      dialog.close();
    }
  }, [mounted, open, initialFocusRef]);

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
      aria-describedby={ariaDescribedBy}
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
