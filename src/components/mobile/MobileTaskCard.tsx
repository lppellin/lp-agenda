import { useRef, useState } from 'react';
import { Check, MoreHorizontal, Star } from 'lucide-react';
import type { TaskItem, TaskList } from '../../../shared/types';
import { formatReminderShort, isOverdue } from '../../utils/dates';

interface MobileTaskCardProps {
  item: TaskItem;
  list?: TaskList;
  onToggleComplete: (item: TaskItem) => void;
  onPostponeTomorrow: (item: TaskItem) => void;
  onOpenDetails: (item: TaskItem) => void;
  onOpenActions: (item: TaskItem) => void;
}

export function MobileTaskCard({
  item,
  list,
  onToggleComplete,
  onPostponeTomorrow,
  onOpenDetails,
  onOpenActions
}: MobileTaskCardProps) {
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const lockedRef = useRef<'x' | 'y' | null>(null);

  const overdue = isOverdue(item);
  const reminderLabel =
    item.reminderEnabled && item.reminderAt
      ? formatReminderShort(item.reminderAt, Boolean(item.reminderAllDay))
      : null;

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    lockedRef.current = null;
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const dx = e.clientX - startXRef.current;
    const dy = e.clientY - startYRef.current;
    if (!lockedRef.current) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      lockedRef.current = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    if (lockedRef.current === 'x') {
      setDragX(Math.max(-108, Math.min(108, dx)));
    }
  };

  const onPointerEnd = () => {
    if (!dragging) return;
    if (dragX > 64) {
      onToggleComplete(item);
    } else if (dragX < -64) {
      onPostponeTomorrow(item);
    }
    setDragging(false);
    setDragX(0);
    lockedRef.current = null;
  };

  return (
    <div className="m2-swipe-wrap">
      <div className="m2-swipe-bg" aria-hidden="true">
        <span className="m2-swipe-left">{item.completed ? '↺ Reabrir' : '✓ Concluir'}</span>
        <span className="m2-swipe-right">Amanhã →</span>
      </div>

      <div
        className={`m2-task-card ${item.completed ? 'done' : ''} ${dragging ? 'dragging' : ''}`}
        style={{ transform: dragX ? `translateX(${dragX}px)` : undefined }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        <button
          type="button"
          className="m2-check-btn"
          aria-label={item.completed ? `Reabrir ${item.title}` : `Concluir ${item.title}`}
          onClick={() => onToggleComplete(item)}
        >
          <span className="m2-check-circle">
            {item.completed && <Check size={14} strokeWidth={3} aria-hidden="true" />}
          </span>
        </button>

        <button
          type="button"
          className="m2-task-body"
          onClick={() => onOpenDetails(item)}
        >
          <span className="m2-task-title">
            {item.starred && (
              <Star
                size={13}
                fill="currentColor"
                style={{ color: 'var(--warning)', marginRight: 5, verticalAlign: '-1px' }}
                aria-hidden="true"
              />
            )}
            {item.title}
          </span>
          {(reminderLabel || list) && (
            <span className="m2-task-meta">
              {reminderLabel && (
                <span className={`m2-pill-tag ${overdue ? 'danger' : ''}`}>{reminderLabel}</span>
              )}
              {list && (
                <span className="m2-list-dot-wrap">
                  <span className="m2-dot" style={{ background: list.color }} aria-hidden="true" />
                  <span>{list.name}</span>
                </span>
              )}
            </span>
          )}
        </button>

        <button
          type="button"
          className="m2-more-btn"
          aria-label={`Ações para ${item.title}`}
          onClick={() => onOpenActions(item)}
        >
          <MoreHorizontal size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
