'use client';

import Link from 'next/link';
import { ExternalLink, X } from 'lucide-react';
import { StatusPill } from './status-pill';
import { agoEpoch, num, truncate } from '../lib/format';

export interface InspectorDot {
  id: string;
  lat: number;
  lng: number;
  kind: 'comment' | 'review' | 'hiring';
  label: string;
  platform: string;
  score?: number;
  pin_code?: string | null;
  company?: string | null;
  entity_id?: string;
  source_url?: string;
  summary?: string;
  captured_at?: number;
}

/**
 * The dot is a claim, so the inspector shows the evidence with it: the platform, the score the
 * matcher gave, where it was geocoded from, and the link the text was read at.
 */
export function DotInspector({ dot, onClose }: { dot: InspectorDot; onClose: () => void }) {
  return (
    <div className="kk-inspector right-3 top-3 p-3" role="dialog" aria-label="Signal detail">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-parchment">{dot.label}</p>
          <p className="kk-num text-2xs text-faint">
            {dot.platform} · {dot.kind}
            {dot.company ? ` · ${dot.company}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="shrink-0 rounded-[var(--radius-sm)] p-1 text-muted hover:bg-obsidian-800 hover:text-parchment"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      </div>

      <dl className="mt-3 space-y-1.5 text-sm">
        <Line label="Score" value={dot.score === undefined ? '—' : <StatusPill value={dot.score >= 70 ? 'yes' : dot.score >= 40 ? 'review' : 'no'} label={num(dot.score)} />} />
        <Line label="PIN" value={dot.pin_code || '—'} mono />
        <Line label="Coords" value={`${dot.lat.toFixed(3)}, ${dot.lng.toFixed(3)}`} mono />
        <Line label="Captured" value={dot.captured_at ? agoEpoch(dot.captured_at) : 'live'} />
      </dl>

      {dot.summary ? <p className="mt-2 text-2xs text-parchment-dim">{truncate(dot.summary, 220)}</p> : null}

      <div className="mt-3 flex flex-wrap items-center gap-3">
        {dot.source_url ? (
          <a
            href={dot.source_url}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1 text-2xs text-gold-300 hover:text-parchment"
          >
            Read the source
            <ExternalLink className="size-3" aria-hidden />
          </a>
        ) : null}
        <Link href="/leads" className="text-2xs text-muted underline hover:text-parchment">
          Open in the matrix
        </Link>
      </div>
    </div>
  );
}

function Line({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className={`min-w-0 break-words text-right text-parchment-dim ${mono ? 'kk-num' : ''}`}>{value}</dd>
    </div>
  );
}
