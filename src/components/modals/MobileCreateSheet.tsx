import { useEffect, useRef, useState } from 'react';
import {
  AlignLeft,
  ChevronDown,
  Clock,
  Kanban,
  List,
  MessageSquare,
  Palette,
  Plus,
  Repeat,
  Send,
  Star,
  X
} from 'lucide-react';
import {
  COLOR_PALETTE,
  type Checklist,
  type ItemComment,
  type RecurrenceFreq
} from '../../../shared/types';
import { useWorkspace, type ItemModalDefaults } from '../../context/WorkspaceContext';
import { ModalDialog } from './ModalDialog';
import { DateTimePicker } from '../ui/DateTimePicker';
import { ProjectChecklistsSection } from '../ui/ProjectChecklistsSection';
import { ColorDropdown } from '../ui/ColorSwatchPicker';
import { CustomSelect } from '../ui/CustomSelect';
import { QuickTimeChips } from '../ui/QuickTimeChips';
import { MarkdownEditor } from '../MarkdownEditor';
import { addHoursToTime, pad, toDateStr, uid } from '../../utils/dates';
import { RECURRENCE_OPTIONS } from '../../utils/recurrence';

export type CreateSheetMode = 'event' | 'task' | 'project';

interface MobileCreateSheetProps {
  open: boolean;
  onClose: () => void;
  defaultMode?: CreateSheetMode;
  defaultDateStr?: string;
  taskDefaults?: Omit<ItemModalDefaults, 'isProject'>;
}

function getSmartDefaultSlot(): { start: string; end: string } {
  const now = new Date();
  const nextHour = now.getHours() + 1;
  if (nextHour >= 23) {
    return { start: '23:00', end: '23:55' };
  }
  const start = `${pad(nextHour)}:00`;
  const end = addHoursToTime(start, 1);
  return { start, end };
}

function parseTimeToMinutes(timeStr: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function MobileCreateSheet({
  open,
  onClose,
  defaultMode = 'task',
  defaultDateStr,
  taskDefaults
}: MobileCreateSheetProps) {
  const { lists, kanbanColumns, weekStartsOn, typeColors, saveItem, saveEvent } = useWorkspace();

  const defaultTodoColumnId =
    kanbanColumns.find((c) => /a fazer|todo/i.test(c.name))?.id || kanbanColumns[0]?.id || '';

  const [mode, setMode] = useState<CreateSheetMode>(defaultMode);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [allDay, setAllDay] = useState(false);
  const [hasDate, setHasDate] = useState(true);
  const [date, setDate] = useState(() => defaultDateStr || toDateStr(new Date()));
  const [endDate, setEndDate] = useState('');
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [recurrence, setRecurrence] = useState<RecurrenceFreq>('none');
  const [recurrenceEnd, setRecurrenceEnd] = useState('');
  const [color, setColor] = useState<string>('');
  const [listId, setListId] = useState<string>(lists[0]?.id || '');
  const [kanbanColumnId, setKanbanColumnId] = useState<string>(defaultTodoColumnId);
  const [kanbanTouched, setKanbanTouched] = useState(false);
  const [starred, setStarred] = useState(false);
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [checklistsOpen, setChecklistsOpen] = useState<boolean>(
    () => localStorage.getItem('lp_agenda_item_checklists_open') !== 'false'
  );
  const [commentsOpen, setCommentsOpen] = useState<boolean>(
    () => localStorage.getItem('lp_agenda_item_comments_open') !== 'false'
  );
  const [quickStepInput, setQuickStepInput] = useState('');
  const [checklistItemInputs, setChecklistItemInputs] = useState<Record<string, string>>({});
  const [comments, setComments] = useState<ItemComment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [timeError, setTimeError] = useState<string | null>(null);

  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const slot = getSmartDefaultSlot();
    const reminderDate = taskDefaults?.reminderAt ? taskDefaults.reminderAt.slice(0, 10) : undefined;
    const reminderTime =
      taskDefaults?.reminderAt && taskDefaults.reminderAt.includes('T')
        ? taskDefaults.reminderAt.slice(11, 16)
        : undefined;
    const initialDate = defaultDateStr || reminderDate || toDateStr(new Date());
    setMode(defaultMode);
    setTitle('');
    setDescription('');
    setAllDay(false);
    setHasDate(taskDefaults?.reminderEnabled ?? true);
    setDate(initialDate);
    setEndDate('');
    setStartTime(reminderTime || slot.start);
    setEndTime(reminderTime ? addHoursToTime(reminderTime, 1) : slot.end);
    setRecurrence('none');
    setRecurrenceEnd('');
    setColor('');
    setListId(taskDefaults?.listId || lists[0]?.id || '');
    setKanbanColumnId(defaultTodoColumnId);
    setKanbanTouched(false);
    setStarred(Boolean(taskDefaults?.starred));
    setChecklists([]);
    setQuickStepInput('');
    setChecklistItemInputs({});
    setComments([]);
    setNewComment('');
    setSaving(false);
    setTitleError(null);
    setTimeError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultMode, defaultDateStr]);

  const toggleChecklistsOpen = () => {
    setChecklistsOpen((prev) => {
      const next = !prev;
      localStorage.setItem('lp_agenda_item_checklists_open', String(next));
      return next;
    });
  };

  const toggleCommentsOpen = () => {
    setCommentsOpen((prev) => {
      const next = !prev;
      localStorage.setItem('lp_agenda_item_comments_open', String(next));
      return next;
    });
  };

  const handleToggleHasDate = (next: boolean) => {
    setHasDate(next);
    if (!kanbanTouched) {
      setKanbanColumnId(next ? defaultTodoColumnId : '');
    }
    if (!next) {
      setRecurrence('none');
      setRecurrenceEnd('');
    }
  };

  const handleEventStartChange = (next: string) => {
    if (allDay) {
      const nextEnd = endDate && endDate < next ? next : endDate;
      setDate(next);
      setEndDate(nextEnd);
      setTimeError(null);
      return;
    }
    const [nextDate, nextTime = startTime] = next.split('T');
    const nextEndDate = endDate && endDate < nextDate ? nextDate : endDate;
    const nextEndTime = nextTime !== startTime && nextTime ? addHoursToTime(nextTime, 1) : endTime;
    setDate(nextDate);
    setEndDate(nextEndDate);
    setStartTime(nextTime);
    setEndTime(nextEndTime);
    setTimeError(null);
  };

  const handleEventEndChange = (next: string) => {
    if (allDay) {
      setEndDate(next && next > date ? next : '');
      setTimeError(null);
      return;
    }
    const [nextEndDate, nextEndTime = endTime] = next.split('T');
    const normalizedEndDate = nextEndDate && nextEndDate > date ? nextEndDate : '';
    setEndDate(normalizedEndDate);
    setEndTime(nextEndTime);
    if (!normalizedEndDate) {
      const startMins = parseTimeToMinutes(startTime);
      const endMins = parseTimeToMinutes(nextEndTime);
      if (startMins !== null && endMins !== null && endMins <= startMins) {
        setTimeError('O horário final precisa ser posterior ao início.');
        return;
      }
    }
    setTimeError(null);
  };

  const handleTaskDateTimeChange = (next: string) => {
    if (allDay) {
      setDate(next);
      return;
    }
    const [nextDate, nextTime = startTime] = next.split('T');
    if (nextDate) setDate(nextDate);
    if (nextTime) setStartTime(nextTime);
  };

  const handleAddComment = () => {
    const text = newComment.trim();
    if (!text) return;
    setComments((prev) => [
      ...prev,
      { id: uid('cm'), author: 'Você', text, createdAt: new Date().toISOString() }
    ]);
    setNewComment('');
  };

  const handleSave = async () => {
    const trimmed = title.trim();
    if (!trimmed) {
      setTitleError(
        mode === 'event'
          ? 'Informe um título para o evento.'
          : mode === 'project'
            ? 'Informe um título para o projeto.'
            : 'Informe um título para a tarefa.'
      );
      titleRef.current?.focus();
      return;
    }

    if (mode === 'event') {
      const normalizedEndDate = endDate && endDate > date ? endDate : '';
      if (!allDay && !normalizedEndDate) {
        const startMins = parseTimeToMinutes(startTime);
        const endMins = parseTimeToMinutes(endTime);
        if (startMins !== null && endMins !== null && endMins <= startMins) {
          setTimeError('O horário final precisa ser posterior ao início.');
          return;
        }
      }
      setSaving(true);
      try {
        await saveEvent(
          {
            id: uid('ev'),
            title: trimmed,
            description: description.trim(),
            date,
            endDate: normalizedEndDate,
            startTime,
            endTime,
            allDay,
            color,
            recurrence,
            recurrenceEnd: recurrence === 'none' ? '' : recurrenceEnd,
            recurrenceExceptions: []
          },
          true
        );
        onClose();
      } finally {
        setSaving(false);
      }
      return;
    }

    const isProject = mode === 'project';
    let finalChecklists = checklists;
    if (isProject) {
      const pendingQuick = quickStepInput.trim();
      if (pendingQuick) {
        finalChecklists =
          finalChecklists.length === 0
            ? [{ id: uid('cl'), title: 'Checklist', items: [{ id: uid('cli'), text: pendingQuick, done: false }] }]
            : finalChecklists.map((cl, idx) =>
                idx === 0
                  ? { ...cl, items: [...cl.items, { id: uid('cli'), text: pendingQuick, done: false }] }
                  : cl
              );
      }
      finalChecklists = finalChecklists.map((cl) => {
        const pendingItem = (checklistItemInputs[cl.id] || '').trim();
        return pendingItem
          ? { ...cl, items: [...cl.items, { id: uid('cli'), text: pendingItem, done: false }] }
          : cl;
      });
    }

    const pendingComment = isProject ? newComment.trim() : '';
    const finalComments = pendingComment
      ? [...comments, { id: uid('cm'), author: 'Você', text: pendingComment, createdAt: new Date().toISOString() }]
      : comments;

    setSaving(true);
    try {
      await saveItem(
        {
          id: uid('item'),
          title: trimmed,
          description: description.trim(),
          isProject,
          completed: false,
          starred,
          color,
          reminderEnabled: hasDate,
          reminderAt: hasDate ? `${date}T${allDay ? '00:00' : startTime}` : '',
          reminderAllDay: hasDate ? allDay : false,
          recurrence: isProject || !hasDate ? 'none' : recurrence,
          recurrenceEnd: isProject || !hasDate || recurrence === 'none' ? '' : recurrenceEnd,
          listId,
          kanbanColumnId,
          kanbanPosition: 0,
          checklists: isProject ? finalChecklists : [],
          comments: isProject ? finalComments : [],
          createdAt: new Date().toISOString()
        },
        true
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      ariaLabel={
        mode === 'event' ? 'Criar evento' : mode === 'project' ? 'Criar projeto' : 'Criar tarefa'
      }
      boxClassName="modal-box gc-create-box"
      initialFocusRef={titleRef}
    >
      {/* Google Header (Close circle | Save pill) */}
      <div className="gc-sheet-head">
        <button
          type="button"
          className="gc-close-btn"
          aria-label="Fechar"
          disabled={saving}
          onClick={onClose}
        >
          <X size={20} strokeWidth={1.9} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="gc-save-btn"
          disabled={saving}
          onClick={() => void handleSave()}
        >
          {saving ? 'Salvando…' : 'Salvar'}
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="gc-sheet-body">
        {/* Hero Title + Type Chips */}
        <div className="gc-hero">
          <input
            ref={titleRef}
            type="text"
            autoFocus
            enterKeyHint="done"
            className="gc-title-input"
            aria-label="Título"
            aria-invalid={Boolean(titleError)}
            aria-describedby={titleError ? 'gc-title-error' : undefined}
            value={title}
            placeholder="Adicionar título"
            onChange={(e) => {
              setTitle(e.target.value);
              if (titleError && e.target.value.trim()) setTitleError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                void handleSave();
              }
            }}
          />
          {titleError && (
            <p id="gc-title-error" className="gc-inline-error" role="alert">
              {titleError}
            </p>
          )}

          <div className="gc-type-pills" role="group" aria-label="Tipo de item">
            {(
              [
                { id: 'event', label: 'Evento' },
                { id: 'task', label: 'Tarefa' },
                { id: 'project', label: 'Projeto' }
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`gc-pill ${mode === opt.id ? 'active' : ''}`}
                aria-pressed={mode === opt.id}
                onClick={() => {
                  setMode(opt.id);
                  setTitleError(null);
                  setTimeError(null);
                  if (opt.id === 'project') {
                    setRecurrence('none');
                    setRecurrenceEnd('');
                  }
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Details row right below title for Tasks/Projects */}
        {mode !== 'event' && (
          <div className="gc-row">
            <span className="gc-row-ico" aria-hidden="true">
              <AlignLeft size={19} strokeWidth={1.75} />
            </span>
            <div className="gc-row-content gc-md-wrap">
              <MarkdownEditor
                ariaLabel="Detalhes"
                value={description}
                onChange={setDescription}
                rows={4}
                compact
                collapsible
                placeholder="Adicionar detalhes"
                emptyPreviewText="Sem detalhes."
              />
            </div>
          </div>
        )}

        {/* Schedule / Date & Time Block */}
        <div className="gc-row">
          <span className="gc-row-ico" aria-hidden="true">
            <Clock size={19} strokeWidth={1.75} />
          </span>
          <div className="gc-row-content gc-schedule-stack">
            {mode === 'event' ? (
              <>
                <label className="gc-switch-row">
                  <span>Dia inteiro</span>
                  <button
                    type="button"
                    role="switch"
                    className="gc-switch"
                    aria-checked={allDay}
                    aria-label="Evento de dia inteiro"
                    onClick={() => {
                      setAllDay((v) => !v);
                      setTimeError(null);
                    }}
                  >
                    <span className="gc-switch-thumb" aria-hidden="true" />
                  </button>
                </label>

                <DateTimePicker
                  variant="plain"
                  weekStartsOn={weekStartsOn}
                  ariaLabel="Início do evento"
                  mode={allDay ? 'date' : 'datetime'}
                  value={allDay ? date : `${date}T${startTime}`}
                  onChange={handleEventStartChange}
                />

                <DateTimePicker
                  variant="plain"
                  weekStartsOn={weekStartsOn}
                  ariaLabel="Fim do evento"
                  mode={allDay ? 'date' : 'datetime'}
                  min={date}
                  ariaInvalid={Boolean(timeError)}
                  ariaDescribedBy={timeError ? 'gc-time-error' : undefined}
                  value={allDay ? endDate || date : `${endDate || date}T${endTime}`}
                  onChange={handleEventEndChange}
                />

                {timeError && (
                  <p id="gc-time-error" className="gc-inline-error" role="alert">
                    {timeError}
                  </p>
                )}

                <div className="gc-chips-row">
                  <QuickTimeChips
                    selectedDate={date}
                    selectedTime={startTime}
                    allDay={allDay}
                    onSelect={(sel) => {
                      setDate(sel.date);
                      setEndDate('');
                      setStartTime(sel.time);
                      setEndTime(sel.endTime);
                      setAllDay(false);
                      setTimeError(null);
                    }}
                  />
                </div>
              </>
            ) : hasDate ? (
              <>
                <label className="gc-switch-row">
                  <span>Dia inteiro</span>
                  <button
                    type="button"
                    role="switch"
                    className="gc-switch"
                    aria-checked={allDay}
                    aria-label="Lembrete de dia inteiro"
                    onClick={() => setAllDay((v) => !v)}
                  >
                    <span className="gc-switch-thumb" aria-hidden="true" />
                  </button>
                </label>

                <DateTimePicker
                  variant="plain"
                  weekStartsOn={weekStartsOn}
                  ariaLabel="Data e hora da tarefa"
                  mode={allDay ? 'date' : 'datetime'}
                  value={allDay ? date : `${date}T${startTime}`}
                  onChange={handleTaskDateTimeChange}
                />

                <div className="gc-chips-row">
                  <QuickTimeChips
                    selectedDate={date}
                    selectedTime={startTime}
                    allDay={allDay}
                    onSelect={(sel) => {
                      setDate(sel.date);
                      setStartTime(sel.time);
                      setAllDay(false);
                    }}
                  />
                </div>

                <button
                  type="button"
                  className="gc-sub-action"
                  onClick={() => handleToggleHasDate(false)}
                >
                  Sem data e horário
                </button>
              </>
            ) : (
              <button
                type="button"
                className="gc-placeholder-btn"
                onClick={() => handleToggleHasDate(true)}
              >
                Adicionar data e hora
              </button>
            )}
          </div>
        </div>

        {/* Color Chips */}
        <div className="gc-row">
          <span className="gc-row-ico" aria-hidden="true">
            <Palette size={19} strokeWidth={1.75} />
          </span>
          <div className="gc-row-content">
            <ColorDropdown
              value={color}
              onChange={setColor}
              ariaLabel={
                mode === 'event'
                  ? 'Cor do evento'
                  : mode === 'project'
                    ? 'Cor do projeto'
                    : 'Cor da tarefa'
              }
              defaultOption={{
                label: 'Padrão',
                color:
                  mode === 'event'
                    ? typeColors.event
                    : mode === 'project'
                      ? typeColors.project
                      : typeColors.task
              }}
            />
          </div>
        </div>

        {/* Recurrence row (Event & Scheduled Task) */}
        {(mode === 'event' || (mode === 'task' && hasDate)) && (
          <div className="gc-row">
            <span className="gc-row-ico" aria-hidden="true">
              <Repeat size={19} strokeWidth={1.75} />
            </span>
            <div className="gc-row-content gc-schedule-stack">
              <CustomSelect
                id="create-recurrence-select"
                className="gc-select"
                ariaLabel="Repetição"
                value={recurrence}
                onChange={(val) => {
                  const next = val as RecurrenceFreq;
                  setRecurrence(next);
                  if (next === 'none') setRecurrenceEnd('');
                }}
                options={RECURRENCE_OPTIONS}
              />

              {recurrence !== 'none' && (
                <DateTimePicker
                  variant="plain"
                  weekStartsOn={weekStartsOn}
                  mode="date"
                  clearable
                  min={date}
                  placeholder="Termina em (opcional)"
                  ariaLabel="Data final da repetição"
                  value={recurrenceEnd}
                  onChange={setRecurrenceEnd}
                />
              )}
            </div>
          </div>
        )}

        {/* Task / Project List dropdown */}
        {mode !== 'event' && (
          <div className="gc-row">
            <span className="gc-row-ico" aria-hidden="true">
              <List size={19} strokeWidth={1.75} />
            </span>
            <div className="gc-row-content">
              <CustomSelect
                id="create-list-select"
                className="gc-select"
                ariaLabel="Lista"
                value={listId}
                onChange={setListId}
                options={[
                  ...lists.map((l) => ({
                    value: l.id,
                    label: l.name
                  })),
                  { value: '', label: 'Sem lista' }
                ]}
              />
            </div>
          </div>
        )}

        {/* Task / Project Kanban Column */}
        {mode !== 'event' && kanbanColumns.length > 0 && (
          <div className="gc-row">
            <span className="gc-row-ico" aria-hidden="true">
              <Kanban size={19} strokeWidth={1.75} />
            </span>
            <div className="gc-row-content">
              <CustomSelect
                id="create-kanban-select"
                className="gc-select"
                ariaLabel="Coluna no Quadro"
                value={kanbanColumnId}
                onChange={(val) => {
                  setKanbanTouched(true);
                  setKanbanColumnId(val);
                }}
                options={[
                  { value: '', label: 'Não exibir no Quadro' },
                  ...kanbanColumns.map((col) => ({ value: col.id, label: col.name }))
                ]}
              />
            </div>
          </div>
        )}

        {/* Task / Project Starred / High Priority */}
        {mode !== 'event' && (
          <div className="gc-row">
            <span className="gc-row-ico" aria-hidden="true">
              <Star
                size={19}
                strokeWidth={1.75}
                color={starred ? 'var(--warning)' : undefined}
                fill={starred ? 'var(--warning)' : 'none'}
              />
            </span>
            <div className="gc-row-content">
              <label className="gc-switch-row">
                <span>Prioridade alta (Favorito)</span>
                <button
                  type="button"
                  role="switch"
                  className="gc-switch"
                  aria-checked={starred}
                  aria-label="Marcar como prioridade alta"
                  onClick={() => setStarred((v) => !v)}
                >
                  <span className="gc-switch-thumb" aria-hidden="true" />
                </button>
              </label>
            </div>
          </div>
        )}

        {/* Project Checklists (collapsible) */}
        {mode === 'project' && (
          <ProjectChecklistsSection
            checklists={checklists}
            isOpen={checklistsOpen}
            onToggleOpen={toggleChecklistsOpen}
            quickStepInput={quickStepInput}
            onQuickStepInputChange={setQuickStepInput}
            checklistInputs={checklistItemInputs}
            onChecklistInputsChange={setChecklistItemInputs}
            weekStartsOn={weekStartsOn}
            onChange={(nextChecklists) => setChecklists(nextChecklists)}
            removeChecklistAriaPrefix="Remover checklist"
          />
        )}

        {/* Project Comments (collapsible) */}
        {mode === 'project' && (
          <div className="gc-row">
            <span className="gc-row-ico" aria-hidden="true">
              <MessageSquare size={19} strokeWidth={1.75} />
            </span>
            <div className="gc-row-content gc-project-block">
              <div className="gc-project-head">
                <button
                  type="button"
                  className="gc-section-toggle"
                  aria-expanded={commentsOpen}
                  onClick={toggleCommentsOpen}
                >
                  <ChevronDown size={15} className="chev" aria-hidden="true" />
                  <span>Comentários</span>
                  {comments.length > 0 && (
                    <span className="gc-cl-card-cnt tabular">{comments.length}</span>
                  )}
                </button>
              </div>
            </div>

            {commentsOpen && (
              <div className="gc-row-full">
                  <div className="gc-inline-composer">
                    <input
                      type="text"
                      className="gc-composer-input"
                      aria-label="Escrever comentário"
                      placeholder="Adicionar comentário…"
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddComment();
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="gc-composer-btn"
                      aria-label="Adicionar comentário"
                      disabled={!newComment.trim()}
                      onClick={handleAddComment}
                    >
                      <Send size={14} aria-hidden="true" />
                    </button>
                  </div>

                  {comments.length > 0 && (
                    <div className="gc-cm-list">
                      {comments.map((cm) => (
                        <div key={cm.id} className="gc-cm-card">
                          <div className="gc-cm-text">{cm.text}</div>
                          <button
                            type="button"
                            className="clean-icon-btn"
                            style={{ width: 26, height: 26 }}
                            aria-label="Remover comentário"
                            onClick={() => setComments((prev) => prev.filter((x) => x.id !== cm.id))}
                          >
                            <X size={13} aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
              </div>
            )}
          </div>
        )}

        {/* Details row for Event */}
        {mode === 'event' && (
          <div className="gc-row">
            <span className="gc-row-ico" aria-hidden="true">
              <AlignLeft size={19} strokeWidth={1.75} />
            </span>
            <div className="gc-row-content gc-md-wrap">
              <MarkdownEditor
                ariaLabel="Detalhes do evento"
                value={description}
                onChange={setDescription}
                rows={4}
                compact
                collapsible
                placeholder="Adicionar detalhes"
                emptyPreviewText="Sem detalhes."
              />
            </div>
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
