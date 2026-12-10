import { useEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { COLOR_PALETTE } from '../../../shared/types';
import { ModalDialog } from './ModalDialog';

interface SimpleListModalProps {
  open: boolean;
  title: string;
  placeholder: string;
  submitLabel?: string;
  initialName?: string;
  initialColor?: string;
  onClose: () => void;
  onSubmit: (name: string, color: string) => void;
}

export function SimpleListModal({
  open,
  title,
  placeholder,
  submitLabel = 'Criar',
  initialName = '',
  initialColor = '#2563eb',
  onClose,
  onSubmit
}: SimpleListModalProps) {
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setColor(initialColor);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open, initialName, initialColor]);

  if (!open) return null;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      ariaLabelledBy="simple-list-modal-title"
      boxClassName="modal-box sm"
    >
      <div className="modal-header">
        <span id="simple-list-modal-title" style={{ fontWeight: 600, fontSize: 14 }}>{title}</span>
        <button
          type="button"
          className="btn btn-icon btn-sm"
          style={{ border: 0 }}
          aria-label="Fechar modal"
          onClick={onClose}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          onSubmit(name.trim(), color);
          onClose();
        }}
      >
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label htmlFor="simple-list-name-input" style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 6 }}>
              Nome
            </label>
            <input
              id="simple-list-name-input"
              ref={inputRef}
              type="text"
              required
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={placeholder}
            />
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>
                Cor
              </span>
              {COLOR_PALETTE.find((c) => c.hex === color) && (
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                  {COLOR_PALETTE.find((c) => c.hex === color)?.name}
                </span>
              )}
            </div>
            <div className="event-swatches-row" role="group" aria-label="Cor">
              {COLOR_PALETTE.map((c) => {
                const selected = color === c.hex;
                return (
                  <button
                    key={c.hex}
                    type="button"
                    className="event-swatch"
                    onClick={() => setColor(c.hex)}
                    aria-label={`Cor ${c.name}`}
                    aria-pressed={selected}
                    title={c.name}
                    style={{ background: c.hex }}
                  >
                    {selected && <Check size={14} strokeWidth={2.75} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="modal-footer" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-sm" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn btn-primary btn-sm">{submitLabel}</button>
        </div>
      </form>
    </ModalDialog>
  );
}
