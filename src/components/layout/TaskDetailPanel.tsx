import { useEffect, useState } from 'react';
import {
  Bell,
  Calendar,
  Check,
  CheckSquare,
  FileText,
  Flag,
  Hash,
  MessageSquare,
  Plus,
  Repeat,
  Send,
  Star,
  Trash2,
  X
} from 'lucide-react';
import type { RecurrenceFreq, TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { CustomSelect } from '../ui/CustomSelect';
import { DateTimePicker } from '../ui/DateTimePicker';
import { ConfirmDialog } from '../modals/ConfirmDialog';
import { offsetDateTimeISO, uid } from '../../utils/dates';
import { renderInlineMarkdownToHtml } from '../../utils/markdown';
import { RECURRENCE_OPTIONS } from '../../utils/recurrence';

export function TaskDetailPanel() {
  const {
    items,
    lists,
    kanbanColumns,
    weekStartsOn,
    editingItemId,
    closeItemModal,
    saveItem,
    deleteItem,
    toggleItemCompleted,
    toggleItemStarred,
    notify
  } = useWorkspace();

  const item = editingItemId ? items.find((i) => i.id === editingItemId) || null : null;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [newCheckItem, setNewCheckItem] = useState('');
  const [newComment, setNewComment] = useState('');
  const [pendingDeleteOpen, setPendingDeleteOpen] = useState(false);
  const [pendingRemoveDateOpen, setPendingRemoveDateOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 960 : true));

  useEffect(() => {
    const onResize = () => setIsDesktop(window.innerWidth >= 960);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!item) return;
    setTitle(item.title);
    setDescription(item.description || '');
    setNewCheckItem('');
    setNewComment('');
    setPendingDeleteOpen(false);
    setPendingRemoveDateOpen(false);
  }, [item?.id, item?.title, item?.description]);

  useEffect(() => {
    if (!item || !isDesktop) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const active = document.activeElement as HTMLElement | null;
        if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
          active.blur();
          return;
        }
        closeItemModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, isDesktop, closeItemModal]);

  if (!isDesktop || !item) return null;

  const patch = async (updates: Partial<TaskItem>) => {
    await saveItem({ ...item, ...updates }, false, { silent: true });
  };

  const commitTitle = () => {
    const trimmed = title.trim();
    if (trimmed && trimmed !== item.title) {
      void patch({ title: trimmed });
    } else {
      setTitle(item.title);
    }
  };

  const commitDescription = () => {
    if (description !== (item.description || '')) {
      void patch({ description });
    }
  };

  const toggleChecklistItem = (clId: string, ciId: string) => {
    const nextChecklists = item.checklists.map((cl) =>
      cl.id !== clId
        ? cl
        : {
            ...cl,
            items: cl.items.map((ci) => (ci.id === ciId ? { ...ci, done: !ci.done } : ci))
          }
    );
    void patch({ checklists: nextChecklists });
  };

  const addChecklistItem = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newCheckItem.trim();
    if (!text) return;
    const baseChecklists =
      item.checklists.length > 0
        ? item.checklists
        : [{ id: uid('cl'), title: 'Checklist', items: [] }];
    const nextChecklists = baseChecklists.map((cl, idx) =>
      idx === 0 ? { ...cl, items: [...cl.items, { id: uid('ci'), text, done: false }] } : cl
    );
    setNewCheckItem('');
    void patch({ checklists: nextChecklists, isProject: true });
  };

  const addComment = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newComment.trim();
    if (!text) return;
    const nextComments = [
      ...(item.comments || []),
      { id: uid('cm'), author: 'Você', text, createdAt: new Date().toISOString() }
    ];
    setNewComment('');
    void patch({ comments: nextComments });
  };

  const totalCheckItems = item.checklists.reduce((s, cl) => s + cl.items.length, 0);
  const doneCheckItems = item.checklists.reduce((s, cl) => s + cl.items.filter((i) => i.done).length, 0);

  return (
    <aside className="detail-panel" aria-label="Detalhes da tarefa">
      <div className="detail-panel-head">
        <button
          type="button"
          className={`clean-chk ${item.starred ? 'p-high' : ''} ${item.completed ? 'done' : ''}`}
          aria-label={item.completed ? 'Reabrir tarefa' : 'Concluir tarefa'}
          aria-pressed={item.completed}
          onClick={() => void toggleItemCompleted(item.id)}
        >
          {item.completed && <Check size={11} strokeWidth={3} aria-hidden="true" />}
        </button>

        <div style={{ minWidth: 132 }}>
          <CustomSelect
            size="sm"
            ariaLabel="Coluna no Quadro"
            value={item.kanbanColumnId || ''}
            onChange={(val) => void patch({ kanbanColumnId: val })}
            options={[
              { value: '', label: 'Sem status' },
              ...kanbanColumns.map((c) => ({ value: c.id, label: c.name }))
            ]}
          />
        </div>

        <span style={{ flex: 1 }} />

        <button
          type="button"
          className={`clean-icon-btn ${item.starred ? 'star-active' : ''}`}
          aria-label={item.starred ? 'Remover dos favoritos' : 'Favoritar'}
          aria-pressed={item.starred}
          title={item.starred ? 'Remover destaque' : 'Marcar como prioridade / favorito'}
          onClick={() => void toggleItemStarred(item.id)}
        >
          <Star size={15} fill={item.starred ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="clean-icon-btn"
          aria-label="Excluir tarefa"
          title="Excluir tarefa"
          onClick={() => setPendingDeleteOpen(true)}
        >
          <Trash2 size={15} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="clean-icon-btn"
          aria-label="Fechar detalhes"
          title="Fechar (Esc)"
          onClick={closeItemModal}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="detail-panel-body">
        <textarea
          rows={2}
          className="detail-title-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={commitTitle}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitTitle();
              e.currentTarget.blur();
            }
          }}
          aria-label="Título da tarefa"
        />

        <dl className="detail-props">
          <dt>
            <Calendar size={14} aria-hidden="true" />
            Data
          </dt>
          <dd>
            {item.reminderEnabled ? (
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, width: '100%' }}>
                <DateTimePicker
                  weekStartsOn={weekStartsOn}
                  mode={item.reminderAllDay ? 'date' : 'datetime'}
                  value={
                    item.reminderAllDay
                      ? (item.reminderAt || offsetDateTimeISO(0, 12, 0)).slice(0, 10)
                      : item.reminderAt || offsetDateTimeISO(0, 12, 0)
                  }
                  onChange={(val) =>
                    void patch({
                      reminderEnabled: true,
                      reminderAt: item.reminderAllDay ? `${val.slice(0, 10)}T00:00` : val
                    })
                  }
                />
                <button
                  type="button"
                  className="clean-icon-btn"
                  style={{ width: 28, height: 28, marginTop: 8 }}
                  title="Remover data"
                  aria-label="Remover data"
                  onClick={() => setPendingRemoveDateOpen(true)}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="clean-btn"
                style={{ height: 30, padding: '0 8px', fontSize: 13 }}
                onClick={() =>
                  void patch({ reminderEnabled: true, reminderAt: offsetDateTimeISO(0, 12, 0), reminderAllDay: false })
                }
              >
                <Bell size={13} aria-hidden="true" />
                Definir data e hora
              </button>
            )}
          </dd>

          <dt>
            <Flag size={14} aria-hidden="true" />
            Prioridade
          </dt>
          <dd>
            <button
              type="button"
              className="clean-btn"
              style={{
                height: 30,
                padding: '0 8px',
                fontSize: 13,
                color: item.starred ? 'var(--error-text)' : 'var(--fg-2)'
              }}
              onClick={() => void toggleItemStarred(item.id)}
            >
              <Flag size={13} fill={item.starred ? 'currentColor' : 'none'} aria-hidden="true" />
              {item.starred ? 'Alta (Favorito)' : 'Normal'}
            </button>
          </dd>

          <dt>
            <Hash size={14} aria-hidden="true" />
            Lista
          </dt>
          <dd>
            <CustomSelect
              size="sm"
              ariaLabel="Lista"
              value={item.listId || ''}
              onChange={(val) => void patch({ listId: val })}
              options={[
                { value: '', label: 'Sem lista' },
                ...lists.map((l) => ({ value: l.id, label: l.name, dotColor: l.color }))
              ]}
            />
          </dd>

          <dt>
            <Repeat size={14} aria-hidden="true" />
            Repetir
          </dt>
          <dd>
            <CustomSelect
              size="sm"
              ariaLabel="Recorrência"
              value={item.recurrence || 'none'}
              onChange={(val) => void patch({ recurrence: val as RecurrenceFreq })}
              options={RECURRENCE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            />
          </dd>
        </dl>

        <div className="detail-sec-title">
          <FileText size={13} aria-hidden="true" />
          Descrição
        </div>
        <textarea
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onBlur={commitDescription}
          placeholder="Adicionar notas ou descrição (suporta Markdown)…"
          style={{
            width: '100%',
            border: '1px solid var(--border)',
            borderRadius: 8,
            padding: '8px 10px',
            background: 'var(--sidebar)',
            color: 'var(--fg)',
            fontSize: '0.84375rem',
            lineHeight: 1.55,
            resize: 'vertical'
          }}
        />

        <div className="detail-sec-title">
          <CheckSquare size={13} aria-hidden="true" />
          Checklist {totalCheckItems > 0 && `· ${doneCheckItems}/${totalCheckItems}`}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {item.checklists.map((cl) =>
            cl.items.map((ci) => (
              <label
                key={ci.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 9,
                  minHeight: 32,
                  padding: '2px 6px',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontSize: '0.84375rem'
                }}
              >
                <input
                  type="checkbox"
                  checked={ci.done}
                  onChange={() => toggleChecklistItem(cl.id, ci.id)}
                  style={{ accentColor: 'var(--primary)', width: 15, height: 15, cursor: 'pointer' }}
                />
                <span
                  style={{
                    flex: 1,
                    textDecoration: ci.done ? 'line-through' : 'none',
                    color: ci.done ? 'var(--muted)' : 'var(--fg)'
                  }}
                  dangerouslySetInnerHTML={{ __html: renderInlineMarkdownToHtml(ci.text) }}
                />
              </label>
            ))
          )}
          <form onSubmit={addChecklistItem} style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
            <Plus size={14} color="var(--muted)" aria-hidden="true" />
            <input
              type="text"
              value={newCheckItem}
              onChange={(e) => setNewCheckItem(e.target.value)}
              placeholder="Adicionar item ao checklist…"
              style={{
                flex: 1,
                border: 0,
                borderBottom: '1px solid var(--border)',
                background: 'transparent',
                padding: '5px 2px',
                fontSize: '0.8125rem',
                color: 'var(--fg)'
              }}
            />
          </form>
        </div>

        {(item.comments || []).length > 0 && (
          <>
            <div className="detail-sec-title">
              <MessageSquare size={13} aria-hidden="true" />
              Comentários · {item.comments.length}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {item.comments.map((cm) => (
                <div
                  key={cm.id}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: 'var(--sidebar)',
                    fontSize: '0.8125rem'
                  }}
                >
                  <div style={{ color: 'var(--fg)', lineHeight: 1.45, overflowWrap: 'anywhere' }}>{cm.text}</div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="detail-panel-foot">
        <form className="detail-comment-form" onSubmit={addComment}>
          <MessageSquare size={14} color="var(--muted)" aria-hidden="true" />
          <input
            type="text"
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="Escrever um comentário…"
          />
          {newComment.trim() && (
            <button type="submit" className="clean-icon-btn" style={{ width: 26, height: 26, color: 'var(--primary-text)' }} aria-label="Enviar comentário">
              <Send size={13} aria-hidden="true" />
            </button>
          )}
        </form>
      </div>

      <ConfirmDialog
        open={pendingDeleteOpen}
        title={item.isProject ? 'Excluir projeto?' : 'Excluir tarefa?'}
        description={
          <>
            Tem certeza que deseja excluir <strong>{item.title || 'sem título'}</strong>? Você ainda poderá
            desfazer logo depois.
          </>
        }
        confirmLabel={item.isProject ? 'Excluir projeto' : 'Excluir tarefa'}
        onConfirm={async () => {
          const targetId = item.id;
          setPendingDeleteOpen(false);
          closeItemModal();
          await deleteItem(targetId);
        }}
        onClose={() => setPendingDeleteOpen(false)}
      />

      <ConfirmDialog
        open={pendingRemoveDateOpen}
        title="Remover data?"
        description={
          <>
            Tem certeza que deseja remover a data de <strong>{item.title || 'sem título'}</strong>? Você ainda
            poderá desfazer logo depois.
          </>
        }
        confirmLabel="Remover data"
        onConfirm={async () => {
          const previous = {
            reminderEnabled: item.reminderEnabled,
            reminderAt: item.reminderAt,
            reminderAllDay: item.reminderAllDay
          };
          setPendingRemoveDateOpen(false);
          await patch({ reminderEnabled: false, reminderAt: '' });
          notify('Data removida', item.title || undefined, 'default', {
            label: 'Desfazer',
            onClick: () => {
              console.log('[TaskDetailPanel] Undo data', previous);
              try {
                void patch(previous);
                console.log('[TaskDetailPanel] patch chamado para undo data');
              } catch (e) {
                console.error('[TaskDetailPanel] Erro ao restaurar data:', e);
              }
            }
          });
        }}
        onClose={() => setPendingRemoveDateOpen(false)}
      />
    </aside>
  );
}
