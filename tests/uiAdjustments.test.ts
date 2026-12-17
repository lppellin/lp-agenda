import test from 'node:test';
import assert from 'node:assert/strict';
import { renderInlineMarkdownToHtml, stripMarkdown } from '../src/utils/markdown.ts';
import { TOAST_AUTO_DISMISS_MS } from '../src/utils/toasts.ts';
import { applyMarkdownFormat, resolveMarkdownShortcut } from '../src/utils/markdownEditor.ts';

test('renderInlineMarkdownToHtml formats checklist text inline and escapes HTML', () => {
  assert.equal(
    renderInlineMarkdownToHtml('**Negrito** e *itálico* com `código` e ~~riscado~~'),
    '<strong>Negrito</strong> e <em>itálico</em> com <code>código</code> e <del>riscado</del>'
  );
  assert.equal(renderInlineMarkdownToHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  assert.equal(stripMarkdown('**Negrito** e *itálico*'), 'Negrito e itálico');
});

test('common toasts auto-dismiss after 2 seconds', () => {
  assert.equal(TOAST_AUTO_DISMISS_MS, 2000);
});

test('checklist editor supports text formatting shortcuts', () => {
  const boldShortcut = resolveMarkdownShortcut({
    key: 'b',
    code: 'KeyB',
    ctrlKey: true,
    metaKey: false,
    shiftKey: false,
    altKey: false
  });
  assert.equal(boldShortcut, 'bold');
  assert.deepEqual(applyMarkdownFormat('texto', 0, 5, boldShortcut!), {
    value: '**texto**',
    selectionStart: 2,
    selectionEnd: 7
  });

  const italicShortcut = resolveMarkdownShortcut({
    key: 'i',
    code: 'KeyI',
    ctrlKey: true,
    metaKey: false,
    shiftKey: false,
    altKey: false
  });
  assert.equal(italicShortcut, 'italic');
});
