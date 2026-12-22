'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, ShieldCheck, X } from 'lucide-react';
import { api } from '../../../lib/api';
import { usePermission } from '../../../hooks/use-permission';
import { useRunner } from '../../../hooks/use-runner';
import { PageHeader, Panel } from '../../../components/page-header';
import { StatusPill } from '../../../components/status-pill';
import { Button } from '../../../components/ui/button';
import { TextInput } from '../../../components/ui/field';
import { CardSkeleton } from '../../../components/ui/skeleton';
import { agoEpoch, epochMs, num, shortId } from '../../../lib/format';
import type { TapRow } from '../../../types/api';

export default function TapsPage() {
  const { can, reason } = usePermission();
  const { run, pending } = useRunner();
  const [now, setNow] = useState(() => Date.now());
  const [notes, setNotes] = useState<Record<string, string>>({});

  const taps = useQuery({
    queryKey: ['taps', 'list'],
    queryFn: () => api.taps.list(100),
    refetchInterval: 15_000,
  });

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const rows = taps.data ?? [];
  const waiting = useMemo(() => rows.filter((tap) => tap.status === 'pending'), [rows]);
  const history = useMemo(() => rows.filter((tap) => tap.status !== 'pending'), [rows]);
  const canDecide = can('tap.approve');

  const decide = (tap: TapRow, verdict: 'approve' | 'reject') => {
    const why = (notes[tap.id] ?? '').trim();
    void run(() => (verdict === 'approve' ? api.taps.approve(tap.id, { reason: why }) : api.taps.reject(tap.id, { reason: why })), {
      pendingTitle: verdict === 'approve' ? 'Recording your approval' : 'Rejecting this request',
      success: verdict === 'approve' ? 'Approved. The capability is live for 60 seconds.' : 'Rejected.',
      invalidate: [['taps']],
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Approvals"
        blurb="Nothing leaves this workspace without your tap. An approval mints a capability bound to exactly this payload, and it dies 60 seconds later."
        meta={
          <>
            <span className="kk-label">{num(waiting.length)} waiting</span>
            <span className="kk-num text-2xs text-faint">{num(history.length)} decided</span>
          </>
        }
      />

      <Panel title="Waiting for your tap" hint="Oldest first. Approve or reject; a rejection needs no reason.">
        {taps.isPending ? (
          <CardSkeleton lines={4} />
        ) : waiting.length === 0 ? (
          <p className="text-sm text-muted">
            Nothing is waiting. A request appears here the moment an operator stages an outbound action.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--color-obsidian-800)]">
            {waiting.map((tap) => {
              const left = Math.max(0, Math.round(((epochMs(tap.expires_at) ?? 0) - now) / 1000));
              return (
                <li key={tap.id} className="space-y-2 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill value={tap.status} />
                    <span className="text-sm text-parchment">{tap.action}</span>
                    <span className="kk-num text-2xs text-faint">
                      {tap.method} {tap.path}
                    </span>
                    <span className="kk-num ml-auto text-2xs text-faint">{left}s left</span>
                  </div>
                  <p className="text-2xs text-muted">
                    lane {tap.lane} · {num(tap.size)} bytes · body {shortId(tap.body_hash, 10)} · asked by{' '}
                    {tap.requested_by ? shortId(tap.requested_by) : 'the platform'} · {agoEpoch(tap.created_at)}
                  </p>
                  {tap.note ? <p className="text-sm text-parchment-dim">{tap.note}</p> : null}

                  {canDecide ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <TextInput
                        value={notes[tap.id] ?? ''}
                        onChange={(event) => setNotes((current) => ({ ...current, [tap.id]: event.target.value }))}
                        placeholder="Reason (optional, recorded in the audit trail)"
                        className="h-8 max-w-md text-sm"
                        maxLength={200}
                      />
                      <Button
                        variant="primary"
                        size="sm"
                        icon={<Check className="size-3.5" aria-hidden />}
                        pending={pending}
                        onClick={() => decide(tap, 'approve')}
                      >
                        Approve
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        icon={<X className="size-3.5" aria-hidden />}
                        pending={pending}
                        onClick={() => decide(tap, 'reject')}
                      >
                        Reject
                      </Button>
                    </div>
                  ) : (
                    <p className="inline-flex items-center gap-1.5 text-2xs text-muted">
                      <ShieldCheck className="size-3.5 text-gold-500" aria-hidden />
                      {reason('tap.approve')}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel title="Decided" hint="Approved, rejected, consumed and expired requests.">
        {history.length === 0 ? (
          <p className="text-sm text-muted">No decisions recorded yet.</p>
        ) : (
          <ul className="divide-y divide-[var(--color-obsidian-800)]">
            {history.map((tap) => (
              <li key={tap.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <StatusPill value={tap.status} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-parchment">{tap.action}</p>
                  <p className="kk-num text-2xs text-muted">
                    {tap.method} {tap.path} · {agoEpoch(tap.created_at)}
                    {tap.decided_by ? ` · decided by ${shortId(tap.decided_by)}` : ''}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
