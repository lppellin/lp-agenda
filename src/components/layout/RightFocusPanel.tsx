import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, Check, ChevronDown, ChevronRight, Plus, Repeat, SlidersHorizontal, Star } from 'lucide-react';
import type { TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from '../modals/ModalDialog';
import {
  formatRelativeOverdue,
  formatReminderShort,
  getChecklistStats,
  isPastReminderTime
} from '../../utils/dates';
import { buildTrackingData } from '../../utils/tracking';
import { isRecurringTask } from '../../utils/recurrence';
import { usePresence } from '../../utils/usePresence';

const TRACKING_PREVIEW_LIMIT = 3;

function useTrackingData() {
  const { items, kanbanColumns } = useWorkspace();
  return useMemo(() => buildTrackingData(items, kanbanColumns), [items, kanbanColumns]);
}

export function TrackingCard({
  item,
  overdue,
  showColumnTag = false
}: {
  item: TaskItem;
  overdue: boolean;
  showColumnTag?: boolean;
}) {
  const { pathname } = useLocation();
  const { kanbanColumns, toggleItemCompleted, toggleItemStarred, openItemModal } = useWorkspace();

  const stats = getChecklistStats(item);
  const col = showColumnTag ? kanbanColumns.find((c) => c.id === item.kanbanColumnId) : undefined;
  const href = `${pathname}?item=${encodeURIComponent(item.id)}`;
  const pastTime = !overdue && isPastReminderTime(item);
  const statusClass = overdue ? 'overdue' : pastTime ? 'past-time' : '';
  const hasTimeMeta = Boolean(overdue || (item.reminderEnabled && item.reminderAt));
  const hasMeta = Boolean(hasTimeMeta || col);

  return (
    <div className="tracking-row">
      <button
        type="button"
        className={`check-circle ${statusClass} ${item.completed ? 'done' : ''}`}
        style={{ width: 15, height: 15, marginTop: 2 }}
        onClick={() => toggleItemCompleted(item.id)}
        aria-label={item.completed ? `Reabrir ${item.title}` : `Concluir ${item.title}`}
        aria-pressed={item.completed}
        title={item.completed ? 'Reabrir' : 'Concluir'}
      >
        {item.completed && <Check size={9} strokeWidth={3} aria-hidden="true" />}
      </button>

      <div style={{ flex: 1, minWidth: 0 }}>
        <Link
          to={href}
          onClick={(e) => {
            if (!e.ctrlKey && !e.metaKey && e.button === 0) {
              e.preventDefault();
              openItemModal(item.id);
            }
          }}
          style={{ display: 'block' }}
        >
          <div
            style={{
              fontSize: '0.8125rem',
              fontWeight: item.starred ? 500 : 400,
              lineHeight: 1.35,
              wordBreak: 'break-word',
              textDecoration: item.completed ? 'line-through' : 'none',
              opacity: item.completed ? 0.6 : 1,
              color: 'var(--fg)'
            }}
          >
            {item.title}
          </div>
        </Link>
        {hasMeta && (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 6px', marginTop: 3 }}>
            {overdue ? (
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--error-text)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                {formatRelativeOverdue(item.reminderAt)}
                {item.reminderEnabled && item.reminderAt && isRecurringTask(item) && <Repeat size={11} aria-hidden="true" />}
              </span>
            ) : item.reminderEnabled && item.reminderAt ? (
              <span
                style={{
                  fontSize: '0.75rem',
                  color: pastTime ? 'var(--warning-text)' : 'var(--muted)',
                  fontWeight: pastTime ? 600 : 400,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 3
                }}
              >
                <Bell size={12} aria-hidden="true" />
                {formatReminderShort(item.reminderAt, item.reminderAllDay)}
                {isRecurringTask(item) && <Repeat size={11} aria-hidden="true" />}
              </span>
            ) : null}
            {col && (
              <span style={{ fontSize: '0.75rem', color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                {hasTimeMeta && <span aria-hidden="true">·</span>}
                <Link
                  to="/kanban"
                  className="kanban-col-link"
                  title={`Abrir "${col.name}" no Quadro`}
                >
                  {col.name}
                </Link>
              </span>
            )}
          </div>
        )}

        {item.isProject && stats.total > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
            <div className="progress-track">
              <div className={`progress-fill ${stats.pct === 100 ? 'complete' : ''}`} style={{ width: `${stats.pct}%` }} />
            </div>
            <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
              {stats.done}/{stats.total}
            </span>
          </div>
        )}
      </div>

      <button
        type="button"
        className={`star-btn star-btn-compact ${item.starred ? 'active' : ''}`}
        style={{ marginTop: -2, marginRight: -4 }}
        aria-label={item.starred ? `Remover ${item.title} dos favoritos` : `Marcar ${item.title} como favorito`}
        aria-pressed={item.starred}
        title={item.starred ? 'Remover dos favoritos' : 'Favoritar'}
        onClick={() => toggleItemStarred(item.id)}
      >
        <Star size={13} fill={item.starred ? 'currentColor' : 'none'} aria-hidden="true" />
      </button>
    </div>
  );
}

interface TrackingConfigButtonProps {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
}

function TrackingConfigButton({ open, onToggle, onClose }: TrackingConfigButtonProps) {
  const { kanbanColumns, updateColumn } = useWorkspace();
  const wrapRef = useRef<HTMLDivElement>(null);
  const { mounted, state } = usePresence(open, 150);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  return (
    <div className="tracking-config-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`btn btn-ghost btn-icon btn-sm ${open ? 'active' : ''}`}
        style={{ width: 28, minHeight: 28, color: open ? 'var(--fg)' : 'var(--muted)' }}
        aria-label="Configurar colunas acompanhadas"
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Escolher colunas do Quadro para acompanhar"
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
      >
        <SlidersHorizontal size={13} aria-hidden="true" />
      </button>

      {mounted && (
        <div
          className="tracking-config-popover"
          data-state={state}
          role="dialog"
          aria-label="Colunas acompanhadas do Quadro"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="tracking-config-title">Colunas no Acompanhamento</div>
          {kanbanColumns.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--muted)', padding: '6px 4px' }}>
              Nenhuma coluna no Quadro.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {kanbanColumns.map((col) => (
                <label key={col.id} className="tracking-config-option">
                  <input
                    type="checkbox"
                    className="checkbox"
                    checked={Boolean(col.showInTracking)}
                    onChange={() => {
                      void updateColumn({ ...col, showInTracking: !col.showInTracking });
                    }}
                  />
                  <span className="dot" aria-hidden="true" style={{ background: col.color, flexShrink: 0 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                    {col.name}
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface TrackingGroupSectionProps {
  title: string;
  dotColor: string;
  titleColor: string;
  items: TaskItem[];
  overdue: boolean;
  showColumnTag?: boolean;
  badgeClass?: string;
  open: boolean;
  onToggleOpen: () => void;
  showAll: boolean;
  onToggleShowAll: () => void;
  emptyText: string;
}

function TrackingGroupSection({
  title,
  dotColor,
  titleColor,
  items,
  overdue,
  showColumnTag = false,
  open,
  onToggleOpen,
  showAll,
  onToggleShowAll,
  emptyText
}: TrackingGroupSectionProps) {
  const visibleItems = showAll ? items : items.slice(0, TRACKING_PREVIEW_LIMIT);
  const hiddenCount = Math.max(0, items.length - TRACKING_PREVIEW_LIMIT);

  return (
    <section>
      <button
        type="button"
        className="tracking-group-toggle"
        aria-expanded={open}
        onClick={onToggleOpen}
      >
        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            color: titleColor,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            minWidth: 0
          }}
        >
          <ChevronDown
            size={13}
            aria-hidden="true"
            className={`tracking-chevron ${open ? 'open' : ''}`}
            style={{ color: 'var(--muted)', flexShrink: 0 }}
          />
          <span className="dot" aria-hidden="true" style={{ background: dotColor, flexShrink: 0 }} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
        </span>
      </button>

      <div className={`collapsible-grid ${open ? 'open' : ''}`} inert={!open}>
        <div className="collapsible-inner">
          <div style={{ marginTop: 8 }}>
            {items.length ? (
              <>
                <div className="tracking-list-wrap">
                  {visibleItems.map((i) => (
                    <TrackingCard key={i.id} item={i} overdue={overdue} showColumnTag={showColumnTag} />
                  ))}
                </div>
                {hiddenCount > 0 && (
                  <button
                    type="button"
                    className="tracking-more-btn"
                    aria-expanded={showAll}
                    onClick={onToggleShowAll}
                  >
                    <span>{showAll ? 'Menos' : `Mais ${hiddenCount}`}</span>
                    <ChevronDown
                      size={13}
                      aria-hidden="true"
                      className={`tracking-more-chevron ${showAll ? 'expanded' : ''}`}
                    />
                  </button>
                )}
              </>
            ) : (
              <div style={{ border: '1px dashed var(--border)', borderRadius: 12, padding: 12, textAlign: 'center', fontSize: 12, color: 'var(--muted)' }}>
                {emptyText}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function TrackingSectionsList({ onOpenConfig }: { onOpenConfig?: () => void }) {
  const { overdueItems, columnGroups } = useTrackingData();
  const [overdueOpen, setOverdueOpen] = useState(true);
  const [showAllOverdue, setShowAllOverdue] = useState(false);
  const [openByCol, setOpenByCol] = useState<Record<string, boolean>>({});
  const [showAllByCol, setShowAllByCol] = useState<Record<string, boolean>>({});

  return (
    <>
      <TrackingGroupSection
        title="Atrasadas"
        dotColor="var(--error-text)"
        titleColor="var(--error-text)"
        items={overdueItems}
        overdue={true}
        showColumnTag={true}
        open={overdueOpen}
        onToggleOpen={() => setOverdueOpen((v) => !v)}
        showAll={showAllOverdue}
        onToggleShowAll={() => setShowAllOverdue((v) => !v)}
        emptyText="Nenhuma tarefa atrasada"
      />

      {columnGroups.length > 0 ? (
        columnGroups.map(({ column, items }) => {
          const isOpen = openByCol[column.id] ?? true;
          const isShowAll = showAllByCol[column.id] ?? false;
          const hasPastTime = items.some((i) => isPastReminderTime(i));
          return (
            <TrackingGroupSection
              key={column.id}
              title={column.name}
              dotColor={column.color}
              titleColor="var(--muted)"
              items={items}
              overdue={false}
              showColumnTag={false}
              badgeClass={hasPastTime ? 'badge-warning' : ''}
              open={isOpen}
              onToggleOpen={() =>
                setOpenByCol((prev) => ({ ...prev, [column.id]: !(prev[column.id] ?? true) }))
              }
              showAll={isShowAll}
              onToggleShowAll={() =>
                setShowAllByCol((prev) => ({ ...prev, [column.id]: !(prev[column.id] ?? false) }))
              }
              emptyText={`Nenhum item em ${column.name}`}
            />
          );
        })
      ) : (
        <div
          style={{
            border: '1px dashed var(--border)',
            borderRadius: 12,
            padding: 14,
            textAlign: 'center',
            fontSize: 12,
            color: 'var(--muted)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8
          }}
        >
          <span>Nenhuma coluna do Quadro selecionada para acompanhar.</span>
          {onOpenConfig && (
            <button type="button" className="btn btn-sm" onClick={onOpenConfig}>
              <SlidersHorizontal size={12} aria-hidden="true" />
              <span>Escolher colunas</span>
            </button>
          )}
        </div>
      )}
    </>
  );
}

export function MobileHomeTrackingBlock() {
  const { overdueItems, columnGroups, totalTrackedItems } = useTrackingData();
  const [expanded, setExpanded] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const hasPastTimeAny = columnGroups.some((g) => g.items.some((i) => isPastReminderTime(i)));

  return (
    <section className="mobile-home-tracking" aria-label="Acompanhamento de tarefas">
      <div className={`mobile-home-tracking-header ${expanded ? 'expanded' : ''}`} style={{ padding: '6px 10px 6px 14px', position: 'relative' }}>
        <button
          type="button"
          className="tracking-header-toggle"
          style={{ flex: 1 }}
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
        >
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={`tracking-chevron ${expanded ? 'open' : ''}`}
            style={{ color: 'var(--muted)', flexShrink: 0 }}
          />
          <span style={{ fontWeight: 600, fontSize: 13 }}>Acompanhamento</span>
        </button>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          {overdueItems.length > 0 && <span className="badge badge-error">{overdueItems.length}</span>}
          {columnGroups.length > 0 && (
            <span className={`badge ${hasPastTimeAny ? 'badge-warning' : ''}`}>{totalTrackedItems}</span>
          )}
          <TrackingConfigButton
            open={configOpen}
            onToggle={() => setConfigOpen((v) => !v)}
            onClose={() => setConfigOpen(false)}
          />
        </div>
      </div>

      {expanded ? (
        <div className="mobile-home-tracking-body">
          <TrackingSectionsList onOpenConfig={() => setConfigOpen(true)} />
        </div>
      ) : (
        <div className="mobile-home-tracking-summary">
          <span style={{ color: overdueItems.length > 0 ? 'var(--error-text)' : 'var(--muted)', fontWeight: overdueItems.length > 0 ? 500 : 400 }}>
            {overdueItems.length} {overdueItems.length === 1 ? 'atrasada' : 'atrasadas'}
          </span>
          {columnGroups.map(({ column, items }) => {
            const hasPast = items.some((i) => isPastReminderTime(i));
            return (
              <span key={column.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span aria-hidden="true">·</span>
                <span
                  style={{
                    color: hasPast ? 'var(--warning-text)' : undefined,
                    fontWeight: hasPast ? 500 : 400
                  }}
                >
                  {items.length} {column.name.toLowerCase()}
                </span>
              </span>
            );
          })}
        </div>
      )}
    </section>
  );
}

function PanelBody({ onClose }: { onClose: () => void }) {
  const { openNewItemModal } = useWorkspace();
  const { overdueItems, columnGroups } = useTrackingData();
  const [expanded, setExpanded] = useState(true);
  const [configOpen, setConfigOpen] = useState(false);

  return (
    <>
      <div
        style={{
          position: 'relative',
          height: 46,
          padding: '0 10px 0 14px',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          flexShrink: 0
        }}
      >
        <button
          type="button"
          className="tracking-header-toggle"
          aria-expanded={expanded}
          aria-label={expanded ? 'Retrair listas de acompanhamento' : 'Expandir listas de acompanhamento'}
          onClick={() => setExpanded((v) => !v)}
        >
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={`tracking-chevron ${expanded ? 'open' : ''}`}
            style={{ color: 'var(--muted)', flexShrink: 0 }}
          />
          <span style={{ fontWeight: 600, fontSize: 13 }}>Acompanhamento</span>
        </button>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
          <TrackingConfigButton
            open={configOpen}
            onToggle={() => setConfigOpen((v) => !v)}
            onClose={() => setConfigOpen(false)}
          />
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ minHeight: 28, padding: '0 6px', flexShrink: 0 }}
            onClick={onClose}
          >
            <span>Ocultar</span>
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="right-panel-scroll">
        {expanded ? (
          <TrackingSectionsList onOpenConfig={() => setConfigOpen(true)} />
        ) : (
          <button
            type="button"
            className="tracking-collapsed-summary"
            onClick={() => setExpanded(true)}
            aria-label="Expandir listas de acompanhamento"
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, fontSize: 12 }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontWeight: 500,
                  color: overdueItems.length > 0 ? 'var(--error-text)' : 'var(--muted)'
                }}
              >
                <span className="dot" aria-hidden="true" style={{ background: 'var(--error-text)' }} />
                {overdueItems.length} {overdueItems.length === 1 ? 'atrasada' : 'atrasadas'}
              </span>
              {columnGroups.map(({ column, items }) => {
                const hasPast = items.some((i) => isPastReminderTime(i));
                return (
                  <span
                    key={column.id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      fontWeight: 500,
                      color: hasPast ? 'var(--warning-text)' : 'var(--muted)'
                    }}
                  >
                    <span aria-hidden="true" style={{ color: 'var(--muted)' }}>·</span>
                    <span
                      className="dot"
                      aria-hidden="true"
                      style={{ background: hasPast ? 'var(--warning-text)' : column.color }}
                    />
                    {items.length} {column.name.toLowerCase()}
                  </span>
                );
              })}
            </div>
            <ChevronDown size={14} aria-hidden="true" className="tracking-chevron" style={{ color: 'var(--muted)', flexShrink: 0 }} />
          </button>
        )}
      </div>

      <div style={{ padding: 10, borderTop: '1px solid var(--border)', flexShrink: 0 }}>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ width: '100%' }}
          onClick={() => openNewItemModal()}
        >
          <Plus size={14} aria-hidden="true" />
          <span>Nova tarefa / projeto</span>
        </button>
      </div>
    </>
  );
}

export function RightFocusPanel() {
  const { rightPanelOpen, setRightPanelOpen, mobileDrawerOpen, setMobileDrawerOpen } = useWorkspace();

  return (
    <>
      <aside
        className={`right-panel ${rightPanelOpen ? 'open' : 'collapsed'}`}
        aria-label="Acompanhamento de tarefas"
        aria-hidden={!rightPanelOpen}
        inert={!rightPanelOpen}
      >
        <PanelBody onClose={() => setRightPanelOpen(false)} />
      </aside>

      <ModalDialog
        open={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        ariaLabel="Acompanhamento de tarefas"
        dialogClassName="modal-dialog drawer-right"
        boxClassName="mobile-drawer"
      >
        <PanelBody onClose={() => setMobileDrawerOpen(false)} />
      </ModalDialog>
    </>
  );
}
