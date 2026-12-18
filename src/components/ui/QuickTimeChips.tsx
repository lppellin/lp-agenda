import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import { addHoursToTime, offsetDateStr } from '../../utils/dates';

export interface QuickTimeSelection {
  date: string;
  time: string;
  endTime: string;
  iso: string;
}

interface QuickTimeChipsProps {
  selectedDate: string;
  selectedTime: string;
  allDay?: boolean;
  onSelect: (selection: QuickTimeSelection) => void;
}

type DayKey = 'today' | 'tomorrow';

const HOUR_OPTIONS = ['08:00', '12:00', '19:00'] as const;

export function QuickTimeChips({
  selectedDate,
  selectedTime,
  allDay = false,
  onSelect
}: QuickTimeChipsProps) {
  const [expandedDay, setExpandedDay] = useState<DayKey | null>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null);
  const [menuEntered, setMenuEntered] = useState(false);
  const [portalHost, setPortalHost] = useState<Element | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const todayBtnRef = useRef<HTMLButtonElement>(null);
  const tomorrowBtnRef = useRef<HTMLButtonElement>(null);

  const todayDate = offsetDateStr(0);
  const tomorrowDate = offsetDateStr(1);
  const nextWeekDate = offsetDateStr(7);

  const isTodayActive = !allDay && selectedDate === todayDate;
  const isTomorrowActive = !allDay && selectedDate === tomorrowDate;
  const isNextWeekActive = !allDay && selectedDate === nextWeekDate && selectedTime === '12:00';

  useEffect(() => {
    setPortalHost(rootRef.current?.closest('dialog') ?? document.body);
  }, []);

  const placeMenu = (day: DayKey) => {
    const btn = day === 'today' ? todayBtnRef.current : tomorrowBtnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = 112;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8));
    setMenuPos({ top: rect.bottom + 6, left });
  };

  const toggleDay = (day: DayKey) => {
    if (expandedDay === day) {
      setExpandedDay(null);
      return;
    }
    placeMenu(day);
    setExpandedDay(day);
  };

  useEffect(() => {
    if (!expandedDay) {
      setMenuEntered(false);
      return;
    }
    const raf = requestAnimationFrame(() => setMenuEntered(true));

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (todayBtnRef.current?.contains(target) || tomorrowBtnRef.current?.contains(target)) return;
      setExpandedDay(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setExpandedDay(null);
      }
    };
    const onReposition = () => placeMenu(expandedDay);
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [expandedDay]);

  const pickDateTime = (date: string, time: string) => {
    onSelect({
      date,
      time,
      endTime: addHoursToTime(time, 1),
      iso: `${date}T${time}`
    });
    setExpandedDay(null);
  };

  const expandedDate = expandedDay === 'today' ? todayDate : tomorrowDate;

  return (
    <div className="quick-time-chips" ref={rootRef}>
      <div className="item-chips-wrap" role="group" aria-label="Sugestões rápidas de data e horário">
        <button
          ref={todayBtnRef}
          type="button"
          className={`time-chip has-menu ${isTodayActive || expandedDay === 'today' ? 'active' : ''}`}
          aria-haspopup="menu"
          aria-expanded={expandedDay === 'today'}
          onClick={() => toggleDay('today')}
        >
          <span>Hoje</span>
          <ChevronDown size={13} strokeWidth={1.75} absoluteStrokeWidth className="time-chip-caret" aria-hidden="true" />
        </button>

        <button
          ref={tomorrowBtnRef}
          type="button"
          className={`time-chip has-menu ${isTomorrowActive || expandedDay === 'tomorrow' ? 'active' : ''}`}
          aria-haspopup="menu"
          aria-expanded={expandedDay === 'tomorrow'}
          onClick={() => toggleDay('tomorrow')}
        >
          <span>Amanhã</span>
          <ChevronDown size={13} strokeWidth={1.75} absoluteStrokeWidth className="time-chip-caret" aria-hidden="true" />
        </button>

        <button
          type="button"
          className={`time-chip ${isNextWeekActive ? 'active' : ''}`}
          aria-pressed={isNextWeekActive}
          title="+7 dias ao meio-dia (12:00)"
          onClick={() => pickDateTime(nextWeekDate, '12:00')}
        >
          Semana que vem
        </button>
      </div>

      {expandedDay &&
        menuPos &&
        portalHost &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Horários para ${expandedDay === 'today' ? 'hoje' : 'amanhã'}`}
            className={`quick-time-menu ${menuEntered ? 'entered' : ''}`}
            style={{ top: menuPos.top, left: menuPos.left }}
          >
            {HOUR_OPTIONS.map((time) => {
              const active = !allDay && selectedDate === expandedDate && selectedTime === time;
              return (
                <button
                  key={time}
                  type="button"
                  role="menuitem"
                  className={`quick-time-menu-item mono ${active ? 'active' : ''}`}
                  onClick={() => pickDateTime(expandedDate, time)}
                >
                  {time.slice(0, 2)}h
                </button>
              );
            })}
          </div>,
          portalHost
        )}
    </div>
  );
}
