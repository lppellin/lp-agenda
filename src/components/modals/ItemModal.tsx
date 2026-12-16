import { useEffect, useRef, useState } from 'react';
import {
  AlignLeft,
  Check,
  ChevronDown,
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
import { ProjectChecklistsSection } from '../ui/ProjectChecklistsSection';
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
  const [quickStepInput, setQuickStepInput] = useState('');
  const [checklistInputs, setChecklistInputs] = useState<Record<string, string>>({});
  const [newComment, setNewComment] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [deletedCommentUndo, setDeletedCommentUndo] = useState<{
    itemId: string;
    comment: TaskItem['comments'][number];
    index: number;
  } | null>(null);
  const [projectTab, setProjectTab] = useState<'checklists' | 'details' | 'comments'>('details');
  const [projectMainRatio, setProjectMainRatio] = useState<number>(() => {
    const raw = Number(localStorage.getItem('lp_agenda_project_col_ratio'));
    return Number.isFinite(raw) && raw >= 32 && raw <= 75 ? raw : 59;
  });
  const [isResizingCols, setIsResizingCols] = useState(false);
  const projectGridRef = useRef<HTMLDivElement>(null);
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
    setQuickStepInput('');
    setChecklistInputs({});
    setNewComment('');
    setEditingCommentId(null);
    setEditingCommentText('');
    setDeletedCommentUndo(null);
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

  const restoreDeletedComment = (
    targetItemId: string,
    removed: TaskItem['comments'][number],
    index: number
  ) => {
    setDeletedCommentUndo(null);
    const insertAt = (list: TaskItem['comments']) => {
      if (list.some((c) => c.id === removed.id)) return list;
      const next = [...list];
      next.splice(Math.min(Math.max(0, index), next.length), 0, removed);
      return next;
    };
    setDraft((prev) => (prev && prev.id === targetItemId ? { ...prev, comments: insertAt(prev.comments) } : prev));
    const existing = itemsRef.current.find((i) => i.id === targetItemId);
    if (existing) {
      void saveItem({ ...existing, comments: insertAt(existing.comments || []) }, false, { silent: true });
    }
  };

  const handleDeleteComment = (id: string) => {
    const idx = draft.comments.findIndex((x) => x.id === id);
    if (idx === -1) return;
    const removed = draft.comments[idx];
    const targetItemId = draft.id;
    const nextComments = draft.comments.filter((x) => x.id !== id);
    setDraft((prev) => (prev ? { ...prev, comments: nextComments } : prev));
    if (editingCommentId === id) {
      setEditingCommentId(null);
      setEditingCommentText('');
    }
    setDeletedCommentUndo({ itemId: targetItemId, comment: removed, index: idx });
    persistComments(nextComments);
    notify('Comentário removido', undefined, 'default', {
      label: 'Desfazer',
      onClick: () => restoreDeletedComment(targetItemId, removed, idx)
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

          {(titleError || isNew) && (
            <div className="gc-hero-sub-indent">
              {titleError && (
                <p id="item-title-error" className="gc-inline-error" role="alert">
                  {titleError}
                </p>
              )}

              {isNew && (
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
              )}
            </div>
          )}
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
              <CustomSelect
                id="item-recurrence-select"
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
              <CustomSelect
                id="item-kanban-select"
                className="gc-select"
                ariaLabel="Coluna no Quadro"
                value={draft.kanbanColumnId}
                onChange={(val) => {
                  setKanbanTouched(true);
                  setDraft({ ...draft, kanbanColumnId: val });
                }}
                options={[
                  { value: '', label: 'Não exibir no Quadro' },
                  ...kanbanColumns.map((col) => ({ value: col.id, label: col.name }))
                ]}
              />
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
    <ProjectChecklistsSection
      checklists={draft.checklists}
      isOpen={showChecklistsBody}
      onToggleOpen={toggleChecklistsOpen}
      quickStepInput={quickStepInput}
      onQuickStepInputChange={setQuickStepInput}
      checklistInputs={checklistInputs}
      onChecklistInputsChange={setChecklistInputs}
      weekStartsOn={weekStartsOn}
      onChange={(nextChecklists, opts) => {
        setDraft((prev) => (prev ? { ...prev, checklists: nextChecklists } : prev));
        if (opts?.persistImmediately && !isNew && editingItemId) {
          const existing = itemsRef.current.find((i) => i.id === editingItemId);
          if (existing) {
            void saveItem({ ...existing, checklists: nextChecklists }, false, { silent: true });
          }
        }
      }}
      onRemoveChecklist={(removed) => {
        notify('Checklist removida', removed.title, 'default', {
          label: 'Desfazer',
          onClick: () => {
            setDraft((prev) => {
              if (!prev) return prev;
              const restored = [...prev.checklists, removed];
              if (!isNew && editingItemId) {
                const existing = itemsRef.current.find((i) => i.id === editingItemId);
                if (existing) {
                  void saveItem({ ...existing, checklists: restored }, false, { silent: true });
                }
              }
              return { ...prev, checklists: restored };
            });
          }
        });
      }}
    />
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
                  {deletedCommentUndo && deletedCommentUndo.itemId === draft.id && (
                    <div className="gc-inline-undo" role="status">
                      <span>Comentário removido.</span>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <button
                          type="button"
                          className="clean-btn primary"
                          style={{ height: 28, fontSize: 12, padding: '0 10px' }}
                          onClick={() =>
                            restoreDeletedComment(
                              deletedCommentUndo.itemId,
                              deletedCommentUndo.comment,
                              deletedCommentUndo.index
                            )
                          }
                        >
                          Desfazer
                        </button>
                        <button
                          type="button"
                          className="clean-icon-btn"
                          style={{ width: 26, height: 26 }}
                          aria-label="Fechar aviso"
                          onClick={() => setDeletedCommentUndo(null)}
                        >
                          <X size={13} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}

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

                  {deletedCommentUndo && deletedCommentUndo.itemId === draft.id && (
                    <div className="gc-inline-undo" role="status">
                      <span>Comentário removido.</span>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <button
                          type="button"
                          className="clean-btn primary"
                          style={{ height: 28, fontSize: 12, padding: '0 10px' }}
                          onClick={() =>
                            restoreDeletedComment(
                              deletedCommentUndo.itemId,
                              deletedCommentUndo.comment,
                              deletedCommentUndo.index
                            )
                          }
                        >
                          Desfazer
                        </button>
                        <button
                          type="button"
                          className="clean-icon-btn"
                          style={{ width: 26, height: 26 }}
                          aria-label="Fechar aviso"
                          onClick={() => setDeletedCommentUndo(null)}
                        >
                          <X size={13} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}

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
                                  hideToolbarSave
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
        <div
          ref={projectGridRef}
          className={`gc-sheet-body gc-project-grid ${isResizingCols ? 'resizing' : ''}`}
          style={{
            gridTemplateColumns: `minmax(280px, ${projectMainRatio}%) 8px minmax(260px, 1fr)`
          }}
        >
          <div className="gc-project-col-main">
            {heroSection}
            {descriptionSection}
            {checklistsSection}
          </div>
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Redimensionar colunas do projeto"
            aria-valuemin={32}
            aria-valuemax={72}
            aria-valuenow={Math.round(projectMainRatio)}
            tabIndex={0}
            title="Arraste para redimensionar (duplo clique para restaurar)"
            className={`gc-project-resizer ${isResizingCols ? 'dragging' : ''}`}
            onDoubleClick={() => {
              setProjectMainRatio(59);
              localStorage.setItem('lp_agenda_project_col_ratio', '59');
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                e.preventDefault();
                const delta = e.key === 'ArrowLeft' ? -2 : 2;
                setProjectMainRatio((prev) => {
                  const next = Math.min(72, Math.max(32, prev + delta));
                  localStorage.setItem('lp_agenda_project_col_ratio', String(next));
                  return next;
                });
              }
            }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              const gridEl = projectGridRef.current;
              if (!gridEl) return;
              e.preventDefault();
              setIsResizingCols(true);

              const updateFromClientX = (clientX: number) => {
                const rect = gridEl.getBoundingClientRect();
                if (rect.width <= 0) return;
                const minPct = Math.max(32, (280 / rect.width) * 100);
                const maxPct = Math.min(72, 100 - (260 / rect.width) * 100);
                const rawPct = ((clientX - rect.left) / rect.width) * 100;
                const clamped = Math.min(Math.max(minPct, maxPct), Math.max(minPct, rawPct));
                const rounded = Math.round(clamped * 10) / 10;
                setProjectMainRatio(rounded);
                localStorage.setItem('lp_agenda_project_col_ratio', String(rounded));
              };

              const onMove = (ev: PointerEvent) => updateFromClientX(ev.clientX);
              const onUp = () => {
                setIsResizingCols(false);
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                window.removeEventListener('pointercancel', onUp);
              };

              window.addEventListener('pointermove', onMove);
              window.addEventListener('pointerup', onUp);
              window.addEventListener('pointercancel', onUp);
            }}
          />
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
