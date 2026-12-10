export function shouldIgnoreSingleKeyShortcut(e: KeyboardEvent): boolean {
  if (e.defaultPrevented || e.isComposing || e.repeat) return true;
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return true;

  const target = e.target as HTMLElement | null;
  if (target) {
    const tag = target.tagName;
    if (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      target.isContentEditable ||
      target.closest('[contenteditable="true"]') !== null
    ) {
      return true;
    }
  }

  if (document.querySelector('dialog[open], [role="dialog"]') !== null) {
    return true;
  }

  return false;
}
