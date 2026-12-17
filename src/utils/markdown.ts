function escapeHtml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function stripMarkdown(md: string): string {
  return String(md || '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/- \[[ xX]\]\s+/g, '☐ ')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/[*_~`>]/g, '')
    .replace(/\n+/g, ' ')
    .trim();
}

function formatInline(text: string): string {
  let s = escapeHtml(text);
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
  s = s.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  s = s.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  );
  return s;
}

export function renderInlineMarkdownToHtml(text: string): string {
  return formatInline(text);
}

export function renderMarkdownToHtml(md: string, interactiveCheckboxes = false): string {
  if (!md || !md.trim()) {
    return '<p style="color:var(--muted);font-style:italic;font-size:12px;">Sem descrição.</p>';
  }

  const lines = md.replace(/\r\n/g, '\n').split('\n');
  let html = '';
  let inUl = false;
  let inOl = false;
  let checkboxIndex = 0;

  const closeLists = () => {
    if (inUl) { html += '</ul>'; inUl = false; }
    if (inOl) { html += '</ol>'; inOl = false; }
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line.trim()) {
      closeLists();
      // Linha em branco pula uma linha na exibição de comentários e descrições.
      html += '<br>';
      continue;
    }

    const cbMatch = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
    if (cbMatch) {
      if (inOl) { html += '</ol>'; inOl = false; }
      if (!inUl) { html += '<ul>'; inUl = true; }
      const checked = cbMatch[1].toLowerCase() === 'x';
      const idx = checkboxIndex++;
      const attr = interactiveCheckboxes ? `data-md-cb="${idx}"` : 'disabled';
      html += `<li class="md-task-row"><input type="checkbox" class="md-task-cb" ${checked ? 'checked' : ''} ${attr} /><span style="${checked ? 'text-decoration:line-through;opacity:0.65;' : ''}">${formatInline(cbMatch[2])}</span></li>`;
      continue;
    }

    const ulMatch = line.match(/^\s*[-*]\s+(.*)$/);
    if (ulMatch) {
      if (inOl) { html += '</ol>'; inOl = false; }
      if (!inUl) { html += '<ul>'; inUl = true; }
      html += `<li>${formatInline(ulMatch[1])}</li>`;
      continue;
    }

    const olMatch = line.match(/^\s*\d+\.\s+(.*)$/);
    if (olMatch) {
      if (inUl) { html += '</ul>'; inUl = false; }
      if (!inOl) { html += '<ol>'; inOl = true; }
      html += `<li>${formatInline(olMatch[1])}</li>`;
      continue;
    }

    closeLists();

    const hMatch = line.match(/^(#{1,3})\s+(.*)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      html += `<h${level}>${formatInline(hMatch[2])}</h${level}>`;
      continue;
    }

    const bqMatch = line.match(/^>\s?(.*)$/);
    if (bqMatch) {
      html += `<blockquote>${formatInline(bqMatch[1])}</blockquote>`;
      continue;
    }

    html += `<p>${formatInline(line)}</p>`;
  }

  closeLists();
  return html;
}

export function toggleNthMarkdownCheckbox(md: string, targetIdx: number): string {
  let current = 0;
  return md.replace(/^(\s*[-*]\s+\[)([ xX])(\]\s+)/gm, (full, pre, state, post) => {
    if (current++ === targetIdx) {
      return `${pre}${state.toLowerCase() === 'x' ? ' ' : 'x'}${post}`;
    }
    return full;
  });
}
