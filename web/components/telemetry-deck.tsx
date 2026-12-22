'use client';

import { useQuery } from '@tanstack/react-query';
import { Activity, Database, Cpu, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { usePermission } from '../hooks/use-permission';
import { useKalkiSse } from '../hooks/use-kalki-sse';
import { Panel } from './page-header';
import { Odometer } from './odometer';
import { StatusPill } from './status-pill';
import { num } from '../lib/format';

function Tile({
  icon: Icon,
  label,
  value,
  note,
}: {
  icon: typeof Activity;
  label: string;
  value: number | string;
  note?: string;
}) {
  return (
    <div className="kk-inset flex items-start gap-3 px-3 py-3">
      <Icon className="mt-1 size-4 shrink-0 text-gold-300" aria-hidden />
      <div className="min-w-0">
        <p className="kk-label">{label}</p>
        <p className="kk-num text-xl leading-tight text-parchment">
          {typeof value === 'number' ? <Odometer value={value} /> : value}
        </p>
        {note ? <p className="truncate text-2xs text-muted">{note}</p> : null}
      </div>
    </div>
  );
}

/**
 * The resilience loop in one strip: what the gateway says, what the browser pool is doing, and what
 * is waiting on a tap. Every number is a live read — a stale tile would be worse than an empty one.
 */
export function SessionHealthTelemetryDeck() {
  const { can } = usePermission();
  const { state, counts } = useKalkiSse({ notify: false });

  const health = useQuery({ queryKey: ['ops', 'health'], queryFn: () => api.ops.health(), refetchInterval: 30_000 });
  const sessions = useQuery({
    queryKey: ['sessions', 'browser'],
    queryFn: () => api.sessions.list(),
    refetchInterval: 30_000,
    enabled: can('browser.control'),
  });
  const taps = useQuery({
    queryKey: ['taps', 'list'],
    queryFn: () => api.taps.list(100),
    staleTime: 15_000,
    enabled: can('tap.read'),
  });

  const rows = sessions.data ?? [];
  const live = rows.filter((row) => row.state === 'live').length;
  const pausedRows = rows.filter((row) => row.state === 'paused').length;
  const pendingTaps = (taps.data ?? []).filter((tap) => tap.status === 'pending').length;
  const limits = health.data?.limits ?? {};

  return (
    <Panel
      title="Telemetry"
      hint="Gateway, browser pool and approvals as the console sees them right now."
      right={health.data ? <StatusPill value={health.data.state} label={`gateway ${health.data.state}`} /> : null}
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile
          icon={Activity}
          label="Stream"
          value={state === 'open' ? 'live' : state}
          note={`${num(counts.signal_dot ?? 0)} dots · ${num(counts.new_consumer ?? 0)} consumers this view`}
        />
        <Tile icon={Cpu} label="Browser sessions" value={live} note={pausedRows ? `${pausedRows} paused` : 'none paused'} />
        <Tile icon={ShieldCheck} label="Approvals waiting" value={pendingTaps} note={pendingTaps ? 'nothing runs until you tap' : 'queue clear'} />
        <Tile
          icon={Database}
          label="Guardrails"
          value={typeof limits.daily_cap === 'number' ? limits.daily_cap : String(Object.keys(limits).length ? 'set' : '—')}
          note={Object.keys(limits).slice(0, 2).map((key) => `${key} ${String(limits[key])}`).join(' · ') || 'plan caps from the gateway'}
        />
      </div>
      {health.data ? (
        <p className="kk-num mt-3 text-2xs text-faint">
          build {health.data.version} · {Object.entries(health.data.checks).filter(([, v]) => v !== 'ok').length} checks not ok ·{' '}
          {Object.entries(health.data.checks).map(([k, v]) => `${k}:${v}`).slice(0, 6).join(' ')}
        </p>
      ) : null}
    </Panel>
  );
}
