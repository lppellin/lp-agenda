import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckSquare,
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Trash2,
  X
} from 'lucide-react';
import type { Checklist, ChecklistItem } from '../../../shared/types';
import {
  formatReminderShort,
  getChecklistItemReminderStatus,
  offsetDateTimeISO,
  toDateStr,
  uid
} from '../../utils/dates';
import { DateTimePicker } from './DateTimePicker';
import { ModalDialog } from '../modals/ModalDialog';
import { renderInlineMarkdownToHtml, stripMarkdown } from '../../utils/markdown';
import { applyMarkdownFormat, resolveMarkdownShortcut } from '../../utils/markdownEditor';
import { applyTextFieldChange } from '../../utils/textHistory';

interface ProjectChecklistsSectionProps {
  checklists: Checklist[];
  onChange: (nextChecklists: Checklist[], opts?: { persistImmediately?: boolean }) => void;
  isOpen: boolean;
  onToggleOpen: () => void;
  quickStepInput: string;
  onQuickStepInputChange: (val: string) => void;
  checklistInputs: Record<string, string>;
  onChecklistInputsChange: (updater: (prev: Record<string, string>) => Record<string, string>) => void;
  weekStartsOn?: 0 | 1;
  onRemoveChecklist?: (removed: Checklist) => void;
  removeChecklistAriaPrefix?: string;
}

export function ProjectChecklistsSection({
  checklists,
  onChange,
  isOpen,
  onToggleOpen,
  quickStepInput,
  onQuickStepInputChange,
  checklistInputs,
  onChecklistInputsChange,
  weekStartsOn = 0,
  onRemoveChecklist,
  removeChecklistAriaPrefix = 'Excluir checklist'
}: ProjectChecklistsSectionProps) {
  const [addingNamedChecklist, setAddingNamedChecklist] = useState(false);
  const [newChecklistTitle, setNewChecklistTitle] = useState('');
  const [hideCompletedByChecklist, setHideCompletedByChecklist] = useState<Record<string, boolean>>({});
  const [collapsedChecklists, setCollapsedChecklists] = useState<Record<string, boolean>>({});
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingItemText, setEditingItemText] = useState('');
  const [editingChecklistId, setEditingChecklistId] = useState<string | null>(null);
  const [editingChecklistTitle, setEditingChecklistTitle] = useState('');
  const [reminderModal, setReminderModal] = useState<{ clId: string; ciId: string } | null>(null);
  const editInputRef = useRef<HTMLInputElement>(null);
  const editTitleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingItemId) {
      editInputRef.current?.focus();
      editInputRef.current?.select();
    }
  }, [editingItemId]);

  useEffect(() => {
    if (editingChecklistId) {
      editTitleInputRef.current?.focus();
      editTitleInputRef.current?.select();
    }
  }, [editingChecklistId]);

  const handleAddChecklist = () => {
    const title = newChecklistTitle.trim();
    if (!title) return;
    onChange([...checklists, { id: uid('cl'), title, items: [] }], { persistImmediately: true });
    setNewChecklistTitle('');
    setAddingNamedChecklist(false);
  };

  const handleAddQuickStep = () => {
    const text = quickStepInput.trim();
    if (!text) return;
    const next =
      checklists.length === 0
        ? [{ id: uid('cl'), title: 'Checklist', items: [{ id: uid('cli'), text, done: false }] }]
        : checklists.map((cl, idx) =>
            idx === 0 ? { ...cl, items: [...cl.items, { id: uid('cli'), text, done: false }] } : cl
          );
    onChange(next, { persistImmediately: true });
    onQuickStepInputChange('');
  };

  const handleAddChecklistItem = (clId: string) => {
    const text = (checklistInputs[clId] || '').trim();
    if (!text) return;
    onChange(
      checklists.map((cl) =>
        cl.id === clId ? { ...cl, items: [...cl.items, { id: uid('cli'), text, done: false }] } : cl
      ),
      { persistImmediately: true }
    );
    onChecklistInputsChange((prev) => ({ ...prev, [clId]: '' }));
  };

  const updateChecklistItem = (
    clId: string,
    ciId: string,
    updater: (ci: ChecklistItem) => ChecklistItem,
    persistImmediately = false
  ) => {
    const next = checklists.map((cl) =>
      cl.id === clId ? { ...cl, items: cl.items.map((it) => (it.id === ciId ? updater(it) : it)) } : cl
    );
    onChange(next, { persistImmediately });
  };

  const startEditingItem = (ci: ChecklistItem) => {
    setReminderModal(null);
    setEditingItemId(ci.id);
    setEditingItemText(ci.text);
  };

  const commitEditingItem = (clId: string, ci: ChecklistItem) => {
    if (editingItemId !== ci.id) return;
    const trimmed = editingItemText.trim();
    setEditingItemId(null);
    setEditingItemText('');
    if (!trimmed || trimmed === ci.text) return;
    updateChecklistItem(clId, ci.id, (it) => ({ ...it, text: trimmed }), true);
  };

  const cancelEditingItem = () => {
    setEditingItemId(null);
    setEditingItemText('');
  };

  const handleEditItemKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, cl: Checklist, ci: ChecklistItem) => {
    const shortcutKind = resolveMarkdownShortcut(e);
    if (shortcutKind) {
      e.preventDefault();
      e.stopPropagation();
      const input = e.currentTarget;
      const start = input.selectionStart ?? input.value.length;
      const end = input.selectionEnd ?? start;
      const result = applyMarkdownFormat(input.value, start, end, shortcutKind);
      applyTextFieldChange(input, result.value, result.selectionStart, result.selectionEnd);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      commitEditingItem(cl.id, ci);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelEditingItem();
    }
  };

  const startEditingChecklistTitle = (cl: Checklist) => {
    setEditingItemId(null);
    setReminderModal(null);
    setEditingChecklistId(cl.id);
    setEditingChecklistTitle(cl.title);
  };

  const commitEditingChecklistTitle = (cl: Checklist) => {
    if (editingChecklistId !== cl.id) return;
    const trimmed = editingChecklistTitle.trim();
    setEditingChecklistId(null);
    setEditingChecklistTitle('');
    if (!trimmed || trimmed === cl.title) return;
    onChange(
      checklists.map((x) => (x.id === cl.id ? { ...x, title: trimmed } : x)),
      { persistImmediately: true }
    );
  };

  const cancelEditingChecklistTitle = () => {
    setEditingChecklistId(null);
    setEditingChecklistTitle('');
  };

  const openReminderModal = (clId: string, ci: ChecklistItem) => {
    setEditingItemId(null);
    if (!ci.reminderEnabled || !ci.reminderAt) {
      updateChecklistItem(
        clId,
        ci.id,
        (it) => ({
          ...it,
          reminderEnabled: true,
          reminderAt: it.reminderAt || offsetDateTimeISO(0, 12, 0),
          reminderAllDay: Boolean(it.reminderAllDay)
        }),
        true
      );
    }
    setReminderModal({ clId, ciId: ci.id });
  };

  const clearItemReminder = (clId: string, ciId: string) => {
    updateChecklistItem(
      clId,
      ciId,
      (it) => ({
        ...it,
        reminderEnabled: false,
        reminderAt: '',
        reminderAllDay: false
      }),
      true
    );
    setReminderModal(null);
  };

  const reminderChecklist = reminderModal
    ? checklists.find((cl) => cl.id === reminderModal.clId)
    : undefined;
  const reminderItem = reminderModal
    ? reminderChecklist?.items.find((ci) => ci.id === reminderModal.ciId)
    : undefined;
  const reminderModalOpen = Boolean(reminderChecklist && reminderItem);
  const remDate = reminderItem?.reminderAt ? reminderItem.reminderAt.slice(0, 10) : toDateStr(new Date());
  const remTime =
    reminderItem?.reminderAt && reminderItem.reminderAt.length >= 16
      ? reminderItem.reminderAt.slice(11, 16)
      : '12:00';

  return (
    <div className="gc-row">
      <span className="gc-row-ico" aria-hidden="true">
        <CheckSquare size={19} strokeWidth={1.75} />
      </span>
      <div className="gc-row-content gc-project-block">
        <div className="gc-project-head">
          <button
            type="button"
            className="gc-section-toggle"
            aria-expanded={isOpen}
            onClick={onToggleOpen}
          >
            <ChevronDown size={15} className="chev" aria-hidden="true" />
            <span>Checklists</span>
            {checklists.length > 0 && (
              <span className="gc-cl-card-cnt tabular">{checklists.length}</span>
            )}
          </button>
          {isOpen && (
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

      {isOpen && (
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

          {checklists.length === 0 ? (
            <div className="gc-inline-composer">
              <input
                type="text"
                className="gc-composer-input"
                aria-label="Adicionar etapa à checklist"
                placeholder="Adicionar etapa da checklist…"
                value={quickStepInput}
                onChange={(e) => onQuickStepInputChange(e.target.value)}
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
              {checklists.map((cl) => {
                const total = cl.items.length;
                const done = cl.items.filter((x) => x.done).length;
                const pct = total ? Math.round((done / total) * 100) : 0;
                const hideDone = hideCompletedByChecklist[cl.id] ?? true;
                const isCollapsed = Boolean(collapsedChecklists[cl.id]);
                const visibleItems = hideDone ? cl.items.filter((x) => !x.done) : cl.items;

                return (
                  <div key={cl.id} className="gc-cl-card">
                    <div className="gc-cl-card-head">
                      {editingChecklistId === cl.id ? (
                        <input
                          ref={editTitleInputRef}
                          type="text"
                          className="gc-cl-title-edit-input"
                          aria-label={`Renomear checklist ${cl.title}`}
                          value={editingChecklistTitle}
                          onChange={(e) => setEditingChecklistTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              commitEditingChecklistTitle(cl);
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              cancelEditingChecklistTitle();
                            }
                          }}
                          onBlur={() => commitEditingChecklistTitle(cl)}
                        />
                      ) : (
                        <button
                          type="button"
                          className="gc-cl-card-toggle"
                          aria-expanded={!isCollapsed}
                          aria-label={`${isCollapsed ? 'Expandir' : 'Retrair'} checklist ${cl.title}`}
                          onDoubleClick={() => startEditingChecklistTitle(cl)}
                          onClick={() =>
                            setCollapsedChecklists((prev) => ({
                              ...prev,
                              [cl.id]: !prev[cl.id]
                            }))
                          }
                        >
                          <ChevronDown size={14} className="chev" aria-hidden="true" />
                          <span className="gc-cl-card-title">{cl.title}</span>
                        </button>
                      )}

                      {editingChecklistId !== cl.id && (
                        <button
                          type="button"
                          className="clean-icon-btn gc-cl-item-action-btn"
                          aria-label={`Renomear checklist ${cl.title}`}
                          title="Renomear checklist"
                          onClick={() => startEditingChecklistTitle(cl)}
                        >
                          <Pencil size={13} aria-hidden="true" />
                        </button>
                      )}

                      {done > 0 && (
                        <button
                          type="button"
                          className={`clean-icon-btn gc-cl-eye-btn ${hideDone ? '' : 'active'}`}
                          aria-pressed={!hideDone}
                          aria-label={hideDone ? `Mostrar ${done} concluídos` : 'Ocultar concluídos'}
                          title={hideDone ? `Mostrar concluídos (${done})` : 'Ocultar concluídos'}
                          onClick={() =>
                            setHideCompletedByChecklist((prev) => ({
                              ...prev,
                              [cl.id]: !(prev[cl.id] ?? true)
                            }))
                          }
                        >
                          {hideDone ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                        </button>
                      )}

                      <span className="gc-cl-card-cnt tabular">
                        {done}/{total} ({pct}%)
                      </span>

                      <button
                        type="button"
                        className="clean-icon-btn"
                        style={{ width: 28, height: 28 }}
                        aria-label={`${removeChecklistAriaPrefix} ${cl.title}`}
                        onClick={() => {
                          onChange(
                            checklists.filter((x) => x.id !== cl.id),
                            { persistImmediately: true }
                          );
                          onRemoveChecklist?.(cl);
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

                    {!isCollapsed && (
                      <>
                        {visibleItems.length === 0 && hideDone && total > 0 ? (
                          <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                            Todos os {total} itens concluídos estão ocultos.
                          </div>
                        ) : (
                          visibleItems.length > 0 && (
                            <div className="gc-cl-items">
                              {visibleItems.map((ci) => {
                                const isEditing = editingItemId === ci.id;
                                const hasReminder = Boolean(ci.reminderEnabled && ci.reminderAt);
                                const remStatus = ci.done ? 'done' : getChecklistItemReminderStatus(ci);

                                return (
                                  <div key={ci.id} className="gc-cl-item-wrap">
                                    <div className="gc-cl-item">
                                      <button
                                        type="button"
                                        className={`clean-chk ${ci.done ? 'done' : ''}`}
                                        aria-label={ci.done ? `Reabrir ${ci.text}` : `Concluir ${ci.text}`}
                                        aria-pressed={ci.done}
                                        onClick={() =>
                                          updateChecklistItem(cl.id, ci.id, (it) => ({ ...it, done: !it.done }), true)
                                        }
                                      >
                                        {ci.done && <Check size={10} strokeWidth={3} aria-hidden="true" />}
                                      </button>

                                      <div className="gc-cl-item-main">
                                        {isEditing ? (
                                          <input
                                            ref={editInputRef}
                                            type="text"
                                            className="gc-cl-item-edit-input"
                                            aria-label={`Editar etapa ${stripMarkdown(ci.text)}`}
                                            value={editingItemText}
                                            onChange={(e) => setEditingItemText(e.target.value)}
                                            onKeyDown={(e) => handleEditItemKeyDown(e, cl, ci)}
                                            onBlur={() => commitEditingItem(cl.id, ci)}
                                          />
                                        ) : (
                                          <span
                                            className={`gc-cl-item-text editable ${ci.done ? 'done' : ''}`}
                                            title="Clique para editar"
                                            onClick={() => startEditingItem(ci)}
                                            dangerouslySetInnerHTML={{ __html: renderInlineMarkdownToHtml(ci.text) }}
                                          />
                                        )}

                                        {!isEditing && hasReminder && ci.reminderAt && (
                                          <button
                                            type="button"
                                            className={`gc-cl-rem-badge ${remStatus}`}
                                            onClick={() => openReminderModal(cl.id, ci)}
                                            title="Editar lembrete da etapa"
                                          >
                                            <Clock size={11} aria-hidden="true" />
                                            <span>{formatReminderShort(ci.reminderAt, Boolean(ci.reminderAllDay))}</span>
                                          </button>
                                        )}
                                      </div>

                                      <div className="gc-cl-item-actions">
                                        {!isEditing && (
                                          <button
                                            type="button"
                                            className="clean-icon-btn gc-cl-item-action-btn"
                                            aria-label={`Editar etapa ${ci.text}`}
                                            title="Editar etapa"
                                            onClick={() => startEditingItem(ci)}
                                          >
                                            <Pencil size={13} aria-hidden="true" />
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          className={`clean-icon-btn gc-cl-item-action-btn ${hasReminder ? 'has-rem' : ''}`}
                                          aria-label={hasReminder ? `Editar lembrete de ${ci.text}` : `Adicionar lembrete em ${ci.text}`}
                                          title={hasReminder ? 'Editar lembrete' : 'Adicionar lembrete'}
                                          onClick={() => openReminderModal(cl.id, ci)}
                                        >
                                          <Clock size={13} aria-hidden="true" />
                                        </button>
                                        <button
                                          type="button"
                                          className="clean-icon-btn gc-cl-item-action-btn"
                                          aria-label={`Remover etapa ${ci.text}`}
                                          title="Remover etapa"
                                          onClick={() => {
                                            if (reminderModal?.ciId === ci.id) setReminderModal(null);
                                            if (editingItemId === ci.id) cancelEditingItem();
                                            onChange(
                                              checklists.map((x) =>
                                                x.id === cl.id
                                                  ? { ...x, items: x.items.filter((it) => it.id !== ci.id) }
                                                  : x
                                              ),
                                              { persistImmediately: true }
                                            );
                                          }}
                                        >
                                          <X size={13} aria-hidden="true" />
                                        </button>
                                      </div>
                                    </div>

                                  </div>
                                );
                              })}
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
                              onChecklistInputsChange((prev) => ({ ...prev, [cl.id]: e.target.value }))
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
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <ModalDialog
        open={reminderModalOpen}
        onClose={() => setReminderModal(null)}
        ariaLabelledBy="checklist-reminder-modal-title"
        boxClassName="modal-box checklist-rem-modal-box"
      >
        {reminderModalOpen && reminderChecklist && reminderItem && (
          <>
            <div className="modal-header">
              <h2 id="checklist-reminder-modal-title" className="modal-title">
                <Clock size={16} aria-hidden="true" />
                Lembrete da etapa
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon btn-sm"
                aria-label="Fechar lembrete"
                onClick={() => setReminderModal(null)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="modal-body checklist-rem-modal-body">
              <p className="checklist-rem-modal-item">{stripMarkdown(reminderItem.text)}</p>
              <div className="checklist-rem-modal-row">
                <label className="gc-cl-rem-allday">
                  <input
                    type="checkbox"
                    checked={Boolean(reminderItem.reminderAllDay)}
                    onChange={(e) => {
                      const allDay = e.target.checked;
                      updateChecklistItem(
                        reminderChecklist.id,
                        reminderItem.id,
                        (it) => ({
                          ...it,
                          reminderEnabled: true,
                          reminderAllDay: allDay,
                          reminderAt: allDay ? remDate : `${remDate}T${remTime}`
                        }),
                        true
                      );
                    }}
                  />
                  <span>Dia inteiro</span>
                </label>
                {Boolean(reminderItem.reminderEnabled && reminderItem.reminderAt) && (
                  <button
                    type="button"
                    className="clean-icon-btn gc-cl-rem-clear"
                    aria-label="Remover lembrete"
                    title="Remover lembrete"
                    onClick={() => clearItemReminder(reminderChecklist.id, reminderItem.id)}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                )}
              </div>

              <DateTimePicker
                mode={reminderItem.reminderAllDay ? 'date' : 'datetime'}
                value={reminderItem.reminderAllDay ? remDate : `${remDate}T${remTime}`}
                weekStartsOn={weekStartsOn}
                variant="plain"
                ariaLabel={`Data e hora do lembrete de ${stripMarkdown(reminderItem.text)}`}
                onChange={(nextVal) => {
                  if (!nextVal) {
                    clearItemReminder(reminderChecklist.id, reminderItem.id);
                    return;
                  }
                  updateChecklistItem(
                    reminderChecklist.id,
                    reminderItem.id,
                    (it) => ({
                      ...it,
                      reminderEnabled: true,
                      reminderAt: nextVal
                    }),
                    true
                  );
                }}
              />
            </div>

            <div className="modal-footer" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setReminderModal(null)}
              >
                Concluir
              </button>
            </div>
          </>
        )}
      </ModalDialog>
    </div>
  );
}
