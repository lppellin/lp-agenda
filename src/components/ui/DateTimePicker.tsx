import { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { MONTHS_PT, toDateStr } from '../../utils/dates';
import { usePresence } from '../../utils/usePresence';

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
}

const WEEKDAYS_INITIAL = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));
const DEFAULT_TIME_PRESETS = ['08:00', '12:00', '19:00'];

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

function scrollColToSelected(col: HTMLDivElement | null, smooth: boolean) {
  if (!col) return;
  const el = col.querySelector<HTMLElement>('[aria-pressed="true"]');
  if (!el) return;
  const targetTop = el.offsetTop - col.clientHeight / 2 + el.offsetHeight / 2;
  col.scrollTo({ top: targetTop, behavior: smooth ? 'smooth' : 'auto' });
}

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
      timePresets = DEFAULT_TIME_PRESETS,
      defaultOpen = false,
      onOpenChange
    },
    forwardedRef
  ) {
    const [open, setOpen] = useState(defaultOpen);
    const [portalHost, setPortalHost] = useState<Element | null>(null);
    const onOpenChangeRef = useRef(onOpenChange);
    onOpenChangeRef.current = onOpenChange;

    useEffect(() => {
      setPortalHost(wrapRef.current?.closest('dialog') ?? document.body);
    }, []);

    useEffect(() => {
      onOpenChangeRef.current?.(open);
    }, [open]);
    const wrapRef = useRef<HTMLDivElement>(null);
    const popoverRef = useRef<HTMLDivElement>(null);
    const calRef = useRef<HTMLDivElement>(null);
    const internalTriggerRef = useRef<HTMLButtonElement>(null);
    const hoursColRef = useRef<HTMLDivElement>(null);
    const minsColRef = useRef<HTMLDivElement>(null);
    const skipScrollSyncRef = useRef(false);
    const { mounted, state } = usePresence(open, 150);
    const popoverReady = mounted && portalHost !== null;

    const { date: datePart, time: timePart } = parsePickerValue(value, mode);
    const [hh, mm] = timePart.split(':');
    const [viewMonth, setViewMonth] = useState<Date>(() => parseIsoDate(datePart) || new Date());
    const [monthAnim, setMonthAnim] = useState<'next' | 'prev' | null>(null);

    const stepMonth = (dir: number) => {
      if (dir === 0) return;
      setMonthAnim(dir > 0 ? 'next' : 'prev');
      setViewMonth((d) => new Date(d.getFullYear(), d.getMonth() + dir, 1));
    };

    const showCalendar = mode !== 'time';
    const showTime = mode !== 'date';
    const todayStr = toDateStr(new Date());

    const setTriggerRef = (node: HTMLButtonElement | null) => {
      internalTriggerRef.current = node;
      if (typeof forwardedRef === 'function') {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    };

    const emitChange = (nextDate: string, nextTime: string) => {
      if (mode === 'date') {
        onChange(nextDate);
      } else if (mode === 'time') {
        onChange(nextTime);
      } else {
        onChange(nextDate ? `${nextDate}T${nextTime || '09:00'}` : '');
      }
    };

    const latestTimeRef = useRef({ datePart, hh, mm, todayStr, emitChange });
    latestTimeRef.current = { datePart, hh, mm, todayStr, emitChange };

    useEffect(() => {
      if (open && showCalendar) {
        setMonthAnim(null);
        setViewMonth(parseIsoDate(datePart) || new Date());
      }
    }, [open, datePart, showCalendar]);

    useEffect(() => {
      if (!open) return;
      const onPointerDown = (e: MouseEvent) => {
        const target = e.target as Node;
        const inWrap = wrapRef.current?.contains(target);
        const inPopover = popoverRef.current?.contains(target);
        if (!inWrap && !inPopover) {
          setOpen(false);
        }
      };
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setOpen(false);
          internalTriggerRef.current?.focus();
        }
      };
      document.addEventListener('mousedown', onPointerDown);
      document.addEventListener('keydown', onKeyDown, true);
      return () => {
        document.removeEventListener('mousedown', onPointerDown);
        document.removeEventListener('keydown', onKeyDown, true);
      };
    }, [open]);

    useEffect(() => {
      if (!open || !popoverReady || !showTime) return;
      const raf = requestAnimationFrame(() => {
        scrollColToSelected(hoursColRef.current, false);
        scrollColToSelected(minsColRef.current, false);
      });
      return () => cancelAnimationFrame(raf);
    }, [open, popoverReady, showTime]);

    useEffect(() => {
      if (!open || !popoverReady || !showTime) return;
      if (skipScrollSyncRef.current) {
        skipScrollSyncRef.current = false;
        return;
      }
      const raf = requestAnimationFrame(() => {
        scrollColToSelected(hoursColRef.current, true);
        scrollColToSelected(minsColRef.current, true);
      });
      return () => cancelAnimationFrame(raf);
    }, [hh, mm, open, popoverReady, showTime]);

    useEffect(() => {
      if (!open || !popoverReady || !showTime) return;
      const ITEM_HEIGHT = 32;
      const cols = [hoursColRef.current, minsColRef.current].filter(
        (c): c is HTMLDivElement => Boolean(c)
      );
      const accMap = new WeakMap<HTMLDivElement, number>();
      const targetIdxMap = new WeakMap<HTMLDivElement, number>();
      const animRafMap = new WeakMap<HTMLDivElement, number>();
      const settleTimerMap = new WeakMap<HTMLDivElement, number>();

      const selectIndex = (col: HTMLDivElement, idx: number) => {
        const { datePart: d, hh: curH, mm: curM, todayStr: today, emitChange: emit } =
          latestTimeRef.current;
        const targetDate = d || today;
        if (col === hoursColRef.current) {
          const nextH = HOURS[idx];
          if (nextH && nextH !== curH) {
            skipScrollSyncRef.current = true;
            emit(targetDate, `${nextH}:${curM}`);
          }
        } else if (col === minsColRef.current) {
          const nextM = MINUTES[idx];
          if (nextM && nextM !== curM) {
            skipScrollSyncRef.current = true;
            emit(targetDate, `${curH}:${nextM}`);
          }
        }
      };

      const smoothScrollTo = (col: HTMLDivElement, to: number, duration = 240) => {
        const prevRaf = animRafMap.get(col);
        if (prevRaf) cancelAnimationFrame(prevRaf);
        const from = col.scrollTop;
        const diff = to - from;
        if (Math.abs(diff) < 0.5) {
          col.scrollTop = to;
          delete col.dataset.wheelScrolling;
          return;
        }
        const start = performance.now();
        col.dataset.wheelScrolling = '1';
        const step = (now: number) => {
          const t = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - t, 3);
          col.scrollTop = from + diff * eased;
          if (t < 1) {
            animRafMap.set(col, requestAnimationFrame(step));
          } else {
            animRafMap.delete(col);
            delete col.dataset.wheelScrolling;
          }
        };
        animRafMap.set(col, requestAnimationFrame(step));
      };

      const onScrollReset = (e: Event) => {
        const col = e.currentTarget as HTMLDivElement;
        if (col.dataset.wheelScrolling) return;
        const nearestIdx = Math.round(col.scrollTop / ITEM_HEIGHT);
        targetIdxMap.set(col, nearestIdx);
        const prevTimer = settleTimerMap.get(col);
        if (prevTimer) window.clearTimeout(prevTimer);
        settleTimerMap.set(
          col,
          window.setTimeout(() => {
            const maxIndex = Math.max(
              0,
              Math.round((col.scrollHeight - col.clientHeight) / ITEM_HEIGHT)
            );
            const clampedIdx = Math.max(0, Math.min(maxIndex, Math.round(col.scrollTop / ITEM_HEIGHT)));
            targetIdxMap.set(col, clampedIdx);
            smoothScrollTo(col, clampedIdx * ITEM_HEIGHT, 160);
            selectIndex(col, clampedIdx);
          }, 90)
        );
      };
      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        if (e.deltaY === 0) return;
        const col = e.currentTarget as HTMLDivElement;

        let dir = 0;
        if (Math.abs(e.deltaY) >= 40 || e.deltaMode !== 0) {
          dir = Math.sign(e.deltaY);
          accMap.set(col, 0);
        } else {
          const nextAcc = (accMap.get(col) ?? 0) + e.deltaY;
          if (Math.abs(nextAcc) >= ITEM_HEIGHT) {
            dir = Math.sign(nextAcc);
            accMap.set(col, nextAcc - dir * ITEM_HEIGHT);
          } else {
            accMap.set(col, nextAcc);
          }
        }

        if (dir !== 0) {
          const maxIndex = Math.max(0, Math.round((col.scrollHeight - col.clientHeight) / ITEM_HEIGHT));
          const baseIndex = targetIdxMap.get(col) ?? Math.round(col.scrollTop / ITEM_HEIGHT);
          const nextIndex = Math.max(0, Math.min(maxIndex, baseIndex + dir));
          targetIdxMap.set(col, nextIndex);
          smoothScrollTo(col, nextIndex * ITEM_HEIGHT, 240);
          selectIndex(col, nextIndex);
        }
      };
      cols.forEach((col) => {
        col.addEventListener('wheel', onWheel, { passive: false });
        col.addEventListener('scroll', onScrollReset, { passive: true });
      });
      return () => {
        cols.forEach((col) => {
          const raf = animRafMap.get(col);
          if (raf) cancelAnimationFrame(raf);
          const timer = settleTimerMap.get(col);
          if (timer) window.clearTimeout(timer);
          col.removeEventListener('wheel', onWheel);
          col.removeEventListener('scroll', onScrollReset);
        });
      };
    }, [open, popoverReady, showTime]);

    useEffect(() => {
      if (!open || !popoverReady || !showCalendar) return;
      const cal = calRef.current;
      if (!cal) return;
      let acc = 0;
      let lastStep = 0;
      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        if (delta === 0) return;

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
    }, [open, popoverReady, showCalendar]);

    const buildCells = (month: Date) => {
      const y = month.getFullYear();
      const m = month.getMonth();
      const first = new Date(y, m, 1);
      const offset = first.getDay();
      const start = new Date(y, m, 1 - offset);
      const list: { date: Date; iso: string; inMonth: boolean }[] = [];
      for (let i = 0; i < 42; i++) {
        const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
        list.push({ date: d, iso: toDateStr(d), inMonth: d.getMonth() === m });
      }
      return list;
    };

    const cells = useMemo(
      () => (showCalendar ? buildCells(viewMonth) : []),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [viewMonth, showCalendar]
    );

    const toggleOpen = () => {
      if (disabled) return;
      setOpen((o) => !o);
    };

    const closeAndFocus = () => {
      setOpen(false);
      internalTriggerRef.current?.focus();
    };

    const handleNowOrToday = () => {
      const now = new Date();
      const nextDate = min && todayStr < min ? min : todayStr;
      if (mode === 'date') {
        emitChange(nextDate, timePart);
        closeAndFocus();
        return;
      }
      const nextH = String(now.getHours()).padStart(2, '0');
      const nextM = String(Math.floor(now.getMinutes() / 5) * 5).padStart(2, '0');
      setViewMonth(now);
      emitChange(nextDate || todayStr, `${nextH}:${nextM}`);
    };

    const monthLabel = `${MONTHS_PT[viewMonth.getMonth()]} ${viewMonth.getFullYear()}`;
    const displayDate = formatDisplayDate(datePart);
    const defaultPlaceholder =
      mode === 'date' ? 'dd/mm/aaaa' : mode === 'time' ? '09:00' : 'dd/mm/aaaa · hh:mm';
    const displayValue =
      mode === 'date'
        ? displayDate
        : mode === 'time'
          ? timePart
          : displayDate
            ? `${displayDate} · ${timePart}`
            : '';

    const dialogLabel =
      mode === 'date'
        ? 'Selecionar data'
        : mode === 'time'
          ? 'Selecionar horário'
          : 'Selecionar data e horário';

    return (
      <div ref={wrapRef} className="ui-picker-wrap">
        <button
          id={id}
          ref={setTriggerRef}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-invalid={ariaInvalid}
          aria-describedby={ariaDescribedBy}
          aria-expanded={open}
          aria-haspopup="dialog"
          className={`ui-picker-trigger mono ${open ? 'open' : ''} ${ariaInvalid ? 'invalid' : ''}`}
          onClick={toggleOpen}
        >
          <span className={displayValue ? '' : 'ui-picker-placeholder'}>
            {displayValue || placeholder || defaultPlaceholder}
          </span>
          <span className="ui-picker-icons" aria-hidden="true">
            {showCalendar && (
              <Calendar
                size={14}
                strokeWidth={1.75}
                absoluteStrokeWidth
                className="ui-picker-icon"
              />
            )}
            {showTime && (
              <Clock
                size={14}
                strokeWidth={1.75}
                absoluteStrokeWidth
                className="ui-picker-icon"
              />
            )}
          </span>
        </button>

        {mounted &&
          portalHost &&
          createPortal(
            <div
              className="ui-dt-backdrop"
              data-state={state}
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) {
                  setOpen(false);
                }
              }}
            >
              <div
                ref={popoverRef}
                role="dialog"
                aria-label={dialogLabel}
                data-state={state}
                className={`ui-popover ui-dt-popover mode-${mode}`}
              >
            <div className="ui-dt-body">
              {showCalendar && (
                <div className="ui-dt-cal" ref={calRef}>
                  <div className="ui-date-header">
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon btn-sm ui-date-nav"
                      aria-label="Mês anterior"
                      onClick={() => stepMonth(-1)}
                    >
                      <ChevronLeft
                        size={14}
                        strokeWidth={1.75}
                        absoluteStrokeWidth
                        aria-hidden="true"
                      />
                    </button>
                    <span
                      key={`m-${viewMonth.getFullYear()}-${viewMonth.getMonth()}`}
                      className="ui-date-month"
                    >
                      {monthLabel}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon btn-sm ui-date-nav"
                      aria-label="Próximo mês"
                      onClick={() => stepMonth(1)}
                    >
                      <ChevronRight
                        size={14}
                        strokeWidth={1.75}
                        absoluteStrokeWidth
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  <div className="ui-date-weekdays" aria-hidden="true">
                    {WEEKDAYS_INITIAL.map((w, i) => (
                      <span key={i}>{w}</span>
                    ))}
                  </div>

                  <div className="ui-date-stage">
                  <div
                    key={`g-${viewMonth.getFullYear()}-${viewMonth.getMonth()}`}
                    className={`ui-date-grid ${monthAnim ? `enter-${monthAnim}` : ''}`}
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
                          aria-label={formatDisplayDate(cell.iso)}
                          aria-pressed={isSelected}
                          className={`ui-date-cell ${cell.inMonth ? '' : 'outside'} ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}`}
                          onClick={() => {
                            emitChange(cell.iso, timePart);
                            if (mode === 'date') {
                              closeAndFocus();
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
              )}

              {showCalendar && showTime && <div className="ui-dt-divider" aria-hidden="true" />}

              {showTime && (
                <div className="ui-dt-time">
                  <div className="ui-dt-time-heads" aria-hidden="true">
                    <span>Hora</span>
                    <span>Min</span>
                  </div>
                  <div className="ui-dt-time-viewport">
                    <div className="ui-dt-time-band" aria-hidden="true" />
                    <div className="ui-dt-time-fade top" aria-hidden="true" />
                    <div className="ui-dt-time-fade bottom" aria-hidden="true" />
                    <div className="ui-dt-time-cols">
                      <div
                        className="ui-dt-time-col"
                        ref={hoursColRef}
                        role="group"
                        aria-label="Horas"
                      >
                        <div className="ui-dt-time-spacer" aria-hidden="true" />
                        {HOURS.map((h) => {
                          const selected = h === hh;
                          return (
                            <button
                              key={h}
                              type="button"
                              aria-pressed={selected}
                              className={`ui-dt-time-opt mono ${selected ? 'selected' : ''}`}
                              onClick={() => emitChange(datePart || todayStr, `${h}:${mm}`)}
                            >
                              {h}
                            </button>
                          );
                        })}
                        <div className="ui-dt-time-spacer" aria-hidden="true" />
                      </div>
                      <div
                        className="ui-dt-time-col with-border"
                        ref={minsColRef}
                        role="group"
                        aria-label="Minutos"
                      >
                        <div className="ui-dt-time-spacer" aria-hidden="true" />
                        {MINUTES.map((m) => {
                          const selected = m === mm;
                          return (
                            <button
                              key={m}
                              type="button"
                              aria-pressed={selected}
                              className={`ui-dt-time-opt mono ${selected ? 'selected' : ''}`}
                              onClick={() => emitChange(datePart || todayStr, `${hh}:${m}`)}
                            >
                              {m}
                            </button>
                          );
                        })}
                        <div className="ui-dt-time-spacer" aria-hidden="true" />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="ui-dt-footer">
              <div className="ui-dt-foot-left">
                {clearable && showCalendar && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm ui-date-foot-btn"
                    onClick={() => {
                      emitChange('', timePart);
                      closeAndFocus();
                    }}
                  >
                    Limpar
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm ui-date-foot-btn primary"
                  disabled={mode === 'date' && Boolean(min && todayStr < min)}
                  onClick={handleNowOrToday}
                >
                  {mode === 'date' ? 'Hoje' : 'Agora'}
                </button>
              </div>

              <div className="ui-dt-foot-right">
                {showTime && timePresets.length > 0 && (
                  <div className="ui-dt-presets" role="group" aria-label="Horários sugeridos">
                    {timePresets.map((preset) => {
                      const active = preset === `${hh}:${mm}`;
                      return (
                        <button
                          key={preset}
                          type="button"
                          aria-pressed={active}
                          className={`ui-dt-preset-btn mono ${active ? 'active' : ''}`}
                          onClick={() => emitChange(datePart || todayStr, preset)}
                        >
                          {preset}
                        </button>
                      );
                    })}
                  </div>
                )}
                <button
                  type="button"
                  className="btn btn-primary btn-sm ui-dt-ok-btn"
                  onClick={closeAndFocus}
                >
                  OK
                </button>
              </div>
            </div>
              </div>
            </div>,
            portalHost
          )}
      </div>
    );
  }
);
