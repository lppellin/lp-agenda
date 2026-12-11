import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { MONTHS_PT, toDateStr } from '../../utils/dates';
import { usePresence } from '../../utils/usePresence';

interface DatePickerProps {
  id?: string;
  value: string; // YYYY-MM-DD or ''
  onChange: (next: string) => void;
  min?: string;
  disabled?: boolean;
  clearable?: boolean;
  placeholder?: string;
  ariaLabel?: string;
}

const WEEKDAYS_INITIAL = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

function parseIsoDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function formatDisplayDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return '';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function DatePicker({
  id,
  value,
  onChange,
  min,
  disabled = false,
  clearable = false,
  placeholder = 'dd/mm/aaaa',
  ariaLabel
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const [viewMonth, setViewMonth] = useState<Date>(() => parseIsoDate(value) || new Date());
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const { mounted, state } = usePresence(open, 150);

  const todayStr = toDateStr(new Date());

  useEffect(() => {
    if (open) {
      setViewMonth(parseIsoDate(value) || new Date());
    }
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const cells = useMemo(() => {
    const y = viewMonth.getFullYear();
    const m = viewMonth.getMonth();
    const first = new Date(y, m, 1);
    const offset = first.getDay();
    const start = new Date(y, m, 1 - offset);
    const list: { date: Date; iso: string; inMonth: boolean }[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      list.push({
        date: d,
        iso: toDateStr(d),
        inMonth: d.getMonth() === m
      });
    }
    return list;
  }, [viewMonth]);

  const toggleOpen = () => {
    if (disabled) return;
    if (!open) {
      const rect = wrapRef.current?.getBoundingClientRect();
      if (rect) {
        const estHeight = 310;
        setOpenUp(rect.bottom + estHeight > window.innerHeight - 16 && rect.top > estHeight);
      }
    }
    setOpen((o) => !o);
  };

  const monthLabel = `${MONTHS_PT[viewMonth.getMonth()]} ${viewMonth.getFullYear()}`;
  const display = formatDisplayDate(value);

  return (
    <div ref={wrapRef} className="ui-picker-wrap">
      <button
        id={id}
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`ui-picker-trigger mono ${open ? 'open' : ''}`}
        onClick={toggleOpen}
      >
        <span className={display ? '' : 'ui-picker-placeholder'}>{display || placeholder}</span>
        <Calendar
          size={14}
          strokeWidth={1.75}
          absoluteStrokeWidth
          aria-hidden="true"
          className="ui-picker-icon"
        />
      </button>

      {mounted && (
        <div
          role="dialog"
          aria-label="Selecionar data"
          data-state={state}
          className={`ui-popover ui-date-popover ${openUp ? 'up' : ''}`}
        >
          <div className="ui-date-header">
            <button
              type="button"
              className="btn btn-ghost btn-icon btn-sm ui-date-nav"
              aria-label="Mês anterior"
              onClick={() =>
                setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))
              }
            >
              <ChevronLeft size={14} strokeWidth={1.75} absoluteStrokeWidth aria-hidden="true" />
            </button>
            <span className="ui-date-month">{monthLabel}</span>
            <button
              type="button"
              className="btn btn-ghost btn-icon btn-sm ui-date-nav"
              aria-label="Próximo mês"
              onClick={() =>
                setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))
              }
            >
              <ChevronRight size={14} strokeWidth={1.75} absoluteStrokeWidth aria-hidden="true" />
            </button>
          </div>

          <div className="ui-date-weekdays" aria-hidden="true">
            {WEEKDAYS_INITIAL.map((w, i) => (
              <span key={i}>{w}</span>
            ))}
          </div>

          <div className="ui-date-grid">
            {cells.map((cell) => {
              const isSelected = cell.iso === value;
              const isToday = cell.iso === todayStr;
              const isBeforeMin = Boolean(min && cell.iso < min);
              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={isBeforeMin}
                  aria-label={formatDisplayDate(cell.iso)}
                  aria-pressed={isSelected}
                  className={`ui-date-cell ${cell.inMonth ? '' : 'outside'} ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}`}
                  onClick={() => {
                    onChange(cell.iso);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                >
                  {cell.date.getDate()}
                </button>
              );
            })}
          </div>

          <div className="ui-date-footer">
            {clearable ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm ui-date-foot-btn"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
              >
                Limpar
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              className="btn btn-ghost btn-sm ui-date-foot-btn primary"
              disabled={Boolean(min && todayStr < min)}
              onClick={() => {
                onChange(todayStr);
                setOpen(false);
                triggerRef.current?.focus();
              }}
            >
              Hoje
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
