import { useState } from 'react';
import { Clock, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from '../modals/ModalDialog';
import { DateTimePicker } from './DateTimePicker';
import { QuickTimeChips } from './QuickTimeChips';
import { toDateStr } from '../../utils/dates';

export interface ReminderModalProps {
  open: boolean;
  onClose: () => void;
  /** Título mostrado no cabeçalho. Padrão: "Editar lembrete" */
  title?: string;
  /** Item (tarefa ou projeto) ou evento com os campos de lembrete */
  reminderEnabled: boolean;
  reminderAt: string;
  reminderAllDay?: boolean;
  /** Callback de salvamento. Recebe (reminderEnabled, reminderAt, reminderAllDay) */
  onSave: (
    reminderEnabled: boolean,
    reminderAt: string,
    reminderAllDay: boolean
  ) => void;
}

export function ReminderModal({
  open,
  onClose,
  title = 'Editar lembrete',
  reminderEnabled,
  reminderAt,
  reminderAllDay = false,
  onSave
}: ReminderModalProps) {
  const { notify } = useWorkspace();
  const initialValue = reminderEnabled && reminderAt ? reminderAt : toDateStr(new Date()) + 'T12:00';
  const [value, setValue] = useState(initialValue);
  const [allDay, setAllDay] = useState(reminderAllDay);
  const [enabled, setEnabled] = useState(reminderEnabled);

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      ariaLabelledBy="reminder-modal-title"
      boxClassName="modal-box sm"
    >
      <div className="modal-header">
        <h2 id="reminder-modal-title" className="modal-title">{title}</h2>
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm"
          aria-label="Fechar modal"
          onClick={onClose}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--fg-2)' }}>
          {enabled
            ? `Nova data e hora <strong>${value.slice(0, 16).replace('T', ' ')}</strong>`
            : 'Definir data e hora para este item:'}
        </p>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.875rem' }}>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          <span>Lembrete ativo</span>
        </label>
        <DateTimePicker
          weekStartsOn={0}
          mode="datetime"
          value={value}
          onChange={(val) => setValue(val)}
        />
        <QuickTimeChips
          selectedDate={value.slice(0, 10)}
          selectedTime={value.slice(11, 16)}
          onSelect={(sel) => setValue(sel.iso)}
        />
        <button
          type="button"
          className="gc-sub-action"
          style={{ marginTop: 4 }}
          onClick={() => {
            setValue('');
            setAllDay(false);
          }}
        >
          Sem data e horário
        </button>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!enabled && !value}
            onClick={() => {
              if (enabled && value) {
                onSave(true, value, allDay);
              } else if (!enabled) {
                onSave(false, '', false);
              }
              onClose();
            }}
          >
            {enabled ? 'Salvar' : 'Remover lembrete'}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
