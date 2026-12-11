import { useEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { COLOR_PALETTE } from '../../../shared/types';
import { ModalDialog } from './ModalDialog';
import { usePresence } from '../../utils/usePresence';

interface SimpleListModalProps {
  open: boolean;
  title: string;
  placeholder: string;
  submitLabel?: string;
  initialName?: string;
  initialColor?: string;
  checkboxLabel?: string;
  checkboxHelp?: string;
  initialChecked?: boolean;
  onClose: () => void;
  onSubmit: (name: string, color: string, checked: boolean) => void;
}

export function SimpleListModal({
  open,
  title,
  placeholder,
  submitLabel = 'Criar',
  initialName = '',
  initialColor = '#2563eb',
  checkboxLabel,
  checkboxHelp,
  initialChecked = false,
  onClose,
  onSubmit
}: SimpleListModalProps) {
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const [checked, setChecked] = useState(initialChecked);
  const inputRef = useRef<HTMLInputElement>(null);
  const { mounted } = usePresence(open, 170);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setColor(initialColor);
      setChecked(initialChecked);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open, initialName, initialColor, initialChecked]);

  if (!mounted) return null;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      ariaLabelledBy="simple-list-modal-title"
      boxClassName="modal-box sm"
    >
      <div className="modal-header">
        <h2 id="simple-list-modal-title" className="modal-title">{title}</h2>
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm"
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
          onSubmit(name.trim(), color, checked);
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

          {checkboxLabel && (
            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                padding: '8px 10px',
                borderRadius: 10,
                border: '1px solid var(--border)',
                background: 'var(--bg)',
                cursor: 'pointer'
              }}
            >
              <input
                type="checkbox"
                className="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
                style={{ marginTop: 2 }}
              />
              <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 13, fontWeight: 500 }}>{checkboxLabel}</span>
                {checkboxHelp && (
                  <span style={{ fontSize: 11, color: 'var(--muted)' }}>{checkboxHelp}</span>
                )}
              </span>
            </label>
          )}
        </div>

        <div className="modal-footer" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-sm" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn btn-primary btn-sm">{submitLabel}</button>
        </div>
      </form>
    </ModalDialog>
  );
}
