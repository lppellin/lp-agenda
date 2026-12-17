import { useState } from 'react';
import { Clock, X } from 'lucide-react';
import type { CalendarEvent, RecurrenceEditScope } from '../../../shared/types';
import { isRecurringEvent } from '../../utils/recurrence';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from './ModalDialog';
import { DateTimePicker } from '../ui/DateTimePicker';
import { QuickTimeChips } from '../ui/QuickTimeChips';
import { addHoursToTime, toDateStr } from '../../utils/dates';

export interface EventQuickEditSheetProps {
  open: boolean;
  onClose: () => void;
  event: CalendarEvent;
  occurrenceDate?: string;
  onSave: (draft: CalendarEvent, scope: RecurrenceEditScope) => void;
  onDelete: (scope: RecurrenceEditScope) => void;
}

export function EventQuickEditSheet({
  open,
  onClose,
  event,
  occurrenceDate,
  onSave,
  onDelete
}: EventQuickEditSheetProps) {
  const { notify } = useWorkspace();
  const [draft, setDraft] = useState<CalendarEvent>({
    ...event,
    date: occurrenceDate || event.date,
    endDate:
      event.endDate && event.endDate > (occurrenceDate || event.date)
        ? occurrenceDate || event.endDate
        : event.endDate || ''
  });
  const [recurringScope, setRecurringScope] = useState<RecurrenceEditScope>('single');
  const [showScope, setShowScope] = useState(false);
  const [saving, setSaving] = useState(false);

  const isExistingRecurring = isRecurringEvent(draft);

  const handleSave = async () => {
    const cleanedDraft: CalendarEvent = { ...draft };
    if (cleanedDraft.endDate && cleanedDraft.endDate < cleanedDraft.date) {
      cleanedDraft.endDate = cleanedDraft.date;
    }
    setSaving(true);
    try {
      const scope = isExistingRecurring && showScope ? recurringScope : 'single';
      onSave(cleanedDraft, scope);
    } finally {
      setSaving(false);
    }
    onClose();
  };

  const handleDelete = async () => {
    const scope = isExistingRecurring && showScope ? recurringScope : 'single';
    onDelete(scope);
    onClose();
  };

  if (!open) return null;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      ariaLabelledBy="event-quick-edit-title"
      boxClassName="modal-box sm"
    >
      <div className="modal-header">
        <h2 id="event-quick-edit-title" className="modal-title">Editar data e hora</h2>
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm"
          aria-label="Fechar"
          onClick={onClose}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <DateTimePicker
          weekStartsOn={0}
          mode="datetime"
          value={`${draft.date}T${draft.startTime}`}
          onChange={(val) => {
            const [date, time] = val.split('T');
            const nextEndTime = time && time !== draft.startTime ? addHoursToTime(time, 1) : draft.endTime;
            setDraft({
              ...draft,
              date,
              startTime: time || draft.startTime,
              endTime: nextEndTime || draft.endTime
            });
          }}
        />
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.875rem' }}>
          <input
            type="checkbox"
            checked={draft.allDay}
            onChange={(e) => {
              setDraft({ ...draft, allDay: e.target.checked });
            }}
          />
          <span>Dia inteiro</span>
        </label>
        {!draft.allDay && (
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: '0.8125rem', color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                Início
              </label>
              <input
                type="time"
                value={draft.startTime}
                onChange={(e) => {
                  setDraft({ ...draft, startTime: e.target.value });
                }}
                className="time-input"
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: '0.8125rem', color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                Término
              </label>
              <input
                type="time"
                value={draft.endTime}
                onChange={(e) => {
                  setDraft({ ...draft, endTime: e.target.value });
                }}
                className="time-input"
              />
            </div>
          </div>
        )}
        {isExistingRecurring && (
          <>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.875rem' }}>
              <input
                type="checkbox"
                checked={showScope}
                onChange={(e) => setShowScope(e.target.checked)}
              />
              <span>Aplicar a:</span>
            </label>
            {showScope && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                <label style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.875rem' }}>
                  <input
                    type="radio"
                    name="event-scope"
                    value="single"
                    checked={recurringScope === 'single'}
                    onChange={() => setRecurringScope('single')}
                  />
                  <span>Este evento apenas</span>
                </label>
                <label style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.875rem' }}>
                  <input
                    type="radio"
                    name="event-scope"
                    value="following"
                    checked={recurringScope === 'following'}
                    onChange={() => setRecurringScope('following')}
                  />
                  <span>Este e os seguintes</span>
                </label>
                <label style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.875rem' }}>
                  <input
                    type="radio"
                    name="event-scope"
                    value="all"
                    checked={recurringScope === 'all'}
                    onChange={() => setRecurringScope('all')}
                  />
                  <span>Todos da série</span>
                </label>
              </div>
            )}
          </>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={saving}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={saving}
            onClick={handleSave}
          >
            {saving ? 'Salvando…' : 'Salvar'}
          </button>
          {isExistingRecurring && (
            <button
              type="button"
              className="btn btn-ghost btn-sm quick-action-danger"
              disabled={saving}
              onClick={handleDelete}
            >
              Excluir evento
            </button>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
