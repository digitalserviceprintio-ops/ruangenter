import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';

interface BlobSpec {
  id: number;
  startX: number;
  startY: number;
  size: number;
}

const MELT_BLOBS: BlobSpec[] = [
  { id: 0, startX: -32, startY: -26, size: 175 },
  { id: 1, startX: 30, startY: -22, size: 185 },
  { id: 2, startX: -34, startY: 6, size: 155 },
  { id: 3, startX: 28, startY: 8, size: 165 },
  { id: 4, startX: -18, startY: 30, size: 160 },
  { id: 5, startX: 18, startY: 32, size: 155 },
  { id: 6, startX: 0, startY: -4, size: 205 },
];

/**
 * GSAP "Melt Together, Then Split Again" page transition wrapper.
 * When `routeKey` changes, outgoing glass cards pull inward and dissolve into
 * a gooey SVG metaball liquid pool, then split back apart as the new page's
 * glass cards unfurl into place.
 */
export function MeltPageTransition({
  routeKey,
  children,
}: {
  routeKey: string;
  children: React.ReactNode;
}) {
  const [displayedKey, setDisplayedKey] = useState(routeKey);
  const [displayedChildren, setDisplayedChildren] = useState<React.ReactNode>(children);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const blobRefs = useRef<(HTMLDivElement | null)[]>([]);
  const activeTlRef = useRef<gsap.core.Timeline | null>(null);
  const latestChildrenRef = useRef(children);
  const latestKeyRef = useRef(routeKey);
  const prevRouteRef = useRef(routeKey);
  const splitPendingRef = useRef(false);

  latestChildrenRef.current = children;
  latestKeyRef.current = routeKey;

  // Keep current page live when React state updates on the SAME route (no melt needed)
  useEffect(() => {
    if (routeKey === displayedKey) {
      setDisplayedChildren(children);
    }
  }, [children, routeKey, displayedKey]);

  // Initial graceful split-in entrance when workspace mounts
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const cards = stage.querySelectorAll<HTMLElement>('[data-glass-card]');
    if (!cards.length) return;

    gsap.fromTo(
      cards,
      { opacity: 0, y: 20, scale: 0.94 },
      {
        opacity: 1,
        y: 0,
        scale: 1,
        duration: 0.55,
        stagger: 0.032,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      }
    );
  }, []);

  // After React commits the swapped incoming route, unfurl its glass cards from the split pool
  useLayoutEffect(() => {
    if (!splitPendingRef.current) return;
    splitPendingRef.current = false;

    const stage = stageRef.current;
    if (!stage) return;
    const incomingCards = stage.querySelectorAll<HTMLElement>('[data-glass-card]');
    if (!incomingCards.length) return;

    gsap.fromTo(
      incomingCards,
      {
        scale: 0.86,
        y: 22,
        opacity: 0,
        filter: 'blur(8px)',
      },
      {
        scale: 1,
        y: 0,
        opacity: 1,
        filter: 'blur(0px)',
        duration: 0.5,
        stagger: { amount: 0.14, from: 'center' },
        ease: 'power3.out',
        clearProps: 'transform,opacity,filter',
      }
    );
  }, [displayedKey]);

  // Trigger real melt-together -> swap -> split-apart transition when routeKey changes
  useEffect(() => {
    if (routeKey === prevRouteRef.current) return;
    prevRouteRef.current = routeKey;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setDisplayedKey(routeKey);
      setDisplayedChildren(latestChildrenRef.current);
      return;
    }

    activeTlRef.current?.kill();

    const stage = stageRef.current;
    const overlay = overlayRef.current;
    const blobs = blobRefs.current.filter((b): b is HTMLDivElement => b !== null);
    if (!stage || !overlay || blobs.length === 0) {
      setDisplayedKey(routeKey);
      setDisplayedChildren(latestChildrenRef.current);
      return;
    }

    const outgoingCards = stage.querySelectorAll<HTMLElement>('[data-glass-card]');
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    blobs.forEach((blob, i) => {
      const spec = MELT_BLOBS[i];
      gsap.set(blob, {
        x: (spec.startX / 100) * vw * 0.72,
        y: (spec.startY / 100) * vh * 0.68,
        scale: 0.45,
        opacity: 0,
      });
    });

    gsap.set(overlay, { opacity: 1, pointerEvents: 'none', display: 'flex' });

    const tl = gsap.timeline({
      onComplete: () => {
        gsap.set(overlay, { opacity: 0, display: 'none' });
        activeTlRef.current = null;
      },
    });
    activeTlRef.current = tl;

    // Phase 1: MELT TOGETHER into one shimmering liquid glass pool
    if (outgoingCards.length > 0) {
      tl.to(
        outgoingCards,
        {
          scale: 0.88,
          y: 0,
          opacity: 0.08,
          filter: 'blur(8px)',
          duration: 0.28,
          stagger: { amount: 0.08, from: 'edges' },
          ease: 'power2.in',
        },
        0
      );
    }

    tl.to(
      blobs,
      {
        x: 0,
        y: 0,
        scale: 1.38,
        opacity: 0.94,
        duration: 0.3,
        ease: 'power3.inOut',
        stagger: { amount: 0.06, from: 'edges' },
      },
      0.02
    );

    // Swap page content cleanly right as liquid mass fuses together
    tl.add(() => {
      splitPendingRef.current = true;
      setDisplayedKey(latestKeyRef.current);
      setDisplayedChildren(latestChildrenRef.current);
    }, 0.31);

    // Phase 2: SPLIT APART back into flowing droplets around the incoming glass cards
    tl.to(
      blobs,
      {
        x: (i: number) => (MELT_BLOBS[i].startX / 100) * vw * 0.84,
        y: (i: number) => (MELT_BLOBS[i].startY / 100) * vh * 0.76,
        scale: 0.35,
        opacity: 0,
        duration: 0.48,
        ease: 'power3.out',
        stagger: { amount: 0.08, from: 'center' },
      },
      0.34
    );
  }, [routeKey]);

  // Cleanup only on component unmount
  useEffect(() => {
    return () => {
      activeTlRef.current?.kill();
    };
  }, []);

  return (
    <div className="relative">
      <div ref={stageRef} className="relative">
        {displayedChildren}
      </div>

      {/* SVG Gooey Metaball Liquid Glass Melt & Split Overlay */}
      <div
        ref={overlayRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-40 hidden items-center justify-center overflow-hidden no-print"
        style={{ filter: 'url(#liquid-goo-melt)' }}
      >
        {MELT_BLOBS.map((spec, i) => (
          <div
            key={spec.id}
            ref={(el) => {
              blobRefs.current[i] = el;
            }}
            className="absolute rounded-full"
            style={{
              width: spec.size,
              height: spec.size,
              background:
                'radial-gradient(circle at 32% 28%, rgba(255,255,255,0.92) 0%, rgba(186,230,253,0.78) 42%, rgba(14,116,144,0.52) 100%)',
              boxShadow:
                'inset 0 2px 10px rgba(255,255,255,0.95), inset 0 -6px 14px rgba(12,74,110,0.28)',
            }}
          />
        ))}
      </div>
    </div>
  );
}
