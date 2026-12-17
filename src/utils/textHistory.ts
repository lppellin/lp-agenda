type TextField = HTMLInputElement | HTMLTextAreaElement;

interface FieldSnapshot {
  value: string;
  start: number;
  end: number;
}

interface FieldHistory {
  stack: FieldSnapshot[];
  index: number;
  lastInputAt: number;
  lastInputCategory: string;
}

const MAX_FIELD_HISTORY = 100;
const COALESCE_WINDOW_MS = 500;
const TEXT_INPUT_TYPES = new Set(['', 'text', 'search', 'email', 'url', 'tel', 'password']);

const historyMap = new WeakMap<TextField, FieldHistory>();
let isApplying = false;

export function isTrackableTextField(el: EventTarget | null): el is TextField {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (el instanceof HTMLInputElement) {
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    return TEXT_INPUT_TYPES.has(type) && !el.readOnly && !el.disabled;
  }
  return false;
}

function captureSnapshot(el: TextField): FieldSnapshot {
  let start = el.value.length;
  let end = el.value.length;
  try {
    if (typeof el.selectionStart === 'number') start = el.selectionStart;
    if (typeof el.selectionEnd === 'number') end = el.selectionEnd;
  } catch {
    // Some input types (e.g. email) may throw on selectionStart
  }
  return { value: el.value, start, end };
}

function ensureHistory(el: TextField): FieldHistory {
  let entry = historyMap.get(el);
  if (!entry) {
    entry = {
      stack: [captureSnapshot(el)],
      index: 0,
      lastInputAt: 0,
      lastInputCategory: ''
    };
    historyMap.set(el, entry);
  }
  return entry;
}

function setNativeValueAndDispatch(el: TextField, snap: FieldSnapshot) {
  isApplying = true;
  try {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) {
      setter.call(el, snap.value);
    } else {
      el.value = snap.value;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    try {
      el.setSelectionRange(snap.start, snap.end);
    } catch {
      // ignore if unsupported
    }
  } finally {
    isApplying = false;
  }
}

function getInputCategory(e: Event): string {
  const ie = e as InputEvent;
  const type = ie.inputType || '';
  if (type === 'insertText') {
    const data = ie.data || '';
    if (!data || /\s/.test(data)) return 'break';
    return 'insert';
  }
  if (type === 'deleteContentBackward') return 'deleteBack';
  if (type === 'deleteContentForward') return 'deleteFwd';
  return 'break';
}

function pushSnapshot(entry: FieldHistory, snap: FieldSnapshot, category: string, now: number) {
  const current = entry.stack[entry.index];
  if (current && current.value === snap.value) {
    current.start = snap.start;
    current.end = snap.end;
    return;
  }

  const canCoalesce =
    category !== 'break' &&
    entry.index === entry.stack.length - 1 &&
    entry.index > 0 &&
    entry.lastInputCategory === category &&
    now - entry.lastInputAt < COALESCE_WINDOW_MS;

  if (canCoalesce) {
    entry.stack[entry.index] = snap;
  } else {
    if (entry.index < entry.stack.length - 1) {
      entry.stack.splice(entry.index + 1);
    }
    entry.stack.push(snap);
    if (entry.stack.length > MAX_FIELD_HISTORY) {
      entry.stack.shift();
    }
    entry.index = entry.stack.length - 1;
  }

  entry.lastInputAt = now;
  entry.lastInputCategory = category;
}

/**
 * Programmatically updates a text field while recording both before and after states
 * so Ctrl+Z / Ctrl+Y can undo/redo toolbar formatting and scripted edits.
 */
export function applyTextFieldChange(
  el: TextField,
  nextValue: string,
  selectionStart?: number,
  selectionEnd?: number
) {
  const entry = ensureHistory(el);
  const before = captureSnapshot(el);
  const cur = entry.stack[entry.index];
  if (!cur || cur.value !== before.value) {
    pushSnapshot(entry, before, 'break', Date.now());
  }

  const start = selectionStart ?? nextValue.length;
  const end = selectionEnd ?? start;
  const after: FieldSnapshot = { value: nextValue, start, end };

  setNativeValueAndDispatch(el, after);
  pushSnapshot(entry, after, 'break', Date.now());
}

export interface TextHistoryState {
  canUndo: boolean;
  canRedo: boolean;
}

export function getTextHistoryState(el: TextField): TextHistoryState {
  const entry = ensureHistory(el);
  return {
    canUndo: entry.index > 0,
    canRedo: entry.index < entry.stack.length - 1
  };
}

export function undoTextField(el: TextField): boolean {
  const entry = ensureHistory(el);
  // Capture any unrecorded external change before undoing
  const cur = entry.stack[entry.index];
  if (!cur || cur.value !== el.value) {
    pushSnapshot(entry, captureSnapshot(el), 'break', Date.now());
  }
  if (entry.index <= 0) return false;
  entry.index -= 1;
  entry.lastInputCategory = 'break';
  setNativeValueAndDispatch(el, entry.stack[entry.index]);
  return true;
}

export function redoTextField(el: TextField): boolean {
  const entry = ensureHistory(el);
  if (entry.index >= entry.stack.length - 1) return false;
  entry.index += 1;
  entry.lastInputCategory = 'break';
  setNativeValueAndDispatch(el, entry.stack[entry.index]);
  return true;
}

/**
 * Installs global Ctrl+Z (undo) and Ctrl+Y / Ctrl+Shift+Z (redo) support
 * for all text inputs and textareas across the application.
 */
export function installGlobalTextUndoRedo(): () => void {
  const onFocusIn = (e: FocusEvent) => {
    if (!isTrackableTextField(e.target)) return;
    const el = e.target;
    const existing = historyMap.get(el);
    if (!existing) {
      ensureHistory(el);
    } else if (existing.stack[existing.index]?.value !== el.value) {
      // Field value changed externally (e.g. modal opened for a different item)
      historyMap.set(el, {
        stack: [captureSnapshot(el)],
        index: 0,
        lastInputAt: 0,
        lastInputCategory: ''
      });
    }
  };

  const onInput = (e: Event) => {
    if (isApplying) return;
    if (!isTrackableTextField(e.target)) return;
    const el = e.target;
    const entry = ensureHistory(el);
    pushSnapshot(entry, captureSnapshot(el), getInputCategory(e), Date.now());
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    if (!isTrackableTextField(e.target)) return;

    const key = e.key.toLowerCase();
    const isUndo = key === 'z' && !e.shiftKey;
    const isRedo = key === 'y' || (key === 'z' && e.shiftKey);
    if (!isUndo && !isRedo) return;

    e.preventDefault();
    e.stopPropagation();

    const el = e.target;

    if (isUndo) {
      undoTextField(el);
    } else if (isRedo) {
      redoTextField(el);
    }
  };

  document.addEventListener('focusin', onFocusIn, true);
  document.addEventListener('input', onInput, true);
  document.addEventListener('keydown', onKeyDown, true);

  return () => {
    document.removeEventListener('focusin', onFocusIn, true);
    document.removeEventListener('input', onInput, true);
    document.removeEventListener('keydown', onKeyDown, true);
  };
}
