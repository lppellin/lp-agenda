import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { MONTHS_PT, toDateStr } from '../../utils/dates';

export type DateTimePickerMode = 'datetime' | 'date' | 'time';

interface DateTimePickerProps {
  id?: string;
  mode?: DateTimePickerMode;
  value: string; // 'YYYY-MM-DDTHH:MM' | 'YYYY-MM-DD' | 'HH:MM' | ''
  onChange: (next: string) => void;
  min?: string; // 'YYYY-MM-DD'
  disabled?: boolean;
  clearable?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  timePresets?: string[];
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  weekStartsOn?: 0 | 1;
  variant?: 'card' | 'plain';
}

const WEEKDAYS_FULL_SHORT = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MONTHS_SHORT_PT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const WEEKDAYS_SUN = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const WEEKDAYS_MON = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));
const ITEM_HEIGHT = 40;

function parseIsoDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function formatReadableDate(iso: string): string {
  const d = parseIsoDate(iso);
  if (!d) return '';
  const nowYear = new Date().getFullYear();
  const base = `${WEEKDAYS_FULL_SHORT[d.getDay()]}, ${d.getDate()} ${MONTHS_SHORT_PT[d.getMonth()]}`;
  return d.getFullYear() !== nowYear ? `${base} ${d.getFullYear()}` : base;
}

function formatAriaDate(iso: string): string {
  const d = parseIsoDate(iso);
  if (!d) return iso;
  return `${d.getDate()} de ${MONTHS_PT[d.getMonth()]} de ${d.getFullYear()}`;
}

function parsePickerValue(value: string, mode: DateTimePickerMode): { date: string; time: string } {
  if (mode === 'date') {
    return { date: /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '', time: '09:00' };
  }
  if (mode === 'time') {
    return { date: '', time: /^\d{2}:\d{2}$/.test(value) ? value : '09:00' };
  }
  const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?$/.exec(value);
  if (m) {
    return { date: m[1], time: m[2] || '09:00' };
  }
  return { date: '', time: '09:00' };
}

function closestMinuteIndex(mm: string): number {
  const exact = MINUTES.indexOf(mm);
  if (exact !== -1) return exact;
  const num = Number(mm);
  if (Number.isNaN(num)) return 0;
  return Math.min(MINUTES.length - 1, Math.max(0, Math.round(num / 5) % 12));
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface WheelColumnProps {
  items: string[];
  selectedIndex: number;
  ariaLabel: string;
  onSelectIndex: (idx: number) => void;
  active: boolean;
}

type WheelColumnHandle = {
  scrollToPosition: (clientY: number) => void;
  scrollBy: (dir: number) => void;
}

const WheelColumn = forwardRef<WheelColumnHandle, WheelColumnProps>(
  function WheelColumn({ items, selectedIndex, ariaLabel, onSelectIndex, active }, ref) {
  const colRef = useRef<HTMLDivElement>(null);
  const [liveIdx, setLiveIdx] = useState(selectedIndex);
  const liveIdxRef = useRef(selectedIndex);
  
  useImperativeHandle(ref, () => ({
    scrollToPosition: (clientY: number) => {
      const col = colRef.current;
      if (!col) return;
      const rect = col.getBoundingClientRect();
      const centerY = rect.top + rect.height / 2;
      const offsetY = clientY - centerY;
      const targetIdx = Math.max(0, Math.min(items.length - 1, liveIdxRef.current + Math.round(offsetY / ITEM_HEIGHT)));
      handleOptionClick(targetIdx);
    },
    scrollBy: (dir: number) => {
      handleWheelStep(dir);
    }
  }));
  
  const mergedRef = (el: HTMLDivElement | null) => {
    colRef.current = el;
  };
  
  const onSelectRef = useRef(onSelectIndex);
  onSelectRef.current = onSelectIndex;

  const ignoreScrollUntilRef = useRef(0);
  const settleTimerRef = useRef<number | null>(null);
  const wheelAccRef = useRef(0);
  const wheelTargetRef = useRef<number | null>(null);

  const syncLive = (idx: number) => {
    const clamped = Math.max(0, Math.min(items.length - 1, idx));
    liveIdxRef.current = clamped;
    setLiveIdx(clamped);
    return clamped;
  };

  const handleWheelStep = (dir: number) => {
    const base = wheelTargetRef.current ?? liveIdxRef.current;
    const next = Math.max(0, Math.min(items.length - 1, base + dir));
    wheelTargetRef.current = next;
    syncLive(next);
    ignoreScrollUntilRef.current = performance.now() + 260;
    colRef.current?.scrollTo({
      top: next * ITEM_HEIGHT,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth'
    });
    onSelectRef.current(next);

    if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = window.setTimeout(() => {
      wheelTargetRef.current = null;
    }, 220);
  };

  // Position immediately when panel opens or when value changes externally
  useEffect(() => {
    if (!active) return;
    syncLive(selectedIndex);
    const col = colRef.current;
    if (!col) return;
    const targetTop = selectedIndex * ITEM_HEIGHT;
    if (Math.abs(col.scrollTop - targetTop) > 1) {
      ignoreScrollUntilRef.current = performance.now() + 180;
      const raf = requestAnimationFrame(() => {
        col.scrollTo({ top: targetTop, behavior: 'auto' });
      });
      return () => cancelAnimationFrame(raf);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, selectedIndex]);

  // Desktop mouse wheel: crisp 1-step-per-notch scrolling
  useEffect(() => {
    const col = colRef.current;
    if (!col || !active) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.deltaY === 0) return;

      let dir = 0;
      if (Math.abs(e.deltaY) >= 40 || e.deltaMode !== 0) {
        dir = Math.sign(e.deltaY);
        wheelAccRef.current = 0;
      } else {
        const nextAcc = wheelAccRef.current + e.deltaY;
        if (Math.abs(nextAcc) >= ITEM_HEIGHT * 0.75) {
          dir = Math.sign(nextAcc);
          wheelAccRef.current = nextAcc - dir * ITEM_HEIGHT * 0.75;
        } else {
          wheelAccRef.current = nextAcc;
        }
      }

      if (dir !== 0) {
        handleWheelStep(dir);
      }
    };

    col.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      col.removeEventListener('wheel', onWheel);
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, items.length]);

  const handleScroll = () => {
    const col = colRef.current;
    if (!col) return;
    const nearest = Math.max(0, Math.min(items.length - 1, Math.round(col.scrollTop / ITEM_HEIGHT)));
    if (nearest !== liveIdxRef.current) {
      syncLive(nearest);
    }

    if (performance.now() < ignoreScrollUntilRef.current) return;

    if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = window.setTimeout(() => {
      const settled = Math.max(0, Math.min(items.length - 1, Math.round(col.scrollTop / ITEM_HEIGHT)));
      syncLive(settled);
      if (settled !== selectedIndex) {
        onSelectRef.current(settled);
      }
    }, 95);
  };

  const handleOptionClick = (idx: number) => {
    const col = colRef.current;
    syncLive(idx);
    wheelTargetRef.current = null;
    ignoreScrollUntilRef.current = performance.now() + 280;
    col?.scrollTo({
      top: idx * ITEM_HEIGHT,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth'
    });
    onSelectIndex(idx);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (e.key === 'ArrowDown') next = Math.min(items.length - 1, liveIdxRef.current + 1);
    else if (e.key === 'ArrowUp') next = Math.max(0, liveIdxRef.current - 1);
    else if (e.key === 'PageDown') next = Math.min(items.length - 1, liveIdxRef.current + 3);
    else if (e.key === 'PageUp') next = Math.max(0, liveIdxRef.current - 3);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;

    if (next !== null) {
      e.preventDefault();
      handleOptionClick(next);
    }
  };

  return (
    <div
      ref={mergedRef}
      className="gdt-wheel-col"
      role="spinbutton"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={items.length - 1}
      aria-valuenow={liveIdx}
      aria-valuetext={items[liveIdx]}
      onScroll={handleScroll}
      onKeyDown={handleKeyDown}
      onPointerDown={(e) => {
        e.preventDefault();
        const col = colRef.current;
        if (!col) return;
        const rect = col.getBoundingClientRect();
        const centerY = rect.top + rect.height / 2;
        const offsetY = e.clientY - centerY;
        const targetIdx = Math.max(0, Math.min(items.length - 1, liveIdxRef.current + Math.round(offsetY / ITEM_HEIGHT)));
        handleOptionClick(targetIdx);
      }}
    >
      <div className="gdt-wheel-spacer" aria-hidden="true" />
      {items.map((item, idx) => {
        const dist = Math.abs(idx - liveIdx);
        const distClass =
          dist === 0 ? 'd0' : dist === 1 ? 'd1' : dist === 2 ? 'd2' : 'd3';
        return (
          <button
            key={item}
            type="button"
            tabIndex={-1}
            aria-pressed={dist === 0}
            className={`gdt-wheel-opt ${distClass}`}
            onClick={() => handleOptionClick(idx)}
          >
            {item}
          </button>
        );
      })}
      <div className="gdt-wheel-spacer" aria-hidden="true" />
    </div>
  );
  }
);
WheelColumn.displayName = 'WheelColumn';

export const DateTimePicker = forwardRef<HTMLButtonElement, DateTimePickerProps>(
  function DateTimePicker(
    {
      id,
      mode = 'datetime',
      value,
      onChange,
      min,
      disabled = false,
      clearable = false,
      placeholder,
      ariaLabel,
      ariaInvalid,
      ariaDescribedBy,
      defaultOpen = false,
      onOpenChange,
      weekStartsOn = 0,
      variant = 'card'
    },
    forwardedRef
  ) {
    const showCalendar = mode !== 'time';
    const showTime = mode !== 'date';

    const initialPanel = defaultOpen ? (showTime ? 'time' : 'date') : null;
    const [panel, setPanel] = useState<'date' | 'time' | null>(initialPanel);
    const wrapRef = useRef<HTMLDivElement>(null);
    const drawerRef = useRef<HTMLDivElement>(null);
    const colsRef = useRef<HTMLDivElement>(null);
    const hourColRef = useRef<WheelColumnHandle | null>(null);
    const minColRef = useRef<WheelColumnHandle | null>(null);
    const dateBtnRef = useRef<HTMLButtonElement | null>(null);
    const timeBtnRef = useRef<HTMLButtonElement | null>(null);
    const onOpenChangeRef = useRef(onOpenChange);
    const wasOpenRef = useRef(false);
    onOpenChangeRef.current = onOpenChange;
    const { date: datePart, time: timePart } = parsePickerValue(value, mode);
    const [hh, mm] = timePart.split(':');
    const todayStr = toDateStr(new Date());

    const [viewMonth, setViewMonth] = useState<Date>(() => parseIsoDate(datePart) || new Date());
    const [monthAnim, setMonthAnim] = useState<'next' | 'prev' | null>(null);
    const [calDragX, setCalDragX] = useState(0);
    const calRef = useRef<HTMLDivElement>(null);
    const calTouchRef = useRef<{ x: number; y: number; locked: 'x' | 'y' | null } | null>(null);

    const setPrimaryRef = (node: HTMLButtonElement | null) => {
      if (showCalendar) {
        dateBtnRef.current = node;
      } else {
        timeBtnRef.current = node;
      }
      if (typeof forwardedRef === 'function') {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    };

    // React to defaultOpen becoming true (e.g. toggling reminder switch on)
    useEffect(() => {
      if (defaultOpen) {
        setPanel(showTime ? 'time' : 'date');
      }
    }, [defaultOpen, showTime]);

    // Collapse time panel if mode switches to 'date' (e.g. All-day toggled ON)
    useEffect(() => {
      if (!showTime && panel === 'time') {
        setPanel(null);
      }
      if (!showCalendar && panel === 'date') {
        setPanel(null);
      }
    }, [showTime, showCalendar, panel]);

    useEffect(() => {
      onOpenChangeRef.current?.(panel !== null);
    }, [panel]);

    // Quando o calendário/drawer abre, rola a tela para trazê-lo inteiro para a vista
    useEffect(() => {
      const isOpen = Boolean(panel);
      if (!isOpen) {
        wasOpenRef.current = false;
        return;
      }
      if (wasOpenRef.current) return;
      const drawer = drawerRef.current;
      if (!drawer) return;
      wasOpenRef.current = true;

      const onTransitionEnd = (e: TransitionEvent) => {
        if (e.propertyName === 'grid-template-rows' || e.propertyName === 'opacity') {
          drawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          drawer.removeEventListener('transitionend', onTransitionEnd);
        }
      };
      drawer.addEventListener('transitionend', onTransitionEnd);
      // Fallback caso a transição não dispare
      const fallback = setTimeout(() => {
        drawer.removeEventListener('transitionend', onTransitionEnd);
        drawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 300);
      return () => {
        drawer.removeEventListener('transitionend', onTransitionEnd);
        clearTimeout(fallback);
      };
    }, [panel]);

    useEffect(() => {
      if (panel === 'date' && showCalendar) {
        setMonthAnim(null);
        setViewMonth(parseIsoDate(datePart) || new Date());
      }
    }, [panel, datePart, showCalendar]);

    // Escape closes expanded inline panel without closing parent modal
    useEffect(() => {
      if (!panel) return;
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          const prev = panel;
          setPanel(null);
          if (prev === 'time') timeBtnRef.current?.focus();
          else dateBtnRef.current?.focus();
        }
      };
      document.addEventListener('keydown', onKeyDown, true);
      return () => document.removeEventListener('keydown', onKeyDown, true);
    }, [panel]);

    const emitChange = useCallback(
      (nextDate: string, nextTime: string) => {
        if (mode === 'date') {
          onChange(nextDate);
        } else if (mode === 'time') {
          onChange(nextTime);
        } else {
          onChange(nextDate ? `${nextDate}T${nextTime || '09:00'}` : '');
        }
      },
      [mode, onChange]
    );

    const stepMonth = useCallback((dir: number) => {
      if (dir === 0) return;
      setMonthAnim(dir > 0 ? 'next' : 'prev');
      setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() + dir, 1));
    }, []);

    // Desktop wheel month navigation on inline calendar
    useEffect(() => {
      const cal = calRef.current;
      if (!cal || panel !== 'date') return;
      let acc = 0;
      let lastStep = 0;
      const onWheel = (e: WheelEvent) => {
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (delta === 0) return;
        e.preventDefault();
        const now = Date.now();
        if (now - lastStep < 220) return;
        let dir = 0;
        if (Math.abs(delta) >= 40 || e.deltaMode !== 0) {
          dir = Math.sign(delta);
          acc = 0;
        } else {
          acc += delta;
          if (Math.abs(acc) >= 48) {
            dir = Math.sign(acc);
            acc = 0;
          }
        }
        if (dir !== 0) {
          lastStep = now;
          stepMonth(dir);
        }
      };
      cal.addEventListener('wheel', onWheel, { passive: false });
      return () => cal.removeEventListener('wheel', onWheel);
    }, [panel, stepMonth]);

    const cells = useMemo(() => {
      if (!showCalendar) return [];
      const y = viewMonth.getFullYear();
      const m = viewMonth.getMonth();
      const first = new Date(y, m, 1);
      const offset = (first.getDay() - weekStartsOn + 7) % 7;
      const start = new Date(y, m, 1 - offset);
      const list: { date: Date; iso: string; inMonth: boolean }[] = [];
      for (let i = 0; i < 42; i++) {
        const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
        list.push({ date: d, iso: toDateStr(d), inMonth: d.getMonth() === m });
      }
      return list;
    }, [viewMonth, showCalendar, weekStartsOn]);

    const hourIdx = Math.max(0, HOURS.indexOf(hh));
    const minIdx = closestMinuteIndex(mm);
    const weekdays = weekStartsOn === 1 ? WEEKDAYS_MON : WEEKDAYS_SUN;
    const monthLabel = `${MONTHS_PT[viewMonth.getMonth()]} ${viewMonth.getFullYear()}`;
    const readableDate = formatReadableDate(datePart);

    const handleSelectHour = useCallback(
      (idx: number) => {
        const nextH = HOURS[idx];
        if (!nextH) return;
        emitChange(datePart || todayStr, `${nextH}:${mm}`);
      },
      [datePart, todayStr, mm, emitChange]
    );

    const handleSelectMinute = useCallback(
      (idx: number) => {
        const nextM = MINUTES[idx];
        if (!nextM) return;
        emitChange(datePart || todayStr, `${hh}:${nextM}`);
      },
      [datePart, todayStr, hh, emitChange]
    );

    // Clique no gap/área vazia entre as colunas: rola a coluna mais próxima ao valor do centro
    const handleColsPointerDown = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        // Se o clique foi dentro de uma coluna, o handler da própria coluna já trata
        if (e.target instanceof HTMLElement && e.target.closest('.gdt-wheel-col')) return;
        const cols = colsRef.current;
        if (!cols) return;
        const rect = cols.getBoundingClientRect();
        const centerY = rect.top + rect.height / 2;
        const offsetY = e.clientY - centerY;
        const isLeftCol = e.clientX < rect.left + rect.width / 2;
        const target = isLeftCol ? hourColRef : minColRef;
        if (target.current) {
          target.current.scrollToPosition(e.clientY);
        }
      },
      [hourColRef, minColRef, colsRef]
    );

    // Mouse wheel em qualquer lugar útil do wheel (inclui gap entre colunas e faixa central)
    useEffect(() => {
      const cols = colsRef.current;
      if (!cols) return;
      const onColsWheel = (e: WheelEvent) => {
        e.preventDefault();
        if (e.deltaY === 0) return;
        const rect = cols.getBoundingClientRect();
        const isLeftCol = e.clientX < rect.left + rect.width / 2;
        const target = isLeftCol ? hourColRef : minColRef;
        if (target.current) {
          target.current.scrollBy(Math.sign(e.deltaY));
        }
      };
      cols.addEventListener('wheel', onColsWheel, { passive: false });
      return () => {
        cols.removeEventListener('wheel', onColsWheel);
      };
    }, [hourColRef, minColRef, colsRef]);

    const handleToday = () => {
      const target = min && todayStr < min ? min : todayStr;
      setViewMonth(parseIsoDate(target) || new Date());
      emitChange(target, timePart);
      if (mode === 'date') setPanel(null);
    };

    return (
      <div
        ref={wrapRef}
        className={`gdt-wrap ${variant === 'plain' ? 'gdt-plain' : ''} ${panel ? 'is-expanded' : ''} ${ariaInvalid ? 'is-invalid' : ''}`}
      >
        <div className="gdt-row">
          {showCalendar && (
            <button
              id={id}
              ref={setPrimaryRef}
              type="button"
              disabled={disabled}
              aria-label={ariaLabel ? `${ariaLabel} — data` : undefined}
              aria-invalid={ariaInvalid}
              aria-describedby={ariaDescribedBy}
              aria-expanded={panel === 'date'}
              className={`gdt-trigger gdt-trigger-date ${panel === 'date' ? 'active' : ''} ${!readableDate ? 'is-placeholder' : ''}`}
              onClick={() => setPanel((cur) => (cur === 'date' ? null : 'date'))}
            >
              <span>{readableDate || placeholder || 'Escolher data'}</span>
            </button>
          )}

          {clearable && showCalendar && datePart && !disabled && (
            <button
              type="button"
              className="gdt-clear-btn"
              aria-label="Limpar data"
              title="Limpar data"
              onClick={() => {
                emitChange('', timePart);
                setPanel(null);
              }}
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}

          {showTime && (
            <button
              id={showCalendar ? undefined : id}
              ref={showCalendar ? (node) => { timeBtnRef.current = node; } : setPrimaryRef}
              type="button"
              disabled={disabled}
              aria-label={ariaLabel ? `${ariaLabel} — horário` : `Horário ${timePart}`}
              aria-invalid={ariaInvalid}
              aria-describedby={ariaDescribedBy}
              aria-expanded={panel === 'time'}
              className={`gdt-trigger gdt-trigger-time ${panel === 'time' ? 'active' : ''}`}
              onClick={() => setPanel((cur) => (cur === 'time' ? null : 'time'))}
            >
              <span>{timePart}</span>
            </button>
          )}
        </div>

        {/* Inline Calendar Accordion */}
        {showCalendar && (
          <div className={`gdt-drawer ${panel === 'date' ? 'open' : ''}`} inert={panel !== 'date'}>
            <div className="gdt-drawer-inner" ref={drawerRef}>
              <div
                ref={calRef}
                className="gdt-cal"
                onTouchStart={(e) => {
                  if (e.touches.length !== 1) return;
                  calTouchRef.current = {
                    x: e.touches[0].clientX,
                    y: e.touches[0].clientY,
                    locked: null
                  };
                  setCalDragX(0);
                }}
                onTouchMove={(e) => {
                  const st = calTouchRef.current;
                  if (!st || e.touches.length !== 1) return;
                  const dx = e.touches[0].clientX - st.x;
                  const dy = e.touches[0].clientY - st.y;
                  if (!st.locked) {
                    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
                    st.locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
                  }
                  if (st.locked === 'x') {
                    setCalDragX(Math.max(-56, Math.min(56, dx * 0.35)));
                  }
                }}
                onTouchEnd={(e) => {
                  const st = calTouchRef.current;
                  calTouchRef.current = null;
                  setCalDragX(0);
                  if (!st || st.locked !== 'x') return;
                  const touch = e.changedTouches[0];
                  if (!touch) return;
                  const dx = touch.clientX - st.x;
                  if (Math.abs(dx) >= 40) {
                    stepMonth(dx < 0 ? 1 : -1);
                  }
                }}
                onTouchCancel={() => {
                  calTouchRef.current = null;
                  setCalDragX(0);
                }}
              >
                <div className="gdt-cal-head">
                  <span className="gdt-cal-month">{monthLabel}</span>
                  <div className="gdt-cal-nav">
                    <button
                      type="button"
                      className="gdt-cal-today-btn"
                      disabled={Boolean(min && todayStr < min)}
                      onClick={handleToday}
                    >
                      Hoje
                    </button>
                    <button
                      type="button"
                      className="gdt-cal-nav-btn"
                      aria-label="Mês anterior"
                      onClick={() => stepMonth(-1)}
                    >
                      <ChevronLeft size={16} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="gdt-cal-nav-btn"
                      aria-label="Próximo mês"
                      onClick={() => stepMonth(1)}
                    >
                      <ChevronRight size={16} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="gdt-cal-weekdays" aria-hidden="true">
                  {weekdays.map((w, i) => (
                    <span key={`${w}_${i}`}>{w}</span>
                  ))}
                </div>

                <div className="ui-date-stage">
                  <div
                    key={`g-${viewMonth.getFullYear()}-${viewMonth.getMonth()}`}
                    className={`gdt-cal-grid ${monthAnim ? `slide-${monthAnim}` : ''}`}
                    style={
                      calDragX !== 0
                        ? { transform: `translateX(${calDragX}px)`, transition: 'none' }
                        : undefined
                    }
                  >
                    {cells.map((cell) => {
                      const isSelected = cell.iso === datePart;
                      const isToday = cell.iso === todayStr;
                      const isBeforeMin = Boolean(min && cell.iso < min);
                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          disabled={isBeforeMin}
                          aria-label={formatAriaDate(cell.iso)}
                          aria-pressed={isSelected}
                          className={`gdt-cal-day ${cell.inMonth ? '' : 'outside'} ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}`}
                          onClick={() => {
                            emitChange(cell.iso, timePart);
                            if (mode === 'date') {
                              setPanel(null);
                            }
                          }}
                        >
                          {cell.date.getDate()}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Inline Google / iOS Drum Wheel Time Picker */}
        {showTime && (
          <div className={`gdt-drawer ${panel === 'time' ? 'open' : ''}`} inert={panel !== 'time'}>
            <div className="gdt-drawer-inner" ref={drawerRef}>
              <div className="gdt-wheel" role="group" aria-label="Selecionar horário">
                <div className="gdt-wheel-band" aria-hidden="true" />
                <div className="gdt-wheel-cols" ref={colsRef} onPointerDown={handleColsPointerDown}>
                  <WheelColumn
                    ref={hourColRef}
                    items={HOURS}
                    selectedIndex={hourIdx}
                    ariaLabel="Horas"
                    onSelectIndex={handleSelectHour}
                    active={panel === 'time'}
                  />
                  <WheelColumn
                    ref={minColRef}
                    items={MINUTES}
                    selectedIndex={minIdx}
                    ariaLabel="Minutos"
                    onSelectIndex={handleSelectMinute}
                    active={panel === 'time'}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
);
