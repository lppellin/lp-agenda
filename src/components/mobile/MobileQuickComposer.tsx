import { useEffect, useRef, useState } from 'react';
import { CalendarPlus, CheckSquare, SlidersHorizontal, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { offsetDateStr, offsetDateTimeISO, toDateStr, uid } from '../../utils/dates';
import { ModalDialog } from '../modals/ModalDialog';

interface MobileQuickComposerProps {
  open: boolean;
  initialTime?: string;
  initialDate?: string;
  onClose: () => void;
}

export function MobileQuickComposer({ open, initialTime, initialDate, onClose }: MobileQuickComposerProps) {
  const { lists, kanbanColumns, saveItem, saveEvent, openNewItemModal, openNewEventModal, notify } = useWorkspace();
  const [kind, setKind] = useState<'task' | 'event'>('task');
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState<'today' | 'tomorrow' | 'none'>('today');
  const [time, setTime] = useState('09:00');
  const [listId, setListId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setSaving(false);
    if (initialTime) {
      setKind('event');
      setTime(initialTime);
      setWhen('today');
    } else {
      setKind('task');
      setWhen('today');
      setTime('09:00');
    }
    setListId(lists[0]?.id ?? '');
    const t = setTimeout(() => inputRef.current?.focus(), 80);
    return () => clearTimeout(t);
  }, [open, initialTime, lists]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean || saving) return;
    setSaving(true);
    try {
      const targetDate =
        initialDate || (when === 'tomorrow' ? offsetDateStr(1) : toDateStr(new Date()));

      if (kind === 'event') {
        const [hStr, mStr] = time.split(':');
        const h = Number(hStr || 9);
        const endH = String((h + 1) % 24).padStart(2, '0');
        await saveEvent(
          {
            id: uid('ev'),
            title: clean,
            description: '',
            date: targetDate,
            startTime: time,
            endTime: `${endH}:${mStr || '00'}`,
            allDay: false,
            color: '#2563eb'
          },
          true
        );
        notify('Evento criado', clean, 'success');
      } else {
        const [hStr, mStr] = time.split(':');
        const days = when === 'tomorrow' ? 1 : 0;
        const reminderAt =
          when === 'none'
            ? ''
            : initialDate
              ? `${initialDate}T${time}:00`
              : offsetDateTimeISO(days, Number(hStr || 9), Number(mStr || 0));

        await saveItem(
          {
            id: uid('item'),
            title: clean,
            description: '',
            isProject: false,
            completed: false,
            starred: false,
            reminderEnabled: when !== 'none',
            reminderAt,
            reminderAllDay: false,
            listId: listId || lists[0]?.id || '',
            kanbanColumnId: kanbanColumns[0]?.id || '',
            kanbanPosition: 0,
            checklists: [],
            comments: [],
            createdAt: new Date().toISOString()
          },
          true
        );
        notify('Tarefa criada', clean, 'success');
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const openFullForm = () => {
    onClose();
    if (kind === 'event') {
      openNewEventModal(initialDate || (when === 'tomorrow' ? offsetDateStr(1) : toDateStr(new Date())));
    } else {
      openNewItemModal({ isProject: false, listId: listId || undefined });
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      ariaLabel="Captura rápida"
      boxClassName="modal-box m2-composer-sheet"
    >
      <div className="m2-sheet-handle" aria-hidden="true" />
      <div className="modal-header">
        <div className="item-modal-type-group" role="tablist" aria-label="Tipo de item">
          <button
            type="button"
            role="tab"
            aria-selected={kind === 'task'}
            className={`item-modal-type-btn ${kind === 'task' ? 'active' : ''}`}
            onClick={() => setKind('task')}
          >
            <CheckSquare size={14} style={{ marginRight: 5, verticalAlign: '-2px' }} aria-hidden="true" />
            Tarefa
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={kind === 'event'}
            className={`item-modal-type-btn ${kind === 'event' ? 'active' : ''}`}
            onClick={() => setKind('event')}
          >
            <CalendarPlus size={14} style={{ marginRight: 5, verticalAlign: '-2px' }} aria-hidden="true" />
            Evento
          </button>
        </div>
        <button type="button" className="btn btn-icon btn-ghost" aria-label="Fechar" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSave}>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <input
            ref={inputRef}
            className="input"
            type="text"
            placeholder={kind === 'event' ? 'Nome do evento...' : 'O que precisa fazer?'}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Título"
          />

          <div className="m2-chips-scroll">
            <button
              type="button"
              className={`m2-chip ${when === 'today' ? 'active' : ''}`}
              onClick={() => setWhen('today')}
            >
              Hoje
            </button>
            <button
              type="button"
              className={`m2-chip ${when === 'tomorrow' ? 'active' : ''}`}
              onClick={() => setWhen('tomorrow')}
            >
              Amanhã
            </button>
            {kind === 'task' && (
              <button
                type="button"
                className={`m2-chip ${when === 'none' ? 'active' : ''}`}
                onClick={() => setWhen('none')}
              >
                Sem data
              </button>
            )}
            {when !== 'none' && (
              <input
                type="time"
                className="m2-chip m2-chip-time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                aria-label="Horário"
              />
            )}
          </div>

          {kind === 'task' && lists.length > 0 && (
            <div className="m2-chips-scroll">
              {lists.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  className={`m2-chip ${listId === l.id ? 'active' : ''}`}
                  onClick={() => setListId(l.id)}
                >
                  <span className="m2-dot" style={{ background: l.color }} aria-hidden="true" />
                  {l.name}
                </button>
              ))}
            </div>
          )}

          <button type="button" className="m2-more-link" onClick={openFullForm}>
            <SlidersHorizontal size={15} aria-hidden="true" />
            <span>Mais opções (Markdown, recorrência, subtarefas)</span>
          </button>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={!title.trim() || saving}>
            {saving ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
