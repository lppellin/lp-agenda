import { useEffect, useRef, useState } from 'react';
import { Calendar, Check, Repeat, Trash2, X } from 'lucide-react';
import { COLOR_PALETTE, type CalendarEvent, type RecurrenceEditScope, type RecurrenceFreq } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from './ModalDialog';
import { MarkdownEditor } from '../MarkdownEditor';
import { CustomSelect } from '../ui/CustomSelect';
import { DatePicker } from '../ui/DatePicker';
import { TimePicker } from '../ui/TimePicker';
import { addHoursToTime, getTimeSuggestionChips, uid } from '../../utils/dates';
import { addDaysToDateStr, diffDaysBetween, getEventSpanDays, isRecurringEvent, RECURRENCE_OPTIONS } from '../../utils/recurrence';
import { renderMarkdownToHtml } from '../../utils/markdown';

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
    isDemoMode,
    events,
    editingEventId,
    editingEventOccurrenceDate,
    newEventDate,
    closeEventModal,
    saveEvent,
    saveRecurringEvent,
    deleteEvent,
    deleteRecurringEvent
  } = useWorkspace();

  const isOpen = editingEventId !== null || newEventDate !== null;
  const isNew = editingEventId === null && newEventDate !== null;

  const [draft, setDraft] = useState<CalendarEvent | null>(null);
  const [isExistingRecurring, setIsExistingRecurring] = useState(false);
  const [occurrenceDate, setOccurrenceDate] = useState<string>('');
  const [pendingScopeAction, setPendingScopeAction] = useState<'save' | 'delete' | null>(null);
  const [selectedScope, setSelectedScope] = useState<RecurrenceEditScope>('single');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [timeError, setTimeError] = useState<string | null>(null);
  const [descDefaultMode, setDescDefaultMode] = useState<'edit' | 'preview'>('edit');

  const titleRef = useRef<HTMLInputElement>(null);
  const endTimeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setDraft(null);
      setIsExistingRecurring(false);
      setOccurrenceDate('');
      setPendingScopeAction(null);
      setTitleError(null);
      setTimeError(null);
      return;
    }
    if (editingEventId) {
      const existing = events.find((e) => e.id === editingEventId);
      if (existing) {
        const occ = editingEventOccurrenceDate || existing.date;
        const spanOffset =
          existing.endDate && existing.endDate > existing.date
            ? diffDaysBetween(existing.date, existing.endDate)
            : 0;
        const seriesId = existing.recurrenceParentId || existing.id;
        const hasLinkedSiblings = events.some(
          (e) => e.id !== existing.id && (e.id === seriesId || e.recurrenceParentId === seriesId)
        );
        const seriesFreq =
          (existing.recurrence && existing.recurrence !== 'none' ? existing.recurrence : undefined) ||
          (hasLinkedSiblings
            ? events.find((e) => (e.id === seriesId || e.recurrenceParentId === seriesId) && isRecurringEvent(e))?.recurrence
            : undefined) ||
          'none';
        setDraft({
          ...existing,
          date: occ,
          endDate: spanOffset > 0 ? addDaysToDateStr(occ, spanOffset) : '',
          recurrence: isRecurringEvent(existing) ? existing.recurrence : seriesFreq,
          recurrenceEnd: existing.recurrenceEnd || ''
        });
        setIsExistingRecurring(isRecurringEvent(existing) || hasLinkedSiblings);
        setOccurrenceDate(occ);
        setDescDefaultMode(existing.description.trim() ? 'preview' : 'edit');
      }
    } else if (newEventDate) {
      setDraft({
        id: uid('ev'),
        title: '',
        description: '',
        date: newEventDate,
        endDate: '',
        startTime: '10:00',
        endTime: '11:00',
        allDay: false,
        color: '#2563eb',
        recurrence: 'none',
        recurrenceEnd: '',
        recurrenceExceptions: []
      });
      setIsExistingRecurring(false);
      setOccurrenceDate(newEventDate);
      setDescDefaultMode('edit');
      setTimeout(() => titleRef.current?.focus(), 30);
    }
    setPendingScopeAction(null);
    setSelectedScope('single');
    setTitleError(null);
    setTimeError(null);
  }, [isOpen, editingEventId, editingEventOccurrenceDate, newEventDate, events]);

  if (!isOpen || !draft) return null;

  const timeChips = getTimeSuggestionChips();
  const spanDays = getEventSpanDays(draft);
  const isMultiDay = spanDays > 1;
  const durationLabel = isMultiDay
    ? `${spanDays} dias`
    : !draft.allDay
      ? formatDuration(draft.startTime, draft.endTime)
      : null;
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
    if (!isMultiDay) {
      const startMins = parseTimeToMinutes(draft.startTime);
      const endMins = parseTimeToMinutes(nextEnd);
      if (startMins !== null && endMins !== null && endMins <= startMins) {
        setTimeError('O horário final precisa ser posterior ao início.');
        return;
      }
    }
    setTimeError(null);
  };

  const handleSave = async () => {
    if (!draft.title.trim()) {
      setTitleError('Informe um nome para o evento.');
      titleRef.current?.focus();
      return;
    }
    if (draft.endDate && draft.endDate < draft.date) {
      setTimeError('A data final precisa ser igual ou posterior à data inicial.');
      return;
    }
    if (!draft.allDay && !isMultiDay) {
      const startMins = parseTimeToMinutes(draft.startTime);
      const endMins = parseTimeToMinutes(draft.endTime);
      if (startMins !== null && endMins !== null && endMins <= startMins) {
        setTimeError('O horário final precisa ser posterior ao início.');
        endTimeRef.current?.focus();
        return;
      }
    }
    const normalizedEndDate = draft.endDate && draft.endDate > draft.date ? draft.endDate : '';
    const cleanedDraft: CalendarEvent = { ...draft, title: draft.title.trim(), endDate: normalizedEndDate };
    if (!isNew && isExistingRecurring) {
      setDraft(cleanedDraft);
      setSelectedScope('single');
      setPendingScopeAction('save');
      return;
    }
    await saveEvent(cleanedDraft, isNew);
    closeEventModal();
  };

  const handleDelete = async () => {
    if (!isNew && isExistingRecurring) {
      setSelectedScope('single');
      setPendingScopeAction('delete');
      return;
    }
    await deleteEvent(draft.id);
    closeEventModal();
  };

  const handleConfirmScope = async () => {
    if (!pendingScopeAction || !editingEventId) return;
    if (pendingScopeAction === 'save') {
      await saveRecurringEvent(
        editingEventId,
        occurrenceDate || draft.date,
        { ...draft, title: draft.title.trim() },
        selectedScope
      );
    } else {
      await deleteRecurringEvent(editingEventId, occurrenceDate || draft.date, selectedScope);
    }
    setPendingScopeAction(null);
    closeEventModal();
  };

  const formattedOccDate = (occurrenceDate || draft.date).split('-').reverse().join('/');

  return (
    <>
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
            {isDemoMode ? 'Visualizando evento' : isNew ? 'Novo evento' : 'Editando evento'}
          </h2>
          {isDemoMode && <span className="badge" style={{ fontSize: 11 }}>Somente leitura</span>}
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
              readOnly={isDemoMode}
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
                disabled={isDemoMode}
                className="item-switch"
                aria-checked={draft.allDay}
                aria-label="Evento de dia inteiro"
                onClick={() => {
                  if (isDemoMode) return;
                  setDraft({ ...draft, allDay: !draft.allDay });
                  setTimeError(null);
                }}
              >
                <span className="item-switch-thumb" aria-hidden="true" />
              </button>
            </label>
          </div>

          <div className="form-grid-2">
            <div>
              <label htmlFor="event-date-input" className="item-field-label">Data início</label>
              <DatePicker
                id="event-date-input"
                disabled={isDemoMode}
                value={draft.date}
                onChange={(nextStart) => {
                  const nextEnd = draft.endDate && draft.endDate < nextStart ? nextStart : draft.endDate;
                  setDraft({ ...draft, date: nextStart, endDate: nextEnd });
                  setTimeError(null);
                }}
              />
            </div>
            <div>
              <label htmlFor="event-end-date-input" className="item-field-label">Data fim</label>
              <DatePicker
                id="event-end-date-input"
                disabled={isDemoMode}
                min={draft.date}
                value={draft.endDate || draft.date}
                onChange={(nextEnd) => {
                  setDraft({ ...draft, endDate: nextEnd && nextEnd > draft.date ? nextEnd : '' });
                  setTimeError(null);
                }}
              />
            </div>
          </div>

          {!draft.allDay && (
            <div className="form-grid-2">
              <div>
                <label htmlFor="event-start-input" className="item-field-label">Início</label>
                <TimePicker
                  id="event-start-input"
                  disabled={isDemoMode}
                  value={draft.startTime}
                  onChange={(nextStart) => handleStartTimeChange(nextStart)}
                />
              </div>
              <div>
                <label htmlFor="event-end-input" className="item-field-label">Fim</label>
                <TimePicker
                  id="event-end-input"
                  ref={endTimeRef}
                  disabled={isDemoMode}
                  ariaInvalid={Boolean(timeError)}
                  ariaDescribedBy={timeError ? 'event-time-error' : undefined}
                  value={draft.endTime}
                  onChange={(nextEnd) => handleEndTimeChange(nextEnd)}
                />
              </div>
            </div>
          )}

          {timeError && (
            <p id="event-time-error" style={{ margin: 0, fontSize: '0.75rem', color: 'var(--error-text)' }} role="alert">
              {timeError}
            </p>
          )}

          {!isDemoMode && (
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
          )}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: draft.recurrence && draft.recurrence !== 'none' ? '1fr 1fr' : '1fr',
              gap: 8,
              paddingTop: 8,
              borderTop: '1px solid var(--border)'
            }}
          >
            <div>
              <label
                htmlFor="event-recurrence-select"
                className="item-field-label"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <Repeat size={12} aria-hidden="true" /> Repetição
              </label>
              <CustomSelect
                id="event-recurrence-select"
                disabled={isDemoMode}
                ariaLabel="Repetição"
                value={draft.recurrence || 'none'}
                onChange={(val) => {
                  const freq = val as RecurrenceFreq;
                  setDraft({
                    ...draft,
                    recurrence: freq,
                    recurrenceEnd: freq === 'none' ? '' : draft.recurrenceEnd || ''
                  });
                }}
                options={RECURRENCE_OPTIONS.map((opt) => ({ value: opt.value, label: opt.label }))}
              />
            </div>

            {draft.recurrence && draft.recurrence !== 'none' && (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <label htmlFor="event-recurrence-end" className="item-field-label">
                    Termina em (opcional)
                  </label>
                  {draft.recurrenceEnd && !isDemoMode && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ minHeight: 26, padding: '0 6px', fontSize: '0.75rem', color: 'var(--muted)' }}
                      onClick={() => setDraft({ ...draft, recurrenceEnd: '' })}
                    >
                      Limpar
                    </button>
                  )}
                </div>
                <DatePicker
                  id="event-recurrence-end"
                  disabled={isDemoMode}
                  clearable
                  min={draft.date}
                  value={draft.recurrenceEnd || ''}
                  onChange={(nextEnd) => setDraft({ ...draft, recurrenceEnd: nextEnd })}
                />
              </div>
            )}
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
                  disabled={isDemoMode}
                  className="event-swatch"
                  onClick={() => !isDemoMode && setDraft({ ...draft, color: c.hex })}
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
        {isDemoMode ? (
          <div>
            <div className="item-field-label" style={{ marginBottom: 6 }}>Descrição</div>
            {draft.description.trim() ? (
              <div
                className="md-preview"
                style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)' }}
                dangerouslySetInnerHTML={{ __html: renderMarkdownToHtml(draft.description, false) }}
              />
            ) : (
              <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--muted)' }}>Sem descrição.</p>
            )}
          </div>
        ) : (
          <MarkdownEditor
            key={`event-desc-${draft.id}-${occurrenceDate}`}
            id="event-desc-input"
            label="Descrição"
            value={draft.description}
            onChange={(next) => setDraft({ ...draft, description: next })}
            rows={4}
            defaultMode={descDefaultMode}
            placeholder="Detalhes, pauta ou link…"
            emptyPreviewText="Sem descrição ainda."
          />
        )}
      </div>

      {/* FOOTER */}
      <div className="modal-footer">
        <div>
          {!isNew && !isDemoMode && (
            <button type="button" className="btn btn-danger btn-sm" onClick={handleDelete}>
              <Trash2 size={14} aria-hidden="true" />
              <span>Excluir</span>
            </button>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-sm" onClick={closeEventModal}>
            {isDemoMode ? 'Fechar' : 'Cancelar'}
          </button>
          {!isDemoMode && (
            <button type="button" className="btn btn-primary btn-sm" onClick={handleSave}>
              {isNew ? 'Criar evento' : 'Salvar alterações'}
            </button>
          )}
        </div>
      </div>
    </ModalDialog>

      <ModalDialog
        open={pendingScopeAction !== null}
        onClose={() => setPendingScopeAction(null)}
        ariaLabelledBy="recurrence-scope-modal-title"
        boxClassName="modal-box sm"
        boxStyle={{ maxWidth: 410 }}
      >
        {pendingScopeAction && (
          <>
            <div className="modal-header">
              <h2 id="recurrence-scope-modal-title" className="modal-title">
                {pendingScopeAction === 'save' ? 'Editar evento recorrente' : 'Excluir evento recorrente'}
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon btn-sm"
                aria-label="Fechar modal"
                onClick={() => setPendingScopeAction(null)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }} role="radiogroup" aria-label="Escopo da alteração">
              {(
                [
                  {
                    value: 'single',
                    title: 'Apenas este evento',
                    desc: `Aplica somente na data ${formattedOccDate}`
                  },
                  {
                    value: 'following',
                    title: 'Este e os próximos eventos',
                    desc: `Aplica a partir de ${formattedOccDate} em diante`
                  },
                  {
                    value: 'all',
                    title: 'Todos os eventos',
                    desc: 'Aplica em toda a série, incluindo os anteriores'
                  }
                ] as const
              ).map((opt) => (
                <label
                  key={opt.value}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 9,
                    padding: '9px 11px',
                    borderRadius: 8,
                    border: `1px solid ${selectedScope === opt.value ? 'var(--primary)' : 'var(--border)'}`,
                    background: selectedScope === opt.value ? 'var(--accent)' : 'var(--card)',
                    cursor: 'pointer'
                  }}
                >
                  <input
                    type="radio"
                    name="recurrence-scope"
                    value={opt.value}
                    checked={selectedScope === opt.value}
                    onChange={() => setSelectedScope(opt.value)}
                    style={{ marginTop: 2, accentColor: 'var(--primary)' }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>{opt.title}</div>
                    <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 1 }}>{opt.desc}</div>
                  </div>
                </label>
              ))}
            </div>

            <div className="modal-footer" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-sm" onClick={() => setPendingScopeAction(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className={`btn btn-sm ${pendingScopeAction === 'delete' ? 'btn-danger' : 'btn-primary'}`}
                onClick={handleConfirmScope}
              >
                {pendingScopeAction === 'delete' ? 'Confirmar exclusão' : 'Confirmar'}
              </button>
            </div>
          </>
        )}
      </ModalDialog>
    </>
  );
}
