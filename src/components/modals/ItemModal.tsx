import { useEffect, useRef, useState } from 'react';
import {
  AlignLeft,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronsUpDown,
  Clock,
  Kanban,
  List,
  MessageSquare,
  Palette,
  Pencil,
  Plus,
  Repeat,
  Send,
  Star,
  Trash2,
  X
} from 'lucide-react';
import { type RecurrenceFreq, type TaskItem } from '../../../shared/types';
import { ColorDropdown } from '../ui/ColorSwatchPicker';
import { CustomSelect } from '../ui/CustomSelect';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from './ModalDialog';
import { usePresence } from '../../utils/usePresence';
import { MarkdownEditor } from '../MarkdownEditor';
import { DateTimePicker } from '../ui/DateTimePicker';
import { QuickTimeChips } from '../ui/QuickTimeChips';
import { formatRelativeTime, offsetDateTimeISO, toDateStr, uid } from '../../utils/dates';
import { renderMarkdownToHtml } from '../../utils/markdown';
import { RECURRENCE_OPTIONS } from '../../utils/recurrence';

export function ItemModal() {
  const {
    items,
    lists,
    kanbanColumns,
    weekStartsOn,
    typeColors,
    editingItemId,
    newItemDefaults,
    closeItemModal,
    saveItem,
    deleteItem,
    notify
  } = useWorkspace();

  const isOpen = newItemDefaults !== null || editingItemId !== null;
  const isNew = editingItemId === null && newItemDefaults !== null;

  const [draft, setDraft] = useState<TaskItem | null>(null);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [kanbanTouched, setKanbanTouched] = useState(false);
  const [mdDefaultMode, setMdDefaultMode] = useState<'edit' | 'preview'>('edit');
  const [checklistsOpen, setChecklistsOpen] = useState<boolean>(() => {
    return localStorage.getItem('lp_agenda_item_checklists_open') !== 'false';
  });
  const [commentsOpen, setCommentsOpen] = useState<boolean>(() => {
    return localStorage.getItem('lp_agenda_item_comments_open') !== 'false';
  });
  const [addingNamedChecklist, setAddingNamedChecklist] = useState(false);
  const [newChecklistTitle, setNewChecklistTitle] = useState('');
  const [quickStepInput, setQuickStepInput] = useState('');
  const [checklistInputs, setChecklistInputs] = useState<Record<string, string>>({});
  const [newComment, setNewComment] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [hideCompletedByChecklist, setHideCompletedByChecklist] = useState<Record<string, boolean>>({});
  const [projectTab, setProjectTab] = useState<'checklists' | 'details' | 'comments'>('details');
  const [isDesktopWide, setIsDesktopWide] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 960px)').matches : true
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 960px)');
    const onChange = () => setIsDesktopWide(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const titleRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const defaultTodoColumnId =
    kanbanColumns.find((c) => /a fazer|todo/i.test(c.name))?.id || kanbanColumns[0]?.id || '';
  const { mounted } = usePresence(isOpen, 170);

  useEffect(() => {
    if (!mounted) {
      setDraft(null);
      setTitleError(null);
      return;
    }
    if (!isOpen) return;

    if (editingItemId) {
      const existing = itemsRef.current.find((i) => i.id === editingItemId);
      if (existing) {
        setDraft(JSON.parse(JSON.stringify(existing)));
        setMdDefaultMode(existing.description.trim() ? 'preview' : 'edit');
        setKanbanTouched(Boolean(existing.kanbanColumnId));
        setProjectTab(existing.isProject && existing.checklists.length > 0 ? 'checklists' : 'details');
      }
    } else if (newItemDefaults) {
      const isProject = Boolean(newItemDefaults.isProject);
      const reminderEnabled = Boolean(newItemDefaults.reminderEnabled);
      const explicitKanban = newItemDefaults.kanbanColumnId !== undefined;
      setDraft({
        id: uid('item'),
        title: '',
        description: '',
        isProject,
        completed: false,
        starred: Boolean(newItemDefaults.starred),
        reminderEnabled,
        reminderAt: newItemDefaults.reminderAt || offsetDateTimeISO(0, 12, 0),
        reminderAllDay: Boolean(newItemDefaults.reminderAllDay),
        recurrence: isProject ? 'none' : newItemDefaults.recurrence || 'none',
        recurrenceEnd: isProject ? '' : newItemDefaults.recurrenceEnd || '',
        listId: newItemDefaults.listId !== undefined ? newItemDefaults.listId : lists[0]?.id || '',
        kanbanColumnId: explicitKanban
          ? newItemDefaults.kanbanColumnId || ''
          : reminderEnabled
            ? defaultTodoColumnId
            : '',
        kanbanPosition: 0,
        checklists: [],
        comments: [],
        createdAt: new Date().toISOString()
      });
      setMdDefaultMode('edit');
      setKanbanTouched(explicitKanban);
      setProjectTab('details');
      setTimeout(() => titleRef.current?.focus(), 40);
    }

    setTitleError(null);
    setAddingNamedChecklist(false);
    setNewChecklistTitle('');
    setQuickStepInput('');
    setChecklistInputs({});
    setNewComment('');
    setEditingCommentId(null);
    setEditingCommentText('');
    setHideCompletedByChecklist({});
    setSaving(false);
  }, [isOpen, mounted, editingItemId, newItemDefaults, lists, defaultTodoColumnId]);

  if (!mounted || !draft) return null;

  const remDate = draft.reminderAt ? draft.reminderAt.slice(0, 10) : toDateStr(new Date());
  const remTime = draft.reminderAt && draft.reminderAt.length >= 16 ? draft.reminderAt.slice(11, 16) : '12:00';

  const handleToggleProject = (isProject: boolean) => {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            isProject,
            ...(isProject ? { recurrence: 'none' as RecurrenceFreq, recurrenceEnd: '' } : {})
          }
        : prev
    );
  };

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

  const handleToggleReminder = (enabled: boolean) => {
    setDraft((prev) => {
      if (!prev) return prev;
      let nextKanban = prev.kanbanColumnId;
      if (enabled && !prev.kanbanColumnId) {
        nextKanban = defaultTodoColumnId;
      } else if (!enabled && !kanbanTouched) {
        nextKanban = '';
      }
      return {
        ...prev,
        reminderEnabled: enabled,
        reminderAt: enabled && !prev.reminderAt ? offsetDateTimeISO(0, 12, 0) : prev.reminderAt,
        kanbanColumnId: nextKanban,
        ...(enabled ? {} : { recurrence: 'none' as RecurrenceFreq, recurrenceEnd: '' })
      };
    });
  };

  const handleAddChecklist = () => {
    if (!newChecklistTitle.trim()) return;
    setDraft({
      ...draft,
      checklists: [...draft.checklists, { id: uid('cl'), title: newChecklistTitle.trim(), items: [] }]
    });
    setNewChecklistTitle('');
    setAddingNamedChecklist(false);
  };

  const handleAddQuickStep = () => {
    const text = quickStepInput.trim();
    if (!text) return;
    setDraft((prev) => {
      if (!prev) return prev;
      if (prev.checklists.length === 0) {
        return {
          ...prev,
          checklists: [{ id: uid('cl'), title: 'Checklist', items: [{ id: uid('cli'), text, done: false }] }]
        };
      }
      return {
        ...prev,
        checklists: prev.checklists.map((cl, idx) =>
          idx === 0 ? { ...cl, items: [...cl.items, { id: uid('cli'), text, done: false }] } : cl
        )
      };
    });
    setQuickStepInput('');
  };

  const handleAddChecklistItem = (clId: string) => {
    const text = (checklistInputs[clId] || '').trim();
    if (!text) return;
    setDraft({
      ...draft,
      checklists: draft.checklists.map((cl) =>
        cl.id === clId ? { ...cl, items: [...cl.items, { id: uid('cli'), text, done: false }] } : cl
      )
    });
    setChecklistInputs((prev) => ({ ...prev, [clId]: '' }));
  };

  const persistComments = (nextComments: TaskItem['comments']) => {
    if (isNew) return;
    const existing = itemsRef.current.find((i) => i.id === draft.id);
    if (!existing) return;
    void saveItem({ ...existing, comments: nextComments }, false, { silent: true });
  };

  const handleAddComment = () => {
    if (!newComment.trim()) return;
    const nextComments = [
      ...draft.comments,
      { id: uid('cm'), author: 'Você', text: newComment.trim(), createdAt: new Date().toISOString() }
    ];
    setDraft({
      ...draft,
      comments: nextComments
    });
    setNewComment('');
    persistComments(nextComments);
  };

  const handleSaveEditComment = () => {
    if (!editingCommentId) return;
    const trimmed = editingCommentText.trim();
    if (!trimmed) {
      notify('O comentário não pode ficar vazio', undefined, 'error');
      return;
    }
    const nextComments = draft.comments.map((cm) => (cm.id === editingCommentId ? { ...cm, text: trimmed } : cm));
    setDraft({
      ...draft,
      comments: nextComments
    });
    setEditingCommentId(null);
    setEditingCommentText('');
    persistComments(nextComments);
  };

  const handleDeleteComment = (id: string) => {
    const removed = draft.comments.find((x) => x.id === id);
    if (!removed) return;
    const nextComments = draft.comments.filter((x) => x.id !== id);
    setDraft((prev) => (prev ? { ...prev, comments: nextComments } : prev));
    if (editingCommentId === id) {
      setEditingCommentId(null);
      setEditingCommentText('');
    }
    persistComments(nextComments);
    notify('Comentário removido', undefined, 'default', {
      label: 'Desfazer',
      onClick: () => {
        setDraft((prev) => {
          if (!prev) return prev;
          const restored = [...prev.comments, removed];
          persistComments(restored);
          return { ...prev, comments: restored };
        });
      }
    });
  };

  const handleSave = async () => {
    if (!draft.title.trim()) {
      setTitleError(draft.isProject ? 'Informe um título para o projeto.' : 'Informe um título para a tarefa.');
      titleRef.current?.focus();
      return;
    }

    let finalChecklists = draft.checklists;
    if (draft.isProject) {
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
        const pendingItem = (checklistInputs[cl.id] || '').trim();
        return pendingItem
          ? { ...cl, items: [...cl.items, { id: uid('cli'), text: pendingItem, done: false }] }
          : cl;
      });
    }

    const pendingComment = draft.isProject ? newComment.trim() : '';
    const finalComments = pendingComment
      ? [...draft.comments, { id: uid('cm'), author: 'Você', text: pendingComment, createdAt: new Date().toISOString() }]
      : draft.comments;

    setSaving(true);
    try {
      await saveItem(
        {
          ...draft,
          title: draft.title.trim(),
          checklists: finalChecklists,
          comments: finalComments,
          recurrence: draft.isProject || !draft.reminderEnabled ? 'none' : draft.recurrence || 'none',
          recurrenceEnd:
            draft.isProject || !draft.reminderEnabled || !draft.recurrence || draft.recurrence === 'none'
              ? ''
              : draft.recurrenceEnd || ''
        },
        isNew
      );
      closeItemModal();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    await deleteItem(draft.id);
    closeItemModal();
  };

  const recurrenceLabel =
    RECURRENCE_OPTIONS.find((opt) => opt.value === (draft.recurrence || 'none'))?.label || 'Não se repete';
  const kanbanLabel =
    kanbanColumns.find((c) => c.id === draft.kanbanColumnId)?.name || 'Não exibir no Quadro';

  const projectChecklistTotals = draft.checklists.reduce(
    (acc, cl) => {
      acc.total += cl.items.length;
      acc.done += cl.items.filter((x) => x.done).length;
      return acc;
    },
    { total: 0, done: 0 }
  );
  const projectChecklistPct = projectChecklistTotals.total
    ? Math.round((projectChecklistTotals.done / projectChecklistTotals.total) * 100)
    : 0;

  const isMobileProjectTabs = draft.isProject && !isDesktopWide;
  const showChecklistsBody = isMobileProjectTabs || checklistsOpen;
  const showCommentsBody = isMobileProjectTabs || commentsOpen;

  const heroSection = (
    <div className="gc-hero-with-lead">
          <div className="gc-hero-lead-row">
            <span className="gc-hero-lead-slot">
              <button
                type="button"
                className={`clean-chk ${draft.starred ? 'p-high' : ''} ${draft.completed ? 'done' : ''}`}
                aria-label={draft.completed ? 'Marcar como pendente' : 'Marcar como concluída'}
                aria-pressed={draft.completed}
                onClick={() => setDraft({ ...draft, completed: !draft.completed })}
              >
                {draft.completed && <Check size={10} strokeWidth={3} aria-hidden="true" />}
              </button>
            </span>

            <input
              id="item-title-input"
              ref={titleRef}
              type="text"
              className={`gc-title-input ${draft.completed ? 'done' : ''}`}
              aria-label={draft.isProject ? 'Nome do projeto' : 'Nome da tarefa'}
              aria-invalid={Boolean(titleError)}
              aria-describedby={titleError ? 'item-title-error' : undefined}
              value={draft.title}
              placeholder={draft.isProject ? 'Adicionar título do projeto' : 'Adicionar título'}
              onChange={(e) => {
                setDraft({ ...draft, title: e.target.value });
                if (titleError && e.target.value.trim()) setTitleError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  void handleSave();
                }
              }}
            />
          </div>

          <div className="gc-hero-sub-indent">
            {titleError && (
              <p id="item-title-error" className="gc-inline-error" role="alert">
                {titleError}
              </p>
            )}

            <div className="gc-type-pills" role="group" aria-label="Tipo do item">
              <button
                type="button"
                className={`gc-pill ${!draft.isProject ? 'active' : ''}`}
                aria-pressed={!draft.isProject}
                onClick={() => handleToggleProject(false)}
              >
                Tarefa
              </button>
              <button
                type="button"
                className={`gc-pill ${draft.isProject ? 'active' : ''}`}
                aria-pressed={draft.isProject}
                onClick={() => handleToggleProject(true)}
              >
                Projeto
              </button>
            </div>
          </div>
        </div>
  );

  const descriptionSection = (
        <div className="gc-row">
          <span className="gc-row-ico" aria-hidden="true">
            <AlignLeft size={19} strokeWidth={1.75} />
          </span>
          <div className="gc-row-content gc-md-wrap">
            <MarkdownEditor
              key={`item-desc-${draft.id}`}
              id="item-desc-input"
              ariaLabel="Detalhes"
              value={draft.description}
              onChange={(next) => setDraft({ ...draft, description: next })}
              rows={4}
              compact
              collapsible
              defaultMode={mdDefaultMode}
              placeholder="Adicionar detalhes"
              emptyPreviewText="Sem detalhes."
              onSave={
                !isNew
                  ? async (nextDesc) => {
                      const existing = itemsRef.current.find((i) => i.id === draft.id);
                      if (!existing) return;
                      await saveItem({ ...existing, description: nextDesc }, false, { silent: true });
                    }
                  : undefined
              }
            />
          </div>
        </div>
  );

  const propertiesSection = (
    <>
        {/* Date & Time + QuickTimeChips */}
        <div className="gc-row">
          <span className="gc-row-ico" aria-hidden="true">
            <Clock size={19} strokeWidth={1.75} />
          </span>
          <div className="gc-row-content gc-schedule-stack">
            {draft.reminderEnabled ? (
              <>
                <label className="gc-switch-row">
                  <span>Dia inteiro</span>
                  <button
                    type="button"
                    role="switch"
                    className="gc-switch"
                    aria-checked={Boolean(draft.reminderAllDay)}
                    aria-label="Lembrete de dia inteiro"
                    onClick={() => setDraft({ ...draft, reminderAllDay: !draft.reminderAllDay })}
                  >
                    <span className="gc-switch-thumb" aria-hidden="true" />
                  </button>
                </label>

                <DateTimePicker
                  id="item-rem-date"
                  variant="plain"
                  weekStartsOn={weekStartsOn}
                  ariaLabel="Data e hora"
                  mode={draft.reminderAllDay ? 'date' : 'datetime'}
                  value={draft.reminderAllDay ? remDate : `${remDate}T${remTime}`}
                  onChange={(next) =>
                    setDraft({
                      ...draft,
                      reminderAt: draft.reminderAllDay ? `${next}T${remTime}` : next
                    })
                  }
                />

                <div className="gc-chips-row">
                  <QuickTimeChips
                    selectedDate={remDate}
                    selectedTime={remTime}
                    allDay={draft.reminderAllDay}
                    onSelect={(sel) =>
                      setDraft({ ...draft, reminderAllDay: false, reminderAt: sel.iso })
                    }
                  />
                </div>

                <button
                  type="button"
                  className="gc-sub-action"
                  onClick={() => handleToggleReminder(false)}
                >
                  Sem data e horário
                </button>
              </>
            ) : (
              <button
                type="button"
                className="gc-placeholder-btn"
                onClick={() => handleToggleReminder(true)}
              >
                Adicionar data e hora
              </button>
            )}
          </div>
        </div>

        {/* Recurrence (scheduled tasks only) */}
        {!draft.isProject && draft.reminderEnabled && (
          <div className="gc-row">
            <span className="gc-row-ico" aria-hidden="true">
              <Repeat size={19} strokeWidth={1.75} />
            </span>
            <div className="gc-row-content gc-schedule-stack">
              <div className="gc-native-select-wrap">
                <span className="gc-native-select-label">{recurrenceLabel}</span>
                <ChevronsUpDown size={16} className="gc-native-select-chev" aria-hidden="true" />
                <select
                  id="item-recurrence-select"
                  className="gc-native-select"
                  aria-label="Repetição"
                  value={draft.recurrence || 'none'}
                  onChange={(e) => {
                    const freq = e.target.value as RecurrenceFreq;
                    setDraft({
                      ...draft,
                      recurrence: freq,
                      recurrenceEnd: freq === 'none' ? '' : draft.recurrenceEnd || ''
                    });
                  }}
                >
                  {RECURRENCE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {draft.recurrence && draft.recurrence !== 'none' && (
                <DateTimePicker
                  id="item-recurrence-end"
                  variant="plain"
                  weekStartsOn={weekStartsOn}
                  mode="date"
                  clearable
                  min={remDate}
                  placeholder="Termina em (opcional)"
                  ariaLabel="Data final da repetição"
                  value={draft.recurrenceEnd || ''}
                  onChange={(nextEnd) => setDraft({ ...draft, recurrenceEnd: nextEnd })}
                />
              )}
            </div>
          </div>
        )}

        {/* List dropdown */}
        <div className="gc-row">
          <span className="gc-row-ico" aria-hidden="true">
            <List size={19} strokeWidth={1.75} />
          </span>
          <div className="gc-row-content">
            <CustomSelect
              id="item-list-select"
              className="gc-select"
              ariaLabel="Lista"
              value={draft.listId}
              onChange={(val) => setDraft({ ...draft, listId: val })}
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

        {/* Kanban column */}
        {kanbanColumns.length > 0 && (
          <div className="gc-row">
            <span className="gc-row-ico" aria-hidden="true">
              <Kanban size={19} strokeWidth={1.75} />
            </span>
            <div className="gc-row-content">
              <div className="gc-native-select-wrap">
                <span className={`gc-native-select-label ${!draft.kanbanColumnId ? 'muted' : ''}`}>
                  {kanbanLabel}
                </span>
                <ChevronsUpDown size={16} className="gc-native-select-chev" aria-hidden="true" />
                <select
                  id="item-kanban-select"
                  className="gc-native-select"
                  aria-label="Coluna no Quadro"
                  value={draft.kanbanColumnId}
                  onChange={(e) => {
                    setKanbanTouched(true);
                    setDraft({ ...draft, kanbanColumnId: e.target.value });
                  }}
                >
                  <option value="">Não exibir no Quadro</option>
                  {kanbanColumns.map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Color override (default per type or individual) */}
        <div className="gc-row">
          <span className="gc-row-ico" aria-hidden="true">
            <Palette size={19} strokeWidth={1.75} />
          </span>
          <div className="gc-row-content">
            <ColorDropdown
              value={draft.color || ''}
              onChange={(hex) => setDraft({ ...draft, color: hex })}
              ariaLabel={draft.isProject ? 'Cor do projeto' : 'Cor da tarefa'}
              defaultOption={{
                label: 'Padrão',
                color: draft.isProject ? typeColors.project : typeColors.task
              }}
            />
          </div>
        </div>

        {/* High priority / Starred */}
        <div className="gc-row">
          <span className="gc-row-ico" aria-hidden="true">
            <Star
              size={19}
              strokeWidth={1.75}
              color={draft.starred ? 'var(--warning)' : undefined}
              fill={draft.starred ? 'var(--warning)' : 'none'}
            />
          </span>
          <div className="gc-row-content">
            <label className="gc-switch-row">
              <span>Prioridade alta (Favorito)</span>
              <button
                type="button"
                role="switch"
                className="gc-switch"
                aria-checked={draft.starred}
                aria-label="Marcar como prioridade alta"
                onClick={() => setDraft({ ...draft, starred: !draft.starred })}
              >
                <span className="gc-switch-thumb" aria-hidden="true" />
              </button>
            </label>
          </div>
        </div>
    </>
  );

  const checklistsSection = draft.isProject ? (
          <div className="gc-row">
            <span className="gc-row-ico" aria-hidden="true">
              <CheckSquare size={19} strokeWidth={1.75} />
            </span>
            <div className="gc-row-content gc-project-block">
              <div className="gc-project-head">
                <button
                  type="button"
                  className="gc-section-toggle"
                  aria-expanded={showChecklistsBody}
                  onClick={toggleChecklistsOpen}
                >
                  <ChevronDown size={15} className="chev" aria-hidden="true" />
                  <span>Checklists</span>
                  {draft.checklists.length > 0 && (
                    <span className="gc-cl-card-cnt tabular">{draft.checklists.length}</span>
                  )}
                </button>
                {showChecklistsBody && (
                  <button
                    type="button"
                    className="gc-project-add-btn"
                    onClick={() => setAddingNamedChecklist((v) => !v)}
                  >
                    <Plus size={14} aria-hidden="true" />
                    <span>Nova lista</span>
                  </button>
                )}
              </div>
            </div>

            {showChecklistsBody && (
              <div className="gc-row-full">
                  {addingNamedChecklist && (
                    <div className="gc-inline-composer">
                      <input
                        type="text"
                        className="gc-composer-input"
                        aria-label="Nome da nova checklist"
                        placeholder="Ex.: Etapas, Revisão, Entrega…"
                        value={newChecklistTitle}
                        onChange={(e) => setNewChecklistTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddChecklist();
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="gc-composer-btn"
                        aria-label="Criar checklist"
                        disabled={!newChecklistTitle.trim()}
                        onClick={handleAddChecklist}
                      >
                        <Plus size={16} aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  {draft.checklists.length === 0 ? (
                    <div className="gc-inline-composer">
                      <input
                        type="text"
                        className="gc-composer-input"
                        aria-label="Adicionar etapa à checklist"
                        placeholder="Adicionar etapa da checklist…"
                        value={quickStepInput}
                        onChange={(e) => setQuickStepInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddQuickStep();
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="gc-composer-btn"
                        aria-label="Adicionar etapa"
                        disabled={!quickStepInput.trim()}
                        onClick={handleAddQuickStep}
                      >
                        <Plus size={16} aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <div className="gc-cl-list">
                      {draft.checklists.map((cl) => {
                        const total = cl.items.length;
                        const done = cl.items.filter((x) => x.done).length;
                        const pct = total ? Math.round((done / total) * 100) : 0;
                        const hideDone = hideCompletedByChecklist[cl.id] ?? true;
                        const visibleItems = hideDone ? cl.items.filter((x) => !x.done) : cl.items;

                        return (
                          <div key={cl.id} className="gc-cl-card">
                            <div className="gc-cl-card-head">
                              <span className="gc-cl-card-title">{cl.title}</span>
                              {done > 0 && (
                                <button
                                  type="button"
                                  className="gc-cl-hide-btn"
                                  aria-pressed={hideDone}
                                  onClick={() =>
                                    setHideCompletedByChecklist((prev) => ({
                                      ...prev,
                                      [cl.id]: !(prev[cl.id] ?? true)
                                    }))
                                  }
                                >
                                  {hideDone ? `Mostrar (${done})` : 'Ocultar concluídos'}
                                </button>
                              )}
                              <span className="gc-cl-card-cnt tabular">
                                {done}/{total} ({pct}%)
                              </span>
                              <button
                                type="button"
                                className="clean-icon-btn"
                                style={{ width: 28, height: 28 }}
                                aria-label={`Excluir checklist ${cl.title}`}
                                onClick={() => {
                                  const removed = cl;
                                  setDraft((prev) =>
                                    prev
                                      ? { ...prev, checklists: prev.checklists.filter((x) => x.id !== cl.id) }
                                      : prev
                                  );
                                  notify('Checklist removida', removed.title, 'default', {
                                    label: 'Desfazer',
                                    onClick: () => {
                                      setDraft((prev) =>
                                        prev ? { ...prev, checklists: [...prev.checklists, removed] } : prev
                                      );
                                    }
                                  });
                                }}
                              >
                                <X size={14} aria-hidden="true" />
                              </button>
                            </div>

                            {total > 0 && (
                              <div className="gc-cl-prog">
                                <div
                                  className={`gc-cl-prog-fill ${pct === 100 ? 'complete' : ''}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            )}

                            {visibleItems.length === 0 && hideDone && total > 0 ? (
                              <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                                Todos os {total} itens concluídos estão ocultos.
                              </div>
                            ) : (
                              visibleItems.length > 0 && (
                                <div className="gc-cl-items">
                                  {visibleItems.map((ci) => (
                                    <div key={ci.id} className="gc-cl-item">
                                      <button
                                        type="button"
                                        className={`clean-chk ${ci.done ? 'done' : ''}`}
                                        aria-label={ci.done ? `Reabrir ${ci.text}` : `Concluir ${ci.text}`}
                                        aria-pressed={ci.done}
                                        onClick={() => {
                                          const nextChecklists = draft.checklists.map((x) =>
                                            x.id === cl.id
                                              ? {
                                                  ...x,
                                                  items: x.items.map((it) =>
                                                    it.id === ci.id ? { ...it, done: !it.done } : it
                                                  )
                                                }
                                              : x
                                          );
                                          setDraft({ ...draft, checklists: nextChecklists });
                                          if (!isNew && editingItemId) {
                                            const existing = itemsRef.current.find((i) => i.id === editingItemId);
                                            if (existing) {
                                              void saveItem(
                                                { ...existing, checklists: nextChecklists },
                                                false,
                                                { silent: true }
                                              );
                                            }
                                          }
                                        }}
                                      >
                                        {ci.done && <Check size={10} strokeWidth={3} aria-hidden="true" />}
                                      </button>
                                      <span className={`gc-cl-item-text ${ci.done ? 'done' : ''}`}>
                                        {ci.text}
                                      </span>
                                      <button
                                        type="button"
                                        className="clean-icon-btn"
                                        style={{ width: 26, height: 26 }}
                                        aria-label={`Remover etapa ${ci.text}`}
                                        onClick={() =>
                                          setDraft({
                                            ...draft,
                                            checklists: draft.checklists.map((x) =>
                                              x.id === cl.id
                                                ? { ...x, items: x.items.filter((it) => it.id !== ci.id) }
                                                : x
                                            )
                                          })
                                        }
                                      >
                                        <X size={13} aria-hidden="true" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )
                            )}

                            <div className="gc-inline-composer compact">
                              <input
                                type="text"
                                className="gc-composer-input"
                                aria-label={`Nova etapa para ${cl.title}`}
                                placeholder="Adicionar etapa…"
                                value={checklistInputs[cl.id] || ''}
                                onChange={(e) =>
                                  setChecklistInputs((prev) => ({ ...prev, [cl.id]: e.target.value }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddChecklistItem(cl.id);
                                  }
                                }}
                              />
                              <button
                                type="button"
                                className="gc-composer-btn"
                                aria-label={`Adicionar etapa em ${cl.title}`}
                                disabled={!(checklistInputs[cl.id] || '').trim()}
                                onClick={() => handleAddChecklistItem(cl.id)}
                              >
                                <Plus size={15} aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
              </div>
            )}
          </div>
  ) : null;

  const commentsSection = draft.isProject ? (
          <div className="gc-row">
            <span className="gc-row-ico" aria-hidden="true">
              <MessageSquare size={19} strokeWidth={1.75} />
            </span>
            <div className="gc-row-content gc-project-block">
              <div className="gc-project-head">
                <button
                  type="button"
                  className="gc-section-toggle"
                  aria-expanded={showCommentsBody}
                  onClick={toggleCommentsOpen}
                >
                  <ChevronDown size={15} className="chev" aria-hidden="true" />
                  <span>Comentários</span>
                  {draft.comments.length > 0 && (
                    <span className="gc-cl-card-cnt tabular">{draft.comments.length}</span>
                  )}
                </button>
              </div>
            </div>

            {showCommentsBody && (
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

                  {draft.comments.length > 0 && (
                    <div className="gc-cm-list">
                      {[...draft.comments].reverse().map((cm) => {
                        const isEditing = editingCommentId === cm.id;
                        return (
                          <div key={cm.id} className="gc-cl-card">
                            <div className="gc-cm-head">
                              <strong style={{ color: 'var(--fg)' }}>{cm.author}</strong>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <span className="tabular">{formatRelativeTime(cm.createdAt)}</span>
                                {!isEditing && (
                                  <button
                                    type="button"
                                    className="clean-icon-btn"
                                    style={{ width: 26, height: 26 }}
                                    aria-label="Editar comentário"
                                    onClick={() => {
                                      setEditingCommentId(cm.id);
                                      setEditingCommentText(cm.text);
                                    }}
                                  >
                                    <Pencil size={12} aria-hidden="true" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="clean-icon-btn"
                                  style={{ width: 26, height: 26 }}
                                  aria-label="Excluir comentário"
                                  onClick={() => handleDeleteComment(cm.id)}
                                >
                                  <Trash2 size={12} aria-hidden="true" />
                                </button>
                              </span>
                            </div>

                            {isEditing ? (
                              <div className="gc-project-block">
                                <MarkdownEditor
                                  key={`edit-comment-${cm.id}`}
                                  ariaLabel="Editar comentário"
                                  value={editingCommentText}
                                  onChange={setEditingCommentText}
                                  rows={3}
                                  compact
                                  autoFocus
                                  interactiveCheckboxes={false}
                                  emptyPreviewText="Comentário vazio."
                                  onSave={handleSaveEditComment}
                                  onSubmitShortcut={handleSaveEditComment}
                                  onEscape={() => {
                                    setEditingCommentId(null);
                                    setEditingCommentText('');
                                  }}
                                />
                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                                  <button
                                    type="button"
                                    className="clean-btn outline"
                                    style={{ height: 32, fontSize: 13 }}
                                    onClick={() => {
                                      setEditingCommentId(null);
                                      setEditingCommentText('');
                                    }}
                                  >
                                    Cancelar
                                  </button>
                                  <button
                                    type="button"
                                    className="clean-btn primary"
                                    style={{ height: 32, fontSize: 13 }}
                                    onClick={handleSaveEditComment}
                                  >
                                    Salvar
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div
                                className="md-preview gc-cm-body"
                                dangerouslySetInnerHTML={{ __html: renderMarkdownToHtml(cm.text, false) }}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
              </div>
            )}
          </div>
  ) : null;

  const deleteFooterSection = !isNew ? (
          <div className="gc-footer-delete-row">
            <button
              type="button"
              className="gc-footer-delete-btn"
              disabled={saving}
              onClick={() => void handleDelete()}
            >
              <Trash2 size={16} strokeWidth={1.85} aria-hidden="true" />
              <span>{draft.isProject ? 'Excluir projeto' : 'Excluir tarefa'}</span>
            </button>
          </div>
  ) : null;

  return (
    <ModalDialog
      open={isOpen}
      onClose={() => {
        if (!saving) closeItemModal();
      }}
      ariaLabel={
        isNew
          ? draft.isProject
            ? 'Novo projeto'
            : 'Nova tarefa'
          : draft.isProject
            ? 'Editar projeto'
            : 'Editar tarefa'
      }
      boxClassName={`modal-box gc-create-box ${draft.isProject ? 'gc-project-wide' : ''}`}
    >
      {/* Unified Header (Close | Overall Progress | Save) */}
      <div className="gc-sheet-head">
        <button
          type="button"
          className="gc-close-btn"
          aria-label="Fechar"
          disabled={saving}
          onClick={closeItemModal}
        >
          <X size={20} strokeWidth={1.9} aria-hidden="true" />
        </button>

        {draft.isProject && projectChecklistTotals.total > 0 && (
          <div className="gc-project-progress-pill" aria-label={`Progresso das checklists: ${projectChecklistPct}%`}>
            <span className="gc-project-mini-bar" aria-hidden="true">
              <i
                className={projectChecklistPct === 100 ? 'done' : ''}
                style={{ width: `${projectChecklistPct}%` }}
              />
            </span>
            <span className="tabular">
              {projectChecklistTotals.done}/{projectChecklistTotals.total} ({projectChecklistPct}%)
            </span>
          </div>
        )}

        <div className="gc-head-right">
          <button
            type="button"
            className="gc-save-btn"
            disabled={saving}
            onClick={() => void handleSave()}
          >
            {saving ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </div>

      {!draft.isProject ? (
        <div className="gc-sheet-body">
          {heroSection}
          {descriptionSection}
          {propertiesSection}
          {deleteFooterSection}
        </div>
      ) : isDesktopWide ? (
        <div className="gc-sheet-body gc-project-grid">
          <div className="gc-project-col-main">
            {heroSection}
            {descriptionSection}
            {checklistsSection}
          </div>
          <div className="gc-project-col-side">
            {propertiesSection}
            {commentsSection}
            {deleteFooterSection}
          </div>
        </div>
      ) : (
        <>
          <div className="gc-project-mobile-top">
            {heroSection}
            <div className="gc-project-tabs" role="tablist" aria-label="Seções do projeto">
              <button
                type="button"
                role="tab"
                className="gc-project-tab"
                aria-selected={projectTab === 'checklists'}
                onClick={() => setProjectTab('checklists')}
              >
                Checklists
                {projectChecklistTotals.total > 0 && (
                  <span className="gc-project-tab-cnt tabular">
                    {projectChecklistTotals.done}/{projectChecklistTotals.total}
                  </span>
                )}
              </button>
              <button
                type="button"
                role="tab"
                className="gc-project-tab"
                aria-selected={projectTab === 'details'}
                onClick={() => setProjectTab('details')}
              >
                Detalhes
              </button>
              <button
                type="button"
                role="tab"
                className="gc-project-tab"
                aria-selected={projectTab === 'comments'}
                onClick={() => setProjectTab('comments')}
              >
                Comentários
                {draft.comments.length > 0 && (
                  <span className="gc-project-tab-cnt tabular">{draft.comments.length}</span>
                )}
              </button>
            </div>
          </div>

          <div className="gc-sheet-body gc-project-tab-panel" role="tabpanel">
            {projectTab === 'checklists' && checklistsSection}
            {projectTab === 'details' && (
              <>
                {descriptionSection}
                {propertiesSection}
                {deleteFooterSection}
              </>
            )}
            {projectTab === 'comments' && commentsSection}
          </div>
        </>
      )}
    </ModalDialog>
  );
}
