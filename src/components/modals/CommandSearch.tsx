import { useEffect, useMemo, useRef, useState } from 'react';
import { getEventEffectiveColor } from '../../../shared/types';
import { Link, useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from './ModalDialog';
import { usePresence } from '../../utils/usePresence';
import { formatReminderShort, getReminderSortTimestamp, getReminderStatus, pad, toDateStr, type ReminderStatus } from '../../utils/dates';
import { getEffectiveEndDate, getRecurrenceLabel, isRecurringEvent } from '../../utils/recurrence';
import { stripMarkdown } from '../../utils/markdown';

interface PaletteRow {
  key: string;
  title: string;
  subtitle: string;
  badge: string;
  href?: string;
  color?: string;
  reminderStatus?: ReminderStatus;
  dimmed?: boolean;
  completed?: boolean;
  sortTs: number;
  onSelect: () => void;
}

export function CommandSearch() {
  const navigate = useNavigate();
  const {
    items,
    events,
    lists,
    kanbanColumns,
    typeColors,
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
  const { mounted } = usePresence(searchOpen, 170);

  useEffect(() => {
    if (searchOpen) {
      setQuery('');
      setSelectedIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [searchOpen]);

  const { activeRows, archivedRows, rows } = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const defaults: PaletteRow[] = [
        {
          key: 'act_task',
          title: 'Criar nova tarefa',
          subtitle: 'Abrir modal de tarefa simples',
          badge: 'Ação',
          sortTs: 0,
          onSelect: () => openNewItemModal({ isProject: false })
        },
        {
          key: 'act_project',
          title: 'Criar novo projeto',
          subtitle: 'Modal expandido com checklists e comentários',
          badge: 'Ação',
          sortTs: 0,
          onSelect: () => openNewItemModal({ isProject: true })
        },
        {
          key: 'act_event',
          title: 'Criar novo evento no calendário',
          subtitle: 'Agendar compromisso',
          badge: 'Ação',
          sortTs: 0,
          onSelect: () => openNewEventModal()
        },
        {
          key: 'nav_cal',
          title: 'Ir para Calendário',
          subtitle: 'Eventos + tarefas com lembrete',
          badge: 'Tela',
          href: '/calendario',
          sortTs: 0,
          onSelect: () => navigate('/calendario')
        },
        {
          key: 'nav_tasks',
          title: 'Ir para Tarefas e Projetos',
          subtitle: 'Listas inteligentes e personalizadas',
          badge: 'Tela',
          href: '/tarefas',
          sortTs: 0,
          onSelect: () => navigate('/tarefas')
        },
        {
          key: 'nav_kanban',
          title: 'Ir para Quadro',
          subtitle: 'Colunas personalizáveis e drag & drop',
          badge: 'Tela',
          href: '/kanban',
          sortTs: 0,
          onSelect: () => navigate('/kanban')
        }
      ];
      return { activeRows: defaults, archivedRows: [] as PaletteRow[], rows: defaults };
    }

    const now = new Date();
    const todayStr = toDateStr(now);
    const nowTime = `${pad(now.getHours())}:${pad(now.getMinutes())}`;

    const active: PaletteRow[] = [];
    const archived: PaletteRow[] = [];

    for (const ev of events) {
      const hay = `${ev.title} ${ev.description} ${ev.date}`.toLowerCase();
      if (hay.includes(q)) {
        const recurring = isRecurringEvent(ev);
        const effEnd = getEffectiveEndDate(ev);
        const isPast = recurring
          ? Boolean(ev.recurrenceEnd && ev.recurrenceEnd < todayStr)
          : effEnd < todayStr ||
            (effEnd === todayStr && !ev.allDay && (ev.endTime || ev.startTime || '23:59') < nowTime);
        const sortTs = new Date(`${ev.date}T${ev.allDay ? '23:59' : ev.startTime || '00:00'}`).getTime() || 0;
        const dateRangeText = effEnd > ev.date ? `${ev.date} até ${effEnd}` : ev.date;
        const row: PaletteRow = {
          key: `ev_${ev.id}`,
          title: ev.title,
          subtitle: recurring
            ? `${getRecurrenceLabel(ev.recurrence)} · desde ${dateRangeText}${ev.allDay ? ' (Dia inteiro)' : ` às ${ev.startTime}`}`
            : `Evento em ${dateRangeText}${ev.allDay ? ' (Dia inteiro)' : ` às ${ev.startTime}`}`,
          badge: isPast ? 'Passado' : recurring ? 'Recorrente' : 'Calendário',
          color: getEventEffectiveColor(ev, typeColors),
          dimmed: isPast,
          sortTs,
          href: `/calendario?event=${encodeURIComponent(ev.id)}`,
          onSelect: () => {
            navigate('/calendario');
            openEventModal(ev.id);
          }
        };
        if (isPast) archived.push(row);
        else active.push(row);
      }
    }

    for (const item of items) {
      const clText = item.checklists.map((c) => `${c.title} ${c.items.map((x) => x.text).join(' ')}`).join(' ');
      const cmText = item.comments.map((c) => c.text).join(' ');
      const hay = `${item.title} ${item.description} ${clText} ${cmText}`.toLowerCase();
      if (hay.includes(q)) {
        let hint = stripMarkdown(item.description).slice(0, 72);
        if (clText.toLowerCase().includes(q) && !item.title.toLowerCase().includes(q)) hint = 'Encontrado em checklist';
        else if (cmText.toLowerCase().includes(q) && !item.title.toLowerCase().includes(q)) hint = 'Encontrado em comentário';
        const remTs = item.reminderEnabled && item.reminderAt ? getReminderSortTimestamp(item) : NaN;
        const createdTs = new Date(item.createdAt).getTime() || 0;
        const sortTs = Number.isFinite(remTs) ? remTs : createdTs;
        const row: PaletteRow = {
          key: `it_${item.id}`,
          title: item.title,
          subtitle:
            hint ||
            (item.reminderEnabled && item.reminderAt
              ? `Lembrete: ${formatReminderShort(item.reminderAt, item.reminderAllDay)}`
              : 'Sem descrição'),
          badge: item.completed ? 'Concluída' : item.isProject ? 'Projeto' : 'Tarefa',
          reminderStatus: getReminderStatus(item),
          dimmed: item.completed,
          completed: item.completed,
          sortTs,
          href: `/tarefas?item=${encodeURIComponent(item.id)}`,
          onSelect: () => openItemModal(item.id)
        };
        if (item.completed) archived.push(row);
        else active.push(row);
      }
    }

    for (const l of lists) {
      if (l.name.toLowerCase().includes(q)) {
        active.push({
          key: `ls_${l.id}`,
          title: l.name,
          subtitle: 'Lista personalizada de tarefas',
          badge: 'Lista',
          sortTs: 0,
          href: `/tarefas/${encodeURIComponent(l.id)}`,
          onSelect: () => navigate(`/tarefas/${encodeURIComponent(l.id)}`)
        });
      }
    }

    for (const col of kanbanColumns) {
      if (col.name.toLowerCase().includes(q)) {
        active.push({
          key: `col_${col.id}`,
          title: col.name,
          subtitle: 'Lista do Quadro',
          badge: 'Quadro',
          sortTs: 0,
          href: '/kanban',
          onSelect: () => navigate('/kanban')
        });
      }
    }

    active.sort((a, b) => b.sortTs - a.sortTs);
    archived.sort((a, b) => b.sortTs - a.sortTs);

    return { activeRows: active, archivedRows: archived, rows: [...active, ...archived] };
  }, [query, items, events, lists, kanbanColumns, navigate, openEventModal, openItemModal, openNewEventModal, openNewItemModal]);

  if (!mounted) return null;

  const safeIdx = Math.min(selectedIdx, Math.max(0, rows.length - 1));

  return (
    <ModalDialog
      open={searchOpen}
      onClose={() => setSearchOpen(false)}
      ariaLabel="Pesquisa global"
      boxClassName="modal-box cmd-modal-box"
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
          role="combobox"
          aria-expanded="true"
          aria-controls="cmd-search-listbox"
          aria-autocomplete="list"
          aria-activedescendant={rows[safeIdx] ? `cmd-opt-${rows[safeIdx].key}` : undefined}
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
        <kbd className="kbd desktop-only">ESC</kbd>
        <button
          type="button"
          className="clean-icon-btn mobile-only"
          style={{ width: 34, height: 34 }}
          aria-label="Fechar pesquisa"
          onClick={() => setSearchOpen(false)}
        >
          <X size={17} aria-hidden="true" />
        </button>
      </div>

      <div id="cmd-search-listbox" role="listbox" aria-label="Resultados da pesquisa" className="cmd-results">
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
          (() => {
            const renderRow = (row: PaletteRow, idx: number) => {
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
                background: active ? 'var(--accent)' : 'transparent',
                opacity: row.dimmed ? (active ? 0.8 : 0.52) : 1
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
                          color: row.dimmed
                            ? 'var(--muted)'
                            : row.reminderStatus === 'overdue'
                              ? 'var(--error-text)'
                              : row.reminderStatus === 'past-time'
                                ? 'var(--warning-text)'
                                : 'var(--fg)',
                          textDecoration: row.completed ? 'line-through' : 'none',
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
                    id={`cmd-opt-${row.key}`}
                    role="option"
                    aria-selected={active}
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
                  id={`cmd-opt-${row.key}`}
                  role="option"
                  aria-selected={active}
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
            };

            return (
              <>
                {activeRows.map((row, i) => renderRow(row, i))}
                {archivedRows.length > 0 && (
                  <div
                    style={{
                      marginTop: activeRows.length > 0 ? 10 : 0,
                      paddingTop: activeRows.length > 0 ? 10 : 0,
                      borderTop: activeRows.length > 0 ? '1px solid var(--border)' : 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 2
                    }}
                  >
                    <div
                      style={{
                        padding: '2px 10px 6px',
                        fontSize: 11,
                        fontWeight: 600,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        color: 'var(--muted)'
                      }}
                    >
                      Passados e concluídos ({archivedRows.length})
                    </div>
                    {archivedRows.map((row, j) => renderRow(row, activeRows.length + j))}
                  </div>
                )}
              </>
            );
          })()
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
          <span className="desktop-only">↑↓ navegar · Enter abrir · Ctrl+Click nova aba</span>
          <span className="mono">{rows.length} {rows.length === 1 ? 'resultado' : 'resultados'}</span>
        </div>
    </ModalDialog>
  );
}
