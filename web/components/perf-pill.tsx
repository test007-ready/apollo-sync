'use client';

import { Sparkles } from 'lucide-react';
import { clsx } from 'clsx';
import { usePerfTier, type PerfTier } from '../lib/perf';

const LABEL: Record<PerfTier, string> = {
  cinema: 'cinema',
  balanced: 'balanced',
  lite: 'lite',
};

const HINT: Record<PerfTier, string> = {
  cinema: 'Full motion: corona, beam, intro.',
  balanced: 'Loops slowed, intro kept once per session.',
  lite: 'No intro, no grain, no loops. Function only.',
};

/** Shift+P. The tier is stored locally: a slow machine should not have to ask twice. */
export function PerfPill({ className }: { className?: string }) {
  const { tier, cycle } = usePerfTier();
  return (
    <button
      type="button"
      onClick={() => cycle()}
      title={`${HINT[tier]} — Shift+P to change`}
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full border kk-hairline bg-obsidian-900 px-2 py-1 text-2xs text-muted transition-colors hover:text-parchment',
        className,
      )}
    >
      <Sparkles className="size-3" aria-hidden />
      <span className="kk-num">{LABEL[tier]}</span>
    </button>
  );
}
