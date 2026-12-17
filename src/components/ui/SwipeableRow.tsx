import { useMemo, useRef, useState } from 'react';

/**
 * Linha deslizável para ações móveis por gesto.
 *
 * Mantém o mesmo comportamento já validado em Tarefas:
 * - trava o eixo (vertical libera o scroll)
 * - só reconhece gesto quando o dedo começa a ir para a direção certa
 * - commit quando passa do limiar de commit, senão volta a zero
 * - supressão de clique após arrastar para não abrir o item sem querer
 * - área de ações fica inativa (inert) quando fechada
 */
export interface SwipeableRowProps {
  /** Conteúdo da linha (card, etc.) */
  children: React.ReactNode;
  /** Botões de ação que aparecem ao deslizar para a esquerda (perigo / destrutivo) */
  leftActions?: React.ReactNode;
  /** Botões de ação que aparecem ao deslizar para a direita (positivo) */
  rightActions?: React.ReactNode;
  /** Largura de cada botão de ação em px (padrão 74) */
  actionWidth?: number;
  /** Largura total da área de ações em px (padrão: actionWidth × número de lados com ações).
   *  Passe explicitamente quando houver mais de um botão por lado (ex.: 2 botões × 74 = 148). */
  maxOffset?: number;
  /** Limiar de commit em px (padrão 64) */
  commitThreshold?: number;
}

export function SwipeableRow({
  children,
  leftActions,
  rightActions,
  actionWidth = 74,
  maxOffset,
  commitThreshold = 64
}: SwipeableRowProps) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const lockedRef = useRef(false);
  const suppressClickRef = useRef(false);

  const totalWidth = useMemo(() => {
    if (maxOffset != null) return maxOffset;
    const sides = [Boolean(leftActions), Boolean(rightActions)].filter(Boolean).length;
    return actionWidth * sides;
  }, [actionWidth, leftActions, rightActions, maxOffset]);

  return (
    <div className="swipe-row-wrap">
      {/* Ações reveladas por swipe para a ESQUERDA ficam ATRÁS à direita
          (o conteúdo desliza para a esquerda, expondo o lado direito). */}
      {leftActions && (
        <div
          className="swipe-row-actions mobile-only"
          inert={offset === 0}
          style={{ right: 0, left: 'auto' }}
        >
          {leftActions}
        </div>
      )}
      {/* Ações reveladas por swipe para a DIREITA ficam ATRÁS à esquerda. */}
      {rightActions && (
        <div
          className="swipe-row-actions mobile-only"
          inert={offset === 0}
          style={{ left: 0, right: 'auto' }}
        >
          {rightActions}
        </div>
      )}
      <div
        className={`swipe-row-content ${dragging ? 'is-dragging' : ''}`}
        style={{ transform: offset ? `translateX(${offset}px)` : undefined }}
        onClickCapture={(e) => {
          if (suppressClickRef.current) {
            e.preventDefault();
            e.stopPropagation();
            suppressClickRef.current = false;
          } else if (offset !== 0) {
            e.preventDefault();
            e.stopPropagation();
            setOffset(0);
          }
        }}
        onTouchStart={(e) => {
          if (e.touches.length !== 1) return;
          startXRef.current = e.touches[0].clientX;
          startYRef.current = e.touches[0].clientY;
          lockedRef.current = false;
          setDragging(false);
        }}
        onTouchMove={(e) => {
          if (startXRef.current === null || startYRef.current === null) return;
          const dx = e.touches[0].clientX - startXRef.current;
          const dy = e.touches[0].clientY - startYRef.current;
          if (!lockedRef.current && Math.abs(dy) > Math.abs(dx)) {
            startXRef.current = null;
            return;
          }
          if (dx < -10 && leftActions) {
            lockedRef.current = true;
            setDragging(true);
            setOffset(Math.max(-totalWidth, dx));
          } else if (offset < 0 && dx > 10 && leftActions) {
            lockedRef.current = true;
            setDragging(true);
            setOffset(Math.min(0, -totalWidth + dx));
          } else if (dx > 10 && rightActions) {
            lockedRef.current = true;
            setDragging(true);
            setOffset(Math.min(totalWidth, dx));
          } else if (offset > 0 && dx < -10 && rightActions) {
            lockedRef.current = true;
            setDragging(true);
            setOffset(Math.max(0, totalWidth + dx));
          }
        }}
        onTouchEnd={() => {
          const wasDragged = lockedRef.current;
          startXRef.current = null;
          startYRef.current = null;
          lockedRef.current = false;
          setDragging(false);
          if (wasDragged) {
            suppressClickRef.current = true;
            window.setTimeout(() => {
              suppressClickRef.current = false;
            }, 60);
          }
          setOffset((cur) => {
            if (cur < -commitThreshold && leftActions) return -totalWidth;
            if (cur > commitThreshold && rightActions) return totalWidth;
            return 0;
          });
        }}
        onTouchCancel={() => {
          startXRef.current = null;
          startYRef.current = null;
          lockedRef.current = false;
          setDragging(false);
          setOffset(0);
        }}
      >
        {children}
      </div>
    </div>
  );
}
