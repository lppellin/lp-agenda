import { useCallback, useRef, useState } from 'react';

/**
 * Hook de pressionar longo para mobile.
 *
 * - Dispara `onLongPress` após ~350ms de toque contínuo
 * - Cancela se o dedo se mover mais de 10px (preserva scroll e swipe)
 * - Não dispara se o alvo for input, textarea, select ou botão
 *   (preserva interações nativas; Links NÃO bloqueiam — o card inteiro é clicável)
 * - Suprime o click sintético após o long press para o modal não abrir por baixo do sheet
 * - Retorna `pressed` para feedback visual de estado de pressão
 */
export interface UseLongPressOptions {
  delay?: number;            // ms antes de considerar long press (padrão 350)
  distanceThreshold?: number; // px de movimento que cancela o gesto (padrão 10)
  onLongPress?: () => void;
  onStartPress?: () => void; // chamado quando o toque começa (estado visual)
  onEndPress?: () => void;   // chamado quando o toque acaba
}

export function useLongPress({
  delay = 350,
  distanceThreshold = 10,
  onLongPress,
  onStartPress,
  onEndPress
}: UseLongPressOptions = {}) {
  const [pressed, setPressed] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const activeRef = useRef(false);
  const suppressClickRef = useRef(false);

  const clear = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    activeRef.current = false;
    startPosRef.current = null;
    setPressed(false);
  }, []);

  /** Links NÃO bloqueiam (o card é um Link). Botões e campos de formulário sim. */
  const isNativeInteractive = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') {
      return true;
    }
    if (target.closest('button, input, textarea, select, [contenteditable="true"]')) {
      return true;
    }
    return false;
  };

  const onPressStart = useCallback(
    (e: React.TouchEvent | React.MouseEvent | TouchEvent | MouseEvent) => {
      const touch = 'touches' in e ? e.touches[0] : e;
      const target = e.target as HTMLElement | null;

      if (!target || isNativeInteractive(target)) return;

      startPosRef.current = { x: touch.clientX, y: touch.clientY };
      activeRef.current = true;
      setPressed(true);
      onStartPress?.();

      timerRef.current = setTimeout(() => {
        if (!activeRef.current) return;
        setPressed(false);
        suppressClickRef.current = true;
        // limpa a supressão após um curto período para não bloquear cliques legítimos futuros
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 300);
        onLongPress?.();
      }, delay);
    },
    [delay, onLongPress, onStartPress]
  );

  const onPressMove = useCallback(
    (e: React.TouchEvent | TouchEvent) => {
      if (!activeRef.current || !startPosRef.current) return;
      const touch = 'touches' in e ? e.touches[0] : e;
      const dx = Math.abs(touch.clientX - startPosRef.current.x);
      const dy = Math.abs(touch.clientY - startPosRef.current.y);
      if (dx > distanceThreshold || dy > distanceThreshold) {
        clear();
      }
    },
    [distanceThreshold, clear]
  );

  const onPressEnd = useCallback(() => {
    clear();
    onEndPress?.();
  }, [clear, onEndPress]);

  /** Use como onClickCapture no wrapper para suprimir o click após long press. */
  const onClickCapture = useCallback((e: React.MouseEvent) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickRef.current = false;
    }
  }, []);

  return {
    pressed,
    onPressStart,
    onPressMove,
    onPressEnd,
    onClickCapture,
    clear
  };
}
