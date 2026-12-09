import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { COLOR_PALETTE } from '../../../shared/types';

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
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box sm" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span style={{ fontWeight: 600, fontSize: 14 }}>{title}</span>
          <button type="button" className="btn btn-icon btn-sm" style={{ border: 0 }} onClick={onClose}>
            <X size={16} />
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
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 6 }}>
                Nome
              </label>
              <input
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
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 6 }}>
                Cor
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                {COLOR_PALETTE.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setColor(c.hex)}
                    title={c.name}
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 999,
                      border: color === c.hex ? '2px solid var(--fg)' : '2px solid transparent',
                      background: c.hex,
                      cursor: 'pointer'
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="modal-footer" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-sm" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary btn-sm">{submitLabel}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
