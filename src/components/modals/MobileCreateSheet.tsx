import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, Calendar, Flag, Hash, SlidersHorizontal, X } from 'lucide-react';
import type { CalendarEvent, TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from './ModalDialog';
import { parseQuickAdd } from '../../utils/quickAdd';
import { addHoursToTime, offsetDateStr, toDateStr, uid } from '../../utils/dates';

interface MobileCreateSheetProps {
  open: boolean;
  onClose: () => void;
  defaultMode?: 'task' | 'event';
  defaultDateStr?: string;
}

export function MobileCreateSheet({
  open,
  onClose,
  defaultMode = 'task',
  defaultDateStr
}: MobileCreateSheetProps) {
  const {
    lists,
    kanbanColumns,
    saveItem,
    saveEvent,
    openNewItemModal,
    openNewEventModal
  } = useWorkspace();

  const [mode, setMode] = useState<'task' | 'event'>(defaultMode);
  const [text, setText] = useState('');
  const [description, setDescription] = useState('');
  const [manualStarred, setManualStarred] = useState(false);
  const [manualListId, setManualListId] = useState<string>('');
  const [manualDate, setManualDate] = useState<string>(defaultDateStr || '');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setMode(defaultMode);
      setText('');
      setDescription('');
      setManualStarred(false);
      setManualListId('');
      setManualDate(defaultDateStr || '');
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open, defaultMode, defaultDateStr]);

  const parsed = useMemo(() => parseQuickAdd(text, lists), [text, lists]);
  const effectiveList = parsed.list || lists.find((l) => l.id === manualListId) || null;
  const effectiveStarred = parsed.starred || manualStarred;
  const effectiveDateStr = parsed.dateStr || manualDate || null;
  const effectiveDayLabel =
    parsed.dayLabel ||
    (manualDate
      ? manualDate === toDateStr(new Date())
        ? 'Hoje'
        : manualDate === offsetDateStr(1)
          ? 'Amanhã'
          : manualDate.split('-').reverse().slice(0, 2).join('/')
      : null);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanTitle = (parsed.title || text).trim();
    if (!cleanTitle) return;

    if (mode === 'event') {
      const dateStr = effectiveDateStr || toDateStr(new Date());
      const startTime = parsed.time || '09:00';
      const newEv: CalendarEvent = {
        id: uid('ev'),
        title: cleanTitle,
        description: description.trim(),
        date: dateStr,
        startTime,
        endTime: addHoursToTime(startTime, 1),
        allDay: !parsed.time,
        color: effectiveList?.color || '#2563eb'
      };
      onClose();
      await saveEvent(newEv, true);
      return;
    }

    const hasRem = Boolean(effectiveDateStr || parsed.time);
    const reminderDate = effectiveDateStr || toDateStr(new Date());
    const reminderTime = parsed.time || '12:00';
    const defaultTodoCol =
      kanbanColumns.find((c) => /a fazer|todo/i.test(c.name))?.id || kanbanColumns[0]?.id || '';

    const newItem: TaskItem = {
      id: uid('item'),
      title: cleanTitle,
      description: description.trim(),
      isProject: false,
      completed: false,
      starred: effectiveStarred,
      reminderEnabled: hasRem,
      reminderAt: hasRem ? `${reminderDate}T${reminderTime}` : '',
      reminderAllDay: hasRem && !parsed.time,
      listId: effectiveList?.id || lists[0]?.id || '',
      kanbanColumnId: hasRem ? defaultTodoCol : '',
      kanbanPosition: 0,
      checklists: [],
      comments: [],
      createdAt: new Date().toISOString()
    };
    onClose();
    await saveItem(newItem, true);
  };

  const cycleQuickDate = () => {
    const today = toDateStr(new Date());
    const tomorrow = offsetDateStr(1);
    if (!manualDate) setManualDate(today);
    else if (manualDate === today) setManualDate(tomorrow);
    else setManualDate('');
  };

  const cycleList = () => {
    if (!lists.length) return;
    if (!manualListId) {
      setManualListId(lists[0].id);
      return;
    }
    const idx = lists.findIndex((l) => l.id === manualListId);
    if (idx === -1 || idx === lists.length - 1) setManualListId('');
    else setManualListId(lists[idx + 1].id);
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      ariaLabelledBy="mobile-create-sheet-title"
      boxClassName="modal-box"
    >
      <div className="mobile-sheet-handle" aria-hidden="true" />
      <form onSubmit={handleSubmit} style={{ padding: '4px 16px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <div className="clean-seg" role="group" aria-label="Tipo de item">
            <button
              type="button"
              aria-pressed={mode === 'task'}
              onClick={() => setMode('task')}
            >
              Tarefa
            </button>
            <button
              type="button"
              aria-pressed={mode === 'event'}
              onClick={() => setMode('event')}
            >
              Evento
            </button>
          </div>
          <span id="mobile-create-sheet-title" className="sr-only">
            Criar tarefa ou evento
          </span>
          <button
            type="button"
            className="clean-icon-btn"
            aria-label="Fechar"
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <input
          ref={inputRef}
          type="text"
          className="mobile-create-nl-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            mode === 'task'
              ? 'Ex.: Revisar PR amanhã 15h #Engenharia !alta'
              : 'Ex.: Reunião com time amanhã 14h'
          }
          autoComplete="off"
        />

        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Adicionar descrição"
          style={{
            width: '100%',
            border: 0,
            outline: 0,
            background: 'transparent',
            fontSize: '0.84375rem',
            color: 'var(--fg-2)',
            padding: '2px 0 8px'
          }}
        />

        {(effectiveDayLabel || parsed.time || effectiveList || effectiveStarred) && (
          <div className="qa-chips" style={{ marginBottom: 6 }}>
            {(effectiveDayLabel || parsed.time) && (
              <span className="qa-chip">
                <Calendar size={12} aria-hidden="true" />
                {[effectiveDayLabel || 'Hoje', parsed.time].filter(Boolean).join(', ')}
              </span>
            )}
            {effectiveList && (
              <span className="qa-chip neutral">
                <span className="clean-list-dot" style={{ background: effectiveList.color }} />
                {effectiveList.name}
              </span>
            )}
            {effectiveStarred && (
              <span className="qa-chip red">
                <Flag size={12} aria-hidden="true" />
                Alta
              </span>
            )}
          </div>
        )}

        <div className="mobile-create-tbar">
          <button
            type="button"
            className="clean-icon-btn"
            style={{ width: 38, height: 38, color: effectiveDateStr ? 'var(--primary-text)' : undefined }}
            aria-label="Alternar data (Hoje / Amanhã)"
            title="Data rápida"
            onClick={cycleQuickDate}
          >
            <Calendar size={18} aria-hidden="true" />
          </button>

          {mode === 'task' && (
            <>
              <button
                type="button"
                className="clean-icon-btn"
                style={{ width: 38, height: 38, color: effectiveStarred ? 'var(--error-text)' : undefined }}
                aria-label="Alternar prioridade alta"
                aria-pressed={effectiveStarred}
                title="Prioridade alta"
                onClick={() => setManualStarred((s) => !s)}
              >
                <Flag size={18} aria-hidden="true" />
              </button>

              <button
                type="button"
                className="clean-icon-btn"
                style={{ width: 38, height: 38, color: effectiveList ? 'var(--primary-text)' : undefined }}
                aria-label="Escolher lista"
                title="Alternar lista"
                onClick={cycleList}
              >
                <Hash size={18} aria-hidden="true" />
              </button>
            </>
          )}

          <button
            type="button"
            className="clean-icon-btn"
            style={{ width: 38, height: 38 }}
            aria-label="Abrir formulário completo"
            title="Mais opções"
            onClick={() => {
              onClose();
              if (mode === 'event') {
                openNewEventModal(effectiveDateStr || undefined);
              } else {
                openNewItemModal({
                  isProject: false,
                  starred: effectiveStarred,
                  listId: effectiveList?.id,
                  reminderEnabled: Boolean(effectiveDateStr),
                  reminderAt: effectiveDateStr ? `${effectiveDateStr}T${parsed.time || '12:00'}` : undefined
                });
              }
            }}
          >
            <SlidersHorizontal size={17} aria-hidden="true" />
          </button>

          <button
            type="submit"
            className="mobile-create-send"
            disabled={!text.trim()}
            aria-label="Salvar"
          >
            <ArrowUp size={19} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
