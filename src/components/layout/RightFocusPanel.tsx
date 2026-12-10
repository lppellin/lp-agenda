import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Check, ChevronRight, Plus, Star } from 'lucide-react';
import type { TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  formatRelativeOverdue,
  formatReminderShort,
  getChecklistStats,
  isOverdue
} from '../../utils/dates';

function PanelBody({ onClose }: { onClose: () => void }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const {
    items,
    kanbanColumns,
    toggleItemCompleted,
    toggleItemStarred,
    openItemModal,
    openNewItemModal
  } = useWorkspace();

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

  const renderCard = (item: TaskItem, overdue: boolean) => {
    const stats = getChecklistStats(item);
    const col = kanbanColumns.find((c) => c.id === item.kanbanColumnId);
    const href = `${pathname}?item=${encodeURIComponent(item.id)}`;
    const hasTimeMeta = Boolean(overdue || (item.reminderEnabled && item.reminderAt));
    const hasMeta = Boolean(hasTimeMeta || col);

    return (
      <div key={item.id} className={`item-card ${overdue ? 'overdue' : ''}`}>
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
  };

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
          flexShrink: 0
        }}
      >
        <span style={{ fontWeight: 600, fontSize: 13 }}>Acompanhamento</span>
        <button type="button" className="btn btn-ghost btn-sm" style={{ minHeight: 28, padding: '0 6px' }} onClick={onClose}>
          <span>Ocultar</span>
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>

      <div className="right-panel-scroll">
        <section>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <h2
              style={{
                margin: 0,
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: 'var(--error-text)',
                display: 'flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              <span className="dot" aria-hidden="true" style={{ background: 'var(--error-text)' }} />
              Atrasadas
            </h2>
            <span className={`badge ${overdueItems.length ? 'badge-error' : ''}`}>{overdueItems.length}</span>
          </div>
          {overdueItems.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {overdueItems.map((i) => renderCard(i, true))}
            </div>
          ) : (
            <div style={{ border: '1px dashed var(--border)', borderRadius: 12, padding: 12, textAlign: 'center', fontSize: 12, color: 'var(--muted)' }}>
              Nenhuma tarefa atrasada
            </div>
          )}
        </section>

        <section>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <h2
              style={{
                margin: 0,
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: 'var(--muted)',
                display: 'flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              <span className="dot" style={{ background: 'var(--primary)' }} />
              Em andamento
            </h2>
            <span className="badge">{inProgressItems.length}</span>
          </div>
          {inProgressItems.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {inProgressItems.map((i) => renderCard(i, false))}
            </div>
          ) : (
            <div style={{ border: '1px dashed var(--border)', borderRadius: 12, padding: 12, textAlign: 'center', fontSize: 12, color: 'var(--muted)' }}>
              Nenhum item em andamento
            </div>
          )}
        </section>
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
