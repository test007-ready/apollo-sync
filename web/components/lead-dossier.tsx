'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { api } from '../lib/api';
import { useRunner } from '../hooks/use-runner';
import { useLead, useLeadSignals } from '../hooks/use-leads';
import { agoEpoch } from '../lib/format';
import { Drawer } from './ui/dialog';
import { Button } from './ui/button';
import { Field, Select, TextArea, TextInput } from './ui/field';
import { StatusPill, StagePill } from './status-pill';
import { SignalFeed } from './signal-feed';
import { CardSkeleton } from './ui/skeleton';
import type { EntityRole, Lead, LeadPatch } from '../types/api';

const ROLES: EntityRole[] = ['consumer', 'competitor', 'bot', 'suppressed'];
const CRM_STAGES = ['new', 'assigned', 'contacted', 'qualified', 'won', 'lost'];

type Tab = 'overview' | 'signals' | 'edit';

export function LeadDossier({
  leadId,
  onOpenChange,
}: {
  leadId: string | null;
  onOpenChange: (next: boolean) => void;
}) {
  const query = useLead(leadId);
  const { run, pending } = useRunner();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('overview');
  const [draft, setDraft] = useState<LeadPatch>({});

  useEffect(() => {
    setTab('overview');
    setDraft({});
  }, [leadId]);

  const lead = query.data;

  const save = async () => {
    if (!lead) return;
    const patch = Object.fromEntries(Object.entries(draft).filter(([, value]) => value !== undefined)) as LeadPatch;
    if (Object.keys(patch).length === 0) return;
    const saved = await run(() => api.leads.patch(lead.id, patch), {
      pendingTitle: 'Saving this lead',
      success: 'Lead saved.',
      invalidate: [['leads'], ['lead', lead.id]],
    });
    if (saved) {
      setDraft({});
      setTab('overview');
      void queryClient.invalidateQueries({ queryKey: ['leads'] });
    }
  };

  return (
    <Drawer
      open={Boolean(leadId)}
      onOpenChange={onOpenChange}
      title={lead?.name ?? 'Lead'}
      subtitle={
        lead ? (
          <span className="flex flex-wrap items-center gap-2">
            <StatusPill value={lead.entity_role} />
            <StagePill stage={lead.enrichment_stage} />
            <span className="kk-num text-2xs text-faint">updated {agoEpoch(lead.updated_at)}</span>
          </span>
        ) : null
      }
      aside={
        lead ? (
          <div className="flex items-center gap-2">
            <Button
              size="xs"
              variant="outline"
              pending={pending}
              onClick={() =>
                void run(() => api.enrich.one(lead.id), {
                  pendingTitle: 'Queueing enrichment',
                  success: 'Enrichment queued for this lead.',
                  invalidate: [['lead', lead.id]],
                })
              }
            >
              Enrich
            </Button>
            <Button
              size="xs"
              variant="outline"
              pending={pending}
              onClick={() =>
                void run(() => api.leads.verify({ ids: [lead.id], channels: ['phone', 'email'] }), {
                  pendingTitle: 'Queueing verification',
                  success: 'Verification queued.',
                })
              }
            >
              Verify
            </Button>
          </div>
        ) : null
      }
    >
      {query.isPending ? (
        <CardSkeleton lines={6} />
      ) : !lead ? (
        <p className="text-sm text-muted">That lead is not in this workspace.</p>
      ) : (
        <div className="space-y-4">
          <div role="tablist" className="flex gap-1 border-b kk-hairline">
            {(['overview', 'signals', 'edit'] as Tab[]).map((value) => (
              <button
                key={value}
                role="tab"
                type="button"
                aria-selected={tab === value}
                onClick={() => setTab(value)}
                className={clsx(
                  '-mb-px border-b-2 px-3 py-2 text-sm capitalize transition-colors',
                  tab === value ? 'border-gold-500 text-parchment' : 'border-transparent text-muted hover:text-parchment',
                )}
              >
                {value}
              </button>
            ))}
          </div>

          {tab === 'overview' ? <Overview lead={lead} /> : null}
          {tab === 'signals' ? <Signals entityId={lead.id} /> : null}
          {tab === 'edit' ? (
            <EditForm lead={lead} draft={draft} setDraft={setDraft} onSave={save} pending={pending} />
          ) : null}
        </div>
      )}
    </Drawer>
  );
}

function Overview({ lead }: { lead: Lead }) {
  return (
    <div className="space-y-4">
      <Section title="Identity">
        <Row label="Name" value={lead.name} />
        <Row label="Company" value={lead.company ?? '—'} />
        <Row label="Role" value={<StatusPill value={lead.entity_role} />} />
        <Row label="Consumer score" value={lead.consumer_score === null ? '—' : String(lead.consumer_score)} mono />
      </Section>

      <Section title="Contact">
        <Row label="Phone" value={lead.phone ?? '—'} mono />
        <Row label="Email" value={lead.email ?? '—'} />
        <Row label="PIN code" value={lead.pin_code ?? '—'} mono />
        <Row
          label="Coordinates"
          value={lead.lat === null || lead.lng === null ? '—' : `${lead.lat.toFixed(4)}, ${lead.lng.toFixed(4)}`}
          mono
        />
      </Section>

      <Section title="Pipeline">
        <Row label="CRM stage" value={lead.crm_stage ? <StatusPill value={lead.crm_stage} /> : '—'} />
        <Row label="Enrichment" value={<StagePill stage={lead.enrichment_stage} />} />
        <Row label="EspoCRM id" value={lead.espo_lead_id ?? '—'} mono />
        <Row label="Suppression" value={lead.suppression_reason ?? '—'} />
      </Section>

      <Section title="Provenance">
        <Row label="Source tier" value={lead.source_tier ?? '—'} />
        <Row label="Confidence" value={lead.confidence === null ? '—' : String(lead.confidence)} mono />
        <Row label="Notes" value={lead.notes ?? '—'} />
      </Section>
    </div>
  );
}

function Signals({ entityId }: { entityId: string }) {
  const query = useLeadSignals(entityId);
  return (
    <div className="space-y-3">
      <p className="text-2xs text-muted">
        {query.data ? `${query.data.length} signal(s) captured for this entity.` : 'Loading signals.'}
      </p>
      <SignalFeed entityId={entityId} limit={25} />
    </div>
  );
}

function EditForm({
  lead,
  draft,
  setDraft,
  onSave,
  pending,
}: {
  lead: Lead;
  draft: LeadPatch;
  setDraft: (next: LeadPatch) => void;
  onSave: () => void;
  pending: boolean;
}) {
  const value = <K extends keyof LeadPatch>(key: K): LeadPatch[K] | undefined => draft[key] ?? (lead[key] as never);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Entity role">
          {(id) => (
            <Select
              id={id}
              value={String(value('entity_role') ?? lead.entity_role)}
              onChange={(event) => setDraft({ ...draft, entity_role: event.target.value as EntityRole })}
            >
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="CRM stage">
          {(id) => (
            <Select
              id={id}
              value={String(value('crm_stage') ?? lead.crm_stage ?? '')}
              onChange={(event) => setDraft({ ...draft, crm_stage: event.target.value })}
            >
              <option value="">—</option>
              {CRM_STAGES.map((stage) => (
                <option key={stage} value={stage}>
                  {stage}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Consumer score">
          {(id) => (
            <TextInput
              id={id}
              type="number"
              value={String(value('consumer_score') ?? lead.consumer_score ?? '')}
              onChange={(event) =>
                setDraft({ ...draft, consumer_score: event.target.value === '' ? undefined : Number(event.target.value) })
              }
            />
          )}
        </Field>
        <Field label="PIN code">
          {(id) => (
            <TextInput
              id={id}
              value={String(value('pin_code') ?? lead.pin_code ?? '')}
              onChange={(event) => setDraft({ ...draft, pin_code: event.target.value })}
              className="kk-num"
            />
          )}
        </Field>
        <Field label="Phone">
          {(id) => (
            <TextInput
              id={id}
              value={String(value('phone') ?? lead.phone ?? '')}
              onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
              className="kk-num"
            />
          )}
        </Field>
        <Field label="Email">
          {(id) => (
            <TextInput
              id={id}
              type="email"
              value={String(value('email') ?? lead.email ?? '')}
              onChange={(event) => setDraft({ ...draft, email: event.target.value })}
            />
          )}
        </Field>
      </div>

      <Field label="Company">
        {(id) => (
          <TextInput
            id={id}
            value={String(value('company') ?? lead.company ?? '')}
            onChange={(event) => setDraft({ ...draft, company: event.target.value })}
          />
        )}
      </Field>

      <Field label="Notes">
        {(id) => (
          <TextArea
            id={id}
            rows={4}
            value={String(value('notes') ?? lead.notes ?? '')}
            onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
          />
        )}
      </Field>

      <Field label="Suppression reason" hint="Only set this when the record must never be worked.">
        {(id) => (
          <TextInput
            id={id}
            value={String(value('suppression_reason') ?? lead.suppression_reason ?? '')}
            onChange={(event) => setDraft({ ...draft, suppression_reason: event.target.value })}
          />
        )}
      </Field>

      <div className="flex items-center gap-2">
        <Button variant="primary" size="md" pending={pending} onClick={onSave}>
          Save changes
        </Button>
        <Button variant="ghost" size="md" onClick={() => setDraft({})}>
          Reset
        </Button>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="kk-panel overflow-hidden">
      <h3 className="border-b kk-hairline px-3 py-2 text-2xs uppercase tracking-[0.08em] text-muted">{title}</h3>
      <dl className="divide-y divide-[var(--color-obsidian-800)]">{children}</dl>
    </section>
  );
}

function Row({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-3 py-2 text-sm">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className={clsx('min-w-0 break-words text-right text-parchment-dim', mono && 'kk-num')}>{value}</dd>
    </div>
  );
}
