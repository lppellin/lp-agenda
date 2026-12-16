export type MarkdownFormatKind =
  | 'bold'
  | 'italic'
  | 'strike'
  | 'code'
  | 'link'
  | 'bullet'
  | 'numbered'
  | 'checkbox'
  | 'heading1'
  | 'heading2'
  | 'heading3'
  | 'quote';

export interface TextEditResult {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

const URL_REGEX = /^https?:\/\/[^\s)]+$/i;

export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent || '');
}

export function formatShortcutHint(shortcut: string): string {
  const mac = isMacPlatform();
  if (!mac) return shortcut;
  return shortcut
    .replace(/Ctrl\+/g, '⌘')
    .replace(/Alt\+/g, '⌥')
    .replace(/Shift\+/g, '⇧');
}

function isWrappedSingleAsterisk(before: string, after: string): boolean {
  const trailingBefore = before.match(/\*+$/)?.[0].length ?? 0;
  const leadingAfter = after.match(/^\*+/)?.[0].length ?? 0;
  return trailingBefore % 2 === 1 && leadingAfter % 2 === 1;
}

function isSelectionWrappedSingleAsterisk(sel: string): boolean {
  if (sel.length < 3) return false;
  const leading = sel.match(/^\*+/)?.[0].length ?? 0;
  const trailing = sel.match(/\*+$/)?.[0].length ?? 0;
  return leading % 2 === 1 && trailing % 2 === 1 && sel.length > leading + trailing;
}

function toggleInlineFormat(
  value: string,
  start: number,
  end: number,
  marker: '**' | '*' | '~~' | '`',
  placeholder: string
): TextEditResult {
  const before = value.slice(0, start);
  const sel = value.slice(start, end);
  const after = value.slice(end);
  const len = marker.length;

  const surroundingMatch =
    marker === '*'
      ? isWrappedSingleAsterisk(before, after)
      : before.endsWith(marker) && after.startsWith(marker);

  if (surroundingMatch) {
    const nextValue = before.slice(0, before.length - len) + sel + after.slice(len);
    return {
      value: nextValue,
      selectionStart: start - len,
      selectionEnd: end - len
    };
  }

  if (sel.length > 0) {
    const innerMatch =
      marker === '*'
        ? isSelectionWrappedSingleAsterisk(sel)
        : sel.length > len * 2 && sel.startsWith(marker) && sel.endsWith(marker);

    if (innerMatch) {
      const unwrapped = sel.slice(len, sel.length - len);
      const nextValue = before + unwrapped + after;
      return {
        value: nextValue,
        selectionStart: start,
        selectionEnd: start + unwrapped.length
      };
    }

    const nextValue = before + marker + sel + marker + after;
    return {
      value: nextValue,
      selectionStart: start + len,
      selectionEnd: end + len
    };
  }

  const nextValue = before + marker + placeholder + marker + after;
  return {
    value: nextValue,
    selectionStart: start + len,
    selectionEnd: start + len + placeholder.length
  };
}

function applyLinkFormat(value: string, start: number, end: number): TextEditResult {
  const before = value.slice(0, start);
  const sel = value.slice(start, end);
  const after = value.slice(end);

  if (!sel) {
    const label = 'texto';
    const url = 'https://exemplo.com';
    const inserted = `[${label}](${url})`;
    return {
      value: before + inserted + after,
      selectionStart: start + 1,
      selectionEnd: start + 1 + label.length
    };
  }

  const trimmed = sel.trim();
  if (URL_REGEX.test(trimmed)) {
    const label = 'link';
    const inserted = `[${label}](${trimmed})`;
    return {
      value: before + inserted + after,
      selectionStart: start + 1,
      selectionEnd: start + 1 + label.length
    };
  }

  const url = 'https://exemplo.com';
  const inserted = `[${sel}](${url})`;
  const urlStart = start + sel.length + 3;
  return {
    value: before + inserted + after,
    selectionStart: urlStart,
    selectionEnd: urlStart + url.length
  };
}

const ANY_BLOCK_PREFIX_REGEX = /^(\s*)(?:[-*]\s+\[[ xX]\]\s+|[-*]\s+|\d+\.\s+|#{1,3}\s+|>\s+)/;

type BlockKind = 'bullet' | 'numbered' | 'checkbox' | 'heading1' | 'heading2' | 'heading3' | 'quote';

function matchesBlockKind(line: string, kind: BlockKind): boolean {
  switch (kind) {
    case 'checkbox':
      return /^\s*[-*]\s+\[[ xX]\]\s+/.test(line);
    case 'bullet':
      return /^\s*[-*]\s+(?!\[[ xX]\]\s+)/.test(line);
    case 'numbered':
      return /^\s*\d+\.\s+/.test(line);
    case 'heading1':
      return /^#\s+/.test(line);
    case 'heading2':
      return /^##\s+/.test(line);
    case 'heading3':
      return /^###\s+/.test(line);
    case 'quote':
      return /^\s*>\s+/.test(line);
  }
}

function getBlockPrefix(kind: BlockKind, index: number): string {
  switch (kind) {
    case 'checkbox':
      return '- [ ] ';
    case 'bullet':
      return '- ';
    case 'numbered':
      return `${index + 1}. `;
    case 'heading1':
      return '# ';
    case 'heading2':
      return '## ';
    case 'heading3':
      return '### ';
    case 'quote':
      return '> ';
  }
}

function toggleBlockFormat(value: string, start: number, end: number, kind: BlockKind): TextEditResult {
  const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
  const endSearchFrom = end > start && value[end - 1] === '\n' ? end - 1 : end;
  const nextNewline = value.indexOf('\n', endSearchFrom);
  const lineEnd = nextNewline === -1 ? value.length : nextNewline;

  const block = value.slice(lineStart, lineEnd);
  const lines = block.split('\n');

  const targetLines = lines.filter((line) => line.trim().length > 0);
  const allMatch =
    targetLines.length > 0
      ? targetLines.every((line) => matchesBlockKind(line, kind))
      : lines.every((line) => matchesBlockKind(line, kind));

  let firstDelta = 0;
  let totalDelta = 0;
  let itemCounter = 0;

  const transformed = lines.map((line, idx) => {
    let nextLine: string;
    if (allMatch) {
      nextLine = line.replace(ANY_BLOCK_PREFIX_REGEX, '$1');
    } else if (lines.length > 1 && line.trim().length === 0) {
      nextLine = line;
    } else {
      const indentMatch = line.match(/^(\s*)/);
      const indent = kind.startsWith('heading') ? '' : indentMatch?.[1] ?? '';
      const stripped = line.replace(ANY_BLOCK_PREFIX_REGEX, '').replace(/^\s*/, '');
      const prefix = getBlockPrefix(kind, itemCounter++);
      nextLine = `${indent}${prefix}${stripped}`;
    }

    const delta = nextLine.length - line.length;
    if (idx === 0) firstDelta = delta;
    totalDelta += delta;
    return nextLine;
  });

  const nextBlock = transformed.join('\n');
  const nextValue = value.slice(0, lineStart) + nextBlock + value.slice(lineEnd);

  if (start === end) {
    const nextPos = Math.max(lineStart, start + firstDelta);
    return {
      value: nextValue,
      selectionStart: nextPos,
      selectionEnd: nextPos
    };
  }

  const nextStart = Math.max(lineStart, start + firstDelta);
  const nextEnd = Math.max(nextStart, end + totalDelta);
  return {
    value: nextValue,
    selectionStart: nextStart,
    selectionEnd: nextEnd
  };
}

export function applyMarkdownFormat(
  value: string,
  start: number,
  end: number,
  kind: MarkdownFormatKind
): TextEditResult {
  switch (kind) {
    case 'bold':
      return toggleInlineFormat(value, start, end, '**', 'texto');
    case 'italic':
      return toggleInlineFormat(value, start, end, '*', 'texto');
    case 'strike':
      return toggleInlineFormat(value, start, end, '~~', 'texto');
    case 'code':
      return toggleInlineFormat(value, start, end, '`', 'código');
    case 'link':
      return applyLinkFormat(value, start, end);
    case 'bullet':
    case 'numbered':
    case 'checkbox':
    case 'heading1':
    case 'heading2':
    case 'heading3':
    case 'quote':
      return toggleBlockFormat(value, start, end, kind);
  }
}

export function handleMarkdownEnter(value: string, start: number, end: number): TextEditResult | null {
  if (start !== end) return null;

  const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
  const nextNewline = value.indexOf('\n', start);
  const lineEnd = nextNewline === -1 ? value.length : nextNewline;
  const lineBeforeCaret = value.slice(lineStart, start);
  const lineAfterCaret = value.slice(start, lineEnd);

  const cbMatch = lineBeforeCaret.match(/^(\s*)([-*])\s+\[[ xX]\]\s+(.*)$/);
  if (cbMatch) {
    const [, indent, marker, content] = cbMatch;
    if (!content.trim() && !lineAfterCaret.trim()) {
      const nextValue = value.slice(0, lineStart) + value.slice(lineEnd);
      return { value: nextValue, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const insertion = `\n${indent}${marker} [ ] `;
    const nextValue = value.slice(0, start) + insertion + value.slice(end);
    const pos = start + insertion.length;
    return { value: nextValue, selectionStart: pos, selectionEnd: pos };
  }

  const ulMatch = lineBeforeCaret.match(/^(\s*)([-*])\s+(.*)$/);
  if (ulMatch) {
    const [, indent, marker, content] = ulMatch;
    if (!content.trim() && !lineAfterCaret.trim()) {
      const nextValue = value.slice(0, lineStart) + value.slice(lineEnd);
      return { value: nextValue, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const insertion = `\n${indent}${marker} `;
    const nextValue = value.slice(0, start) + insertion + value.slice(end);
    const pos = start + insertion.length;
    return { value: nextValue, selectionStart: pos, selectionEnd: pos };
  }

  const olMatch = lineBeforeCaret.match(/^(\s*)(\d+)\.\s+(.*)$/);
  if (olMatch) {
    const [, indent, numStr, content] = olMatch;
    if (!content.trim() && !lineAfterCaret.trim()) {
      const nextValue = value.slice(0, lineStart) + value.slice(lineEnd);
      return { value: nextValue, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const nextNum = Number(numStr) + 1;
    const insertion = `\n${indent}${nextNum}. `;
    const nextValue = value.slice(0, start) + insertion + value.slice(end);
    const pos = start + insertion.length;
    return { value: nextValue, selectionStart: pos, selectionEnd: pos };
  }

  const bqMatch = lineBeforeCaret.match(/^(\s*)>\s+(.*)$/);
  if (bqMatch) {
    const [, indent, content] = bqMatch;
    if (!content.trim() && !lineAfterCaret.trim()) {
      const nextValue = value.slice(0, lineStart) + value.slice(lineEnd);
      return { value: nextValue, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const insertion = `\n${indent}> `;
    const nextValue = value.slice(0, start) + insertion + value.slice(end);
    const pos = start + insertion.length;
    return { value: nextValue, selectionStart: pos, selectionEnd: pos };
  }

  return null;
}

export function handleMarkdownUrlPaste(
  value: string,
  start: number,
  end: number,
  pastedText: string
): TextEditResult | null {
  if (start === end) return null;
  const url = pastedText.trim();
  if (!URL_REGEX.test(url)) return null;

  const sel = value.slice(start, end);
  if (!sel.trim() || URL_REGEX.test(sel.trim())) return null;

  const inserted = `[${sel}](${url})`;
  const nextValue = value.slice(0, start) + inserted + value.slice(end);
  const pos = start + inserted.length;
  return { value: nextValue, selectionStart: pos, selectionEnd: pos };
}

export interface ShortcutKeyLike {
  key: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

export function resolveMarkdownShortcut(e: ShortcutKeyLike): MarkdownFormatKind | null {
  const mod = e.ctrlKey || e.metaKey;
  if (!mod) return null;

  const key = e.key.toLowerCase();
  const code = e.code || '';

  // Mod + Alt + 1/2/3 -> Headings (Notion & Trello)
  if (e.altKey && !e.shiftKey) {
    if (code === 'Digit1' || key === '1') return 'heading1';
    if (code === 'Digit2' || key === '2') return 'heading2';
    if (code === 'Digit3' || key === '3') return 'heading3';
    return null;
  }

  if (e.altKey) return null;

  // Mod + Shift + ...
  if (e.shiftKey) {
    if (key === 's' || code === 'KeyS' || key === 'x' || code === 'KeyX') return 'strike';
    if (code === 'Digit8' || key === '8' || key === '*') return 'bullet';
    if (code === 'Digit7' || key === '7' || key === '&') return 'numbered';
    if (code === 'Digit9' || key === '9' || key === '(' || code === 'Digit4' || key === '4' || key === '$') {
      return 'checkbox';
    }
    if (code === 'Period' || key === '>' || key === '.') return 'quote';
    return null;
  }

  // Mod + key (no Shift, no Alt)
  if (key === 'b' || code === 'KeyB') return 'bold';
  if (key === 'i' || code === 'KeyI') return 'italic';
  if (key === 'e' || code === 'KeyE') return 'code';
  if (key === 'k' || code === 'KeyK') return 'link';

  return null;
}
