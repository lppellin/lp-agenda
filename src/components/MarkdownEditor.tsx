import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  Bold,
  ChevronDown,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Pencil,
  Plus,
  Quote,
  Redo2,
  Strikethrough,
  Undo2
} from 'lucide-react';
import { renderMarkdownToHtml, toggleNthMarkdownCheckbox } from '../utils/markdown';
import {
  applyMarkdownFormat,
  formatShortcutHint,
  handleMarkdownEnter,
  handleMarkdownUrlPaste,
  resolveMarkdownShortcut,
  type MarkdownFormatKind
} from '../utils/markdownEditor';
import {
  applyTextFieldChange,
  getTextHistoryState,
  redoTextField,
  undoTextField,
  type TextHistoryState
} from '../utils/textHistory';

export interface MarkdownEditorProps {
  id?: string;
  label?: string;
  ariaLabel?: string;
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  rows?: number;
  compact?: boolean;
  autoFocus?: boolean;
  defaultMode?: 'edit' | 'preview';
  interactiveCheckboxes?: boolean;
  emptyPreviewText?: string;
  showPreviewToggle?: boolean;
  collapsible?: boolean;
  footer?: ReactNode;
  onSave?: (value: string) => void | Promise<void>;
  onCancel?: () => void;
  onSubmitShortcut?: () => void;
  onEscape?: () => void;
  onModeChange?: (mode: 'edit' | 'preview') => void;
}

interface ToolbarAction {
  kind: MarkdownFormatKind;
  label: string;
  shortcut: string;
  icon: typeof Bold;
}

const HEADING_ACTIONS: ToolbarAction[] = [
  { kind: 'heading1', label: 'Título 1', shortcut: 'Ctrl+Alt+1', icon: Heading1 },
  { kind: 'heading2', label: 'Título 2', shortcut: 'Ctrl+Alt+2', icon: Heading2 },
  { kind: 'heading3', label: 'Título 3', shortcut: 'Ctrl+Alt+3', icon: Heading3 }
];

const INLINE_ACTIONS: ToolbarAction[] = [
  { kind: 'bold', label: 'Negrito', shortcut: 'Ctrl+B', icon: Bold },
  { kind: 'italic', label: 'Itálico', shortcut: 'Ctrl+I', icon: Italic },
  { kind: 'strike', label: 'Tachado', shortcut: 'Ctrl+Shift+X', icon: Strikethrough }
];

const LIST_ACTIONS: ToolbarAction[] = [
  { kind: 'bullet', label: 'Lista com marcadores', shortcut: 'Ctrl+Shift+8', icon: List },
  { kind: 'numbered', label: 'Lista numerada', shortcut: 'Ctrl+Shift+7', icon: ListOrdered },
  { kind: 'checkbox', label: 'Lista de tarefas', shortcut: 'Ctrl+Shift+9', icon: ListChecks }
];

const QUOTE_ACTION: ToolbarAction = {
  kind: 'quote',
  label: 'Citação',
  shortcut: 'Ctrl+Shift+.',
  icon: Quote
};

const BLOCK_ACTIONS: ToolbarAction[] = [...HEADING_ACTIONS, ...LIST_ACTIONS, QUOTE_ACTION];

const EXTRA_ACTIONS: ToolbarAction[] = [
  { kind: 'code', label: 'Código inline', shortcut: 'Ctrl+E', icon: Code },
  { kind: 'link', label: 'Inserir link', shortcut: 'Ctrl+K', icon: Link2 }
];

const MORE_ACTIONS: ToolbarAction[] = [QUOTE_ACTION, ...EXTRA_ACTIONS];

interface ToolbarMenuGroup {
  id: string;
  label: string;
  triggerLabel: string;
  icon: typeof Bold;
  actions: ToolbarAction[];
}

const TOOLBAR_MENU_GROUPS: ToolbarMenuGroup[] = [
  {
    id: 'headings',
    label: 'Títulos',
    triggerLabel: 'Títulos (H1, H2 e H3)',
    icon: Heading2,
    actions: HEADING_ACTIONS
  },
  {
    id: 'inline',
    label: 'Formatação de texto',
    triggerLabel: 'Negrito, itálico e tachado',
    icon: Bold,
    actions: INLINE_ACTIONS
  },
  {
    id: 'lists',
    label: 'Listas',
    triggerLabel: 'Listas',
    icon: List,
    actions: LIST_ACTIONS
  },
  {
    id: 'more',
    label: 'Mais opções',
    triggerLabel: 'Mais opções de formatação',
    icon: Plus,
    actions: MORE_ACTIONS
  }
];

const TOOLBAR_COMPACT_WIDTH = 410;
const TOOLBAR_MENU_WIDTH = 220;

interface MarkdownToolbarMenuProps {
  group: ToolbarMenuGroup;
  iconSize: number;
  onSelect: (kind: MarkdownFormatKind) => void;
}

function MarkdownToolbarMenu({ group, iconSize, onSelect }: MarkdownToolbarMenuProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const TriggerIcon = group.icon;

  const closeMenu = (restoreFocus: boolean) => {
    setOpen(false);
    setCoords(null);
    if (restoreFocus) triggerRef.current?.focus();
  };

  const openMenu = () => {
    setCoords(null);
    setOpen(true);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu) return;
    const rect = trigger.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - menuRect.width - 8);
    let top = rect.bottom + 6;
    if (top + menuRect.height > window.innerHeight - 8) {
      const above = rect.top - menuRect.height - 6;
      top = above >= 8 ? above : Math.max(8, window.innerHeight - menuRect.height - 8);
    }
    setCoords({ top, left });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const firstItem = menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]');
    firstItem?.focus();

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      closeMenu(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      closeMenu(true);
    };
    const onViewportChange = (e: Event) => {
      if (e.type === 'scroll' && menuRef.current?.contains(e.target as Node | null)) return;
      if (menuRef.current?.contains(document.activeElement)) {
        closeMenu(true);
      } else {
        closeMenu(false);
      }
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onViewportChange, true);
    window.addEventListener('resize', onViewportChange);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onViewportChange, true);
      window.removeEventListener('resize', onViewportChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []
    );
    if (!items.length) return;
    e.preventDefault();
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    let next = current;
    if (e.key === 'ArrowDown') next = (current + 1) % items.length;
    else if (e.key === 'ArrowUp') next = (current - 1 + items.length) % items.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    items[next]?.focus();
  };

  const menu =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            className="md-tool-menu"
            role="menu"
            aria-label={group.label}
            style={{
              top: coords ? coords.top : -9999,
              left: coords ? coords.left : -9999,
              width: TOOLBAR_MENU_WIDTH,
              visibility: coords ? 'visible' : 'hidden'
            }}
            onKeyDown={handleMenuKeyDown}
          >
            {group.actions.map((action) => {
              const ActionIcon = action.icon;
              const hint = formatShortcutHint(action.shortcut);
              return (
                <button
                  key={action.kind}
                  type="button"
                  role="menuitem"
                  className="md-tool-menu-item"
                  title={`${action.label} (${hint})`}
                  onClick={() => {
                    closeMenu(false);
                    onSelect(action.kind);
                  }}
                >
                  <ActionIcon size={15} aria-hidden="true" />
                  <span>{action.label}</span>
                  <kbd>{hint}</kbd>
                </button>
              );
            })}
          </div>,
          triggerRef.current?.closest('dialog') ?? document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="md-tool-btn md-tool-group-btn"
        aria-label={group.triggerLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        title={group.triggerLabel}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => (open ? closeMenu(true) : openMenu())}
      >
        <TriggerIcon size={iconSize} aria-hidden="true" />
        <ChevronDown size={11} className="md-tool-chevron" aria-hidden="true" />
      </button>
      {menu}
    </>
  );
}

export function MarkdownEditor({
  id,
  label,
  ariaLabel,
  value,
  onChange,
  placeholder,
  rows = 5,
  compact = false,
  autoFocus = false,
  defaultMode = 'edit',
  interactiveCheckboxes = true,
  emptyPreviewText = 'Sem descrição ainda.',
  showPreviewToggle = true,
  collapsible = false,
  footer,
  onSave,
  onCancel,
  onSubmitShortcut,
  onEscape,
  onModeChange
}: MarkdownEditorProps) {
  const [mode, setMode] = useState<'edit' | 'preview'>(defaultMode);
  const [expanded, setExpanded] = useState(() => Boolean(value.trim()));

  const setEditorMode = (next: 'edit' | 'preview') => {
    setMode(next);
    onModeChange?.(next);
  };
  const containerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const baselineValueRef = useRef(value);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [toolbarCompact, setToolbarCompact] = useState(false);
  const [historyState, setHistoryState] = useState<TextHistoryState>({ canUndo: false, canRedo: false });

  const isCollapsed = Boolean(collapsible && !expanded && !value.trim() && mode === 'edit');

  const refreshHistoryState = () => {
    const ta = textareaRef.current;
    setHistoryState(ta ? getTextHistoryState(ta) : { canUndo: false, canRedo: false });
  };

  useLayoutEffect(() => {
    if (mode !== 'edit' || isCollapsed) return;
    const el = toolbarRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = (width: number) => {
      if (width > 0) setToolbarCompact(width < TOOLBAR_COMPACT_WIDTH);
    };
    update(el.getBoundingClientRect().width);
    const observer = new ResizeObserver(() => {
      update(el.getBoundingClientRect().width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [mode, isCollapsed]);

  useEffect(() => {
    if (mode === 'edit' && !isCollapsed) refreshHistoryState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, mode, isCollapsed]);

  useEffect(() => {
    if (mode !== 'edit') baselineValueRef.current = value;
  }, [mode, value]);

  const syncTextareaHeight = (ta: HTMLTextAreaElement | null) => {
    if (!ta) return;
    ta.style.height = 'auto';
    const maxPx = Math.max(160, Math.round(window.innerHeight * 0.4));
    ta.style.height = `${Math.min(ta.scrollHeight, maxPx)}px`;
  };

  const expandEditor = () => {
    baselineValueRef.current = value;
    setExpanded(true);
    setEditorMode('edit');
    requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (ta) {
        ta.focus();
        const len = ta.value.length;
        ta.setSelectionRange(len, len);
      }
    });
  };

  const startEditing = () => {
    baselineValueRef.current = value;
    setEditorMode('edit');
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const handleSaveEdit = () => {
    baselineValueRef.current = value;
    if (onSave) void onSave(value);
    if (collapsible && !value.trim()) {
      setExpanded(false);
      setEditorMode('edit');
      return;
    }
    setEditorMode('preview');
  };

  const handleCancelEdit = () => {
    if (onCancel) {
      onCancel();
      return;
    }
    const previous = baselineValueRef.current;
    onChange(previous);
    if (collapsible && !previous.trim()) {
      setExpanded(false);
      setEditorMode('edit');
      return;
    }
    setEditorMode('preview');
  };

  const handleContainerBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (!collapsible) return;
    const nextFocused = e.relatedTarget as Element | null;
    if (nextFocused && containerRef.current?.contains(nextFocused)) return;
    if (nextFocused && typeof nextFocused.closest === 'function' && nextFocused.closest('.md-tool-menu')) {
      return;
    }
    if (!value.trim()) {
      setExpanded(false);
      setEditorMode('edit');
    }
  };

  useEffect(() => {
    setEditorMode(defaultMode);
    if (defaultMode !== 'edit') baselineValueRef.current = value;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultMode]);

  useEffect(() => {
    if (autoFocus && mode === 'edit') {
      setExpanded(true);
      const ta = textareaRef.current;
      if (ta) {
        ta.focus();
        const len = ta.value.length;
        ta.setSelectionRange(len, len);
        syncTextareaHeight(ta);
      }
    }
  }, [autoFocus, mode]);

  useEffect(() => {
    if (mode === 'edit' && !isCollapsed) {
      syncTextareaHeight(textareaRef.current);
    }
  }, [value, mode, isCollapsed]);

  const runFormat = (kind: MarkdownFormatKind) => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.focus();
    const start = ta.selectionStart ?? value.length;
    const end = ta.selectionEnd ?? value.length;
    const result = applyMarkdownFormat(ta.value, start, end, kind);
    applyTextFieldChange(ta, result.value, result.selectionStart, result.selectionEnd);
  };

  const handleHistoryStep = (direction: 'undo' | 'redo') => {
    const ta = textareaRef.current;
    if (!ta) return;
    const changed = direction === 'undo' ? undoTextField(ta) : redoTextField(ta);
    ta.focus();
    if (changed) syncTextareaHeight(ta);
    refreshHistoryState();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape') {
      if (onEscape) {
        e.preventDefault();
        e.stopPropagation();
        onEscape();
        return;
      }
      if (collapsible) {
        e.preventDefault();
        e.stopPropagation();
        if (value.trim()) {
          setEditorMode('preview');
          if (onSave) void onSave(value);
        } else {
          setExpanded(false);
          e.currentTarget.blur();
        }
        return;
      }
    }

    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && onSubmitShortcut) {
      e.preventDefault();
      onSubmitShortcut();
      return;
    }

    const shortcutKind = resolveMarkdownShortcut(e);
    if (shortcutKind) {
      e.preventDefault();
      e.stopPropagation();
      runFormat(shortcutKind);
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const ta = e.currentTarget;
      const result = handleMarkdownEnter(ta.value, ta.selectionStart ?? 0, ta.selectionEnd ?? 0);
      if (result) {
        e.preventDefault();
        applyTextFieldChange(ta, result.value, result.selectionStart, result.selectionEnd);
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData?.getData('text/plain');
    if (!pasted) return;
    const ta = e.currentTarget;
    const result = handleMarkdownUrlPaste(ta.value, ta.selectionStart ?? 0, ta.selectionEnd ?? 0, pasted);
    if (result) {
      e.preventDefault();
      applyTextFieldChange(ta, result.value, result.selectionStart, result.selectionEnd);
    }
  };

  const renderToolButton = (action: ToolbarAction) => {
    const Icon = action.icon;
    const hint = formatShortcutHint(action.shortcut);
    const title = `${action.label} (${hint})`;
    return (
      <button
        key={action.kind}
        type="button"
        className="md-tool-btn"
        aria-label={title}
        title={title}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => runFormat(action.kind)}
      >
        <Icon size={compact ? 13 : 14} aria-hidden="true" />
      </button>
    );
  };

  const hasHeaderBar = Boolean(label);

  return (
    <div
      ref={containerRef}
      onBlur={handleContainerBlur}
      style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
    >
      {hasHeaderBar && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <label htmlFor={id} className="item-field-label" style={{ marginBottom: 0 }}>
            {label}
          </label>
          {showPreviewToggle && !isCollapsed && (
            <div
              className="segmented"
              role="tablist"
              aria-label={`Modo de edição de ${label}`}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                e.preventDefault();
                const nextTab = mode === 'edit' ? 'preview' : 'edit';
                setEditorMode(nextTab);
                if (nextTab === 'edit') {
                  baselineValueRef.current = value;
                  setExpanded(true);
                  setTimeout(() => textareaRef.current?.focus(), 0);
                }
                const buttons = e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]');
                buttons[nextTab === 'edit' ? 0 : 1]?.focus();
              }}
            >
              {(['edit', 'preview'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  tabIndex={mode === tab ? 0 : -1}
                  aria-selected={mode === tab}
                  className={`segmented-btn ${mode === tab ? 'active' : ''}`}
                  onClick={() => {
                    setEditorMode(tab);
                    if (tab === 'edit') {
                      baselineValueRef.current = value;
                      setExpanded(true);
                      setTimeout(() => textareaRef.current?.focus(), 0);
                    }
                  }}
                >
                  {tab === 'edit' ? 'Editar' : 'Visualizar'}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {isCollapsed ? (
        <button
          id={id}
          type="button"
          className={`md-collapsed-trigger ${compact ? 'compact' : ''}`}
          aria-label={!label ? ariaLabel : undefined}
          onClick={expandEditor}
        >
          {placeholder || 'Escrever…'}
        </button>
      ) : (
        <>
          <div className={`md-editor-shell ${compact ? 'compact' : ''}`}>
        {mode === 'edit' && (
          <div
            ref={toolbarRef}
            className={`md-toolbar ${toolbarCompact ? 'is-grouped' : ''}`}
            role="toolbar"
            aria-label="Formatação de texto"
          >
            {toolbarCompact ? (
              TOOLBAR_MENU_GROUPS.map((group) => (
                <MarkdownToolbarMenu
                  key={group.id}
                  group={group}
                  iconSize={compact ? 13 : 14}
                  onSelect={runFormat}
                />
              ))
            ) : (
              <>
                {INLINE_ACTIONS.map(renderToolButton)}
                <span className="md-toolbar-sep" aria-hidden="true" />
                {BLOCK_ACTIONS.map(renderToolButton)}
                <span className="md-toolbar-sep" aria-hidden="true" />
                {EXTRA_ACTIONS.map(renderToolButton)}
              </>
            )}
          </div>
        )}

        <div className="md-split-grid">
          {mode === 'edit' ? (
            <textarea
              id={id}
              ref={textareaRef}
              rows={rows}
              className="md-editor-textarea"
              aria-label={!label ? ariaLabel : undefined}
              value={value}
              onFocus={() => setExpanded(true)}
              onChange={(e) => {
                onChange(e.target.value);
                syncTextareaHeight(e.currentTarget);
              }}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              placeholder={placeholder}
            />
          ) : (
            <div className="md-preview-wrap">
              {!hasHeaderBar && showPreviewToggle && (
                <button
                  type="button"
                  className="md-floating-edit-btn"
                  aria-label="Editar"
                  title="Voltar para edição"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={startEditing}
                >
                  <Pencil size={13} aria-hidden="true" />
                </button>
              )}
              <div
                className={`md-preview md-preview-pane ${!hasHeaderBar && showPreviewToggle ? 'has-floating-edit' : ''}`}
                onClick={(e) => {
                  if (!interactiveCheckboxes) return;
                  const target = e.target as HTMLElement;
                  if (target.matches('input[data-md-cb]')) {
                    const idx = Number(target.getAttribute('data-md-cb'));
                    onChange(toggleNthMarkdownCheckbox(value, idx));
                  }
                }}
                dangerouslySetInnerHTML={{
                  __html: value.trim()
                    ? renderMarkdownToHtml(value, interactiveCheckboxes)
                    : `<p style="color:var(--muted)">${emptyPreviewText}</p>`
                }}
              />
            </div>
          )}
        </div>
        {mode === 'edit' && (
          <div className="md-editor-actions">
            <div className="md-history-actions" role="group" aria-label="Histórico de edição">
              <button
                type="button"
                className="md-history-btn"
                aria-label={`Desfazer (${formatShortcutHint('Ctrl+Z')})`}
                title={`Desfazer (${formatShortcutHint('Ctrl+Z')})`}
                disabled={!historyState.canUndo}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleHistoryStep('undo')}
              >
                <Undo2 size={13} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="md-history-btn"
                aria-label={`Refazer (${formatShortcutHint('Ctrl+Y')})`}
                title={`Refazer (${formatShortcutHint('Ctrl+Y')})`}
                disabled={!historyState.canRedo}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleHistoryStep('redo')}
              >
                <Redo2 size={13} aria-hidden="true" />
              </button>
            </div>
            <div className="md-editor-action-btns">
              <button type="button" className="clean-btn outline" onClick={handleCancelEdit}>
                Cancelar
              </button>
              <button type="button" className="clean-btn primary" onClick={handleSaveEdit}>
                Salvar
              </button>
            </div>
          </div>
        )}
      </div>
      {footer}
      </>
      )}
    </div>
  );
}
