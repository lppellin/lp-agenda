import { useEffect, useRef, useState, useCallback } from 'react';
import { usePresence } from '../../utils/usePresence';
import {
  ArrowUpDown,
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
import { QuickTimeChips } from './QuickTimeChips';
import { ModalDialog } from '../modals/ModalDialog';
import { ConfirmDialog } from '../modals/ConfirmDialog';
import { useWorkspace } from '../../context/WorkspaceContext';
import { renderInlineMarkdownToHtml, stripMarkdown } from '../../utils/markdown';
import { applyMarkdownFormat, resolveMarkdownShortcut } from '../../utils/markdownEditor';
import { AutoResizeTextarea } from './AutoResizeTextarea';
import { applyTextFieldChange } from '../../utils/textHistory';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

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
  removeChecklistAriaPrefix?: string;
}

type ChecklistSortMode = 'created' | 'manual' | 'alpha' | 'reminder';

const CHECKLIST_SORT_OPTIONS: { value: ChecklistSortMode; label: string }[] = [
  { value: 'created', label: 'Ordem de criação' },
  { value: 'manual', label: 'Ordem manual (arrastar)' },
  { value: 'alpha', label: 'Alfabética (A–Z)' },
  { value: 'reminder', label: 'Data de lembrete' }
];

function ChecklistSortPopover({
  open,
  checklistTitle,
  sortMode,
  onSelect,
  onClose
}: {
  open: boolean;
  checklistTitle: string;
  sortMode: ChecklistSortMode;
  onSelect: (mode: ChecklistSortMode) => void;
  onClose: () => void;
}) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const { mounted, state } = usePresence(open, 150);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open, onClose]);

  if (!mounted) return null;
  return (
    <div ref={popoverRef} className="ui-popover checklist-sort-menu" data-state={state} role="menu" aria-label={`Ordenação de ${checklistTitle}`}>
      <div className="tracking-config-title">Ordenar checklist</div>
      {CHECKLIST_SORT_OPTIONS.map((opt) => {
        const selected = sortMode === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="menuitemradio"
            aria-checked={selected}
            className={`ui-select-option ${selected ? 'selected' : ''}`}
            onClick={() => {
              onSelect(opt.value);
              onClose();
            }}
          >
            <span>{opt.label}</span>
            {selected && (
              <Check size={14} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" className="ui-select-check" />
            )}
          </button>
        );
      })}
    </div>
  );
}

const CHECKLIST_SORT_STORAGE_KEY = 'lp_agenda_checklist_sort_v1';

function readChecklistSortMap(): Record<string, ChecklistSortMode> {
  try {
    const raw = localStorage.getItem(CHECKLIST_SORT_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, ChecklistSortMode>) : {};
  } catch {
    return {};
  }
}

function sortChecklistItems(items: ChecklistItem[], mode: ChecklistSortMode): ChecklistItem[] {
  const arr = [...items];
  if (mode === 'manual') {
    return arr.sort((a, b) => {
      const posA = a.position ?? 0;
      const posB = b.position ?? 0;
      if (posA !== posB) return posA - posB;
      return new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime();
    });
  }
  if (mode === 'alpha') {
    return arr.sort((a, b) => stripMarkdown(a.text).localeCompare(stripMarkdown(b.text), 'pt-BR', { sensitivity: 'base' }));
  }
  if (mode === 'created') {
    return arr.sort((a, b) => new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime());
  }
  // reminder: sort by reminder status and date
  const statusRank = (s: ReturnType<typeof getChecklistItemReminderStatus>) =>
    s === 'overdue' ? 0 : s === 'past-time' ? 1 : 2;
  return arr.sort((a, b) => {
    const ar = statusRank(getChecklistItemReminderStatus(a));
    const br = statusRank(getChecklistItemReminderStatus(b));
    if (ar !== br) return ar - br;
    if (a.reminderEnabled && a.reminderAt && b.reminderEnabled && b.reminderAt) {
      return new Date(a.reminderAt).getTime() - new Date(b.reminderAt).getTime();
    }
    if (a.reminderEnabled && a.reminderAt) return -1;
    if (b.reminderEnabled && b.reminderAt) return 1;
    const posA = a.position ?? 0;
    const posB = b.position ?? 0;
    if (posA !== posB) return posA - posB;
    return new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime();
  });
}

interface SortableChecklistItemProps {
  item: ChecklistItem;
  index: number;
  clId: string;
  isEditing: boolean;
  editingItemText: string;
  onValueChange: (val: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>, cl: Checklist, ci: ChecklistItem) => void;
  onSubmitShortcut: () => void;
  onBlur: () => void;
  startEditingItem: (ci: ChecklistItem) => void;
  openReminderModal: (clId: string, ci: ChecklistItem) => void;
  setPendingStep: (step: { clId: string; ci: ChecklistItem }) => void;
  updateChecklistItem: (clId: string, ciId: string, updater: (ci: ChecklistItem) => ChecklistItem, persistImmediately?: boolean) => void;
  renderInlineMarkdownToHtml: (text: string) => string;
  stripMarkdown: (text: string) => string;
  formatReminderShort: (date: string, allDay: boolean) => string;
  getChecklistItemReminderStatus: (ci: ChecklistItem) => string;
}

function SortableChecklistItem({
  item,
  index,
  clId,
  isEditing,
  editingItemText,
  onValueChange,
  onKeyDown,
  onSubmitShortcut,
  onBlur,
  startEditingItem,
  openReminderModal,
  setPendingStep,
  updateChecklistItem,
  renderInlineMarkdownToHtml,
  stripMarkdown,
  formatReminderShort,
  getChecklistItemReminderStatus
}: SortableChecklistItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: item.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1
  };

  const hasReminder = Boolean(item.reminderEnabled && item.reminderAt);
  const remStatus = item.done ? 'done' : getChecklistItemReminderStatus(item);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="gc-cl-item-wrap"
    >
      <div
        className="gc-cl-item"
        {...attributes}
        {...listeners}
      >
        <button
          type="button"
          className={`clean-chk ${item.done ? 'done' : ''}`}
          aria-label={item.done ? `Reabrir ${stripMarkdown(item.text)}` : `Concluir ${stripMarkdown(item.text)}`}
          aria-pressed={item.done}
          onClick={() => updateChecklistItem(clId, item.id, (it) => ({ ...it, done: !it.done }), true)}
        >
          {item.done && <Check size={10} strokeWidth={3} aria-hidden="true" />}
        </button>

        <div className="gc-cl-item-main">
          {isEditing ? (
            <AutoResizeTextarea
              className="gc-cl-item-edit-input"
              aria-label={`Editar etapa ${stripMarkdown(item.text)}`}
              value={editingItemText}
              onValueChange={onValueChange}
              onKeyDown={(e) => onKeyDown(e, { id: clId, title: '', items: [] } as any, item)}
              onSubmitShortcut={onSubmitShortcut}
              onBlur={onBlur}
              allowNewlines
            />
          ) : (
            <span
              className={`gc-cl-item-text editable ${item.done ? 'done' : ''}`}
              title="Clique para editar / Arraste para reordenar"
              onClick={() => startEditingItem(item)}
              dangerouslySetInnerHTML={{ __html: renderInlineMarkdownToHtml(item.text) }}
            />
          )}

          {!isEditing && hasReminder && item.reminderAt && (
            <button
              type="button"
              className={`gc-cl-rem-badge ${remStatus}`}
              onClick={() => openReminderModal(clId, item)}
              title="Editar lembrete da etapa"
            >
              <Clock size={11} aria-hidden="true" />
              <span>{formatReminderShort(item.reminderAt, Boolean(item.reminderAllDay))}</span>
            </button>
          )}
        </div>

        <div className="gc-cl-item-actions">
          <button
            type="button"
            className={`clean-icon-btn gc-cl-item-action-btn ${hasReminder ? 'has-rem' : ''}`}
            aria-label={hasReminder ? `Editar lembrete de ${stripMarkdown(item.text)}` : `Adicionar lembrete em ${stripMarkdown(item.text)}`}
            title={hasReminder ? 'Editar lembrete' : 'Adicionar lembrete'}
            onClick={() => openReminderModal(clId, item)}
          >
            <Clock size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="clean-icon-btn gc-cl-item-action-btn"
            aria-label={`Remover etapa ${stripMarkdown(item.text)}`}
            title="Remover etapa"
            onClick={() => setPendingStep({ clId, ci: item })}
          >
            <X size={13} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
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
  removeChecklistAriaPrefix = 'Excluir checklist'
}: ProjectChecklistsSectionProps) {
  const { notify } = useWorkspace();
  const [pendingChecklist, setPendingChecklist] = useState<Checklist | null>(null);
  const [pendingStep, setPendingStep] = useState<{ clId: string; ci: ChecklistItem } | null>(null);
  const [pendingReminder, setPendingReminder] = useState<{ clId: string; ciId: string } | null>(null);
  const [addingNamedChecklist, setAddingNamedChecklist] = useState(false);
  const [newChecklistTitle, setNewChecklistTitle] = useState('');
  const [hideCompletedByChecklist, setHideCompletedByChecklist] = useState<Record<string, boolean>>({});
  const [collapsedChecklists, setCollapsedChecklists] = useState<Record<string, boolean>>({});
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingItemText, setEditingItemText] = useState('');
  const [editingChecklistId, setEditingChecklistId] = useState<string | null>(null);
  const [editingChecklistTitle, setEditingChecklistTitle] = useState('');
  const [reminderModal, setReminderModal] = useState<{ clId: string; ciId: string } | null>(null);
  const [checklistSortBy, setChecklistSortBy] = useState<Record<string, ChecklistSortMode>>(readChecklistSortMap);
  const [openSortChecklistId, setOpenSortChecklistId] = useState<string | null>(null);
  const editInputRef = useRef<HTMLTextAreaElement>(null);
  const editTitleInputRef = useRef<HTMLInputElement>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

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
    const newItem: ChecklistItem = {
      id: uid('cli'),
      text,
      done: false,
      position: Date.now(),
      createdAt: new Date().toISOString()
    };
    const next =
      checklists.length === 0
        ? [{ id: uid('cl'), title: 'Checklist', items: [newItem] }]
        : checklists.map((cl, idx) =>
            idx === 0 ? { ...cl, items: [...cl.items, newItem] } : cl
          );
    onChange(next, { persistImmediately: true });
    onQuickStepInputChange('');
  };

  const handleAddChecklistItem = (clId: string) => {
    const text = (checklistInputs[clId] || '').trim();
    if (!text) return;
    const newItem: ChecklistItem = {
      id: uid('cli'),
      text,
      done: false,
      position: Date.now(),
      createdAt: new Date().toISOString()
    };
    onChange(
      checklists.map((cl) =>
        cl.id === clId ? { ...cl, items: [...cl.items, newItem] } : cl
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

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const activeId = active.id as string;
    const overId = over.id as string;

    // Find which checklist these items belong to
    let targetChecklist: Checklist | undefined;
    let activeIndex = -1;
    let overIndex = -1;

    for (const cl of checklists) {
      const activeIdx = cl.items.findIndex((it) => it.id === activeId);
      const overIdx = cl.items.findIndex((it) => it.id === overId);
      if (activeIdx !== -1 && overIdx !== -1) {
        targetChecklist = cl;
        activeIndex = activeIdx;
        overIndex = overIdx;
        break;
      }
    }

    if (!targetChecklist) return;

    // Only allow manual reordering when sort mode is 'manual'
    const sortMode = checklistSortBy[targetChecklist.id] || 'manual';
    if (sortMode !== 'manual') {
      // Switch to manual mode when user drags
      setChecklistSortBy((prev) => ({ ...prev, [targetChecklist!.id]: 'manual' }));
    }

    const items = [...targetChecklist.items];
    const [removed] = items.splice(activeIndex, 1);
    items.splice(overIndex, 0, removed);

    // Update positions to match new order
    const updatedItems = items.map((it, idx) => ({ ...it, position: idx }));

    onChange(
      checklists.map((cl) =>
        cl.id === targetChecklist!.id ? { ...cl, items: updatedItems } : cl
      ),
      { persistImmediately: true }
    );
  }, [checklists, checklistSortBy, onChange]);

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

  const handleEditItemKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>, cl: Checklist, ci: ChecklistItem) => {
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

  const confirmRemoveChecklist = () => {
    if (!pendingChecklist) return;
    const removed = pendingChecklist;
    const previous = checklists;
    setPendingChecklist(null);
    onChange(
      previous.filter((x) => x.id !== removed.id),
      { persistImmediately: true }
    );
    notify('Checklist removida', removed.title, 'default', {
      label: 'Desfazer',
      onClick: () => {
        console.log('[ProjectChecklistsSection] Undo checklist', removed.id);
        try {
          onChange(previous, { persistImmediately: true });
          console.log('[ProjectChecklistsSection] onChange chamado para undo checklist');
        } catch (e) {
          console.error('[ProjectChecklistsSection] Erro ao restaurar checklist:', e);
        }
      }
    });
  };

  const confirmRemoveStep = () => {
    if (!pendingStep) return;
    const { clId, ci } = pendingStep;
    const previous = checklists;
    const next = previous.map((x) =>
      x.id === clId ? { ...x, items: x.items.filter((it) => it.id !== ci.id) } : x
    );
    setPendingStep(null);
    if (reminderModal?.ciId === ci.id) setReminderModal(null);
    if (editingItemId === ci.id) cancelEditingItem();
    onChange(next, { persistImmediately: true });
    notify('Etapa removida', stripMarkdown(ci.text), 'default', {
      label: 'Desfazer',
      onClick: () => {
        console.log('[ProjectChecklistsSection] Undo etapa', ci.id);
        try {
          onChange(previous, { persistImmediately: true });
          console.log('[ProjectChecklistsSection] onChange chamado para undo etapa');
        } catch (e) {
          console.error('[ProjectChecklistsSection] Erro ao restaurar etapa:', e);
        }
      }
    });
  };

  const confirmClearItemReminder = () => {
    if (!pendingReminder) return;
    const { clId, ciId } = pendingReminder;
    const previous = checklists;
    const target = previous.find((cl) => cl.id === clId)?.items.find((it) => it.id === ciId);
    setPendingReminder(null);
    onChange(
      previous.map((cl) =>
        cl.id === clId
          ? {
              ...cl,
              items: cl.items.map((it) =>
                it.id === ciId
                  ? { ...it, reminderEnabled: false, reminderAt: '', reminderAllDay: false }
                  : it
              )
            }
          : cl
      ),
      { persistImmediately: true }
    );
    setReminderModal(null);
    notify('Lembrete removido', target ? stripMarkdown(target.text) : undefined, 'default', {
      label: 'Desfazer',
      onClick: () => {
        console.log('[ProjectChecklistsSection] Undo lembrete', ciId);
        try {
          onChange(previous, { persistImmediately: true });
          console.log('[ProjectChecklistsSection] onChange chamado para undo lembrete');
        } catch (e) {
          console.error('[ProjectChecklistsSection] Erro ao restaurar lembrete:', e);
        }
      }
    });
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

                      <div className="gc-cl-sort-wrap">
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon btn-sm"
                          style={{
                            width: 26,
                            minHeight: 26,
                            color: checklistSortBy[cl.id] !== 'manual' || openSortChecklistId === cl.id ? 'var(--primary-text)' : 'var(--muted)'
                          }}
                          aria-label={`Ordenar itens de ${cl.title}`}
                          aria-expanded={openSortChecklistId === cl.id}
                          aria-haspopup="menu"
                          title={`Ordenar: ${CHECKLIST_SORT_OPTIONS.find((o) => o.value === (checklistSortBy[cl.id] || 'manual'))?.label}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenSortChecklistId((cur) => (cur === cl.id ? null : cl.id));
                          }}
                        >
                          <ArrowUpDown size={13} strokeWidth={1.75} absoluteStrokeWidth aria-hidden="true" />
                        </button>
                        <ChecklistSortPopover
                          open={openSortChecklistId === cl.id}
                          checklistTitle={cl.title}
                          sortMode={checklistSortBy[cl.id] || 'manual'}
                          onSelect={(mode) => setChecklistSortBy((prev) => ({ ...prev, [cl.id]: mode }))}
                          onClose={() => setOpenSortChecklistId(null)}
                        />
                      </div>

                      <button
                        type="button"
                        className="clean-icon-btn"
                        style={{ width: 28, height: 28 }}
                        aria-label={`${removeChecklistAriaPrefix} ${cl.title}`}
                        onClick={() => setPendingChecklist(cl)}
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
                            <DndContext
                              sensors={sensors}
                              collisionDetection={closestCenter}
                              onDragEnd={handleDragEnd}
                            >
                              <SortableContext
                                items={visibleItems.map((ci) => ci.id)}
                                strategy={verticalListSortingStrategy}
                              >
                                <div className="gc-cl-items" role="list" aria-label={`Itens da checklist ${cl.title}`}>
                                  {sortChecklistItems(visibleItems, checklistSortBy[cl.id] || 'manual').map((ci, index) => {
                                    const isEditing = editingItemId === ci.id;
                                    const hasReminder = Boolean(ci.reminderEnabled && ci.reminderAt);
                                    const remStatus = ci.done ? 'done' : getChecklistItemReminderStatus(ci);

                                    return (
                                      <SortableChecklistItem
                                        key={ci.id}
                                        item={ci}
                                        index={index}
                                        clId={cl.id}
                                        isEditing={isEditing}
                                        editingItemText={editingItemText}
                                        onValueChange={setEditingItemText}
                                        onKeyDown={handleEditItemKeyDown}
                                        onSubmitShortcut={() => commitEditingItem(cl.id, ci)}
                                        onBlur={() => commitEditingItem(cl.id, ci)}
                                        startEditingItem={startEditingItem}
                                        openReminderModal={openReminderModal}
                                        setPendingStep={setPendingStep}
                                        updateChecklistItem={updateChecklistItem}
                                        renderInlineMarkdownToHtml={renderInlineMarkdownToHtml}
                                        stripMarkdown={stripMarkdown}
                                        formatReminderShort={formatReminderShort}
                                        getChecklistItemReminderStatus={getChecklistItemReminderStatus}
                                      />
                                    );
                                  })}
                                </div>
                              </SortableContext>
                            </DndContext>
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
                    onClick={() => setPendingReminder({ clId: reminderChecklist.id, ciId: reminderItem.id })}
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
                    setPendingReminder({ clId: reminderChecklist.id, ciId: reminderItem.id });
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
              <QuickTimeChips
                selectedDate={remDate}
                selectedTime={remTime}
                onSelect={(sel) => {
                  updateChecklistItem(
                    reminderChecklist.id,
                    reminderItem.id,
                    (it) => ({
                      ...it,
                      reminderEnabled: true,
                      reminderAllDay: false,
                      reminderAt: sel.iso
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

      <ConfirmDialog
        open={pendingChecklist !== null}
        title="Excluir checklist?"
        description={
          <>
            Tem certeza que deseja excluir a checklist{' '}
            <strong>{pendingChecklist?.title}</strong> e todas as suas etapas? Você ainda poderá desfazer logo
            depois.
          </>
        }
        confirmLabel={removeChecklistAriaPrefix}
        onConfirm={confirmRemoveChecklist}
        onClose={() => setPendingChecklist(null)}
      />

      <ConfirmDialog
        open={pendingStep !== null}
        title="Excluir etapa?"
        description={
          <>
            Tem certeza que deseja excluir a etapa{' '}
            <strong>{pendingStep ? stripMarkdown(pendingStep.ci.text) : ''}</strong>? Você ainda poderá desfazer
            logo depois.
          </>
        }
        confirmLabel="Excluir etapa"
        onConfirm={confirmRemoveStep}
        onClose={() => setPendingStep(null)}
      />

      <ConfirmDialog
        open={pendingReminder !== null}
        title="Remover lembrete?"
        description="Tem certeza que deseja remover o lembrete desta etapa? Você ainda poderá desfazer logo depois."
        confirmLabel="Remover lembrete"
        onConfirm={confirmClearItemReminder}
        onClose={() => setPendingReminder(null)}
      />
    </div>
  );
}
