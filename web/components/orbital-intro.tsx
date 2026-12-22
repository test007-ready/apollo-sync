'use client';

import { useEffect, useRef, useState } from 'react';
import createGlobe, { type Arc, type Marker } from 'cobe';
import { currentTier, introAlreadySeen, markIntroSeen } from '../lib/perf';

/** Home ground first: Gwalior and Indore, then the two metros the collector watches. */
const GOLD: [number, number, number] = [0.898, 0.722, 0.294];
const ION: [number, number, number] = [0.22, 0.741, 0.973];
const TEAL: [number, number, number] = [0.106, 0.478, 0.471];

const MARKERS: Marker[] = [
  { location: [26.218, 78.182], size: 2.4, color: GOLD },
  { location: [22.7196, 75.8577], size: 2.0, color: GOLD },
  { location: [28.61, 77.23], size: 1.5, color: ION },
  { location: [19.076, 72.8777], size: 1.5, color: ION },
  { location: [12.9716, 77.5946], size: 1.5, color: TEAL },
];

const ARCS: Arc[] = [
  { from: [26.218, 78.182], to: [28.61, 77.23], color: GOLD },
  { from: [26.218, 78.182], to: [19.076, 72.8777], color: GOLD },
  { from: [22.7196, 75.8577], to: [12.9716, 77.5946], color: TEAL },
];

const DAWN_MS = 1200;
const BRAND_MS = 1400;
const EXIT_MS = 400;

/**
 * Orbital Dawn. One rAF drives the spin, three timers drive the phases, and the whole thing is gone —
 * with its WebGL context — before the console asks for data.
 */
export function OrbitalIntro({ onDone }: { onDone?: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<'dawn' | 'brand' | 'exit'>('dawn');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const side = Math.max(320, Math.min(window.innerWidth, window.innerHeight) * 0.72);
    let phi = 0;
    let frame = 0;
    const globe = createGlobe(canvas, {
      devicePixelRatio: Math.min(2, window.devicePixelRatio || 1),
      width: side,
      height: side,
      phi: 0,
      theta: 0.42,
      dark: 1,
      diffuse: 1.25,
      mapSamples: 12_000,
      mapBrightness: 5,
      baseColor: [0.043, 0.075, 0.141],
      markerColor: GOLD,
      glowColor: [0.106, 0.478, 0.471],
      markerElevation: 0.04,
      scale: 0.9,
      markers: MARKERS,
      arcs: ARCS,
    });

    // v2 has no render callback: the spin is our own rAF feeding `update`.
    const tick = () => {
      phi += 0.0035;
      globe.update({ phi });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    const timers = [
      window.setTimeout(() => setPhase('brand'), DAWN_MS),
      window.setTimeout(() => setPhase('exit'), DAWN_MS + BRAND_MS),
      window.setTimeout(() => {
        markIntroSeen();
        onDone?.();
      }, DAWN_MS + BRAND_MS + EXIT_MS),
    ];

    return () => {
      cancelAnimationFrame(frame);
      for (const timer of timers) window.clearTimeout(timer);
      globe.destroy();
    };
  }, [onDone]);

  return (
    <div
      className={`kk-intro ${phase === 'brand' ? 'kk-intro-brand-visible' : `kk-intro-${phase}`}`}
      role="presentation"
      onClick={() => {
        markIntroSeen();
        onDone?.();
      }}
    >
      <canvas ref={canvasRef} className="kk-intro-globe" aria-hidden />
      <div className="kk-intro-brand">
        <span className="kk-wordmark">ASTRADESK</span>
        <span className="kk-intro-note">by KALKI Intelligence</span>
      </div>
      <p className="kk-intro-skip">Click anywhere, or press Esc, to skip</p>
    </div>
  );
}

/**
 * The gate lives in the root layout so the globe covers the sign-in page too. `lite` and reduced
 * motion skip it outright — a machine that is already struggling should not pay for a spin-up.
 */
export function OrbitalIntroGate() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || currentTier() === 'lite' || introAlreadySeen()) return;
    setVisible(true);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        markIntroSeen();
        setVisible(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible]);

  if (!visible) return null;
  return <OrbitalIntro onDone={() => setVisible(false)} />;
}
