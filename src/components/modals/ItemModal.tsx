import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Bold,
  Check,
  CheckSquare,
  Code,
  Eye,
  EyeOff,
  Heading3,
  Italic,
  List,
  ListChecks,
  MessageSquare,
  Pencil,
  Plus,
  Star,
  Strikethrough,
  Trash2,
  X
} from 'lucide-react';
import type { TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from './ModalDialog';
import { formatRelativeTime, getTimeSuggestionChips, offsetDateTimeISO, toDateStr, uid } from '../../utils/dates';
import { renderMarkdownToHtml, toggleNthMarkdownCheckbox } from '../../utils/markdown';
import { applyTextFieldChange } from '../../utils/textHistory';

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
  const [mdTab, setMdTab] = useState<'edit' | 'preview'>('edit');
  const [projectTab, setProjectTab] = useState<'checklists' | 'comments'>('checklists');
  const [newChecklistTitle, setNewChecklistTitle] = useState('');
  const [checklistInputs, setChecklistInputs] = useState<Record<string, string>>({});
  const [newComment, setNewComment] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [hideCompletedByChecklist, setHideCompletedByChecklist] = useState<Record<string, boolean>>({});

  const descRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const defaultTodoColumnId =
    kanbanColumns.find((c) => /a fazer|todo/i.test(c.name))?.id || kanbanColumns[0]?.id || '';

  useEffect(() => {
    if (!isOpen) {
      setDraft(null);
      setTitleError(null);
      return;
    }

    if (editingItemId) {
      const existing = itemsRef.current.find((i) => i.id === editingItemId);
      if (existing) {
        setDraft(JSON.parse(JSON.stringify(existing)));
        setMdTab(existing.description.trim() ? 'preview' : 'edit');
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
      setMdTab('edit');
      setKanbanTouched(explicitKanban);
      setTimeout(() => titleRef.current?.focus(), 30);
    }

    setTitleError(null);
    setProjectTab('checklists');
    setNewChecklistTitle('');
    setChecklistInputs({});
    setNewComment('');
    setEditingCommentId(null);
    setEditingCommentText('');
    setHideCompletedByChecklist({});
  }, [isOpen, editingItemId, newItemDefaults, lists, defaultTodoColumnId]);

  if (!isOpen || !draft) return null;

  const remDate = draft.reminderAt ? draft.reminderAt.slice(0, 10) : toDateStr(new Date());
  const remTime = draft.reminderAt && draft.reminderAt.length >= 16 ? draft.reminderAt.slice(11, 16) : '12:00';
  const timeChips = getTimeSuggestionChips();

  const applyFormat = (kind: 'bold' | 'italic' | 'strike' | 'bullet' | 'checkbox' | 'heading' | 'code') => {
    const ta = descRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const sel = draft.description.slice(start, end) || 'texto';
    const map: Record<typeof kind, string> = {
      bold: `**${sel}**`,
      italic: `*${sel}*`,
      strike: `~~${sel}~~`,
      code: `\`${sel}\``,
      bullet: `\n- ${sel}`,
      checkbox: `\n- [ ] ${sel}`,
      heading: `\n### ${sel}`
    };
    const inserted = map[kind];
    const next = draft.description.slice(0, start) + inserted + draft.description.slice(end);
    const nextCursor = start + inserted.length;
    applyTextFieldChange(ta, next, nextCursor, nextCursor);
    setTimeout(() => ta.focus(), 0);
  };

  const handleToggleProject = (isProject: boolean) => {
    setDraft((prev) => (prev ? { ...prev, isProject } : prev));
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
    await saveItem({ ...draft, title: draft.title.trim() }, isNew);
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <label htmlFor="item-desc-input" className="item-field-label" style={{ marginBottom: 0 }}>
                Descrição
              </label>
              <div className="segmented" role="tablist" aria-label="Modo de edição da descrição">
                {(['edit', 'preview'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={mdTab === tab}
                    className={`segmented-btn ${mdTab === tab ? 'active' : ''}`}
                    onClick={() => setMdTab(tab)}
                  >
                    {tab === 'edit' ? 'Editar' : 'Visualizar'}
                  </button>
                ))}
              </div>
            </div>

            <div className="md-editor-shell">
              {mdTab !== 'preview' && (
                <div className="md-toolbar" role="toolbar" aria-label="Formatação Markdown">
                  <button type="button" className="md-tool-btn" aria-label="Negrito" title="Negrito" onClick={() => applyFormat('bold')}>
                    <Bold size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className="md-tool-btn" aria-label="Itálico" title="Itálico" onClick={() => applyFormat('italic')}>
                    <Italic size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className="md-tool-btn" aria-label="Tachado" title="Tachado" onClick={() => applyFormat('strike')}>
                    <Strikethrough size={14} aria-hidden="true" />
                  </button>
                  <span className="md-toolbar-sep" aria-hidden="true" />
                  <button type="button" className="md-tool-btn" aria-label="Lista com marcadores" title="Lista" onClick={() => applyFormat('bullet')}>
                    <List size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className="md-tool-btn" aria-label="Lista de checkboxes" title="Checkbox" onClick={() => applyFormat('checkbox')}>
                    <ListChecks size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className="md-tool-btn" aria-label="Título nível 3" title="Título" onClick={() => applyFormat('heading')}>
                    <Heading3 size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className="md-tool-btn" aria-label="Código inline" title="Código" onClick={() => applyFormat('code')}>
                    <Code size={14} aria-hidden="true" />
                  </button>
                  <span className="hide-mobile" style={{ marginLeft: 'auto', fontSize: '0.75rem', color: 'var(--muted)', paddingRight: 4 }}>
                    Markdown
                  </span>
                </div>
              )}

              <div className="md-split-grid">
                {mdTab === 'edit' && (
                  <textarea
                    id="item-desc-input"
                    ref={descRef}
                    rows={5}
                    className="md-editor-textarea"
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                    placeholder="Adicione notas, contexto ou links…"
                  />
                )}
                {mdTab === 'preview' && (
                  <div
                    className="md-preview md-preview-pane"
                    onClick={(e) => {
                      const target = e.target as HTMLElement;
                      if (target.matches('input[data-md-cb]')) {
                        const idx = Number(target.getAttribute('data-md-cb'));
                        setDraft({ ...draft, description: toggleNthMarkdownCheckbox(draft.description, idx) });
                      }
                    }}
                    dangerouslySetInnerHTML={{
                      __html: draft.description.trim()
                        ? renderMarkdownToHtml(draft.description, true)
                        : '<p style="color:var(--muted)">Sem descrição ainda.</p>'
                    }}
                  />
                )}
              </div>
            </div>
          </div>

          {/* PROJECT TABS: Checklists & Comentários */}
          {draft.isProject && (
            <section style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 4 }}>
              <div className="item-tabs-bar" role="tablist" aria-label="Recursos do projeto">
                <button
                  type="button"
                  role="tab"
                  aria-selected={projectTab === 'checklists'}
                  className={`item-tab-btn ${projectTab === 'checklists' ? 'active' : ''}`}
                  onClick={() => setProjectTab('checklists')}
                >
                  <CheckSquare size={14} aria-hidden="true" />
                  <span>Checklists</span>
                  <span className="item-tab-count">{draft.checklists.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={projectTab === 'comments'}
                  className={`item-tab-btn ${projectTab === 'comments' ? 'active' : ''}`}
                  onClick={() => setProjectTab('comments')}
                >
                  <MessageSquare size={14} aria-hidden="true" />
                  <span>Comentários</span>
                  <span className="item-tab-count">{draft.comments.length}</span>
                </button>
              </div>

              {projectTab === 'checklists' ? (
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
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <textarea
                    id="item-comment-input"
                    rows={2}
                    className="textarea"
                    style={{ fontFamily: 'var(--font-sans)' }}
                    aria-label="Escrever comentário"
                    placeholder="Registre uma atualização ou decisão…"
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                        e.preventDefault();
                        handleAddComment();
                      }
                    }}
                  />
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                      Suporta Markdown • Ctrl+Enter envia
                    </span>
                    <button type="button" className="btn btn-sm" onClick={handleAddComment}>
                      Comentar
                    </button>
                  </div>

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
                                <textarea
                                  rows={2}
                                  className="textarea"
                                  style={{ fontFamily: 'var(--font-sans)' }}
                                  aria-label="Editar texto do comentário"
                                  value={editingCommentText}
                                  onChange={(e) => setEditingCommentText(e.target.value)}
                                  onKeyDown={(e) => {
                                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                      e.preventDefault();
                                      handleSaveEditComment();
                                    } else if (e.key === 'Escape') {
                                      e.stopPropagation();
                                      handleCancelEditComment();
                                    }
                                  }}
                                  autoFocus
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
                <div className="item-rem-grid">
                  <div>
                    <label htmlFor="item-rem-date" className="item-field-label">Data</label>
                    <input
                      id="item-rem-date"
                      type="date"
                      className="input mono"
                      value={remDate}
                      onChange={(e) => setDraft({ ...draft, reminderAt: `${e.target.value}T${remTime}` })}
                    />
                  </div>
                  <div>
                    <label htmlFor="item-rem-time" className="item-field-label">Hora</label>
                    <input
                      id="item-rem-time"
                      type="time"
                      className="input mono"
                      value={remTime}
                      onChange={(e) => setDraft({ ...draft, reminderAt: `${remDate}T${e.target.value || '09:00'}` })}
                    />
                  </div>
                </div>

                <div className="item-chips-wrap" role="group" aria-label="Sugestões rápidas de horário">
                  {timeChips.map((chip) => {
                    const active = draft.reminderAt === chip.iso;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        className={`time-chip ${active ? 'active' : ''}`}
                        aria-pressed={active}
                        title={chip.title}
                        onClick={() => setDraft({ ...draft, reminderAt: chip.iso })}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>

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
              <select
                id="item-list-select"
                className="select"
                value={draft.listId}
                onChange={(e) => setDraft({ ...draft, listId: e.target.value })}
              >
                <option value="">Sem lista</option>
                {lists.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="item-kanban-select" className="item-field-label">Quadro Kanban</label>
              <select
                id="item-kanban-select"
                className="select"
                value={draft.kanbanColumnId}
                onChange={(e) => {
                  setKanbanTouched(true);
                  setDraft({ ...draft, kanbanColumnId: e.target.value });
                }}
              >
                <option value="">Não exibir no Kanban</option>
                {kanbanColumns.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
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
