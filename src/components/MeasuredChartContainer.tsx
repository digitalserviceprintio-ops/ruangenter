import React, { useEffect, useRef, useState } from 'react';
import { ResponsiveContainer } from 'recharts';

interface MeasuredChartContainerProps {
  /** Fixed pixel height for the chart canvas. */
  height: number;
  className?: string;
  children: React.ReactElement;
}

/**
 * Safely measures its container width via ResizeObserver before mounting
 * Recharts' ResponsiveContainer with explicit positive pixel dimensions.
 * Prevents Recharts `width(0) and height(0)` warnings during initial layout,
 * GSAP scale/blur transitions, and mobile/desktop switches.
 */
export function MeasuredChartContainer({
  height,
  className = '',
  children,
}: MeasuredChartContainerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState<number>(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const measure = () => {
      const next = Math.floor(el.getBoundingClientRect().width);
      if (next > 0) {
        setWidth((prev) => (prev === next ? prev : next));
      }
    };

    // Measure on mount and next animation frame in case layout settles after mount
    measure();
    const raf = window.requestAnimationFrame(measure);

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => {
        window.cancelAnimationFrame(raf);
        window.removeEventListener('resize', measure);
      };
    }

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const next = Math.floor(entry.contentRect.width);
        if (next > 0) {
          setWidth((prev) => (prev === next ? prev : next));
        }
      }
    });
    observer.observe(el);

    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`w-full min-w-0 relative overflow-hidden ${className}`}
      style={{ height, minHeight: height }}
    >
      {width > 0 ? (
        <ResponsiveContainer width={width} height={height}>
          {children}
        </ResponsiveContainer>
      ) : (
        <div className="w-full h-full rounded-xl bg-slate-100/50 animate-pulse" aria-hidden="true" />
      )}
    </div>
  );
}
