import type { ReactNode, PointerEvent as ReactPointerEvent } from 'react';
import { useRef } from 'react';

interface MagicCardProps {
  children: ReactNode;
  className?: string;
  intensity?: number;
}

export function MagicCard({ children, className = '', intensity = 5 }: MagicCardProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  const handleMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const ry = (px - 0.5) * intensity * 2;
    const rx = (0.5 - py) * intensity * 2;
    el.style.setProperty('--hp-rx', `${rx.toFixed(2)}deg`);
    el.style.setProperty('--hp-ry', `${ry.toFixed(2)}deg`);
    el.style.setProperty('--hp-mx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--hp-my', `${(py * 100).toFixed(1)}%`);
  };

  const handleLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--hp-rx', '0deg');
    el.style.setProperty('--hp-ry', '0deg');
  };

  return (
    <div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={`hp-tilt-card ${className}`}
    >
      <div className="hp-tilt-sheen" aria-hidden="true" />
      {children}
    </div>
  );
}
