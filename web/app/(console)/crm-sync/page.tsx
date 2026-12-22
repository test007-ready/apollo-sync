'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { RefreshCcwDot, ShieldCheck } from 'lucide-react';
import { ApiError, api } from '../../../lib/api';
import { usePermission } from '../../../hooks/use-permission';
import { useRunner } from '../../../hooks/use-runner';
import { PageHeader, Panel } from '../../../components/page-header';
import { StatusPill } from '../../../components/status-pill';
import { Button } from '../../../components/ui/button';
import { Field, Select, TextInput, Toggle } from '../../../components/ui/field';
import { CardSkeleton } from '../../../components/ui/skeleton';
import { agoEpoch, clockEpoch, num, shortId } from '../../../lib/format';

const WINDOWS = [
  { label: 'Last 24 hours', hours: 24 },
  { label: 'Last 7 days', hours: 24 * 7 },
  { label: 'Last 30 days', hours: 24 * 30 },
];

export default function CrmSyncPage() {
  const { can, role } = usePermission();
  const { run, pending } = useRunner();
  const [hours, setHours] = useState(24);
  const [scope, setScope] = useState<'all' | 'leads' | 'mirror'>('leads');
  const [dryRun, setDryRun] = useState(true);
  const [limit, setLimit] = useState(200);
  const [stagedTap, setStagedTap] = useState<string | null>(null);

  const since = Math.floor(Date.now() / 1000) - hours * 3600;

  const status = useQuery({ queryKey: ['crm', 'status'], queryFn: () => api.crm.status(), staleTime: 30_000 });
  const changes = useQuery({
    queryKey: ['crm', 'changes', since, limit],
    queryFn: () => api.crm.changes({ since, limit }),
    staleTime: 30_000,
  });

  const statusEntries = Object.entries(status.data ?? {}).filter(([, value]) => typeof value !== 'object');
  const canSync = can('crm.sync');
  const canReconcile = role === 'founder';

  const reconcile = () => {
    setStagedTap(null);
    void run(
      async () => {
        try {
          return await api.crm.reconcile({ scope, dry_run: dryRun });
        } catch (error) {
          if (error instanceof ApiError && error.code === 'tap_required') {
            const id = (error.details as { tap_id?: string } | null)?.tap_id;
            setStagedTap(id ?? 'staged');
          }
          throw error;
        }
      },
      {
        pendingTitle: dryRun ? 'Running a dry reconcile' : 'Reconciling with the CRM',
        success: dryRun ? 'Dry run queued. Nothing was written to the CRM.' : 'Reconcile queued.',
        invalidate: [['crm']],
      },
    );
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="CRM sync"
        blurb="The link to your CRM, what it changed, and the two jobs that keep the two systems honest."
        meta={
          <>
            <span className="kk-label">link {String(status.data?.state ?? status.data?.ok ?? 'unknown')}</span>
            <span className="kk-num text-2xs text-faint">{num(changes.data?.count ?? 0)} changes in window</span>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Panel title="Link status" hint="One cheap upstream probe, read live.">
            {status.isPending ? (
              <CardSkeleton lines={3} />
            ) : statusEntries.length === 0 ? (
              <p className="text-sm text-muted">The gateway returned no status fields for this link.</p>
            ) : (
              <dl className="space-y-2 text-sm">
                {statusEntries.map(([name, value]) => (
                  <div key={name} className="flex items-center justify-between gap-3">
                    <dt className="text-muted">{name.replace(/_/g, ' ')}</dt>
                    <dd className="kk-num text-parchment-dim">{String(value)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Panel>

          <Panel
            title="Changes in the CRM"
            hint="What the CRM says changed, newest first. A sync pulls these in; it never writes back."
            right={
              <Select className="h-8 w-40 text-sm" value={hours} onChange={(event) => setHours(Number(event.target.value))}>
                {WINDOWS.map((window) => (
                  <option key={window.hours} value={window.hours}>
                    {window.label}
                  </option>
                ))}
              </Select>
            }
          >
            {changes.isPending ? (
              <CardSkeleton lines={4} />
            ) : (changes.data?.items ?? []).length === 0 ? (
              <p className="text-sm text-muted">Nothing changed in this window. Widen it, or run a sync.</p>
            ) : (
              <ul className="divide-y divide-[var(--color-obsidian-800)]">
                {(changes.data?.items ?? []).map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center gap-3 py-2">
                    <StatusPill value={item.stage} label={item.stage || 'no stage'} />
                    <span className="kk-num text-sm text-parchment-dim">{shortId(item.id, 12)}</span>
                    <span className="kk-num ml-auto text-2xs text-faint">
                      {clockEpoch(item.modified_at)} · {agoEpoch(item.modified_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel title="Pull changes in" hint="Reads from the CRM and writes to this workspace. No tap needed.">
            <div className="space-y-3">
              <Field label="Rows to pull" hint="Ceiling 2000 per run.">
                {(id) => (
                  <TextInput
                    id={id}
                    type="number"
                    min={1}
                    max={2000}
                    value={limit}
                    onChange={(event) => setLimit(Number(event.target.value) || 200)}
                    className="kk-num"
                  />
                )}
              </Field>
              <Button
                variant="primary"
                size="md"
                icon={<RefreshCcwDot className="size-3.5" aria-hidden />}
                pending={pending}
                disabled={!canSync}
                onClick={() =>
                  void run(() => api.crm.sync({ since, limit }), {
                    pendingTitle: 'Queueing a sync',
                    success: 'Sync queued. It pulls the window you selected.',
                    invalidate: [['crm']],
                  })
                }
              >
                Sync this window
              </Button>
            </div>
          </Panel>

          <Panel title="Reconcile" hint="A dry run reports differences. A real run pushes stage changes outward and needs your tap.">
            <div className="space-y-3">
              <Field label="Scope">
                {(id) => (
                  <Select id={id} value={scope} onChange={(event) => setScope(event.target.value as typeof scope)}>
                    <option value="leads">leads</option>
                    <option value="mirror">mirror</option>
                    <option value="all">all</option>
                  </Select>
                )}
              </Field>
              <Toggle checked={dryRun} onCheckedChange={setDryRun} label="Dry run — report only" />
              <Button
                variant={dryRun ? 'outline' : 'primary'}
                size="md"
                pending={pending}
                disabled={!canReconcile}
                onClick={reconcile}
              >
                {dryRun ? 'Run dry reconcile' : 'Reconcile for real'}
              </Button>
              {!canReconcile ? (
                <p className="text-2xs text-muted">Only an owner can reconcile; operators can sync.</p>
              ) : null}
              {stagedTap ? (
                <p className="flex items-start gap-2 text-2xs text-gold-300">
                  <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  <span>
                    Nothing ran. The reconcile is staged for approval ({shortId(stagedTap, 10)}).{' '}
                    <Link href="/taps" className="underline hover:text-parchment">
                      Open approvals
                    </Link>{' '}
                    to approve it, then run it again.
                  </span>
                </p>
              ) : null}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
