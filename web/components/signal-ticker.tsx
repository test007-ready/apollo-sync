'use client';

import { useState } from 'react';
import { useKalkiSse } from '../hooks/use-kalki-sse';
import { StatusPill } from './status-pill';
import type { KalkiStreamEvent } from '../types/api';

const MAX_ROWS = 8;

function lineOf(event: KalkiStreamEvent): { title: string; note: string } {
  const d = event.data;
  switch (event.name) {
    case 'signal_dot':
      return {
        title: String(d.name ?? d.label ?? 'signal'),
        note: `${String(d.platform ?? '')} · ${String(d.signal_type ?? '')}`,
      };
    case 'new_consumer':
      return { title: String(d.name ?? 'consumer'), note: `score ${String(d.consumer_score ?? '—')}` };
    case 'tap_request':
      return { title: 'Approval requested', note: `${String(d.recipients ?? 1)} recipient(s)` };
    case 'session_alert':
      return { title: 'Collection session', note: String(d.message ?? d.state ?? '') };
    case 'job_update':
      return { title: `Job ${String(d.status ?? '')}`, note: `${String(d.kind ?? 'collection')} · ${String(d.done ?? 0)}/${String(d.total ?? '?')}` };
    default:
      return { title: event.name, note: '' };
  }
}

function clock(receivedAt: number): string {
  return new Date(receivedAt).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false });
}

function pillOf(state: string): 'live' | 'starting' | 'idle' {
  return state === 'open' ? 'live' : state === 'connecting' ? 'starting' : 'idle';
}

/** The arrivals this browser has actually seen since it opened — nothing is back-filled from a store. */
export function SignalArrivalTicker() {
  const [rows, setRows] = useState<KalkiStreamEvent[]>([]);
  const { state } = useKalkiSse({ notify: false, onEvent: (event) => setRows((prev) => [event, ...prev].slice(0, MAX_ROWS)) });

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <span className="kk-label">Arrivals</span>
        <StatusPill value={pillOf(state)} label={`stream ${state}`} />
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">Nothing has arrived on this channel yet. A poll pushes into it live.</p>
      ) : (
        <ul>
          {rows.map((event, index) => {
            const line = lineOf(event);
            return (
              <li
                key={`${event.name}-${event.received_at}-${index}`}
                className="kk-ticker-row flex items-baseline gap-2 border-b border-[var(--color-obsidian-800)] py-1.5 last:border-0"
              >
                <span className="kk-num shrink-0 text-2xs text-faint">{clock(event.received_at)}</span>
                <span className="min-w-0 flex-1 truncate text-sm text-parchment">{line.title}</span>
                <span className="kk-num shrink-0 text-2xs text-muted">{line.note}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
