import { useEffect, useRef, useState, type FocusEvent, type ReactNode } from 'react';
import {
  Bold,
  Code,
  Heading3,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Pencil,
  Quote,
  Strikethrough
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
import { applyTextFieldChange } from '../utils/textHistory';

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
}

interface ToolbarAction {
  kind: MarkdownFormatKind;
  label: string;
  shortcut: string;
  icon: typeof Bold;
}

const INLINE_ACTIONS: ToolbarAction[] = [
  { kind: 'bold', label: 'Negrito', shortcut: 'Ctrl+B', icon: Bold },
  { kind: 'italic', label: 'Itálico', shortcut: 'Ctrl+I', icon: Italic },
  { kind: 'strike', label: 'Tachado', shortcut: 'Ctrl+Shift+X', icon: Strikethrough }
];

const BLOCK_ACTIONS: ToolbarAction[] = [
  { kind: 'heading3', label: 'Título', shortcut: 'Ctrl+Alt+3', icon: Heading3 },
  { kind: 'bullet', label: 'Lista com marcadores', shortcut: 'Ctrl+Shift+8', icon: List },
  { kind: 'numbered', label: 'Lista numerada', shortcut: 'Ctrl+Shift+7', icon: ListOrdered },
  { kind: 'checkbox', label: 'Lista de tarefas', shortcut: 'Ctrl+Shift+9', icon: ListChecks },
  { kind: 'quote', label: 'Citação', shortcut: 'Ctrl+Shift+.', icon: Quote }
];

const EXTRA_ACTIONS: ToolbarAction[] = [
  { kind: 'code', label: 'Código inline', shortcut: 'Ctrl+E', icon: Code },
  { kind: 'link', label: 'Inserir link', shortcut: 'Ctrl+K', icon: Link2 }
];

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
  onEscape
}: MarkdownEditorProps) {
  const [mode, setMode] = useState<'edit' | 'preview'>(defaultMode);
  const [expanded, setExpanded] = useState(() => Boolean(value.trim()));
  const containerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const baselineValueRef = useRef(value);

  const isCollapsed = Boolean(collapsible && !expanded && !value.trim() && mode === 'edit');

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
    setMode('edit');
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
    setMode('edit');
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const handleSaveEdit = () => {
    baselineValueRef.current = value;
    if (onSave) void onSave(value);
    if (collapsible && !value.trim()) {
      setExpanded(false);
      setMode('edit');
      return;
    }
    setMode('preview');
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
      setMode('edit');
      return;
    }
    setMode('preview');
  };

  const handleContainerBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (!collapsible) return;
    const nextFocused = e.relatedTarget as Node | null;
    if (nextFocused && containerRef.current?.contains(nextFocused)) return;
    if (!value.trim()) {
      setExpanded(false);
      setMode('edit');
    }
  };

  useEffect(() => {
    setMode(defaultMode);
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
          setMode('preview');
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
                setMode(nextTab);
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
                    setMode(tab);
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
          <div className="md-toolbar" role="toolbar" aria-label="Formatação de texto">
            {INLINE_ACTIONS.map(renderToolButton)}
            <span className="md-toolbar-sep" aria-hidden="true" />
            {BLOCK_ACTIONS.map(renderToolButton)}
            <span className="md-toolbar-sep" aria-hidden="true" />
            {EXTRA_ACTIONS.map(renderToolButton)}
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
            <button type="button" className="clean-btn outline" onClick={handleCancelEdit}>
              Cancelar
            </button>
            <button type="button" className="clean-btn primary" onClick={handleSaveEdit}>
              Salvar
            </button>
          </div>
        )}
      </div>
      {footer}
      </>
      )}
    </div>
  );
}
