import { useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MONTHS_PT, toDateStr } from '../../utils/dates';

interface MiniCalendarProps {
  cursor: Date;
  selectedDateStr?: string;
  weekStartsOn: 0 | 1;
  activeDates?: Set<string>;
  onSelectDate: (date: Date) => void;
  onChangeMonth: (delta: -1 | 1) => void;
  compact?: boolean;
}

export function MiniCalendar({
  cursor,
  selectedDateStr,
  weekStartsOn,
  activeDates,
  onSelectDate,
  onChangeMonth,
  compact = false
}: MiniCalendarProps) {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const todayStr = toDateStr(new Date());
  const selectedStr = selectedDateStr || toDateStr(cursor);

  const weekdays = weekStartsOn === 1
    ? ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']
    : ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

  const cells = useMemo(() => {
    const first = new Date(year, month, 1);
    const offset = (first.getDay() - weekStartsOn + 7) % 7;
    const gridStart = new Date(year, month, 1 - offset);
    const arr: Date[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      arr.push(d);
    }
    return arr;
  }, [year, month, weekStartsOn]);

  return (
    <div className="sidebar-mini-cal">
      {!compact && (
        <div className="mini-cal-header">
          <span>
            {MONTHS_PT[month]} {year}
          </span>
          <div className="mini-cal-nav">
            <button
              type="button"
              className="clean-icon-btn"
              style={{ width: 24, height: 24 }}
              aria-label="Mês anterior"
              onClick={() => onChangeMonth(-1)}
            >
              <ChevronLeft size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="clean-icon-btn"
              style={{ width: 24, height: 24 }}
              aria-label="Próximo mês"
              onClick={() => onChangeMonth(1)}
            >
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="mini-cal-grid">
        {weekdays.map((wd, idx) => (
          <span key={`${wd}_${idx}`} className="mini-cal-wd">
            {wd}
          </span>
        ))}
        {cells.map((d) => {
          const str = toDateStr(d);
          const isOut = d.getMonth() !== month;
          const isToday = str === todayStr;
          const isSelected = str === selectedStr;
          const hasDot = Boolean(activeDates?.has(str));
          return (
            <button
              key={str}
              type="button"
              className={`mini-cal-day ${isOut ? 'out' : ''} ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''} ${hasDot ? 'has-dot' : ''}`}
              aria-label={`${d.getDate()} de ${MONTHS_PT[d.getMonth()]}`}
              aria-pressed={isSelected}
              onClick={() => onSelectDate(d)}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}
