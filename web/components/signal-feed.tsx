'use client';

import { useQuery } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { api } from '../lib/api';
import { agoEpoch, hostOf, truncate } from '../lib/format';
import { StatusPill } from './status-pill';
import { Skeleton } from './ui/skeleton';

export function SignalFeed({ entityId, limit = 12 }: { entityId?: string; limit?: number }) {
  const query = useQuery({
    queryKey: ['signals', 'feed', entityId ?? 'all', limit],
    queryFn: () => api.signals.list({ entity_id: entityId, limit }),
    staleTime: 10_000,
  });

  if (query.isPending) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  const rows = query.data ?? [];
  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted">
        No signals captured yet. Add a rule on the signals screen and run a poll to fill this feed.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-[var(--color-obsidian-800)]">
      {rows.map((row) => (
        <li key={row.id} className="flex items-start gap-3 py-2.5">
          <StatusPill value={row.platform} label={row.platform} className="mt-0.5 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-parchment-dim">
              {row.excerpt ? truncate(row.excerpt, 160) : <span className="text-faint">no excerpt stored</span>}
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-2xs text-faint">
              <span>{row.kind}</span>
              <span>{agoEpoch(row.detected_at)}</span>
              {row.rule_id ? <span className="kk-num">rule {row.rule_id.slice(0, 10)}</span> : null}
            </p>
          </div>
          {row.source_url ? (
            <a
              href={row.source_url}
              target="_blank"
              rel="noreferrer noopener"
              className="mt-0.5 inline-flex items-center gap-1 text-2xs text-muted hover:text-gold-300"
            >
              {hostOf(row.source_url)}
              <ExternalLink className="size-3" aria-hidden />
            </a>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
