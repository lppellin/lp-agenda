import { useMemo, useRef, useState, type TouchEvent } from 'react';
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
  const [dragX, setDragX] = useState(0);
  const [anim, setAnim] = useState<'next' | 'prev' | null>(null);
  const touchRef = useRef<{ x: number; y: number; locked: 'x' | 'y' | null } | null>(null);

  const triggerMonthChange = (delta: -1 | 1) => {
    setAnim(delta === 1 ? 'next' : 'prev');
    onChangeMonth(delta);
  };

  const handleTouchStart = (e: TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      locked: null
    };
    setDragX(0);
  };

  const handleTouchMove = (e: TouchEvent) => {
    const st = touchRef.current;
    if (!st || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - st.x;
    const dy = e.touches[0].clientY - st.y;
    if (!st.locked) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      st.locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    if (st.locked === 'x') {
      setDragX(Math.max(-56, Math.min(56, dx * 0.35)));
    }
  };

  const handleTouchEnd = (e: TouchEvent) => {
    const st = touchRef.current;
    touchRef.current = null;
    setDragX(0);
    if (!st || st.locked !== 'x') return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - st.x;
    if (Math.abs(dx) >= 40) {
      triggerMonthChange(dx < 0 ? 1 : -1);
    }
  };

  const handleTouchCancel = () => {
    touchRef.current = null;
    setDragX(0);
  };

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
    <div className="sidebar-mini-cal" style={{ overflow: 'hidden' }}>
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
              onClick={() => triggerMonthChange(-1)}
            >
              <ChevronLeft size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="clean-icon-btn"
              style={{ width: 24, height: 24 }}
              aria-label="Próximo mês"
              onClick={() => triggerMonthChange(1)}
            >
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div
        key={`${year}-${month}`}
        className={`mini-cal-grid cal-swipeable ${anim ? `cal-swipe-${anim}` : ''}`}
        style={dragX !== 0 ? { transform: `translateX(${dragX}px)`, transition: 'none' } : undefined}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        onAnimationEnd={() => setAnim(null)}
      >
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
