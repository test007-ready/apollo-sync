'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Radio, ShieldCheck } from 'lucide-react';
import { api } from '../../lib/api';
import { usePermission, useSession } from '../../hooks/use-permission';
import { useRunner } from '../../hooks/use-runner';
import { useKalkiSse } from '../../hooks/use-kalki-sse';
import { useHotkeys } from '../../hooks/use-hotkeys';
import { Odometer } from '../../components/odometer';
import { PageHeader, Panel } from '../../components/page-header';
import { SessionHealthTelemetryDeck } from '../../components/telemetry-deck';
import { SignalArrivalTicker } from '../../components/signal-ticker';
import { SignalFeed } from '../../components/signal-feed';
import { StatusPill } from '../../components/status-pill';
import { Button } from '../../components/ui/button';
import { CardSkeleton } from '../../components/ui/skeleton';
import { num } from '../../lib/format';

export default function OverviewPage() {
  const { me } = useSession();
  const { can } = usePermission();
  const { run, pending } = useRunner();
  const { state } = useKalkiSse({ enabled: true, notify: false });

  const health = useQuery({ queryKey: ['ops', 'health'], queryFn: () => api.ops.health(), staleTime: 30_000 });
  const leads = useQuery({
    queryKey: ['leads', 'count'],
    queryFn: () => api.leads.search({ limit: 1 }),
    staleTime: 30_000,
  });
  const consumers = useQuery({
    queryKey: ['leads', 'count', 'consumer'],
    queryFn: () => api.leads.search({ limit: 1, entity_role: 'consumer' }),
    staleTime: 30_000,
  });
  const map = useQuery({ queryKey: ['map', 'india'], queryFn: () => api.map.india({ limit: 500 }), staleTime: 60_000 });
  const taps = useQuery({
    queryKey: ['taps', 'list'],
    queryFn: () => api.taps.list(100),
    staleTime: 15_000,
    enabled: can('tap.read'),
  });

  const pendingTaps = (taps.data ?? []).filter((tap) => tap.status === 'pending').length;

  const startPoll = () =>
    run(() => api.signals.pollNow({}), {
      pendingTitle: 'Starting a collection pass',
      success: 'Collection job queued. Watch the stream for progress.',
      invalidate: [['signals']],
    });
  useHotkeys({ r: () => void startPoll() }, can('signal.poll'));

  return (
    <div className="space-y-5">
      <PageHeader
        title={me?.org_name ?? 'Workspace'}
        blurb="Everything the collector found for this workspace, with the evidence attached and the approvals waiting on you."
        meta={
          <>
            <span className="kk-label">stream {state}</span>
            {health.data ? <StatusPill value={health.data.state} /> : null}
            {health.data ? <span className="kk-num text-2xs text-faint">build {health.data.version}</span> : null}
          </>
        }
        actions={
          <>
            {can('signal.poll') ? (
              <Button
                variant="outline"
                size="sm"
                icon={<Radio className="size-3.5" aria-hidden />}
                pending={pending}
                onClick={() => void startPoll()}
              >
                Run poll now
                <kbd className="kk-num ml-1.5 text-2xs text-faint">R</kbd>
              </Button>
            ) : null}
            <Link href="/taps">
              <Button variant="primary" size="sm" icon={<ShieldCheck className="size-3.5" aria-hidden />}>
                Approvals{pendingTaps ? ` · ${pendingTaps}` : ''}
              </Button>
            </Link>
          </>
        }
      />

      <SessionHealthTelemetryDeck />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Leads in workspace" value={leads.data?.total ?? 0} hint="Every entity the collector resolved" />
        <Kpi label="Consumers" value={consumers.data?.total ?? 0} hint="Entity role: consumer" />
        <Kpi
          label="Districts with leads"
          value={map.data?.pins.length ?? 0}
          hint={map.data ? `${num(map.data.total_leads)} leads mapped` : 'Map payload loading'}
        />
        <Kpi label="Approvals waiting" value={pendingTaps} hint="Nothing sends until you tap" tone={pendingTaps ? 'gold' : undefined} />
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel
          title="Latest signals"
          hint="Straight from the collector, newest first."
          right={
            <Link href="/signals" className="inline-flex items-center gap-1 text-2xs text-muted hover:text-gold-300">
              All signals
              <ArrowUpRight className="size-3" aria-hidden />
            </Link>
          }
        >
          <SignalFeed limit={10} />
        </Panel>

        <div className="space-y-4">
          <Panel title="Arrivals" hint="What this browser has received since it opened.">
            <SignalArrivalTicker />
          </Panel>

          <Panel title="Platform health" hint="Read from the gateway, not cached.">
            {health.isPending ? (
              <CardSkeleton lines={3} />
            ) : health.data ? (
              <dl className="space-y-2 text-sm">
                {Object.entries(health.data.checks).map(([name, value]) => (
                  <div key={name} className="flex items-center justify-between gap-3">
                    <dt className="text-muted">{name}</dt>
                    <dd>
                      <StatusPill value={String(value)} />
                    </dd>
                  </div>
                ))}
                {Object.entries(health.data.limits).length ? (
                  <div className="pt-2">
                    <p className="kk-label">Limits</p>
                    <ul className="mt-1 space-y-1">
                      {Object.entries(health.data.limits).map(([name, value]) => (
                        <li key={name} className="flex items-center justify-between gap-3 text-2xs">
                          <span className="text-muted">{name}</span>
                          <span className="kk-num text-parchment-dim">{String(value)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </dl>
            ) : (
              <p className="text-sm text-muted">Health is not readable right now.</p>
            )}
          </Panel>

          <Panel title="Where to go next" hint="The three loops that move revenue.">
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/leads" className="text-parchment-dim hover:text-gold-300">
                  Triage the lead matrix →
                </Link>
              </li>
              <li>
                <Link href="/map" className="text-parchment-dim hover:text-gold-300">
                  Watch the live India radar →
                </Link>
              </li>
              <li>
                <Link href="/signals" className="text-parchment-dim hover:text-gold-300">
                  Tune what the collector looks for →
                </Link>
              </li>
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Kpi({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: number;
  hint: string;
  tone?: 'gold';
}) {
  return (
    <article className="kk-panel p-4">
      <p className="kk-label">{label}</p>
      <p className={`mt-1.5 text-3xl ${tone === 'gold' ? 'text-gold-300' : 'text-parchment'}`}>
        <Odometer value={value} />
      </p>
      <p className="mt-1 text-2xs text-muted">{hint}</p>
    </article>
  );
}
