import { useCallback } from 'react';
import { useLongPress } from '../../utils/useLongPress';

export interface LongPressRowProps {
  children: React.ReactNode;
  onLongPress: () => void;
  delay?: number;
}

export function LongPressRow({ children, onLongPress, delay = 350 }: LongPressRowProps) {
  const { onPressStart, onPressMove, onPressEnd, onClickCapture, pressed } = useLongPress({
    delay,
    distanceThreshold: 10,
    onLongPress
  });

  return (
    <div
      onTouchStart={onPressStart}
      onTouchMove={onPressMove}
      onTouchEnd={onPressEnd}
      onClickCapture={onClickCapture}
      style={{
        ...(pressed ? { opacity: 0.92 } : {})
      }}
    >
      {children}
    </div>
  );
}
