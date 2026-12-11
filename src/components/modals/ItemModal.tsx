import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  MessageSquare,
  Pencil,
  Plus,
  Repeat,
  Star,
  Trash2,
  X
} from 'lucide-react';
import type { RecurrenceFreq, TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from './ModalDialog';
import { usePresence } from '../../utils/usePresence';
import { MarkdownEditor } from '../MarkdownEditor';
import { CustomSelect } from '../ui/CustomSelect';
import { DatePicker } from '../ui/DatePicker';
import { TimePicker } from '../ui/TimePicker';
import { formatRelativeTime, getTimeSuggestionChips, offsetDateTimeISO, toDateStr, uid } from '../../utils/dates';
import { renderMarkdownToHtml } from '../../utils/markdown';
import { RECURRENCE_OPTIONS } from '../../utils/recurrence';

export function ItemModal() {
  const {
    items,
    lists,
    kanbanColumns,
    editingItemId,
    newItemDefaults,
    closeItemModal,
    saveItem,
    deleteItem,
    notify
  } = useWorkspace();

  const isOpen = editingItemId !== null || newItemDefaults !== null;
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
  const [newChecklistTitle, setNewChecklistTitle] = useState('');
  const [checklistInputs, setChecklistInputs] = useState<Record<string, string>>({});
  const [newComment, setNewComment] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [hideCompletedByChecklist, setHideCompletedByChecklist] = useState<Record<string, boolean>>({});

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
      setTimeout(() => titleRef.current?.focus(), 30);
    }

    setTitleError(null);
    setNewChecklistTitle('');
    setChecklistInputs({});
    setNewComment('');
    setEditingCommentId(null);
    setEditingCommentText('');
    setHideCompletedByChecklist({});
  }, [isOpen, mounted, editingItemId, newItemDefaults, lists, defaultTodoColumnId]);

  if (!mounted || !draft) return null;

  const remDate = draft.reminderAt ? draft.reminderAt.slice(0, 10) : toDateStr(new Date());
  const remTime = draft.reminderAt && draft.reminderAt.length >= 16 ? draft.reminderAt.slice(11, 16) : '12:00';
  const timeChips = getTimeSuggestionChips();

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
        kanbanColumnId: nextKanban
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

  const handleAddComment = () => {
    if (!newComment.trim()) return;
    setDraft({
      ...draft,
      comments: [
        ...draft.comments,
        { id: uid('cm'), author: 'Você', text: newComment.trim(), createdAt: new Date().toISOString() }
      ]
    });
    setNewComment('');
  };

  const handleStartEditComment = (id: string, text: string) => {
    setEditingCommentId(id);
    setEditingCommentText(text);
  };

  const handleCancelEditComment = () => {
    setEditingCommentId(null);
    setEditingCommentText('');
  };

  const handleSaveEditComment = () => {
    if (!editingCommentId) return;
    const trimmed = editingCommentText.trim();
    if (!trimmed) {
      notify('O comentário não pode ficar vazio', undefined, 'error');
      return;
    }
    setDraft({
      ...draft,
      comments: draft.comments.map((cm) => (cm.id === editingCommentId ? { ...cm, text: trimmed } : cm))
    });
    setEditingCommentId(null);
    setEditingCommentText('');
  };

  const handleDeleteComment = (id: string) => {
    const removed = draft.comments.find((x) => x.id === id);
    if (!removed) return;
    setDraft((prev) => (prev ? { ...prev, comments: prev.comments.filter((x) => x.id !== id) } : prev));
    if (editingCommentId === id) {
      handleCancelEditComment();
    }
    notify('Comentário removido', undefined, 'default', {
      label: 'Desfazer',
      onClick: () => {
        setDraft((prev) => (prev ? { ...prev, comments: [...prev.comments, removed] } : prev));
      }
    });
  };

  const handleSave = async () => {
    if (!draft.title.trim()) {
      const msg = draft.isProject ? 'Informe um nome para o projeto.' : 'Informe um nome para a tarefa.';
      setTitleError(msg);
      titleRef.current?.focus();
      return;
    }
    await saveItem(
      {
        ...draft,
        title: draft.title.trim(),
        recurrence: draft.isProject ? 'none' : draft.recurrence || 'none',
        recurrenceEnd:
          draft.isProject || !draft.recurrence || draft.recurrence === 'none' ? '' : draft.recurrenceEnd || ''
      },
      isNew
    );
    closeItemModal();
  };

  const handleDelete = async () => {
    await deleteItem(draft.id);
    closeItemModal();
  };

  const modalTitleText = isNew
    ? draft.isProject
      ? 'Novo projeto'
      : 'Nova tarefa'
    : draft.isProject
      ? 'Editando projeto'
      : 'Editando tarefa';

  const primaryActionLabel = isNew
    ? draft.isProject
      ? 'Criar projeto'
      : 'Criar tarefa'
    : 'Salvar alterações';

  return (
    <ModalDialog
      open={isOpen}
      onClose={closeItemModal}
      ariaLabelledBy="item-modal-title"
      boxClassName="modal-box item-modal-box"
    >
      {/* HEADER */}
      <div className="modal-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          <div className="item-modal-type-group" role="group" aria-label="Tipo do item">
            <button
              type="button"
              className={`item-modal-type-btn ${!draft.isProject ? 'active' : ''}`}
              aria-pressed={!draft.isProject}
              onClick={() => handleToggleProject(false)}
            >
              Tarefa
            </button>
            <button
              type="button"
              className={`item-modal-type-btn ${draft.isProject ? 'active' : ''}`}
              aria-pressed={draft.isProject}
              onClick={() => handleToggleProject(true)}
            >
              Projeto
            </button>
          </div>
          <h2 id="item-modal-title" className="item-modal-subtitle hide-mobile">
            {modalTitleText}
          </h2>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            className={`star-btn ${draft.starred ? 'active' : ''}`}
            aria-label={draft.starred ? 'Remover dos favoritos' : 'Marcar como favorito'}
            aria-pressed={draft.starred}
            title={draft.starred ? 'Remover dos favoritos' : 'Marcar como favorito'}
            onClick={() => setDraft({ ...draft, starred: !draft.starred })}
          >
            <Star size={16} fill={draft.starred ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            aria-label="Fechar modal"
            onClick={closeItemModal}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* BODY: Main Column + Compact Sidebar */}
      <div className="item-modal-body">
        {/* LEFT COLUMN */}
        <div className="item-modal-main">
          {/* Hero Title */}
          <div>
            <div className="item-hero-row">
              <button
                type="button"
                className={`check-circle ${draft.completed ? 'done' : ''}`}
                aria-label={draft.completed ? 'Marcar como pendente' : 'Marcar como concluída'}
                aria-pressed={draft.completed}
                title={draft.completed ? 'Marcar como pendente' : 'Marcar como concluída'}
                onClick={() => setDraft({ ...draft, completed: !draft.completed })}
              >
                {draft.completed && <Check size={11} strokeWidth={3} aria-hidden="true" />}
              </button>
              <input
                id="item-title-input"
                ref={titleRef}
                type="text"
                className={`item-hero-input ${draft.completed ? 'done' : ''}`}
                aria-label={draft.isProject ? 'Nome do projeto' : 'Nome da tarefa'}
                aria-invalid={Boolean(titleError)}
                aria-describedby={titleError ? 'item-title-error' : undefined}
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
                placeholder={draft.isProject ? 'Nome do projeto…' : 'Nome da tarefa…'}
              />
            </div>
            {titleError && (
              <p id="item-title-error" className="item-field-error" role="alert">
                {titleError}
              </p>
            )}
          </div>

          {/* Unified Markdown Description */}
          <MarkdownEditor
            key={`item-desc-${draft.id}`}
            id="item-desc-input"
            label="Descrição"
            value={draft.description}
            onChange={(next) => setDraft({ ...draft, description: next })}
            rows={5}
            collapsible
            defaultMode={mdDefaultMode}
            placeholder="Adicione notas, contexto ou links…"
            emptyPreviewText="Sem descrição ainda."
          />

          {/* PROJECT SECTIONS: Checklists & Comentários */}
          {draft.isProject && (
            <>
              <section className="item-project-section" aria-label="Checklists">
                <button
                  type="button"
                  className="item-section-toggle"
                  aria-expanded={checklistsOpen}
                  onClick={toggleChecklistsOpen}
                >
                  {checklistsOpen ? (
                    <ChevronDown size={14} className="item-section-toggle-chevron" aria-hidden="true" />
                  ) : (
                    <ChevronRight size={14} className="item-section-toggle-chevron" aria-hidden="true" />
                  )}
                  <CheckSquare size={14} aria-hidden="true" />
                  <span>Checklists</span>
                  <span className="item-tab-count">{draft.checklists.length}</span>
                </button>

                {checklistsOpen && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="text"
                      className="input"
                      aria-label="Nome da nova checklist"
                      placeholder="Ex.: Deploy, Revisão, Entrega…"
                      value={newChecklistTitle}
                      onChange={(e) => setNewChecklistTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddChecklist();
                        }
                      }}
                    />
                    <button type="button" className="btn btn-sm" onClick={handleAddChecklist}>
                      Adicionar
                    </button>
                  </div>

                  {draft.checklists.length === 0 ? (
                    <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--muted)' }}>
                      Divida o projeto em etapas criando uma checklist acima.
                    </p>
                  ) : (
                    draft.checklists.map((cl) => {
                      const total = cl.items.length;
                      const done = cl.items.filter((x) => x.done).length;
                      const pct = total ? Math.round((done / total) * 100) : 0;
                      const hideCompleted = Boolean(hideCompletedByChecklist[cl.id]);
                      const visibleItems = hideCompleted ? cl.items.filter((x) => !x.done) : cl.items;

                      return (
                        <div key={cl.id} className="item-checklist-card">
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                            <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>{cl.title}</span>
                            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                              {done > 0 && (
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  style={{ minHeight: 24, padding: '0 6px', fontSize: '0.75rem', fontVariantNumeric: 'tabular-nums' }}
                                  aria-pressed={hideCompleted}
                                  onClick={() =>
                                    setHideCompletedByChecklist((prev) => ({ ...prev, [cl.id]: !prev[cl.id] }))
                                  }
                                >
                                  {hideCompleted ? (
                                    <>
                                      <Eye size={13} aria-hidden="true" />
                                      <span>Mostrar concluídos ({done})</span>
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff size={13} aria-hidden="true" />
                                      <span>Ocultar concluídos ({done})</span>
                                    </>
                                  )}
                                </button>
                              )}
                              <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                                {done}/{total} ({pct}%)
                              </span>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ minHeight: 24, padding: '0 6px', fontSize: '0.75rem' }}
                                aria-label={`Excluir checklist ${cl.title}`}
                                onClick={() => {
                                  const removed = cl;
                                  setDraft((prev) =>
                                    prev ? { ...prev, checklists: prev.checklists.filter((x) => x.id !== cl.id) } : prev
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
                                Excluir
                              </button>
                            </div>
                          </div>

                          <div className="progress-track">
                            <div className={`progress-fill ${pct === 100 ? 'complete' : ''}`} style={{ width: `${pct}%` }} />
                          </div>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {visibleItems.length === 0 && hideCompleted && total > 0 ? (
                              <div style={{ fontSize: '0.75rem', color: 'var(--muted)', padding: '2px 0' }}>
                                Todos os {total} itens concluídos estão ocultos.
                              </div>
                            ) : (
                              visibleItems.map((ci) => (
                                <div key={ci.id} className="item-checklist-row">
                                  <label className="item-checklist-label">
                                    <input
                                      type="checkbox"
                                      checked={ci.done}
                                      onChange={(e) => {
                                        const nextChecklists = draft.checklists.map((x) =>
                                          x.id === cl.id
                                            ? {
                                                ...x,
                                                items: x.items.map((it) =>
                                                  it.id === ci.id ? { ...it, done: e.target.checked } : it
                                                )
                                              }
                                            : x
                                        );
                                        setDraft({ ...draft, checklists: nextChecklists });
                                        if (!isNew && editingItemId) {
                                          const existing = itemsRef.current.find((i) => i.id === editingItemId);
                                          if (existing) {
                                            void saveItem({ ...existing, checklists: nextChecklists }, false, { silent: true });
                                          }
                                        }
                                      }}
                                    />
                                    <span
                                      style={{
                                        textDecoration: ci.done ? 'line-through' : 'none',
                                        color: ci.done ? 'var(--muted)' : 'var(--fg)'
                                      }}
                                    >
                                      {ci.text}
                                    </span>
                                  </label>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-icon btn-sm"
                                    style={{ width: 26, minHeight: 26 }}
                                    aria-label={`Remover item ${ci.text}`}
                                    onClick={() =>
                                      setDraft({
                                        ...draft,
                                        checklists: draft.checklists.map((x) =>
                                          x.id === cl.id ? { ...x, items: x.items.filter((it) => it.id !== ci.id) } : x
                                        )
                                      })
                                    }
                                  >
                                    <X size={13} aria-hidden="true" />
                                  </button>
                                </div>
                              ))
                            )}
                          </div>

                          <div style={{ display: 'flex', gap: 8 }}>
                            <input
                              type="text"
                              className="input"
                              aria-label={`Novo item para checklist ${cl.title}`}
                              placeholder="Adicionar etapa…"
                              value={checklistInputs[cl.id] || ''}
                              onChange={(e) => setChecklistInputs((prev) => ({ ...prev, [cl.id]: e.target.value }))}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAddChecklistItem(cl.id);
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="btn btn-sm"
                              aria-label={`Adicionar item à checklist ${cl.title}`}
                              onClick={() => handleAddChecklistItem(cl.id)}
                            >
                              <Plus size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
                )}
              </section>

              <section className="item-project-section" aria-label="Comentários">
                <button
                  type="button"
                  className="item-section-toggle"
                  aria-expanded={commentsOpen}
                  onClick={toggleCommentsOpen}
                >
                  {commentsOpen ? (
                    <ChevronDown size={14} className="item-section-toggle-chevron" aria-hidden="true" />
                  ) : (
                    <ChevronRight size={14} className="item-section-toggle-chevron" aria-hidden="true" />
                  )}
                  <MessageSquare size={14} aria-hidden="true" />
                  <span>Comentários</span>
                  <span className="item-tab-count">{draft.comments.length}</span>
                </button>

                {commentsOpen && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <MarkdownEditor
                    key={`new-comment-${draft.id}-${draft.comments.length}`}
                    id="item-comment-input"
                    ariaLabel="Escrever comentário"
                    value={newComment}
                    onChange={setNewComment}
                    rows={3}
                    compact
                    collapsible
                    interactiveCheckboxes={false}
                    placeholder="Escreva um comentário…"
                    emptyPreviewText="Nada para visualizar ainda."
                    onSubmitShortcut={handleAddComment}
                    footer={
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                          Suporta Markdown • Ctrl+Enter envia
                        </span>
                        <button type="button" className="btn btn-sm" onClick={handleAddComment}>
                          Comentar
                        </button>
                      </div>
                    }
                  />

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {draft.comments.length === 0 ? (
                      <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--muted)' }}>
                        Nenhum comentário ainda.
                      </p>
                    ) : (
                      [...draft.comments].reverse().map((cm) => {
                        const isEditing = editingCommentId === cm.id;
                        return (
                          <div key={cm.id} className="item-comment-card">
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                fontSize: '0.75rem',
                                marginBottom: 6
                              }}
                            >
                              <span style={{ fontWeight: 600 }}>{cm.author}</span>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--muted)' }}>
                                <span style={{ marginRight: 2 }}>{formatRelativeTime(cm.createdAt)}</span>
                                {!isEditing && (
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-icon btn-sm"
                                    style={{ width: 26, minHeight: 26 }}
                                    aria-label="Editar comentário"
                                    title="Editar comentário"
                                    onClick={() => handleStartEditComment(cm.id, cm.text)}
                                  >
                                    <Pencil size={12} aria-hidden="true" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-icon btn-sm"
                                  style={{ width: 26, minHeight: 26 }}
                                  aria-label="Excluir comentário"
                                  title="Excluir comentário"
                                  onClick={() => handleDeleteComment(cm.id)}
                                >
                                  <Trash2 size={12} aria-hidden="true" />
                                </button>
                              </span>
                            </div>

                            {isEditing ? (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                <MarkdownEditor
                                  key={`edit-comment-${cm.id}`}
                                  ariaLabel="Editar texto do comentário"
                                  value={editingCommentText}
                                  onChange={setEditingCommentText}
                                  rows={3}
                                  compact
                                  autoFocus
                                  interactiveCheckboxes={false}
                                  emptyPreviewText="Comentário vazio."
                                  onSubmitShortcut={handleSaveEditComment}
                                  onEscape={handleCancelEditComment}
                                />
                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                                  <button type="button" className="btn btn-sm" onClick={handleCancelEditComment}>
                                    Cancelar
                                  </button>
                                  <button type="button" className="btn btn-sm" onClick={handleSaveEditComment}>
                                    Salvar
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div
                                className="md-preview"
                                dangerouslySetInnerHTML={{ __html: renderMarkdownToHtml(cm.text, false) }}
                              />
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
                )}
              </section>
            </>
          )}
        </div>

        {/* RIGHT SIDEBAR: 1) Lembrete (top)  2) Propriedades (below) */}
        <aside className="item-modal-aside" aria-label="Lembrete e propriedades">
          {/* Lembrete */}
          <div className="item-modal-aside-section">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: '0.8125rem', fontWeight: 600 }}>
                <Bell size={14} color="var(--muted)" aria-hidden="true" />
                <span>Lembrete</span>
              </span>
              <button
                type="button"
                role="switch"
                className="item-switch"
                aria-checked={draft.reminderEnabled}
                aria-label="Ativar lembrete de data e hora"
                onClick={() => handleToggleReminder(!draft.reminderEnabled)}
              >
                <span className="item-switch-thumb" aria-hidden="true" />
              </button>
            </div>

            {draft.reminderEnabled ? (
              <>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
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
                    aria-checked={Boolean(draft.reminderAllDay)}
                    aria-label="Lembrete de dia inteiro"
                    onClick={() => setDraft({ ...draft, reminderAllDay: !draft.reminderAllDay })}
                  >
                    <span className="item-switch-thumb" aria-hidden="true" />
                  </button>
                </label>

                <div
                  className="item-rem-grid"
                  style={{ gridTemplateColumns: draft.reminderAllDay ? '1fr' : undefined }}
                >
                  <div>
                    <label htmlFor="item-rem-date" className="item-field-label">Data</label>
                    <DatePicker
                      id="item-rem-date"
                      value={remDate}
                      onChange={(nextDate) => setDraft({ ...draft, reminderAt: `${nextDate}T${remTime}` })}
                    />
                  </div>
                  {!draft.reminderAllDay && (
                    <div>
                      <label htmlFor="item-rem-time" className="item-field-label">Hora</label>
                      <TimePicker
                        id="item-rem-time"
                        value={remTime}
                        onChange={(nextTime) => setDraft({ ...draft, reminderAt: `${remDate}T${nextTime || '09:00'}` })}
                      />
                    </div>
                  )}
                </div>

                <div className="item-chips-wrap" role="group" aria-label="Sugestões rápidas de horário">
                  {timeChips.map((chip) => {
                    const active = !draft.reminderAllDay && draft.reminderAt === chip.iso;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        className={`time-chip ${active ? 'active' : ''}`}
                        aria-pressed={active}
                        title={chip.title}
                        onClick={() => setDraft({ ...draft, reminderAllDay: false, reminderAt: chip.iso })}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>

                {!draft.isProject && (
                  <div
                    style={{
                      display: 'grid',
                      gap: 8,
                      paddingTop: 10,
                      borderTop: '1px solid var(--border)'
                    }}
                  >
                    <div>
                      <label
                        htmlFor="item-recurrence-select"
                        className="item-field-label"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                      >
                        <Repeat size={12} aria-hidden="true" /> Repetição
                      </label>
                      <CustomSelect
                        id="item-recurrence-select"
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
                          <label htmlFor="item-recurrence-end" className="item-field-label">
                            Termina em (opcional)
                          </label>
                          {draft.recurrenceEnd && (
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
                          id="item-recurrence-end"
                          clearable
                          min={remDate}
                          value={draft.recurrenceEnd || ''}
                          onChange={(nextEnd) => setDraft({ ...draft, recurrenceEnd: nextEnd })}
                        />
                      </div>
                    )}
                  </div>
                )}

                <p style={{ margin: 0, fontSize: '0.75rem', lineHeight: 1.45, color: 'var(--muted)' }}>
                  Aparece no Calendário e entra em &ldquo;A Fazer&rdquo; no Kanban.
                </p>
              </>
            ) : (
              <p style={{ margin: 0, fontSize: '0.75rem', lineHeight: 1.45, color: 'var(--muted)' }}>
                Ative para agendar no Calendário e incluir no Kanban.
              </p>
            )}
          </div>

          {/* Propriedades */}
          <div className="item-modal-aside-section">
            <div className="item-modal-aside-heading">Propriedades</div>

            <div>
              <label htmlFor="item-list-select" className="item-field-label">Lista</label>
              <CustomSelect
                id="item-list-select"
                ariaLabel="Lista"
                value={draft.listId}
                onChange={(val) => setDraft({ ...draft, listId: val })}
                options={[
                  { value: '', label: 'Sem lista' },
                  ...lists.map((l) => ({ value: l.id, label: l.name, dotColor: l.color }))
                ]}
              />
            </div>

            <div>
              <label htmlFor="item-kanban-select" className="item-field-label">Quadro Kanban</label>
              <CustomSelect
                id="item-kanban-select"
                ariaLabel="Quadro Kanban"
                value={draft.kanbanColumnId}
                onChange={(val) => {
                  setKanbanTouched(true);
                  setDraft({ ...draft, kanbanColumnId: val });
                }}
                options={[
                  { value: '', label: 'Não exibir no Kanban' },
                  ...kanbanColumns.map((c) => ({ value: c.id, label: c.name, dotColor: c.color }))
                ]}
              />
            </div>
          </div>
        </aside>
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
          <button type="button" className="btn btn-sm" onClick={closeItemModal}>
            Cancelar
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleSave}>
            {primaryActionLabel}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
