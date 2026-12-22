'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Eye, ShieldAlert, ShieldCheck } from 'lucide-react';
import { api } from '../../../lib/api';
import { usePermission, useSession } from '../../../hooks/use-permission';
import { useRunner } from '../../../hooks/use-runner';
import { rememberImpersonatedOrg } from '../../../lib/impersonation';
import { PageHeader, Panel } from '../../../components/page-header';
import { StatusPill } from '../../../components/status-pill';
import { Button } from '../../../components/ui/button';
import { Field, Select, TextInput } from '../../../components/ui/field';
import { CardSkeleton } from '../../../components/ui/skeleton';
import { agoEpoch, num } from '../../../lib/format';
import type { Org, OrgRequestRow } from '../../../types/api';

const REQUEST_STATES = ['pending', 'approved', 'rejected', 'abandoned'] as const;

export default function PlatformPage() {
  const { can, reason } = usePermission();
  const allowed = can('platform.admin');

  const orgs = useQuery({ queryKey: ['platform', 'orgs'], queryFn: () => api.platform.orgs(), enabled: allowed, staleTime: 30_000 });
  const [status, setStatus] = useState<(typeof REQUEST_STATES)[number]>('pending');
  const requests = useQuery({
    queryKey: ['platform', 'requests', status],
    queryFn: () => api.platform.requests(status),
    enabled: allowed,
    staleTime: 30_000,
  });

  if (!allowed) {
    return (
      <div className="space-y-4">
        <PageHeader title="Tenants" blurb="The control plane: every organisation, the sign-up queue, and the client views you may enter." />
        <Panel title="Not available here">
          <p className="text-sm text-muted">{reason('platform.admin')}</p>
        </Panel>
      </div>
    );
  }

  const rows = orgs.data ?? [];
  const queue = requests.data ?? [];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Tenants"
        blurb="The control plane. Approving activates an organisation and caps it by plan; entering a client view is recorded on both sides of the audit trail."
        meta={
          <>
            <span className="kk-label">{num(rows.length)} organisations</span>
            <span className="kk-num text-2xs text-faint">{num(queue.length)} in this queue state</span>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title="Organisations" hint="Members counts active seats only, so a revoked seat is not sold twice.">
          {orgs.isPending ? (
            <CardSkeleton lines={5} />
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted">No organisation exists yet.</p>
          ) : (
            <ul className="divide-y divide-[var(--color-obsidian-800)]">
              {rows.map((org) => (
                <OrgRow key={org.id} org={org} />
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Sign-up queue"
          hint="A request is matched to its organisation by name; the gateway settles the row when you approve."
          right={
            <Select className="h-8 w-36 text-sm" value={status} onChange={(event) => setStatus(event.target.value as typeof status)}>
              {REQUEST_STATES.map((state) => (
                <option key={state} value={state}>
                  {state}
                </option>
              ))}
            </Select>
          }
        >
          {requests.isPending ? (
            <CardSkeleton lines={4} />
          ) : queue.length === 0 ? (
            <p className="text-sm text-muted">Nothing in this state.</p>
          ) : (
            <ul className="divide-y divide-[var(--color-obsidian-800)]">
              {queue.map((row) => (
                <RequestRow key={row.id} row={row} orgs={rows} />
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

function OrgRow({ org }: { org: Org }) {
  const { run, pending } = useRunner();
  const { applyMe } = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [plan, setPlan] = useState('standard');
  const [suspendReason, setSuspendReason] = useState('');
  const [role, setRole] = useState<'founder' | 'operator' | 'viewer'>('founder');
  const [impersonateReason, setImpersonateReason] = useState('');
  const [open, setOpen] = useState<'none' | 'suspend' | 'impersonate'>('none');

  const enter = async () => {
    const minted = await run(() => api.platform.impersonate(org.id, { role, reason: impersonateReason.trim() }), {
      pendingTitle: 'Opening the client view',
      success: 'Client view open. Every write is recorded against your account.',
    });
    if (!minted) return;
    rememberImpersonatedOrg(org.id);
    // The child session carries a new CSRF value, and only `/auth/me` hands it back.
    const fresh = await api.auth.me().catch(() => null);
    if (fresh) applyMe(fresh);
    await queryClient.invalidateQueries();
    router.push('/');
  };

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm text-parchment">
            <Building2 className="size-3.5 shrink-0 text-muted" aria-hidden />
            {org.name}
            <span className="kk-num text-2xs text-faint">{org.org8}</span>
          </p>
          <p className="kk-num mt-1 text-2xs text-faint">
            {num(org.members)} members · plan {org.plan_id ?? '—'} · created {agoEpoch(org.created_at)}
          </p>
        </div>
        <StatusPill value={org.status} />
        <div className="flex flex-wrap items-center gap-2">
          {org.status !== 'active' ? (
            <Button
              size="xs"
              variant="primary"
              pending={pending}
              onClick={() =>
                void run(() => api.platform.approveOrg(org.id, { plan_id: plan }), {
                  pendingTitle: 'Approving the organisation',
                  success: 'Approved and capped by plan.',
                  invalidate: [['platform']],
                })
              }
            >
              Approve
            </Button>
          ) : null}
          {org.status === 'active' ? (
            <Button
              size="xs"
              variant="outline"
              icon={<Eye className="size-3.5" aria-hidden />}
              onClick={() => setOpen(open === 'impersonate' ? 'none' : 'impersonate')}
            >
              Client view
            </Button>
          ) : null}
          {org.status !== 'suspended' ? (
            <Button
              size="xs"
              variant="danger"
              onClick={() => setOpen(open === 'suspend' ? 'none' : 'suspend')}
            >
              Suspend
            </Button>
          ) : null}
        </div>
      </div>

      {open === 'suspend' ? (
        <div className="kk-inset mt-3 space-y-2 px-3 py-3">
          <Field label="Reason" hint="Recorded in the audit trail. Suspension kills every session in the org.">
            {(id) => (
              <TextInput
                id={id}
                value={suspendReason}
                onChange={(event) => setSuspendReason(event.target.value)}
                maxLength={200}
              />
            )}
          </Field>
          <Button
            size="sm"
            variant="danger"
            pending={pending}
            onClick={() =>
              void run(() => api.platform.suspendOrg(org.id, { reason: suspendReason.trim() }), {
                pendingTitle: 'Suspending the organisation',
                success: 'Suspended. Its sessions are gone.',
                invalidate: [['platform']],
              }).then(() => setOpen('none'))
            }
          >
            Suspend for real
          </Button>
        </div>
      ) : null}

      {open === 'impersonate' ? (
        <div className="kk-inset mt-3 space-y-2 px-3 py-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Seat to hold">
              {(id) => (
                <Select id={id} value={role} onChange={(event) => setRole(event.target.value as typeof role)}>
                  <option value="founder">founder</option>
                  <option value="operator">operator</option>
                  <option value="viewer">viewer</option>
                </Select>
              )}
            </Field>
            <Field label="Reason" required hint="At least three characters.">
              {(id) => (
                <TextInput
                  id={id}
                  value={impersonateReason}
                  onChange={(event) => setImpersonateReason(event.target.value)}
                  maxLength={200}
                  placeholder="Why you are entering this workspace"
                />
              )}
            </Field>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              icon={<ShieldAlert className="size-3.5" aria-hidden />}
              pending={pending}
              disabled={impersonateReason.trim().length < 3}
              onClick={() => void enter()}
            >
              Enter as {role}
            </Button>
            <p className="text-2xs text-muted">You will be held to what that seat can do.</p>
          </div>
        </div>
      ) : null}

      {org.status !== 'active' && org.status !== 'suspended' ? (
        <div className="mt-2 flex items-center gap-2">
          <span className="kk-label">Plan</span>
          <TextInput
            value={plan}
            onChange={(event) => setPlan(event.target.value)}
            maxLength={32}
            className="kk-num h-8 w-40"
            aria-label="Plan code"
          />
        </div>
      ) : null}
    </li>
  );
}

function RequestRow({ row, orgs }: { row: OrgRequestRow; orgs: Org[] }) {
  const { run, pending } = useRunner();
  const match = orgs.find((org) => org.name.trim().toLowerCase() === row.org_name.trim().toLowerCase()) ?? null;

  return (
    <li className="flex flex-wrap items-start gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-sm text-parchment">{row.org_name || 'Unnamed request'}</p>
        <p className="kk-num text-2xs text-faint">
          {row.email} · {row.domain || 'no domain'} · {agoEpoch(row.created_at)}
        </p>
      </div>
      <StatusPill value={row.status} />
      {match ? (
        <Button
          size="xs"
          variant="primary"
          icon={<ShieldCheck className="size-3.5" aria-hidden />}
          pending={pending}
          onClick={() =>
            void run(() => api.platform.approveOrg(match.id, { plan_id: 'standard' }), {
              pendingTitle: 'Approving the request',
              success: 'Approved. The queue row is closed with it.',
              invalidate: [['platform']],
            })
          }
        >
          Approve
        </Button>
      ) : (
        <span className="text-2xs text-muted">No organisation carries this name yet.</span>
      )}
    </li>
  );
}
