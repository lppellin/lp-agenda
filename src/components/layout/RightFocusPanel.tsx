import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Check, ChevronDown, ChevronRight, Plus, Star } from 'lucide-react';
import type { TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  formatRelativeOverdue,
  formatReminderShort,
  getChecklistStats,
  isOverdue
} from '../../utils/dates';

const TRACKING_PREVIEW_LIMIT = 3;

function useTrackingData() {
  const { items, kanbanColumns } = useWorkspace();

  return useMemo(() => {
    const overdueItems = items
      .filter((i) => isOverdue(i))
      .sort((a, b) => new Date(a.reminderAt).getTime() - new Date(b.reminderAt).getTime());

    const overdueIds = new Set(overdueItems.map((i) => i.id));
    const inProgressItems = items
      .filter((i) => !i.completed && !overdueIds.has(i.id))
      .filter((i) => {
        const col = kanbanColumns.find((c) => c.id === i.kanbanColumnId);
        const colDoing =
          col &&
          (col.id === 'col_doing' ||
            col.id === 'col_review' ||
            col.name.toLowerCase().includes('andamento') ||
            col.name.toLowerCase().includes('revis'));
        return Boolean(colDoing || i.isProject || (i.reminderEnabled && i.reminderAt));
      })
      .sort((a, b) => {
        if (a.reminderAt && b.reminderAt) return new Date(a.reminderAt).getTime() - new Date(b.reminderAt).getTime();
        if (a.reminderAt) return -1;
        if (b.reminderAt) return 1;
        return (b.isProject ? 1 : 0) - (a.isProject ? 1 : 0);
      });

    return { overdueItems, inProgressItems };
  }, [items, kanbanColumns]);
}

function TrackingCard({ item, overdue }: { item: TaskItem; overdue: boolean }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { kanbanColumns, toggleItemCompleted, toggleItemStarred, openItemModal } = useWorkspace();

  const stats = getChecklistStats(item);
  const col = kanbanColumns.find((c) => c.id === item.kanbanColumnId);
  const href = `${pathname}?item=${encodeURIComponent(item.id)}`;
  const hasTimeMeta = Boolean(overdue || (item.reminderEnabled && item.reminderAt));
  const hasMeta = Boolean(hasTimeMeta || col);

  return (
    <div className={`item-card ${overdue ? 'overdue' : ''}`}>
      <button
        type="button"
        className={`check-circle ${overdue ? 'overdue' : ''} ${item.completed ? 'done' : ''}`}
        style={{ marginTop: 2 }}
        onClick={() => toggleItemCompleted(item.id)}
        aria-label={item.completed ? `Reabrir ${item.title}` : `Concluir ${item.title}`}
        aria-pressed={item.completed}
        title={item.completed ? 'Reabrir' : 'Concluir'}
      >
        {item.completed && <Check size={11} strokeWidth={3} aria-hidden="true" />}
      </button>

      <Link
        to={href}
        onClick={(e) => {
          if (!e.ctrlKey && !e.metaKey && e.button === 0) {
            e.preventDefault();
            openItemModal(item.id);
          }
        }}
        style={{ flex: 1, minWidth: 0 }}
      >
        <div style={{ fontSize: 13, fontWeight: 500, lineHeight: 1.35, wordBreak: 'break-word' }}>
          {item.title}
        </div>
        {hasMeta && (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 6 }}>
            {overdue ? (
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--error-text)' }}>
                {formatRelativeOverdue(item.reminderAt)}
              </span>
            ) : item.reminderEnabled && item.reminderAt ? (
              <span style={{ fontSize: 11, color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                <Bell size={11} aria-hidden="true" />
                {formatReminderShort(item.reminderAt)}
              </span>
            ) : null}
            {col && (
              <span style={{ fontSize: 11, color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                {hasTimeMeta && <span aria-hidden="true">·</span>}
                <span
                  role="link"
                  tabIndex={0}
                  className="kanban-col-link"
                  title={`Abrir "${col.name}" no Quadro Kanban`}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (e.ctrlKey || e.metaKey) {
                      window.open('/kanban', '_blank', 'noopener');
                    } else {
                      navigate('/kanban');
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      navigate('/kanban');
                    }
                  }}
                >
                  {col.name}
                </span>
              </span>
            )}
          </div>
        )}

        {item.isProject && stats.total > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
            <div className="progress-track">
              <div className={`progress-fill ${stats.pct === 100 ? 'complete' : ''}`} style={{ width: `${stats.pct}%` }} />
            </div>
            <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>
              {stats.done}/{stats.total}
            </span>
          </div>
        )}
      </Link>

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

interface TrackingGroupSectionProps {
  title: string;
  dotColor: string;
  titleColor: string;
  items: TaskItem[];
  overdue: boolean;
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
            gap: 6
          }}
        >
          <ChevronDown
            size={13}
            aria-hidden="true"
            className={`tracking-chevron ${open ? 'open' : ''}`}
            style={{ color: 'var(--muted)' }}
          />
          <span className="dot" aria-hidden="true" style={{ background: dotColor }} />
          <span>{title}</span>
        </span>
        <span className={`badge ${overdue && items.length ? 'badge-error' : ''}`}>{items.length}</span>
      </button>

      {open && (
        <div style={{ marginTop: 8 }}>
          {items.length ? (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {visibleItems.map((i) => (
                  <TrackingCard key={i.id} item={i} overdue={overdue} />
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
      )}
    </section>
  );
}

function TrackingSectionsList() {
  const { overdueItems, inProgressItems } = useTrackingData();
  const [overdueOpen, setOverdueOpen] = useState(true);
  const [inProgressOpen, setInProgressOpen] = useState(true);
  const [showAllOverdue, setShowAllOverdue] = useState(false);
  const [showAllInProgress, setShowAllInProgress] = useState(false);

  return (
    <>
      <TrackingGroupSection
        title="Atrasadas"
        dotColor="var(--error-text)"
        titleColor="var(--error-text)"
        items={overdueItems}
        overdue={true}
        open={overdueOpen}
        onToggleOpen={() => setOverdueOpen((v) => !v)}
        showAll={showAllOverdue}
        onToggleShowAll={() => setShowAllOverdue((v) => !v)}
        emptyText="Nenhuma tarefa atrasada"
      />

      <TrackingGroupSection
        title="Em andamento"
        dotColor="var(--primary)"
        titleColor="var(--muted)"
        items={inProgressItems}
        overdue={false}
        open={inProgressOpen}
        onToggleOpen={() => setInProgressOpen((v) => !v)}
        showAll={showAllInProgress}
        onToggleShowAll={() => setShowAllInProgress((v) => !v)}
        emptyText="Nenhum item em andamento"
      />
    </>
  );
}

export function MobileHomeTrackingBlock() {
  const { overdueItems, inProgressItems } = useTrackingData();
  const [expanded, setExpanded] = useState(true);

  return (
    <section className="mobile-home-tracking" aria-label="Acompanhamento de tarefas">
      <button
        type="button"
        className={`mobile-home-tracking-header ${expanded ? 'expanded' : ''}`}
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={`tracking-chevron ${expanded ? 'open' : ''}`}
            style={{ color: 'var(--muted)', flexShrink: 0 }}
          />
          <span style={{ fontWeight: 600, fontSize: 13 }}>Acompanhamento</span>
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          {overdueItems.length > 0 && <span className="badge badge-error">{overdueItems.length}</span>}
          <span className="badge">{inProgressItems.length}</span>
        </span>
      </button>

      {expanded ? (
        <div className="mobile-home-tracking-body">
          <TrackingSectionsList />
        </div>
      ) : (
        <div className="mobile-home-tracking-summary">
          <span style={{ color: overdueItems.length > 0 ? 'var(--error-text)' : 'var(--muted)', fontWeight: overdueItems.length > 0 ? 500 : 400 }}>
            {overdueItems.length} {overdueItems.length === 1 ? 'atrasada' : 'atrasadas'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{inProgressItems.length} em andamento</span>
        </div>
      )}
    </section>
  );
}

function PanelBody({ onClose }: { onClose: () => void }) {
  const { openNewItemModal } = useWorkspace();
  const { overdueItems, inProgressItems } = useTrackingData();
  const [expanded, setExpanded] = useState(true);

  return (
    <>
      <div
        style={{
          height: 46,
          padding: '0 14px',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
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

        <button type="button" className="btn btn-ghost btn-sm" style={{ minHeight: 28, padding: '0 6px', flexShrink: 0 }} onClick={onClose}>
          <span>Ocultar</span>
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>

      <div className="right-panel-scroll">
        {expanded ? (
          <TrackingSectionsList />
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
              <span aria-hidden="true" style={{ color: 'var(--muted)' }}>·</span>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontWeight: 500,
                  color: 'var(--muted)'
                }}
              >
                <span className="dot" aria-hidden="true" style={{ background: 'var(--primary)' }} />
                {inProgressItems.length} em andamento
              </span>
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

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileDrawerOpen, setMobileDrawerOpen]);

  return (
    <>
      {rightPanelOpen && (
        <aside className="right-panel" aria-label="Acompanhamento de tarefas">
          <PanelBody onClose={() => setRightPanelOpen(false)} />
        </aside>
      )}

      {mobileDrawerOpen && (
        <div className="mobile-drawer-backdrop" onClick={() => setMobileDrawerOpen(false)}>
          <div
            className="mobile-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Acompanhamento de tarefas"
            onClick={(e) => e.stopPropagation()}
          >
            <PanelBody onClose={() => setMobileDrawerOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
