import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';

/**
 * Hidden global SVG optical filter bank:
 * - #liquid-glass-refract: real displacement refraction bending the lake behind every card
 * - #liquid-glass-refract-soft: gentler lens curvature for dense data tables & header
 * - #liquid-goo-melt: metaball alpha-threshold filter for melt-together & split-apart transitions
 */
export function LiquidGlassFilters() {
  const turbMainRef = useRef<SVGFETurbulenceElement | null>(null);
  const turbSoftRef = useRef<SVGFETurbulenceElement | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const mainNode = turbMainRef.current;
    const softNode = turbSoftRef.current;
    if (!mainNode && !softNode) return;

    const state = { freqX: 0.011, freqY: 0.018 };
    const tween = gsap.to(state, {
      freqX: 0.017,
      freqY: 0.025,
      duration: 9,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
      onUpdate: () => {
        const val = `${state.freqX.toFixed(4)} ${state.freqY.toFixed(4)}`;
        if (mainNode) mainNode.setAttribute('baseFrequency', val);
        if (softNode) {
          softNode.setAttribute(
            'baseFrequency',
            `${(state.freqX * 0.85).toFixed(4)} ${(state.freqY * 0.85).toFixed(4)}`
          );
        }
      },
    });

    return () => {
      tween.kill();
    };
  }, []);

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none fixed w-0 h-0 overflow-hidden no-print"
      style={{ position: 'fixed', width: 0, height: 0 }}
    >
      <defs>
        {/* Strong optical refraction filter for liquid glass cards */}
        <filter
          id="liquid-glass-refract"
          x="-12%"
          y="-12%"
          width="124%"
          height="124%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            ref={turbMainRef}
            type="fractalNoise"
            baseFrequency="0.011 0.018"
            numOctaves="2"
            seed="7"
            result="rawNoise"
          />
          <feGaussianBlur in="rawNoise" stdDeviation="2.6" result="smoothWave" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="smoothWave"
            scale="22"
            xChannelSelector="R"
            yChannelSelector="G"
            result="refracted"
          />
        </filter>

        {/* Gentler optical lens curvature for header/nav/dark smoked cards */}
        <filter
          id="liquid-glass-refract-soft"
          x="-10%"
          y="-10%"
          width="120%"
          height="120%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            ref={turbSoftRef}
            type="fractalNoise"
            baseFrequency="0.009 0.015"
            numOctaves="2"
            seed="13"
            result="softNoise"
          />
          <feGaussianBlur in="softNoise" stdDeviation="3.2" result="softWave" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="softWave"
            scale="14"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>

        {/* Gooey metaball filter for real melt-together & split-apart page transitions */}
        <filter
          id="liquid-goo-melt"
          x="-20%"
          y="-20%"
          width="140%"
          height="140%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur in="SourceGraphic" stdDeviation="18" result="gooBlur" />
          <feColorMatrix
            in="gooBlur"
            type="matrix"
            values="
              1 0 0 0 0
              0 1 0 0 0
              0 0 1 0 0
              0 0 0 24 -10
            "
            result="gooSharp"
          />
          <feComposite in="SourceGraphic" in2="gooSharp" operator="atop" />
        </filter>
      </defs>
    </svg>
  );
}
