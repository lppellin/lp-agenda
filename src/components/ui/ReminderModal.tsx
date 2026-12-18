import { useLayoutEffect, useState } from 'react';
import { Clock, Trash2, X } from 'lucide-react';
import { ModalDialog } from '../modals/ModalDialog';
import { DateTimePicker } from './DateTimePicker';
import { QuickTimeChips } from './QuickTimeChips';
import { toDateStr } from '../../utils/dates';

const DEFAULT_TIME = '12:00';

function defaultDateTime(): string {
  return `${toDateStr(new Date())}T${DEFAULT_TIME}`;
}

function normalizeDateTime(raw: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/.exec(raw || '');
  if (!match) return defaultDateTime();
  return `${match[1]}T${match[2] || DEFAULT_TIME}`;
}

export interface ReminderModalProps {
  open: boolean;
  onClose: () => void;
  /** Título mostrado no cabeçalho. Padrão: "Editar lembrete" */
  title?: string;
  /** Texto do item exibido acima das opções (etapa ou título da tarefa) */
  itemText?: string;
  /** Item (tarefa, projeto ou etapa) com os campos de lembrete */
  reminderEnabled: boolean;
  reminderAt: string;
  reminderAllDay?: boolean;
  weekStartsOn?: 0 | 1;
  /** Callback de salvamento. Recebe (reminderEnabled, reminderAt, reminderAllDay) */
  onSave: (
    reminderEnabled: boolean,
    reminderAt: string,
    reminderAllDay: boolean
  ) => void;
  /** Remove um lembrete existente. O pai decide confirmação/Desfazer e fechamento. */
  onRemove?: () => void;
}

export function ReminderModal({
  open,
  onClose,
  title = 'Editar lembrete',
  itemText,
  reminderEnabled,
  reminderAt,
  reminderAllDay = false,
  weekStartsOn = 0,
  onSave,
  onRemove
}: ReminderModalProps) {
  const [value, setValue] = useState(() =>
    normalizeDateTime(reminderEnabled && reminderAt ? reminderAt : defaultDateTime())
  );
  const [allDay, setAllDay] = useState(Boolean(reminderEnabled && reminderAt && reminderAllDay));
  const [hadReminder, setHadReminder] = useState(Boolean(reminderEnabled && reminderAt));

  useLayoutEffect(() => {
    if (!open) return;
    const hasReminder = Boolean(reminderEnabled && reminderAt);
    setValue(normalizeDateTime(hasReminder ? reminderAt : defaultDateTime()));
    setAllDay(Boolean(hasReminder && reminderAllDay));
    setHadReminder(hasReminder);
  }, [open, reminderEnabled, reminderAt, reminderAllDay]);

  const datePart = value.slice(0, 10);
  const timePart = value.slice(11, 16) || DEFAULT_TIME;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      ariaLabelledBy="reminder-modal-title"
      boxClassName="modal-box sm reminder-modal-box"
    >
      <div className="modal-header reminder-modal-header">
        <h2 id="reminder-modal-title" className="modal-title">
          <Clock size={16} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
          {title}
        </h2>
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm"
          aria-label="Fechar modal"
          onClick={onClose}
        >
          <X size={16} strokeWidth={1.75} absoluteStrokeWidth aria-hidden="true" />
        </button>
      </div>

      <div className="modal-body reminder-modal-body">
        {itemText && <p className="reminder-modal-item">{itemText}</p>}

        <div className="reminder-modal-picker-group">
          <DateTimePicker
            weekStartsOn={weekStartsOn}
            mode={allDay ? 'date' : 'datetime'}
            value={allDay ? datePart : `${datePart}T${timePart}`}
            onChange={(nextVal) => {
              if (!nextVal) return;
              if (allDay) {
                setValue(`${nextVal.slice(0, 10)}T${timePart}`);
              } else {
                setValue(normalizeDateTime(nextVal));
              }
            }}
          />
          <QuickTimeChips
            selectedDate={datePart}
            selectedTime={timePart}
            allDay={allDay}
            onSelect={(selection) => {
              setValue(selection.iso);
              setAllDay(false);
            }}
          />
        </div>

        <label className="reminder-modal-option-row">
          <span className="reminder-modal-allday-label">Dia inteiro</span>
          <button
            type="button"
            role="switch"
            aria-checked={allDay}
            aria-label="Dia inteiro"
            className="reminder-switch"
            onClick={() => setAllDay((prev) => !prev)}
          >
            <span className="reminder-switch-thumb" aria-hidden="true" />
          </button>
        </label>
      </div>

      <div className="modal-footer reminder-modal-footer">
        {hadReminder && onRemove && (
          <button
            type="button"
            className="btn btn-ghost btn-sm reminder-modal-remove"
            aria-label="Remover lembrete"
            onClick={onRemove}
          >
            <Trash2 size={14} strokeWidth={1.75} absoluteStrokeWidth aria-hidden="true" />
            <span>Remover</span>
          </button>
        )}
        <div className="reminder-modal-actions">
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
            disabled={!value}
            onClick={() => {
              onSave(true, `${datePart}T${timePart}`, allDay);
              onClose();
            }}
          >
            Salvar
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
