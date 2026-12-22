'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Plug, Unplug } from 'lucide-react';
import { api } from '../../../lib/api';
import { usePermission } from '../../../hooks/use-permission';
import { useRunner } from '../../../hooks/use-runner';
import { PageHeader, Panel } from '../../../components/page-header';
import { StatusPill } from '../../../components/status-pill';
import { Button } from '../../../components/ui/button';
import { CardSkeleton } from '../../../components/ui/skeleton';
import { agoEpoch, num } from '../../../lib/format';
import type { CapabilityName, ConnectStart } from '../../../types/api';

const LABELS: Record<CapabilityName, { title: string; note: string }> = {
  whatsapp_messaging: {
    title: 'WhatsApp',
    note: 'One-click connect through the hosted, white-labelled onboarding. The number is read from the provider, never typed here.',
  },
  email_smtp: { title: 'Email (SMTP)', note: 'Your own sending key for the email lane.' },
  cold_outreach: { title: 'Cold outreach', note: 'The mailbox cold email is sent from, capped at 100 a day.' },
  crm_sync: { title: 'CRM', note: 'The token the sync lane reads and writes with.' },
  calendar: { title: 'Calendar', note: 'Meeting booking for qualified leads.' },
  payments: { title: 'Payments', note: 'Read-only payment status for revenue reporting.' },
  social_read: { title: 'Social read', note: 'Platform keys the collector reads public pages with.' },
};

export default function ConnectPage() {
  return (
    <Suspense fallback={<CardSkeleton lines={6} />}>
      <ConnectSurface />
    </Suspense>
  );
}

function ConnectSurface() {
  const params = useSearchParams();
  const { role } = usePermission();
  const { run, pending } = useRunner();
  const [handoff, setHandoff] = useState<ConnectStart | null>(null);

  const state = useQuery({ queryKey: ['connect', 'state'], queryFn: () => api.connect.state(), staleTime: 15_000 });
  const isFounder = role === 'founder';
  const outcome = params.get('connect');
  const reason = params.get('reason');
  const returned = params.get('capability');

  const start = (capability: CapabilityName) => {
    setHandoff(null);
    void run(
      async () => {
        const started = await api.connect.start(capability, '/connect');
        setHandoff(started);
        if (started.authorize_url) window.location.assign(started.authorize_url);
        return started;
      },
      {
        pendingTitle: 'Starting the connect handshake',
        success: 'Handshake stored. Finish it in the browser.',
        invalidate: [['connect']],
      },
    );
  };

  const revoke = (capability: CapabilityName) =>
    void run(() => api.connect.revoke(capability), {
      pendingTitle: 'Revoking this lane',
      success: 'Revoked. The credential row stays as the record of what was live.',
      invalidate: [['connect']],
    });

  const capabilities = state.data?.capabilities ?? [];
  const binding = state.data?.binding ?? null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Connect"
        blurb="One button over every back end. Connecting is an authorisation you perform in a browser — nothing here publishes, sends or spends."
        meta={<span className="kk-label">{capabilities.filter((c) => c.connected).length} connected</span>}
      />

      {outcome ? (
        <section
          className={`kk-panel border px-4 py-3 text-sm ${
            outcome === 'connected' ? 'border-verdict-yes/40 text-verdict-yes' : 'border-verdict-no/40 text-verdict-no'
          }`}
        >
          {outcome === 'connected'
            ? `${LABELS[returned as CapabilityName]?.title ?? returned ?? 'The lane'} is connected. The credential was sealed and the account was read back from the provider.`
            : outcome === 'expired'
              ? 'That handshake expired before it finished. Start it again.'
              : `The handshake did not complete${reason ? `: ${reason.replace(/_/g, ' ')}` : ''}. Nothing was stored.`}
        </section>
      ) : null}

      {handoff && !handoff.authorize_url ? (
        <section className="kk-panel border-gold-600/50 px-4 py-3">
          <p className="text-sm text-parchment">{handoff.handoff.missing}</p>
          <p className="mt-1 text-2xs text-muted">{handoff.handoff.next_step}</p>
        </section>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title="Capabilities" hint="Every lane in the registry, including the ones this build cannot connect yet.">
          {state.isPending ? (
            <CardSkeleton lines={5} />
          ) : (
            <ul className="divide-y divide-[var(--color-obsidian-800)]">
              {capabilities.map((item) => {
                const meta = LABELS[item.capability] ?? { title: item.capability, note: '' };
                return (
                  <li key={item.capability} className="flex flex-wrap items-start gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm text-parchment">{meta.title}</p>
                        {item.connected ? <StatusPill value="active" label="Connected" /> : null}
                        {item.state ? <StatusPill value={item.state} label={`flow ${item.state}`} /> : null}
                        {!item.implemented ? <StatusPill value="idle" label="Not in this build" /> : null}
                      </div>
                      <p className="mt-1 text-2xs text-muted">{meta.note}</p>
                      {item.credential ? (
                        <p className="kk-num mt-1 text-2xs text-faint">
                          {item.credential.label ?? item.credential.id} · v{num(item.credential.version)} ·{' '}
                          {agoEpoch(item.credential.created_at)}
                        </p>
                      ) : null}
                      {item.flow?.failure_code ? (
                        <p className="mt-1 text-2xs text-verdict-no">last failure: {item.flow.failure_code}</p>
                      ) : null}
                    </div>
                    {isFounder ? (
                      <div className="flex items-center gap-2">
                        {item.implemented ? (
                          <Button
                            size="sm"
                            variant="primary"
                            icon={<Plug className="size-3.5" aria-hidden />}
                            pending={pending}
                            onClick={() => start(item.capability)}
                          >
                            {item.connected ? 'Reconnect' : 'Connect'}
                          </Button>
                        ) : null}
                        {item.connected || item.flow ? (
                          <Button
                            size="sm"
                            variant="danger"
                            icon={<Unplug className="size-3.5" aria-hidden />}
                            pending={pending}
                            onClick={() => revoke(item.capability)}
                          >
                            Revoke
                          </Button>
                        ) : null}
                      </div>
                    ) : (
                      <p className="text-2xs text-muted">Only an owner can connect or revoke a lane.</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <div className="space-y-4">
          <Panel title="WhatsApp number" hint="Read back from the provider's own record.">
            {!binding ? (
              <p className="text-sm text-muted">
                No number is bound yet. Connect WhatsApp and the binding is written from the account the provider
                returns — never from anything typed here.
              </p>
            ) : (
              <dl className="space-y-2 text-sm">
                <Row label="Number" value={binding.phone_tail ? `…${binding.phone_tail}` : '—'} mono />
                <Row label="Display name" value={binding.display_name || '—'} />
                <Row label="Status" value={<StatusPill value={binding.status} />} />
                <Row label="Business" value={binding.verified_business ? 'verified' : 'not verified'} />
                <Row label="Quality" value={binding.quality_rating || '—'} />
                <Row label="Daily limit" value={binding.limit_daily === null ? '—' : num(binding.limit_daily)} mono />
                <Row label="Webhook" value={binding.webhook_state || '—'} />
                {binding.last_error_code ? <Row label="Last error" value={binding.last_error_code} /> : null}
                <Row label="Connected" value={agoEpoch(binding.connected_at)} />
                <div className="pt-1">
                  <p className="text-2xs text-muted">{binding.verification}</p>
                </div>
              </dl>
            )}
          </Panel>

          {handoff?.authorize_url ? (
            <Panel title="Finish in the browser" hint="This link is single use and expires.">
              <a
                href={handoff.authorize_url}
                className="inline-flex items-center gap-1.5 text-sm text-gold-300 hover:text-parchment"
              >
                Continue to the provider
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
              <p className="mt-2 text-2xs text-muted">
                You will be sent back to this page. Nothing is stored until the provider answers.
              </p>
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className={`min-w-0 break-words text-right text-parchment-dim ${mono ? 'kk-num' : ''}`}>{value}</dd>
    </div>
  );
}
