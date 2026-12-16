import { useEffect, useMemo, useRef, useState } from 'react';
import { getEventEffectiveColor, getItemEffectiveColor } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { MONTHS_PT, toDateStr, WEEKDAYS_SHORT } from '../../utils/dates';
import { NewItemMenuButton } from '../../components/ui/NewItemMenuButton';
import { getEntriesForDate, TodayAgendaSections } from './TodayAgendaSections';

const WEEKDAYS_FULL = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado'
];

function shiftDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return toDateStr(new Date(y, m - 1, d + deltaDays));
}

export function HomeView() {
  const {
    events,
    items,
    kanbanColumns,
    lists,
    weekStartsOn,
    showBrazilHolidays,
    holidaysVersion,
    calendarLayers,
    typeColors
  } = useWorkspace();

  const now = new Date();
  const todayStr = toDateStr(now);

  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr);

  useEffect(() => {
    const handleGoToday = () => {
      setSelectedDateStr(toDateStr(new Date()));
    };
    window.addEventListener('lp-home-go-today', handleGoToday);
    return () => window.removeEventListener('lp-home-go-today', handleGoToday);
  }, []);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const mouseSwipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const selectedDate = useMemo(() => {
    const [y, m, d] = selectedDateStr.split('-').map(Number);
    return new Date(y, m - 1, d);
  }, [selectedDateStr]);

  const isViewingToday = selectedDateStr === todayStr;

  const weekDays = useMemo(() => {
    const start = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());
    const diff = (start.getDay() - weekStartsOn + 7) % 7;
    start.setDate(start.getDate() - diff);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const str = toDateStr(d);
      const dayEntries = getEntriesForDate(str, events, items, showBrazilHolidays, kanbanColumns, todayStr);
      const dotColors: string[] = [];
      for (const e of dayEntries) {
        if (dotColors.length >= 3) break;
        if (e.kind === 'event') dotColors.push(getEventEffectiveColor(e.raw, typeColors));
        else if (e.kind === 'holiday') dotColors.push(calendarLayers.holidays.color);
        else if (e.kind === 'checklist') dotColors.push(getItemEffectiveColor(e.raw.project, typeColors));
        else dotColors.push(getItemEffectiveColor(e.raw, typeColors));
      }
      return {
        date: d,
        str,
        wd: WEEKDAYS_SHORT[d.getDay()],
        num: d.getDate(),
        isToday: str === todayStr,
        dots: dotColors
      };
    });
  }, [selectedDate, todayStr, weekStartsOn, events, items, kanbanColumns, showBrazilHolidays, holidaysVersion, lists, calendarLayers, typeColors]);

  const pageTitle = isViewingToday
    ? 'Hoje'
    : `${WEEKDAYS_SHORT[selectedDate.getDay()]}, ${selectedDate.getDate()} de ${MONTHS_PT[selectedDate.getMonth()].toLowerCase()}`;
  const pageSubtitle = isViewingToday
    ? `${WEEKDAYS_FULL[selectedDate.getDay()]}, ${selectedDate.getDate()} de ${MONTHS_PT[selectedDate.getMonth()].toLowerCase()}`
    : null;

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <header className="clean-view-head">
        <div style={{ minWidth: 0 }}>
          <h1>{pageTitle}</h1>
          {pageSubtitle && <p className="clean-view-sub">{pageSubtitle}</p>}
        </div>

        <div className="clean-view-actions">
          {!isViewingToday && (
            <button type="button" className="clean-btn outline" onClick={() => setSelectedDateStr(todayStr)}>
              Hoje
            </button>
          )}
          <NewItemMenuButton defaultDateStr={isViewingToday ? undefined : selectedDateStr} />
        </div>
      </header>

      <div
        className="clean-scroll"
        onTouchStart={(e) => {
          if (e.touches.length !== 1) return;
          const target = e.target as HTMLElement;
          if (target.closest('input, textarea, select, [contenteditable]')) return;
          swipeStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={(e) => {
          const start = swipeStartRef.current;
          swipeStartRef.current = null;
          if (!start || e.changedTouches.length !== 1) return;
          const dx = e.changedTouches[0].clientX - start.x;
          const dy = e.changedTouches[0].clientY - start.y;
          if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
            setSelectedDateStr((cur) => shiftDateStr(cur, dx < 0 ? 1 : -1));
          }
        }}
        onTouchCancel={() => {
          swipeStartRef.current = null;
        }}
        onMouseDown={(e) => {
          if (e.button !== 0) return;
          const target = e.target as HTMLElement;
          if (target.closest('button, a, input, textarea, select, [role="button"], [contenteditable]')) return;
          mouseSwipeStartRef.current = { x: e.clientX, y: e.clientY };
        }}
        onMouseUp={(e) => {
          const start = mouseSwipeStartRef.current;
          mouseSwipeStartRef.current = null;
          if (!start) return;
          const dx = e.clientX - start.x;
          const dy = e.clientY - start.y;
          if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
            setSelectedDateStr((cur) => shiftDateStr(cur, dx < 0 ? 1 : -1));
          }
        }}
      >
        <div className="clean-narrow home-clean-narrow">
          {/* 7-day Week Strip */}
          <div className="week-strip" role="group" aria-label="Dias da semana">
            {weekDays.map((d) => {
              const selected = d.str === selectedDateStr;
              return (
                <button
                  key={d.str}
                  type="button"
                  className={`week-strip-btn ${d.isToday ? 'is-today' : ''} ${selected ? 'is-selected' : ''}`}
                  aria-current={d.isToday ? 'date' : undefined}
                  aria-pressed={selected}
                  onClick={() => setSelectedDateStr(d.str)}
                >
                  <span className="week-strip-wd">{d.wd}</span>
                  <span className="week-strip-dn">{d.num}</span>
                  <span className="week-strip-dots" aria-hidden="true">
                    {d.dots.map((c, idx) => (
                      <i key={`${d.str}_${idx}`} style={{ background: c }} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>

          <TodayAgendaSections selectedDateStr={selectedDateStr} />
        </div>
      </div>
    </div>
  );
}
