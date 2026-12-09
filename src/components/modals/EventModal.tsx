import { useEffect, useRef, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { COLOR_PALETTE, type CalendarEvent } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from './ModalDialog';
import { uid } from '../../utils/dates';

export function EventModal() {
  const {
    events,
    editingEventId,
    newEventDate,
    closeEventModal,
    saveEvent,
    deleteEvent,
    notify
  } = useWorkspace();

  const isOpen = editingEventId !== null || newEventDate !== null;
  const isNew = editingEventId === null && newEventDate !== null;
  const [draft, setDraft] = useState<CalendarEvent | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setDraft(null);
      return;
    }
    if (editingEventId) {
      const existing = events.find((e) => e.id === editingEventId);
      if (existing) setDraft({ ...existing });
    } else if (newEventDate) {
      setDraft({
        id: uid('ev'),
        title: '',
        description: '',
        date: newEventDate,
        startTime: '10:00',
        endTime: '11:00',
        allDay: false,
        color: '#2563eb'
      });
      setTimeout(() => titleRef.current?.focus(), 30);
    }
  }, [isOpen, editingEventId, newEventDate, events]);

  if (!isOpen || !draft) return null;

  const handleSave = async () => {
    if (!draft.title.trim()) {
      notify('Informe o título do evento', undefined, 'error');
      titleRef.current?.focus();
      return;
    }
    await saveEvent({ ...draft, title: draft.title.trim() }, isNew);
    closeEventModal();
  };

  const handleDelete = async () => {
    await deleteEvent(draft.id);
    closeEventModal();
  };

  return (
    <ModalDialog
      open={isOpen}
      onClose={closeEventModal}
      ariaLabelledBy="event-modal-title"
      boxClassName="modal-box"
      boxStyle={{ maxWidth: 500 }}
    >
      <div className="modal-header">
        <span id="event-modal-title" style={{ fontWeight: 600, fontSize: 14 }}>
          {isNew ? 'Novo Evento na Agenda' : 'Editar Evento'}
        </span>
        <button
          type="button"
          className="btn btn-icon btn-sm"
          style={{ border: 0 }}
          aria-label="Fechar modal"
          onClick={closeEventModal}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <label htmlFor="event-title-input" style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 6 }}>
            Título do Evento
          </label>
          <input
            id="event-title-input"
            ref={titleRef}
            type="text"
            className="input"
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            placeholder="Ex: Reunião de planejamento"
          />
        </div>

        <div className="event-time-grid">
          <div>
            <label htmlFor="event-date-input" style={{ display: 'block', fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>Data</label>
            <input
              id="event-date-input"
              type="date"
              className="input"
              value={draft.date}
              onChange={(e) => setDraft({ ...draft, date: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="event-start-input" style={{ display: 'block', fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>Início</label>
            <input
              id="event-start-input"
              type="time"
              className="input"
              disabled={draft.allDay}
              value={draft.startTime}
              onChange={(e) => setDraft({ ...draft, startTime: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="event-end-input" style={{ display: 'block', fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>Fim</label>
            <input
              id="event-end-input"
              type="time"
              className="input"
              disabled={draft.allDay}
              value={draft.endTime}
              onChange={(e) => setDraft({ ...draft, endTime: e.target.value })}
            />
          </div>
        </div>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={draft.allDay}
            onChange={(e) => setDraft({ ...draft, allDay: e.target.checked })}
            style={{ accentColor: 'var(--primary)' }}
          />
          <span>Dia inteiro</span>
        </label>

        <div>
          <span style={{ display: 'block', fontSize: 11, color: 'var(--muted)', marginBottom: 6 }}>Cor</span>
          <div style={{ display: 'flex', gap: 8 }} role="group" aria-label="Cor do evento">
            {COLOR_PALETTE.map((c) => (
              <button
                key={c.hex}
                type="button"
                onClick={() => setDraft({ ...draft, color: c.hex })}
                aria-label={`Cor ${c.name}`}
                aria-pressed={draft.color === c.hex}
                title={c.name}
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 999,
                  border: draft.color === c.hex ? '2px solid var(--fg)' : '2px solid transparent',
                  background: c.hex,
                  cursor: 'pointer'
                }}
              />
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="event-desc-input" style={{ display: 'block', fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>
            Descrição (Markdown)
          </label>
          <textarea
            id="event-desc-input"
            rows={3}
            className="textarea"
            value={draft.description}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            placeholder="Detalhes, pauta ou link…"
          />
        </div>
      </div>

      <div className="modal-footer">
        <div>
          {!isNew && (
            <button type="button" className="btn btn-danger btn-sm" onClick={handleDelete}>
              <Trash2 size={14} aria-hidden="true" />
              <span>Excluir</span>
            </button>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-sm" onClick={closeEventModal}>Cancelar</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleSave}>Salvar</button>
        </div>
      </div>
    </ModalDialog>
  );
}
