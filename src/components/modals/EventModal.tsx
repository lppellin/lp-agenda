import { useEffect, useRef, useState } from 'react';
import { AlignLeft, ChevronDown, Clock, Palette, Repeat, Star, Trash2, X } from 'lucide-react';
import {
  getEventEffectiveColor,
  type CalendarEvent,
  type RecurrenceEditScope,
  type RecurrenceFreq
} from '../../../shared/types';
import { ColorDropdown } from '../ui/ColorSwatchPicker';
import { CustomSelect } from '../ui/CustomSelect';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from './ModalDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { usePresence } from '../../utils/usePresence';
import { MarkdownEditor } from '../MarkdownEditor';
import { DateTimePicker } from '../ui/DateTimePicker';
import { AutoResizeTextarea } from '../ui/AutoResizeTextarea';
import { QuickTimeChips } from '../ui/QuickTimeChips';
import { addHoursToTime, uid } from '../../utils/dates';
import {
  addDaysToDateStr,
  diffDaysBetween,
  getEventSpanDays,
  isRecurringEvent,
  RECURRENCE_OPTIONS
} from '../../utils/recurrence';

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
    weekStartsOn,
    editingEventId,
    editingEventOccurrenceDate,
    newEventDate,
    typeColors,
    closeEventModal,
    saveEvent,
    saveRecurringEvent,
    toggleEventStarred,
    deleteEvent,
    deleteRecurringEvent
  } = useWorkspace();

  const isOpen = editingEventId !== null || newEventDate !== null;
  const isNew = editingEventId === null && newEventDate !== null;

  const [draft, setDraft] = useState<CalendarEvent | null>(null);
  const [isExistingRecurring, setIsExistingRecurring] = useState(false);
  const [occurrenceDate, setOccurrenceDate] = useState<string>('');
  const [pendingScopeAction, setPendingScopeAction] = useState<'save' | 'delete' | null>(null);
  const [pendingDeleteOpen, setPendingDeleteOpen] = useState(false);
  const [selectedScope, setSelectedScope] = useState<RecurrenceEditScope>('single');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [timeError, setTimeError] = useState<string | null>(null);
  const [descDefaultMode, setDescDefaultMode] = useState<'edit' | 'preview'>('edit');
  const [isEditingDesc, setIsEditingDesc] = useState<boolean>(() => descDefaultMode === 'edit');
  const [isDesktopWide, setIsDesktopWide] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 960px)').matches : true
  );
  const [saving, setSaving] = useState(false);

  const titleRef = useRef<HTMLTextAreaElement>(null);
  const endTimeRef = useRef<HTMLButtonElement>(null);
  const eventsRef = useRef(events);
  eventsRef.current = events;
  const { mounted } = usePresence(isOpen, 170);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 960px)');
    const onChange = () => setIsDesktopWide(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!mounted) {
      setDraft(null);
      setIsExistingRecurring(false);
      setOccurrenceDate('');
      setPendingScopeAction(null);
      setPendingDeleteOpen(false);
      setTitleError(null);
      setTimeError(null);
      return;
    }
    if (!isOpen) return;
    if (editingEventId) {
      const currentEvents = eventsRef.current;
      const existing = currentEvents.find((e) => e.id === editingEventId);
      if (existing) {
        const occ = editingEventOccurrenceDate || existing.date;
        const spanOffset =
          existing.endDate && existing.endDate > existing.date
            ? diffDaysBetween(existing.date, existing.endDate)
            : 0;
        const seriesId = existing.recurrenceParentId || existing.id;
        const hasLinkedSiblings = currentEvents.some(
          (e) => e.id !== existing.id && (e.id === seriesId || e.recurrenceParentId === seriesId)
        );
        const seriesFreq =
          (existing.recurrence && existing.recurrence !== 'none' ? existing.recurrence : undefined) ||
          (hasLinkedSiblings
            ? currentEvents.find((e) => (e.id === seriesId || e.recurrenceParentId === seriesId) && isRecurringEvent(e))?.recurrence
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
        color: '',
        starred: false,
        recurrence: 'none',
        recurrenceEnd: '',
        recurrenceExceptions: []
      });
      setIsExistingRecurring(false);
      setOccurrenceDate(newEventDate);
      setDescDefaultMode('edit');
      setTimeout(() => titleRef.current?.focus(), 40);
    }
    setPendingScopeAction(null);
    setPendingDeleteOpen(false);
    setSelectedScope('single');
    setTitleError(null);
    setTimeError(null);
    setSaving(false);
  }, [isOpen, mounted, editingEventId, editingEventOccurrenceDate, newEventDate]);

  if (!mounted || !draft) return null;

  const spanDays = getEventSpanDays(draft);
  const isMultiDay = spanDays > 1;
  const durationLabel = isMultiDay
    ? `${spanDays} dias`
    : !draft.allDay
      ? formatDuration(draft.startTime, draft.endTime)
      : null;

  const handleStartDateTimeChange = (next: string) => {
    const [nextDate, nextTime = draft.startTime] = next.split('T');
    const nextEndDate = draft.endDate && draft.endDate < nextDate ? nextDate : draft.endDate;
    const nextEndTime =
      nextTime !== draft.startTime && nextTime ? addHoursToTime(nextTime, 1) : draft.endTime;
    setDraft({
      ...draft,
      date: nextDate,
      endDate: nextEndDate,
      startTime: nextTime,
      endTime: nextEndTime
    });
    setTimeError(null);
  };

  const handleEndDateTimeChange = (next: string) => {
    const [nextEndDate, nextEndTime = draft.endTime] = next.split('T');
    const normalizedEndDate = nextEndDate && nextEndDate > draft.date ? nextEndDate : '';
    setDraft({
      ...draft,
      endDate: normalizedEndDate,
      endTime: nextEndTime
    });
    if (!normalizedEndDate) {
      const startMins = parseTimeToMinutes(draft.startTime);
      const endMins = parseTimeToMinutes(nextEndTime);
      if (startMins !== null && endMins !== null && endMins <= startMins) {
        setTimeError('O horário final precisa ser posterior ao início.');
        return;
      }
    }
    setTimeError(null);
  };

  const handleSave = async () => {
    if (!draft.title.trim()) {
      setTitleError('Informe um título para o evento.');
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
    setSaving(true);
    try {
      await saveEvent(cleanedDraft, isNew);
      closeEventModal();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!isNew && isExistingRecurring) {
      setSelectedScope('single');
      setPendingScopeAction('delete');
      return;
    }
    setPendingDeleteOpen(true);
  };

  const confirmDeleteEvent = async () => {
    await deleteEvent(draft.id);
    setPendingDeleteOpen(false);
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
        onClose={() => {
          if (!saving) closeEventModal();
        }}
        ariaLabel={isNew ? 'Novo evento' : 'Editar evento'}
        boxClassName="modal-box gc-create-box"
      >
        {/* Unified Google Header */}
        <div className="gc-sheet-head">
          <button
            type="button"
            className="gc-close-btn"
            aria-label="Fechar"
            disabled={saving}
            onClick={closeEventModal}
          >
            <X size={20} strokeWidth={1.9} aria-hidden="true" />
          </button>

          <div className="gc-head-right">
            <button
              type="button"
              className="clean-icon-btn"
              style={{ width: 34, height: 34 }}
              aria-label={draft.starred ? 'Remover dos favoritos' : 'Favoritar evento'}
              aria-pressed={draft.starred}
              title={draft.starred ? 'Remover dos favoritos' : 'Favoritar evento'}
              onClick={() => setDraft({ ...draft, starred: !draft.starred })}
            >
              <Star size={16} fill={draft.starred ? 'currentColor' : 'none'} strokeWidth={0} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="gc-save-btn"
              data-save-shortcut="primary"
              disabled={saving}
              onClick={() => void handleSave()}
            >
              {saving ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="gc-sheet-body">
          {/* Hero Title + Color Dot */}
          <div className="gc-hero-with-lead">
            <div className="gc-hero-lead-row">
              <span className="gc-hero-lead-slot">
                <span
                  className="gc-dot"
                  style={{ background: getEventEffectiveColor(draft, typeColors), width: 12, height: 12 }}
                  aria-hidden="true"
                />
              </span>
              <AutoResizeTextarea
                id="event-title-input"
                ref={titleRef}
                className="gc-title-input"
                aria-label="Nome do evento"
                aria-invalid={Boolean(titleError)}
                aria-describedby={titleError ? 'event-title-error' : undefined}
                value={draft.title}
                placeholder="Adicionar título"
                onValueChange={(next) => {
                  setDraft({ ...draft, title: next });
                  if (titleError && next.trim()) setTitleError(null);
                }}
                onSubmitShortcut={() => void handleSave()}
              />
            </div>

            {(titleError || durationLabel) && (
              <div className="gc-hero-sub-indent">
                {titleError && (
                  <p id="event-title-error" className="gc-inline-error" role="alert">
                    {titleError}
                  </p>
                )}
                {durationLabel && (
                  <span className="event-duration-pill" style={{ marginTop: 8, display: 'inline-flex' }}>
                    {durationLabel}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Description / Markdown */}
          <div className={`gc-row ${!isDesktopWide && isEditingDesc ? 'gc-row--desc-edit' : ''}`}>
            {isDesktopWide || !isEditingDesc ? (
              <span className="gc-row-ico" aria-hidden="true">
                <AlignLeft size={19} strokeWidth={1.75} />
              </span>
            ) : null}
            <div className="gc-row-content gc-md-wrap">
              <MarkdownEditor
                key={`event-desc-${draft.id}-${occurrenceDate}`}
                id="event-desc-input"
                ariaLabel="Detalhes do evento"
                value={draft.description}
                onChange={(next) => setDraft({ ...draft, description: next })}
                rows={4}
                compact
                collapsible
                defaultMode={descDefaultMode}
                onModeChange={(next) => setIsEditingDesc(next === 'edit')}
                placeholder="Adicionar detalhes"
                emptyPreviewText="Sem detalhes."
                onSave={
                  !isNew && !isExistingRecurring
                    ? async (nextDesc) => {
                        const existing = eventsRef.current.find((e) => e.id === draft.id);
                        if (!existing) return;
                        await saveEvent({ ...existing, description: nextDesc }, false, { silent: true });
                      }
                    : undefined
                }
              />
            </div>
          </div>

          {/* Schedule / Date & Time */}
          <div className="gc-row">
            <span className="gc-row-ico" aria-hidden="true">
              <Clock size={19} strokeWidth={1.75} />
            </span>
            <div className="gc-row-content gc-schedule-stack">
              <label className="gc-switch-row">
                <span>Dia inteiro</span>
                <button
                  type="button"
                  role="switch"
                  className="gc-switch"
                  aria-checked={draft.allDay}
                  aria-label="Evento de dia inteiro"
                  onClick={() => {
                    setDraft({ ...draft, allDay: !draft.allDay });
                    setTimeError(null);
                  }}
                >
                  <span className="gc-switch-thumb" aria-hidden="true" />
                </button>
              </label>

              <DateTimePicker
                id="event-date-input"
                variant="plain"
                weekStartsOn={weekStartsOn}
                ariaLabel="Início do evento"
                mode={draft.allDay ? 'date' : 'datetime'}
                value={draft.allDay ? draft.date : `${draft.date}T${draft.startTime}`}
                onChange={(next) => {
                  if (draft.allDay) {
                    const nextEnd = draft.endDate && draft.endDate < next ? next : draft.endDate;
                    setDraft({ ...draft, date: next, endDate: nextEnd });
                    setTimeError(null);
                  } else {
                    handleStartDateTimeChange(next);
                  }
                }}
              />

              <DateTimePicker
                id="event-end-input"
                ref={endTimeRef}
                variant="plain"
                weekStartsOn={weekStartsOn}
                ariaLabel="Fim do evento"
                mode={draft.allDay ? 'date' : 'datetime'}
                min={draft.date}
                ariaInvalid={Boolean(timeError)}
                ariaDescribedBy={timeError ? 'event-time-error' : undefined}
                value={
                  draft.allDay
                    ? draft.endDate || draft.date
                    : `${draft.endDate || draft.date}T${draft.endTime}`
                }
                onChange={(next) => {
                  if (draft.allDay) {
                    setDraft({ ...draft, endDate: next && next > draft.date ? next : '' });
                    setTimeError(null);
                  } else {
                    handleEndDateTimeChange(next);
                  }
                }}
              />

              {timeError && (
                <p id="event-time-error" className="gc-inline-error" role="alert">
                  {timeError}
                </p>
              )}

              <div className="gc-chips-row">
                <QuickTimeChips
                  selectedDate={draft.date}
                  selectedTime={draft.startTime}
                  allDay={draft.allDay}
                  onSelect={(sel) => {
                    setDraft({
                      ...draft,
                      date: sel.date,
                      endDate: '',
                      startTime: sel.time,
                      endTime: sel.endTime,
                      allDay: false
                    });
                    setTimeError(null);
                  }}
                />
              </div>
            </div>
          </div>

          {/* Color Chips */}
          <div className="gc-row">
            <span className="gc-row-ico" aria-hidden="true">
              <Palette size={19} strokeWidth={1.75} />
            </span>
            <div className="gc-row-content">
              <ColorDropdown
                value={draft.color || ''}
                onChange={(hex) => setDraft({ ...draft, color: hex })}
                ariaLabel="Cor do evento"
                defaultOption={{ label: 'Padrão', color: typeColors.event }}
              />
            </div>
          </div>

          {/* Recurrence */}
          <div className="gc-row">
            <span className="gc-row-ico" aria-hidden="true">
              <Repeat size={19} strokeWidth={1.75} />
            </span>
            <div className="gc-row-content gc-schedule-stack">
              <CustomSelect
                id="event-recurrence-select"
                className="gc-select"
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
                options={RECURRENCE_OPTIONS}
              />

              {draft.recurrence && draft.recurrence !== 'none' && (
                <DateTimePicker
                  id="event-recurrence-end"
                  variant="plain"
                  weekStartsOn={weekStartsOn}
                  mode="date"
                  clearable
                  min={draft.date}
                  placeholder="Termina em (opcional)"
                  ariaLabel="Data final da repetição"
                  value={draft.recurrenceEnd || ''}
                  onChange={(nextEnd) => setDraft({ ...draft, recurrenceEnd: nextEnd })}
                />
              )}
            </div>
          </div>

          {!isNew && (
            <div className="gc-footer-delete-row">
              <button
                type="button"
                className="gc-footer-delete-btn"
                data-delete-shortcut
                disabled={saving}
                onClick={() => void handleDelete()}
              >
                <Trash2 size={16} strokeWidth={1.85} aria-hidden="true" />
                <span>Excluir evento</span>
              </button>
            </div>
          )}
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
                data-save-shortcut={pendingScopeAction === 'save' ? 'primary' : undefined}
                onClick={handleConfirmScope}
              >
                {pendingScopeAction === 'delete' ? 'Confirmar exclusão' : 'Confirmar'}
              </button>
            </div>
          </>
        )}
      </ModalDialog>

      <ConfirmDialog
        open={pendingDeleteOpen}
        title="Excluir evento?"
        description={
          <>
            Tem certeza que deseja excluir o evento <strong>{draft.title || 'sem título'}</strong>? Você ainda
            poderá desfazer logo depois.
          </>
        }
        confirmLabel="Excluir evento"
        onConfirm={confirmDeleteEvent}
        onClose={() => setPendingDeleteOpen(false)}
      />
    </>
  );
}
