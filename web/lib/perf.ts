'use client';

import { useCallback, useEffect, useState } from 'react';

export type PerfTier = 'cinema' | 'balanced' | 'lite';

const KEY = 'astradesk.perf';
const ORDER: PerfTier[] = ['cinema', 'balanced', 'lite'];

function read(): PerfTier {
  if (typeof window === 'undefined') return 'cinema';
  const stored = window.localStorage.getItem(KEY);
  return stored === 'balanced' || stored === 'lite' || stored === 'cinema' ? stored : 'cinema';
}

/** Runs before anything reads `data-perf`, so the intro gate and the CSS gates agree on frame one. */
export function usePerfBootstrap(): void {
  useEffect(() => {
    document.documentElement.dataset.perf = read();
  }, []);
}

/** Read straight from storage, so a gate that mounts before the bootstrap still sees the real tier. */
export function currentTier(): PerfTier {
  return read();
}

/**
 * The tier is a real budget, not a preference: `lite` also skips the intro, so a 2-core box or a
 * slow link never pays for the cinema path. Mirrored onto `<html data-perf>` for the CSS gates.
 */
export function usePerfTier() {
  const [tier, setTier] = useState<PerfTier>('cinema');

  useEffect(() => {
    const next = read();
    setTier(next);
    document.documentElement.dataset.perf = next;
  }, []);

  const apply = useCallback((next: PerfTier) => {
    window.localStorage.setItem(KEY, next);
    document.documentElement.dataset.perf = next;
    setTier(next);
  }, []);

  const cycle = useCallback(() => {
    const next = ORDER[(ORDER.indexOf(read()) + 1) % ORDER.length] ?? 'cinema';
    apply(next);
    return next;
  }, [apply]);

  return { tier, apply, cycle };
}

export function introAlreadySeen(): boolean {
  if (typeof window === 'undefined') return true;
  return window.sessionStorage.getItem('astradesk.intro') === 'seen';
}

export function markIntroSeen(): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.setItem('astradesk.intro', 'seen');
}

export function forgetIntroSeen(): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem('astradesk.intro');
}
