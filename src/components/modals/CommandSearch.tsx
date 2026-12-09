import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from './ModalDialog';
import { formatReminderShort, isOverdue } from '../../utils/dates';
import { stripMarkdown } from '../../utils/markdown';

interface PaletteRow {
  key: string;
  title: string;
  subtitle: string;
  badge: string;
  href?: string;
  color?: string;
  overdue?: boolean;
  onSelect: () => void;
}

export function CommandSearch() {
  const navigate = useNavigate();
  const {
    items,
    events,
    lists,
    kanbanColumns,
    searchOpen,
    setSearchOpen,
    openItemModal,
    openEventModal,
    openNewItemModal,
    openNewEventModal
  } = useWorkspace();

  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) {
      setQuery('');
      setSelectedIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [searchOpen]);

  const rows = useMemo<PaletteRow[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return [
        {
          key: 'act_task',
          title: 'Criar nova tarefa',
          subtitle: 'Abrir modal de tarefa simples',
          badge: 'Ação',
          onSelect: () => openNewItemModal({ isProject: false })
        },
        {
          key: 'act_project',
          title: 'Criar novo projeto',
          subtitle: 'Modal expandido com checklists e comentários',
          badge: 'Ação',
          onSelect: () => openNewItemModal({ isProject: true })
        },
        {
          key: 'act_event',
          title: 'Criar novo evento no calendário',
          subtitle: 'Agendar compromisso',
          badge: 'Ação',
          onSelect: () => openNewEventModal()
        },
        {
          key: 'nav_cal',
          title: 'Ir para Calendário',
          subtitle: 'Eventos + tarefas com lembrete',
          badge: 'Tela',
          href: '/calendario',
          onSelect: () => navigate('/calendario')
        },
        {
          key: 'nav_tasks',
          title: 'Ir para Tarefas e Projetos',
          subtitle: 'Listas inteligentes e personalizadas',
          badge: 'Tela',
          href: '/tarefas',
          onSelect: () => navigate('/tarefas')
        },
        {
          key: 'nav_kanban',
          title: 'Ir para Quadro Kanban',
          subtitle: 'Colunas personalizáveis e drag & drop',
          badge: 'Tela',
          href: '/kanban',
          onSelect: () => navigate('/kanban')
        }
      ];
    }

    const out: PaletteRow[] = [];

    for (const ev of events) {
      const hay = `${ev.title} ${ev.description} ${ev.date}`.toLowerCase();
      if (hay.includes(q)) {
        out.push({
          key: `ev_${ev.id}`,
          title: ev.title,
          subtitle: `Evento em ${ev.date}${ev.allDay ? ' (Dia inteiro)' : ` às ${ev.startTime}`}`,
          badge: 'Calendário',
          color: ev.color,
          href: `/calendario?event=${encodeURIComponent(ev.id)}`,
          onSelect: () => {
            navigate('/calendario');
            openEventModal(ev.id);
          }
        });
      }
    }

    for (const item of items) {
      const clText = item.checklists.map((c) => `${c.title} ${c.items.map((x) => x.text).join(' ')}`).join(' ');
      const cmText = item.comments.map((c) => c.text).join(' ');
      const tagText = item.tags.join(' ');
      const hay = `${item.title} ${item.description} ${clText} ${cmText} ${tagText}`.toLowerCase();
      if (hay.includes(q)) {
        let hint = stripMarkdown(item.description).slice(0, 72);
        if (clText.toLowerCase().includes(q) && !item.title.toLowerCase().includes(q)) hint = 'Encontrado em checklist';
        else if (cmText.toLowerCase().includes(q) && !item.title.toLowerCase().includes(q)) hint = 'Encontrado em comentário';
        out.push({
          key: `it_${item.id}`,
          title: item.title,
          subtitle:
            hint ||
            (item.reminderEnabled && item.reminderAt ? `Lembrete: ${formatReminderShort(item.reminderAt)}` : 'Sem descrição'),
          badge: item.isProject ? 'Projeto' : 'Tarefa',
          overdue: isOverdue(item),
          href: `/tarefas?item=${encodeURIComponent(item.id)}`,
          onSelect: () => openItemModal(item.id)
        });
      }
    }

    for (const l of lists) {
      if (l.name.toLowerCase().includes(q)) {
        out.push({
          key: `ls_${l.id}`,
          title: l.name,
          subtitle: 'Lista personalizada de tarefas',
          badge: 'Lista',
          color: l.color,
          href: `/tarefas/${encodeURIComponent(l.id)}`,
          onSelect: () => navigate(`/tarefas/${encodeURIComponent(l.id)}`)
        });
      }
    }

    for (const col of kanbanColumns) {
      if (col.name.toLowerCase().includes(q)) {
        out.push({
          key: `col_${col.id}`,
          title: col.name,
          subtitle: 'Lista do Quadro Kanban',
          badge: 'Kanban',
          color: col.color,
          href: '/kanban',
          onSelect: () => navigate('/kanban')
        });
      }
    }

    return out;
  }, [query, items, events, lists, kanbanColumns, navigate, openEventModal, openItemModal, openNewEventModal, openNewItemModal]);

  if (!searchOpen) return null;

  const safeIdx = Math.min(selectedIdx, Math.max(0, rows.length - 1));

  return (
    <ModalDialog
      open={searchOpen}
      onClose={() => setSearchOpen(false)}
      ariaLabel="Pesquisa global"
      boxClassName="modal-box"
      boxStyle={{ maxWidth: 600 }}
    >
      <div
        style={{
          padding: '12px 14px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--sidebar)',
          display: 'flex',
          alignItems: 'center',
          gap: 10
        }}
      >
        <Search size={17} color="var(--primary-text)" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          className="cmd-search-input"
          aria-label="Pesquisar em toda a conta"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelectedIdx(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setSelectedIdx((i) => (i + 1) % Math.max(1, rows.length));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setSelectedIdx((i) => (i - 1 + Math.max(1, rows.length)) % Math.max(1, rows.length));
            } else if (e.key === 'Enter' && rows[safeIdx]) {
              e.preventDefault();
              setSearchOpen(false);
              rows[safeIdx].onSelect();
            }
          }}
          placeholder="Buscar em toda a conta (eventos, tarefas, checklists, comentários, listas)…"
        />
        <kbd className="kbd">ESC</kbd>
      </div>

      <div className="cmd-results">
        {rows.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--muted)', fontSize: 13, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <div>
              Nenhum resultado para “<strong>{query}</strong>”.
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
            >
              Limpar busca
            </button>
          </div>
        ) : (
            rows.map((row, idx) => {
              const active = idx === safeIdx;
              const style: React.CSSProperties = {
                width: '100%',
                padding: '10px 12px',
                borderRadius: 10,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                textAlign: 'left',
                cursor: 'pointer',
                border: active ? '1px solid color-mix(in srgb, var(--primary) 45%, transparent)' : '1px solid transparent',
                background: active ? 'var(--accent)' : 'transparent'
              };

              const inner = (
                <>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      {row.color && <span className="dot" style={{ background: row.color }} />}
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 500,
                          color: row.overdue ? 'var(--error-text)' : 'var(--fg)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {row.title}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: 'var(--muted)',
                        marginTop: 2,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {row.subtitle}
                    </div>
                  </div>
                  <span className="badge">{row.badge}</span>
                </>
              );

              if (row.href) {
                return (
                  <Link
                    key={row.key}
                    to={row.href}
                    style={style}
                    onMouseEnter={() => setSelectedIdx(idx)}
                    onClick={(e) => {
                      if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                        e.preventDefault();
                        setSearchOpen(false);
                        row.onSelect();
                      }
                    }}
                  >
                    {inner}
                  </Link>
                );
              }

              return (
                <button
                  key={row.key}
                  type="button"
                  style={style}
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => {
                    setSearchOpen(false);
                    row.onSelect();
                  }}
                >
                  {inner}
                </button>
              );
            })
          )}
        </div>

        <div
          style={{
            padding: '8px 14px',
            borderTop: '1px solid var(--border)',
            background: 'var(--sidebar)',
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 11,
            color: 'var(--muted)'
          }}
        >
          <span>↑↓ navegar · Enter abrir · Ctrl+Click nova aba</span>
          <span className="mono">{rows.length} {rows.length === 1 ? 'resultado' : 'resultados'}</span>
        </div>
    </ModalDialog>
  );
}
