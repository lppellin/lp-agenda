import { useEffect, useRef, useState } from 'react';
import { Bell, Plus, Trash2, X } from 'lucide-react';
import { AVAILABLE_TAGS, type Priority, type TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from './ModalDialog';
import { formatRelativeTime, offsetDateTimeISO, toDateStr, uid } from '../../utils/dates';
import { renderMarkdownToHtml, toggleNthMarkdownCheckbox } from '../../utils/markdown';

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
  const [mdTab, setMdTab] = useState<'edit' | 'preview' | 'split'>('edit');
  const [newChecklistTitle, setNewChecklistTitle] = useState('');
  const [checklistInputs, setChecklistInputs] = useState<Record<string, string>>({});
  const [newComment, setNewComment] = useState('');

  const descRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setDraft(null);
      return;
    }
    if (editingItemId) {
      const existing = items.find((i) => i.id === editingItemId);
      if (existing) {
        setDraft(JSON.parse(JSON.stringify(existing)));
        setMdTab('preview');
      }
    } else if (newItemDefaults) {
      const isProject = Boolean(newItemDefaults.isProject);
      setDraft({
        id: uid('item'),
        title: '',
        description: '',
        isProject,
        completed: false,
        priority: 'medium',
        reminderEnabled: Boolean(newItemDefaults.reminderEnabled),
        reminderAt: newItemDefaults.reminderAt || offsetDateTimeISO(0, 18, 0),
        listId: newItemDefaults.listId !== undefined ? newItemDefaults.listId : lists[0]?.id || '',
        kanbanColumnId:
          newItemDefaults.kanbanColumnId !== undefined
            ? newItemDefaults.kanbanColumnId
            : isProject
              ? kanbanColumns[0]?.id || ''
              : '',
        kanbanPosition: 0,
        tags: [],
        checklists: [],
        comments: [],
        createdAt: new Date().toISOString()
      });
      setMdTab('edit');
      setTimeout(() => titleRef.current?.focus(), 30);
    }
    setNewChecklistTitle('');
    setChecklistInputs({});
    setNewComment('');
  }, [isOpen, editingItemId, newItemDefaults, items, lists, kanbanColumns]);

  if (!isOpen || !draft) return null;

  const remDate = draft.reminderAt ? draft.reminderAt.slice(0, 10) : toDateStr(new Date());
  const remTime = draft.reminderAt && draft.reminderAt.length >= 16 ? draft.reminderAt.slice(11, 16) : '18:00';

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
    const next = draft.description.slice(0, start) + map[kind] + draft.description.slice(end);
    setDraft({ ...draft, description: next });
    setTimeout(() => ta.focus(), 0);
  };

  const handleToggleProject = (checked: boolean) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        isProject: checked,
        kanbanColumnId: checked && !prev.kanbanColumnId && kanbanColumns[0] ? kanbanColumns[0].id : prev.kanbanColumnId
      };
    });
  };

  const handleToggleTag = (tagId: string) => {
    const tags = draft.tags.includes(tagId)
      ? draft.tags.filter((t) => t !== tagId)
      : [...draft.tags, tagId];
    setDraft({ ...draft, tags });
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

  const handleSave = async () => {
    if (!draft.title.trim()) {
      notify('Informe um nome para a tarefa', undefined, 'error');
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

  return (
    <ModalDialog
      open={isOpen}
      onClose={closeItemModal}
      ariaLabelledBy="item-modal-title"
      boxClassName={`modal-box ${draft.isProject ? 'wide' : ''}`}
    >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span id="item-modal-title" className={`badge ${draft.isProject ? 'badge-primary' : ''}`}>
              {draft.isProject ? 'Projeto' : 'Tarefa Simples'}
            </span>
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>
              {isNew ? 'Criando novo item' : 'Editando detalhes'}
            </span>
          </div>
          <button
            type="button"
            className="btn btn-icon btn-sm"
            style={{ border: 0 }}
            aria-label="Fechar modal"
            onClick={closeItemModal}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="modal-body">
          <div className={`project-grid ${draft.isProject ? 'expanded' : ''}`}>
            {/* MAIN COLUMN */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label htmlFor="item-title-input" style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 6 }}>
                  Nome
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={draft.completed}
                    onChange={(e) => setDraft({ ...draft, completed: e.target.checked })}
                    style={{ width: 18, height: 18, accentColor: 'var(--success)', cursor: 'pointer', flexShrink: 0 }}
                    aria-label="Marcar como concluída"
                    title="Marcar como concluída"
                  />
                  <input
                    id="item-title-input"
                    ref={titleRef}
                    type="text"
                    className="input"
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    placeholder="Ex: Finalizar integração Cloudflare D1…"
                  />
                </div>
              </div>

              {/* Lembrete */}
              <div
                style={{
                  borderRadius: 12,
                  border: '1px solid var(--border)',
                  background: 'var(--bg)',
                  padding: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10
                }}
              >
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, cursor: 'pointer' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={draft.reminderEnabled}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          reminderEnabled: e.target.checked,
                          reminderAt: e.target.checked && !draft.reminderAt ? offsetDateTimeISO(0, 18, 0) : draft.reminderAt
                        })
                      }
                      style={{ width: 16, height: 16, accentColor: 'var(--primary)' }}
                    />
                    Ativar lembrete de data e hora
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Bell size={12} aria-hidden="true" /> Calendário + Notificação
                  </span>
                </label>

                {draft.reminderEnabled && (
                  <>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <div>
                        <label htmlFor="item-rem-date" style={{ display: 'block', fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>Data</label>
                        <input
                          id="item-rem-date"
                          type="date"
                          className="input"
                          value={remDate}
                          onChange={(e) => setDraft({ ...draft, reminderAt: `${e.target.value}T${remTime}` })}
                        />
                      </div>
                      <div>
                        <label htmlFor="item-rem-time" style={{ display: 'block', fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>Hora</label>
                        <input
                          id="item-rem-time"
                          type="time"
                          className="input"
                          value={remTime}
                          onChange={(e) => setDraft({ ...draft, reminderAt: `${remDate}T${e.target.value || '09:00'}` })}
                        />
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      <button type="button" className="btn btn-sm" onClick={() => setDraft({ ...draft, reminderAt: offsetDateTimeISO(0, 18, 0) })}>Hoje 18:00</button>
                      <button type="button" className="btn btn-sm" onClick={() => setDraft({ ...draft, reminderAt: offsetDateTimeISO(1, 9, 0) })}>Amanhã 09:00</button>
                      <button type="button" className="btn btn-sm" onClick={() => setDraft({ ...draft, reminderAt: offsetDateTimeISO(7, 9, 0) })}>+7 dias 09:00</button>
                    </div>
                  </>
                )}
              </div>

              {/* Ativar como Projeto */}
              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  padding: 12,
                  borderRadius: 12,
                  border: `1px solid ${draft.isProject ? 'var(--primary)' : 'var(--border)'}`,
                  background: draft.isProject ? 'var(--accent)' : 'var(--bg)',
                  cursor: 'pointer'
                }}
              >
                <input
                  type="checkbox"
                  checked={draft.isProject}
                  onChange={(e) => handleToggleProject(e.target.checked)}
                  style={{ marginTop: 2, width: 16, height: 16, accentColor: 'var(--primary)', cursor: 'pointer' }}
                />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>Ativar como Projeto</div>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                    Expande o modal com Checklists, Comentários e Etiquetas (estilo Trello)
                  </div>
                </div>
              </label>

              {/* Markdown Description */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <label htmlFor="item-desc-input" style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>Descrição (Markdown)</label>
                  <div className="segmented">
                    {(['edit', 'preview', 'split'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        className={`segmented-btn ${mdTab === tab ? 'active' : ''} ${tab === 'split' ? 'hide-mobile' : ''}`}
                        onClick={() => setMdTab(tab)}
                      >
                        {tab === 'edit' ? 'Editar' : tab === 'preview' ? 'Visualizar' : 'Dividido'}
                      </button>
                    ))}
                  </div>
                </div>

                {mdTab !== 'preview' && (
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 4,
                      padding: 5,
                      borderRadius: '10px 10px 0 0',
                      border: '1px solid var(--border)',
                      borderBottom: 0,
                      background: 'var(--sidebar)'
                    }}
                  >
                    <button type="button" className="btn btn-sm" style={{ height: 26, border: 0, fontWeight: 700 }} onClick={() => applyFormat('bold')}>B</button>
                    <button type="button" className="btn btn-sm" style={{ height: 26, border: 0, fontStyle: 'italic' }} onClick={() => applyFormat('italic')}>I</button>
                    <button type="button" className="btn btn-sm" style={{ height: 26, border: 0, textDecoration: 'line-through' }} onClick={() => applyFormat('strike')}>S</button>
                    <button type="button" className="btn btn-sm" style={{ height: 26, border: 0 }} onClick={() => applyFormat('bullet')}>• Lista</button>
                    <button type="button" className="btn btn-sm" style={{ height: 26, border: 0 }} onClick={() => applyFormat('checkbox')}>☑ Check</button>
                    <button type="button" className="btn btn-sm" style={{ height: 26, border: 0 }} onClick={() => applyFormat('heading')}>H3</button>
                    <button type="button" className="btn btn-sm mono" style={{ height: 26, border: 0 }} onClick={() => applyFormat('code')}>&lt;/&gt;</button>
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: mdTab === 'split' ? '1fr 1fr' : '1fr', gap: 8 }}>
                  {mdTab !== 'preview' && (
                    <textarea
                      id="item-desc-input"
                      ref={descRef}
                      rows={5}
                      className="textarea"
                      style={{ borderRadius: '0 0 10px 10px' }}
                      value={draft.description}
                      onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                      placeholder="Suporta **negrito**, ~~tachado~~, listas (- item) e checkboxes (- [ ] tarefa)…"
                    />
                  )}
                  {mdTab !== 'edit' && (
                    <div
                      className="md-preview"
                      style={{
                        minHeight: 118,
                        padding: 12,
                        borderRadius: mdTab === 'preview' ? 10 : '0 0 10px 10px',
                        border: '1px solid var(--border)',
                        background: 'var(--bg)',
                        overflowY: 'auto'
                      }}
                      onClick={(e) => {
                        const target = e.target as HTMLElement;
                        if (target.matches('input[data-md-cb]')) {
                          const idx = Number(target.getAttribute('data-md-cb'));
                          setDraft({ ...draft, description: toggleNthMarkdownCheckbox(draft.description, idx) });
                        }
                      }}
                      dangerouslySetInnerHTML={{ __html: renderMarkdownToHtml(draft.description, true) }}
                    />
                  )}
                </div>
              </div>

              {/* Lista, Kanban & Prioridade */}
              <div className="form-grid-3">
                <div>
                  <label htmlFor="item-list-select" style={{ display: 'block', fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>Lista de Tarefas</label>
                  <select id="item-list-select" className="select" value={draft.listId} onChange={(e) => setDraft({ ...draft, listId: e.target.value })}>
                    <option value="">Sem lista</option>
                    {lists.map((l) => (
                      <option key={l.id} value={l.id}>{l.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="item-kanban-select" style={{ display: 'block', fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>Quadro Kanban</label>
                  <select id="item-kanban-select" className="select" value={draft.kanbanColumnId} onChange={(e) => setDraft({ ...draft, kanbanColumnId: e.target.value })}>
                    <option value="">Não exibir no Kanban</option>
                    {kanbanColumns.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="item-priority-select" style={{ display: 'block', fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>Prioridade</label>
                  <select id="item-priority-select" className="select" value={draft.priority} onChange={(e) => setDraft({ ...draft, priority: e.target.value as Priority })}>
                    <option value="low">Baixa</option>
                    <option value="medium">Média</option>
                    <option value="high">Alta</option>
                  </select>
                </div>
              </div>
            </div>

            {/* EXPANDED PROJECT COLUMN */}
            {draft.isProject && (
              <div className="project-side" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Tags */}
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginBottom: 6 }}>
                    Etiquetas
                  </label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {AVAILABLE_TAGS.map((tag) => {
                      const active = draft.tags.includes(tag.id);
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => handleToggleTag(tag.id)}
                          style={{
                            padding: '4px 10px',
                            borderRadius: 999,
                            fontSize: 12,
                            fontWeight: 500,
                            cursor: 'pointer',
                            border: `1px solid ${active ? tag.hex : 'var(--border-control)'}`,
                            background: active ? tag.hex : 'transparent',
                            color: active ? '#fff' : 'var(--muted)'
                          }}
                        >
                          {tag.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Checklists */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <label style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)' }}>
                    Checklists
                  </label>

                  {draft.checklists.map((cl) => {
                    const total = cl.items.length;
                    const done = cl.items.filter((x) => x.done).length;
                    const pct = total ? Math.round((done / total) * 100) : 0;
                    return (
                      <div
                        key={cl.id}
                        style={{
                          borderRadius: 12,
                          border: '1px solid var(--border)',
                          background: 'var(--bg)',
                          padding: 11,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <span style={{ fontSize: 13, fontWeight: 600 }}>{cl.title}</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{pct}%</span>
                            <button
                              type="button"
                              style={{ border: 0, background: 'transparent', color: 'var(--muted)', fontSize: 11, cursor: 'pointer' }}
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
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {cl.items.map((ci) => (
                            <div key={ci.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                              <input
                                type="checkbox"
                                checked={ci.done}
                                onChange={(e) =>
                                  setDraft({
                                    ...draft,
                                    checklists: draft.checklists.map((x) =>
                                      x.id === cl.id
                                        ? {
                                            ...x,
                                            items: x.items.map((it) => (it.id === ci.id ? { ...it, done: e.target.checked } : it))
                                          }
                                        : x
                                    )
                                  })
                                }
                                style={{ accentColor: 'var(--primary)', cursor: 'pointer' }}
                              />
                              <span style={{ flex: 1, textDecoration: ci.done ? 'line-through' : 'none', color: ci.done ? 'var(--muted)' : 'var(--fg)' }}>
                                {ci.text}
                              </span>
                              <button
                                type="button"
                                style={{ border: 0, background: 'transparent', color: 'var(--muted)', cursor: 'pointer', minWidth: 24, minHeight: 24 }}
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
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <input
                            type="text"
                            className="input"
                            aria-label={`Novo item para checklist ${cl.title}`}
                            placeholder="Novo item da checklist…"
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
                            <Plus size={13} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="text"
                      className="input"
                      aria-label="Nome da nova checklist"
                      placeholder="Nova checklist (ex: Deploy, Revisão)…"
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
                      + Checklist
                    </button>
                  </div>
                </div>

                {/* Comments */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <label htmlFor="item-comment-input" style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)' }}>
                    Comentários ({draft.comments.length})
                  </label>
                  <textarea
                    id="item-comment-input"
                    rows={2}
                    className="textarea"
                    style={{ fontFamily: 'var(--font-sans)' }}
                    placeholder="Escreva um comentário (suporta **Markdown**)… Ctrl+Enter envia"
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                        e.preventDefault();
                        handleAddComment();
                      }
                    }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button type="button" className="btn btn-primary btn-sm" onClick={handleAddComment}>
                      Comentar
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 200, overflowY: 'auto' }}>
                    {draft.comments.length === 0 ? (
                      <div style={{ fontSize: 12, color: 'var(--muted)', textAlign: 'center', padding: 8 }}>
                        Nenhum comentário ainda.
                      </div>
                    ) : (
                      [...draft.comments].reverse().map((cm) => (
                        <div
                          key={cm.id}
                          style={{
                            borderRadius: 10,
                            border: '1px solid var(--border)',
                            background: 'var(--bg)',
                            padding: 10
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4 }}>
                            <span style={{ fontWeight: 600 }}>{cm.author}</span>
                            <span style={{ display: 'flex', gap: 8, color: 'var(--muted)' }}>
                              {formatRelativeTime(cm.createdAt)}
                              <button
                                type="button"
                                style={{ border: 0, background: 'transparent', color: 'var(--muted)', cursor: 'pointer', padding: 0, minWidth: 24, minHeight: 24 }}
                                aria-label="Remover comentário"
                                onClick={() => setDraft({ ...draft, comments: draft.comments.filter((x) => x.id !== cm.id) })}
                              >
                                ×
                              </button>
                            </span>
                          </div>
                          <div className="md-preview" dangerouslySetInnerHTML={{ __html: renderMarkdownToHtml(cm.text, false) }} />
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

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
            <button type="button" className="btn btn-sm" onClick={closeItemModal}>Cancelar</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleSave}>Salvar</button>
          </div>
        </div>
    </ModalDialog>
  );
}
