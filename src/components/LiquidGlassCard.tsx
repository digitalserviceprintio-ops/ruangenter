import React, { useCallback, useRef } from 'react';

export type LiquidGlassVariant = 'light' | 'dark' | 'soft';

export interface LiquidGlassCardProps {
  children: React.ReactNode;
  className?: string;
  variant?: LiquidGlassVariant;
  interactive?: boolean;
  onClick?: () => void;
}

/**
 * Optical liquid-glass surface that bends the alpine lake behind it
 * and tracks pointer light position smoothly with zero React re-renders.
 */
export function LiquidGlassCard({
  children,
  className = '',
  variant = 'light',
  interactive = false,
  onClick,
}: LiquidGlassCardProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    el.style.setProperty('--mx', `${x.toFixed(1)}%`);
    el.style.setProperty('--my', `${y.toFixed(1)}%`);
    el.style.setProperty('--sheen-opacity', '1');
  }, []);

  const handlePointerLeave = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--sheen-opacity', '0');
  }, []);

  const variantCls =
    variant === 'dark'
      ? 'liquid-glass-dark'
      : variant === 'soft'
      ? 'liquid-glass-soft'
      : 'liquid-glass';

  return (
    <div
      ref={ref}
      data-glass-card=""
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={onClick}
      className={`${variantCls} ${interactive ? 'liquid-glass-hover cursor-pointer' : ''} rounded-2xl ${className}`}
    >
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}
