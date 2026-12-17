import type React from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Calendar, Check, CheckSquare, FolderKanban, MessageSquare, Repeat, Star } from 'lucide-react';
import {
  getEventEffectiveColor,
  getItemEffectiveColor,
  type TaskItem
} from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { BrazilHoliday } from '../../utils/brazilHolidays';
import { getChecklistStats } from '../../utils/dates';
import { isRecurringTask, type ExpandedCalendarEvent } from '../../utils/recurrence';

export interface HolidayCardProps {
  variant: 'holiday';
  holiday: BrazilHoliday;
  color?: string;
  subtitle?: string | null;
  className?: string;
}

export interface EventCardProps {
  variant: 'event';
  event: ExpandedCalendarEvent;
  color?: string;
  to?: string;
  timeLabel?: string | null;
  isPast?: boolean;
  showStar?: boolean;
  stopPropagation?: boolean;
  onOpen: () => void;
  onToggleStar?: () => void;
  className?: string;
}

export interface TaskCardProps {
  variant: 'task';
  task: TaskItem;
  subtitle?: string;
  color?: string;
  to?: string;
  timeLabel?: string | null;
  timeTone?: 'default' | 'danger' | 'warn';
  isOverdueTone?: boolean;
  isSelected?: boolean;
  isProjectedOccurrence?: boolean;
  isRecurring?: boolean;
  showChecklist?: boolean;
  showComments?: boolean;
  showStar?: boolean;
  stopPropagation?: boolean;
  clickableContainer?: boolean;
  onOpen: () => void;
  onToggleComplete?: () => void;
  onToggleStar?: () => void;
  extraActions?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  draggable?: boolean;
  isDragging?: boolean;
  dropPosition?: 'before' | 'after' | null;
  onDragStart?: React.DragEventHandler<HTMLDivElement>;
  onDragOver?: React.DragEventHandler<HTMLDivElement>;
  onDragLeave?: React.DragEventHandler<HTMLDivElement>;
  onDrop?: React.DragEventHandler<HTMLDivElement>;
  onDragEnd?: React.DragEventHandler<HTMLDivElement>;
}

export type AgendaItemCardProps = HolidayCardProps | EventCardProps | TaskCardProps;

function formatDefaultEventTime(ev: ExpandedCalendarEvent): string {
  if (ev.spanTotalDays > 1) {
    return `Dia ${ev.spanDayIndex} de ${ev.spanTotalDays}`;
  }
  if (ev.allDay) {
    return 'Dia inteiro';
  }
  return ev.endTime ? `${ev.startTime}–${ev.endTime}` : ev.startTime;
}

export function AgendaItemCard(props: AgendaItemCardProps) {
  const { calendarLayers, typeColors } = useWorkspace();

  if (props.variant === 'holiday') {
    const { holiday, color, subtitle, className } = props;
    const effectiveColor = color || calendarLayers.holidays.color;
    const label =
      subtitle !== undefined
        ? subtitle
        : holiday.kind === 'national'
          ? 'Feriado nacional'
          : 'Ponto facultativo';

    return (
      <div
        className={`sched-block is-allday${className ? ` ${className}` : ''}`}
        style={{ '--ev-c': effectiveColor } as React.CSSProperties}
        title={`${holiday.name} — ${holiday.description}`}
      >
        <div className="sched-block-row">
          <span className="sched-block-leading-icon" aria-hidden="true">
            <Calendar size={15} strokeWidth={1.75} />
          </span>
          <span className="sched-block-link">
            <span className="sched-block-title">{holiday.name}</span>
            {label && <span className="sched-block-time">{label}</span>}
          </span>
        </div>
      </div>
    );
  }

  if (props.variant === 'event') {
    const {
      event,
      color,
      to,
      timeLabel,
      isPast = false,
      showStar = true,
      stopPropagation = false,
      onOpen,
      onToggleStar,
      className
    } = props;
    const effectiveColor = color || getEventEffectiveColor(event, typeColors);
    const resolvedTime = timeLabel !== undefined ? timeLabel : formatDefaultEventTime(event);
    const href = to || `/calendario?event=${encodeURIComponent(event.sourceId)}`;
    const starred = Boolean(event.starred);

    return (
      <Link
        to={href}
        onClick={(e) => {
          if (stopPropagation) e.stopPropagation();
          if (!e.ctrlKey && !e.metaKey && e.button === 0) {
            e.preventDefault();
            onOpen();
          }
        }}
        className={`sched-block${event.allDay ? ' is-allday' : ''}${isPast ? ' is-past' : ''}${className ? ` ${className}` : ''}`}
        style={{ '--ev-c': effectiveColor } as React.CSSProperties}
      >
        <div className="sched-block-row">
          <span className="sched-block-leading-icon" aria-hidden="true">
            <Calendar size={15} strokeWidth={1.75} />
          </span>
          <span className="sched-block-link">
            <span className="sched-block-title">{event.title}</span>
            {(resolvedTime || event.isRecurringInstance) && (
              <span className="sched-block-time">
                {resolvedTime}
                {event.isRecurringInstance && (
                  <span className="sched-block-rec">
                    {resolvedTime ? ' · ' : ''}
                    <Repeat size={11} aria-hidden="true" />
                  </span>
                )}
              </span>
            )}
          </span>
          {showStar && onToggleStar && (
            <button
              type="button"
              className={`clean-icon-btn ${starred ? 'star-active' : 'clean-hover-act'}`}
              style={{ width: 28, height: 28, flexShrink: 0 }}
              aria-label={starred ? `Remover ${event.title} dos favoritos` : `Favoritar ${event.title}`}
              aria-pressed={starred}
              title={starred ? 'Remover dos favoritos' : 'Favoritar evento'}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleStar();
              }}
            >
              <Star size={14} fill={starred ? 'currentColor' : 'none'} aria-hidden="true" />
            </button>
          )}
        </div>
      </Link>
    );
  }

  const {
    task,
    subtitle,
    color,
    to,
    timeLabel,
    timeTone = 'default',
    isOverdueTone = false,
    isSelected = false,
    isProjectedOccurrence = false,
    isRecurring,
    showChecklist = true,
    showComments = false,
    showStar = true,
    stopPropagation = false,
    clickableContainer = false,
    onOpen,
    onToggleComplete,
    onToggleStar,
    extraActions,
    footer,
    className,
    draggable,
    isDragging = false,
    dropPosition = null,
    onDragStart,
    onDragOver,
    onDragLeave,
    onDrop,
    onDragEnd
  } = props;

  const effectiveColor = color || getItemEffectiveColor(task, typeColors);
  const stats = showChecklist ? getChecklistStats(task) : { done: 0, total: 0, pct: 0 };
  const recurring = isRecurring !== undefined ? isRecurring : isRecurringTask(task);
  const commentCount = showComments ? task.comments.length : 0;
  const hasMeta = Boolean(timeLabel || subtitle || stats.total > 0 || commentCount > 0 || recurring);
  const href = to || `/?item=${encodeURIComponent(task.id)}`;

  const dropClass =
    dropPosition === 'before' ? ' drop-before' : dropPosition === 'after' ? ' drop-after' : '';

  const classes = [
    'sched-block',
    'is-task',
    task.completed ? 'done' : '',
    isSelected ? 'selected' : '',
    isOverdueTone ? 'is-overdue' : '',
    footer ? 'has-footer' : '',
    isDragging ? 'dragging' : '',
    dropClass.trim(),
    className || ''
  ]
    .filter(Boolean)
    .join(' ');

  const mainRow = (
    <div className="sched-block-row">
      {!isProjectedOccurrence ? (
        <button
          type="button"
          className={`clean-chk ${task.starred ? 'p-high' : timeTone === 'warn' || timeTone === 'danger' ? 'p-med' : ''} ${task.completed ? 'done' : ''}`}
          style={{ flexShrink: 0 }}
          aria-label={task.completed ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
          aria-pressed={task.completed}
          onClick={(e) => {
            if (stopPropagation || clickableContainer) e.stopPropagation();
            onToggleComplete?.();
          }}
        >
          {task.completed && <Check size={10} strokeWidth={3} aria-hidden="true" />}
        </button>
      ) : (
        <span className="clean-chk" style={{ opacity: 0.45, flexShrink: 0 }} aria-hidden="true" />
      )}

      <Link
        to={href}
        onClick={(e) => {
          if (stopPropagation || clickableContainer) e.stopPropagation();
          if (!e.ctrlKey && !e.metaKey && e.button === 0) {
            e.preventDefault();
            onOpen();
          }
        }}
        className="sched-block-link"
      >
        <span className="sched-block-title">{task.title}</span>
        {hasMeta && (
          <span className="sched-block-meta">
            {timeLabel && (
              <span
                className={`sched-block-time${timeTone === 'danger' ? ' danger' : timeTone === 'warn' ? ' warn' : ''}`}
              >
                {timeLabel}
              </span>
            )}
            {subtitle && (
              <span className="clean-row-meta-item">
                <FolderKanban size={11} aria-hidden="true" />
                {subtitle}
              </span>
            )}
            {stats.total > 0 && (
              <span className="clean-row-meta-item tabular">
                <CheckSquare size={11} aria-hidden="true" />
                {stats.done}/{stats.total}
              </span>
            )}
            {commentCount > 0 && (
              <span className="clean-row-meta-item tabular">
                <MessageSquare size={11} aria-hidden="true" />
                {commentCount}
              </span>
            )}
            {recurring && <Repeat size={11} aria-hidden="true" />}
          </span>
        )}
      </Link>

      {((isOverdueTone || timeTone === 'danger') && !task.completed) || extraActions || (showStar && onToggleStar) ? (
        <div className="sched-block-actions">
          {(isOverdueTone || timeTone === 'danger') && !task.completed && (
            <span className="sched-block-overdue-icon" title="Atrasado" aria-label="Atrasado">
              <AlertCircle size={13} strokeWidth={2.3} aria-hidden="true" />
            </span>
          )}
          {extraActions}
          {showStar && onToggleStar && (
            <button
              type="button"
              className={`clean-icon-btn ${task.starred ? 'star-active' : 'clean-hover-act'}`}
              style={{ width: 28, height: 28, flexShrink: 0 }}
              aria-label={task.starred ? `Remover ${task.title} dos favoritos` : `Favoritar ${task.title}`}
              aria-pressed={task.starred}
              onClick={(e) => {
                if (stopPropagation || clickableContainer) e.stopPropagation();
                onToggleStar();
              }}
            >
              <Star size={14} fill={task.starred ? 'currentColor' : 'none'} aria-hidden="true" />
            </button>
          )}
        </div>
      ) : null}
    </div>
  );

  return (
    <div
      className={classes}
      style={{ '--ev-c': effectiveColor } as React.CSSProperties}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      onClick={(e) => {
        if (stopPropagation) e.stopPropagation();
        if (!clickableContainer) return;
        if ((e.target as HTMLElement).closest('button, select, a, input')) return;
        if (e.ctrlKey || e.metaKey) {
          window.open(href, '_blank', 'noopener');
          return;
        }
        onOpen();
      }}
    >
      {mainRow}
      {footer && <div className="sched-block-footer">{footer}</div>}
    </div>
  );
}
