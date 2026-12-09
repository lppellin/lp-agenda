import { useEffect, useRef, useState } from 'react';
import { Calendar, Check, Trash2, X } from 'lucide-react';
import { COLOR_PALETTE, type CalendarEvent } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from './ModalDialog';
import { addHoursToTime, getTimeSuggestionChips, uid } from '../../utils/dates';

function parseTimeToMinutes(timeStr: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function formatDuration(startTime: string, endTime: string): string | null {
  const start = parseTimeToMinutes(startTime);
  const end = parseTimeToMinutes(endTime);
  if (start === null || end === null || end <= start) return null;
  const diff = end - start;
  const hrs = Math.floor(diff / 60);
  const mins = diff % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h${String(mins).padStart(2, '0')}`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins} min`;
}

export function EventModal() {
  const {
    events,
    editingEventId,
    newEventDate,
    closeEventModal,
    saveEvent,
    deleteEvent
  } = useWorkspace();

  const isOpen = editingEventId !== null || newEventDate !== null;
  const isNew = editingEventId === null && newEventDate !== null;

  const [draft, setDraft] = useState<CalendarEvent | null>(null);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [timeError, setTimeError] = useState<string | null>(null);

  const titleRef = useRef<HTMLInputElement>(null);
  const endTimeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setDraft(null);
      setTitleError(null);
      setTimeError(null);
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
    setTitleError(null);
    setTimeError(null);
  }, [isOpen, editingEventId, newEventDate, events]);

  if (!isOpen || !draft) return null;

  const timeChips = getTimeSuggestionChips();
  const durationLabel = !draft.allDay ? formatDuration(draft.startTime, draft.endTime) : null;
  const selectedColor = COLOR_PALETTE.find((c) => c.hex === draft.color);

  const handleStartTimeChange = (nextStart: string) => {
    const nextEnd = nextStart ? addHoursToTime(nextStart, 1) : draft.endTime;
    setDraft({
      ...draft,
      startTime: nextStart,
      endTime: nextEnd
    });
    setTimeError(null);
  };

  const handleEndTimeChange = (nextEnd: string) => {
    setDraft({ ...draft, endTime: nextEnd });
    const startMins = parseTimeToMinutes(draft.startTime);
    const endMins = parseTimeToMinutes(nextEnd);
    if (startMins !== null && endMins !== null && endMins <= startMins) {
      setTimeError('O horário final precisa ser posterior ao início.');
    } else {
      setTimeError(null);
    }
  };

  const handleSave = async () => {
    if (!draft.title.trim()) {
      setTitleError('Informe um nome para o evento.');
      titleRef.current?.focus();
      return;
    }
    if (!draft.allDay) {
      const startMins = parseTimeToMinutes(draft.startTime);
      const endMins = parseTimeToMinutes(draft.endTime);
      if (startMins !== null && endMins !== null && endMins <= startMins) {
        setTimeError('O horário final precisa ser posterior ao início.');
        endTimeRef.current?.focus();
        return;
      }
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
      boxClassName="modal-box event-modal-box"
    >
      {/* HEADER */}
      <div className="modal-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <Calendar size={15} color="var(--muted)" aria-hidden="true" />
          <h2 id="event-modal-title" className="item-modal-subtitle" style={{ color: 'var(--fg)', fontWeight: 600 }}>
            {isNew ? 'Novo evento' : 'Editando evento'}
          </h2>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm"
          aria-label="Fechar modal"
          onClick={closeEventModal}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      {/* BODY */}
      <div className="event-modal-body">
        {/* Hero Title */}
        <div>
          <div className="item-hero-row">
            <span className="event-color-dot" style={{ background: draft.color }} aria-hidden="true" />
            <input
              id="event-title-input"
              ref={titleRef}
              type="text"
              className="item-hero-input"
              aria-label="Nome do evento"
              aria-invalid={Boolean(titleError)}
              aria-describedby={titleError ? 'event-title-error' : undefined}
              value={draft.title}
              onChange={(e) => {
                setDraft({ ...draft, title: e.target.value });
                if (titleError && e.target.value.trim()) {
                  setTitleError(null);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  void handleSave();
                }
              }}
              placeholder="Ex.: Reunião de planejamento…"
            />
          </div>
          {titleError && (
            <p id="event-title-error" className="item-field-error" style={{ marginLeft: 26 }} role="alert">
              {titleError}
            </p>
          )}
        </div>

        {/* When / Schedule Card */}
        <div className="event-when-card">
          <div className="event-when-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="item-modal-aside-heading">Quando</span>
              {durationLabel && <span className="event-duration-pill">{durationLabel}</span>}
            </div>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                fontSize: '0.75rem',
                fontWeight: 500,
                color: 'var(--muted)',
                cursor: 'pointer'
              }}
            >
              <span>Dia inteiro</span>
              <button
                type="button"
                role="switch"
                className="item-switch"
                aria-checked={draft.allDay}
                aria-label="Evento de dia inteiro"
                onClick={() => {
                  setDraft({ ...draft, allDay: !draft.allDay });
                  setTimeError(null);
                }}
              >
                <span className="item-switch-thumb" aria-hidden="true" />
              </button>
            </label>
          </div>

          <div className={draft.allDay ? undefined : 'event-time-grid'}>
            <div>
              <label htmlFor="event-date-input" className="item-field-label">Data</label>
              <input
                id="event-date-input"
                type="date"
                className="input mono"
                value={draft.date}
                onChange={(e) => setDraft({ ...draft, date: e.target.value })}
              />
            </div>

            {!draft.allDay && (
              <>
                <div>
                  <label htmlFor="event-start-input" className="item-field-label">Início</label>
                  <input
                    id="event-start-input"
                    type="time"
                    className="input mono"
                    value={draft.startTime}
                    onChange={(e) => handleStartTimeChange(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="event-end-input" className="item-field-label">Fim</label>
                  <input
                    id="event-end-input"
                    ref={endTimeRef}
                    type="time"
                    className="input mono"
                    aria-invalid={Boolean(timeError)}
                    aria-describedby={timeError ? 'event-time-error' : undefined}
                    value={draft.endTime}
                    onChange={(e) => handleEndTimeChange(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>

          {timeError && (
            <p id="event-time-error" style={{ margin: 0, fontSize: '0.75rem', color: 'var(--error-text)' }} role="alert">
              {timeError}
            </p>
          )}

          <div className="item-chips-wrap" role="group" aria-label="Sugestões rápidas de horário">
            {timeChips.map((chip) => {
              const active = !draft.allDay && draft.date === chip.date && draft.startTime === chip.time;
              return (
                <button
                  key={chip.id}
                  type="button"
                  className={`time-chip ${active ? 'active' : ''}`}
                  aria-pressed={active}
                  title={chip.title}
                  onClick={() => {
                    setDraft({
                      ...draft,
                      date: chip.date,
                      startTime: chip.time,
                      endTime: chip.endTime,
                      allDay: false
                    });
                    setTimeError(null);
                  }}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Color Swatches */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span className="item-field-label" style={{ marginBottom: 0 }}>Cor</span>
            {selectedColor && (
              <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>{selectedColor.name}</span>
            )}
          </div>
          <div className="event-swatches-row" role="group" aria-label="Cor do evento">
            {COLOR_PALETTE.map((c) => {
              const selected = draft.color === c.hex;
              return (
                <button
                  key={c.hex}
                  type="button"
                  className="event-swatch"
                  onClick={() => setDraft({ ...draft, color: c.hex })}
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

        {/* Description */}
        <div>
          <label htmlFor="event-desc-input" className="item-field-label">
            Descrição
          </label>
          <textarea
            id="event-desc-input"
            rows={3}
            className="textarea"
            style={{ fontFamily: 'var(--font-sans)' }}
            value={draft.description}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            placeholder="Detalhes, pauta ou link…"
          />
        </div>
      </div>

      {/* FOOTER */}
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
          <button type="button" className="btn btn-sm" onClick={closeEventModal}>
            Cancelar
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleSave}>
            {isNew ? 'Criar evento' : 'Salvar alterações'}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
