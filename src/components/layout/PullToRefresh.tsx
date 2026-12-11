import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';

const PULL_THRESHOLD = 54;
const MAX_PULL = 92;

function hasScrolledAncestor(target: EventTarget | null, boundary: HTMLElement): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== boundary) {
    if (el.scrollHeight > el.clientHeight + 1 && el.scrollTop > 1) {
      return true;
    }
    el = el.parentElement;
  }
  return boundary.scrollTop > 1;
}

export function PullToRefresh({ children }: { children: React.ReactNode }) {
  const { refreshing, refreshWorkspace } = useWorkspace();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pullDistance, setPullDistance] = useState(0);
  const pullDistanceRef = useRef(0);
  const refreshingRef = useRef(refreshing);
  refreshingRef.current = refreshing;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let tracking = false;
    let locked = false;
    let startX = 0;
    let startY = 0;

    const reset = () => {
      tracking = false;
      locked = false;
      pullDistanceRef.current = 0;
      setPullDistance(0);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (refreshingRef.current || e.touches.length !== 1) return;
      if (document.querySelector('.modal-backdrop')) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target?.closest('input, textarea, select, [contenteditable="true"], [draggable="true"]')) return;
      if (hasScrolledAncestor(e.target, el)) return;

      tracking = true;
      locked = false;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!tracking || refreshingRef.current || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      if (!locked) {
        if (Math.abs(dx) > Math.abs(dy) || dy < 8) {
          if (Math.abs(dx) > 10 || dy < -4) {
            tracking = false;
          }
          return;
        }
        if (hasScrolledAncestor(e.target, el)) {
          tracking = false;
          return;
        }
        locked = true;
      }

      if (dy <= 0) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
        return;
      }

      const damped = Math.min(MAX_PULL, Math.round(dy * 0.45));
      pullDistanceRef.current = damped;
      setPullDistance(damped);
    };

    const onTouchEnd = () => {
      if (!tracking) return;
      const shouldRefresh = locked && pullDistanceRef.current >= PULL_THRESHOLD && !refreshingRef.current;
      reset();
      if (shouldRefresh) {
        void refreshWorkspace({ silent: false });
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', reset, { passive: true });

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', reset);
    };
  }, [refreshWorkspace]);

  const visible = refreshing || pullDistance > 6;
  const ready = pullDistance >= PULL_THRESHOLD;
  const indicatorY = refreshing ? 14 : Math.max(-40, pullDistance - 38);
  const progress = Math.min(1, pullDistance / PULL_THRESHOLD);

  return (
    <div ref={containerRef} className="ptr-container">
      <div
        className={`ptr-pill ${visible ? 'visible' : ''} ${refreshing ? 'refreshing' : ''} ${ready ? 'ready' : ''}`}
        style={{
          transform: `translate(-50%, ${indicatorY}px)`,
          opacity: refreshing ? 1 : Math.min(1, progress * 1.15)
        }}
        aria-live="polite"
        aria-hidden={!visible}
      >
        <RefreshCw
          size={14}
          className={refreshing ? 'ptr-spin' : ''}
          style={refreshing ? undefined : { transform: `rotate(${Math.round(progress * 180)}deg)` }}
          aria-hidden="true"
        />
        <span>{refreshing ? 'Atualizando...' : ready ? 'Solte para atualizar' : 'Puxe para atualizar'}</span>
      </div>
      {children}
    </div>
  );
}
