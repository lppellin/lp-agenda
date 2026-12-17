import { useEffect, useRef, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { COLOR_PALETTE } from '../../../shared/types';
import { ModalDialog } from './ModalDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { ColorSwatchPicker } from '../ui/ColorSwatchPicker';
import { usePresence } from '../../utils/usePresence';

interface SimpleListModalProps {
  open: boolean;
  title: string;
  placeholder: string;
  submitLabel?: string;
  initialName?: string;
  initialColor?: string;
  defaultColor?: string;
  colorLabel?: string;
  allowEmptyDefault?: boolean;
  showColor?: boolean;
  checkboxLabel?: string;
  checkboxHelp?: string;
  initialChecked?: boolean;
  onClose: () => void;
  onSubmit: (name: string, color: string, checked: boolean) => void;
  onDelete?: () => void;
  deleteLabel?: string;
}

export function SimpleListModal({
  open,
  title,
  placeholder,
  submitLabel = 'Criar',
  initialName = '',
  initialColor = '#2563eb',
  defaultColor,
  colorLabel = 'Cor',
  allowEmptyDefault = false,
  showColor = true,
  checkboxLabel,
  checkboxHelp,
  initialChecked = false,
  onClose,
  onSubmit,
  onDelete,
  deleteLabel = 'Excluir'
}: SimpleListModalProps) {
  const resolvedDefaultColor =
    defaultColor || (allowEmptyDefault ? 'var(--surface-quiet)' : initialColor || COLOR_PALETTE[0]?.hex || '#2563eb');
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const [checked, setChecked] = useState(initialChecked);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { mounted } = usePresence(open, 170);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setColor(initialColor);
      setChecked(initialChecked);
      setConfirmDeleteOpen(false);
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

          {showColor && (
            <div>
              <div style={{ marginBottom: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>
                  {colorLabel}
                </span>
              </div>
              <ColorSwatchPicker
                value={color}
                onChange={setColor}
                ariaLabel={colorLabel}
                defaultOption={{
                  label: 'Padrão',
                  color: resolvedDefaultColor,
                  hex: allowEmptyDefault ? '' : resolvedDefaultColor
                }}
              />
            </div>
          )}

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

        <div className="modal-footer" style={{ justifyContent: onDelete ? 'space-between' : 'flex-end' }}>
          {onDelete && (
            <button
              type="button"
              className="btn btn-sm"
              style={{ color: 'var(--error-text)' }}
              onClick={() => setConfirmDeleteOpen(true)}
            >
              <Trash2 size={14} aria-hidden="true" />
              {deleteLabel}
            </button>
          )}
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="btn btn-sm" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary btn-sm" data-save-shortcut="primary">{submitLabel}</button>
          </div>
        </div>
      </form>

      {onDelete && (
        <ConfirmDialog
          open={confirmDeleteOpen}
          title={`${deleteLabel}?`}
          description={
            <>
              Tem certeza que deseja excluir <strong>{initialName || name || 'este item'}</strong>? Você ainda
              poderá desfazer logo depois.
            </>
          }
          confirmLabel={deleteLabel}
          onConfirm={() => {
            onDelete();
            setConfirmDeleteOpen(false);
            onClose();
          }}
          onClose={() => setConfirmDeleteOpen(false)}
        />
      )}
    </ModalDialog>
  );
}
