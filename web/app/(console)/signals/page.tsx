'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { Plus, Radio, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '../../../lib/api';
import { usePermission } from '../../../hooks/use-permission';
import { useHotkeys } from '../../../hooks/use-hotkeys';
import { useRunner } from '../../../hooks/use-runner';
import { PageHeader, Panel } from '../../../components/page-header';
import { SignalFeed } from '../../../components/signal-feed';
import { StatusPill } from '../../../components/status-pill';
import { Button } from '../../../components/ui/button';
import { Field, Select, TextInput } from '../../../components/ui/field';
import { CardSkeleton } from '../../../components/ui/skeleton';
import { agoEpoch, num } from '../../../lib/format';
import type { CaptureTier, FootprintPost, PlaybookCreate, TargetKind, WatchState } from '../../../types/api';

type Tab = 'captured' | 'rules' | 'targets';

export default function SignalsPage() {
  const { can } = usePermission();
  const { run, pending } = useRunner();
  const [tab, setTab] = useState<Tab>('captured');

  const packs = useQuery({ queryKey: ['industry', 'packs'], queryFn: () => api.industry.packs(), staleTime: 60_000 });
  const [packCode, setPackCode] = useState<string>('');
  const activePack = packCode || packs.data?.[0]?.code || '';

  const playbooks = useQuery({
    queryKey: ['industry', 'playbooks', activePack],
    queryFn: () => api.industry.playbooks(activePack),
    enabled: Boolean(activePack),
    staleTime: 30_000,
  });

  const footprints = useQuery({
    queryKey: ['industry', 'footprints'],
    queryFn: () => api.industry.footprints({ limit: 100 }),
    staleTime: 30_000,
  });

  const [draft, setDraft] = useState<PlaybookCreate>({
    pack_code: '',
    platform: 'google',
    signal_kind: 'review',
    selector_text: '',
    tier_policy: 'auto',
    weight: 1,
    poll_interval_minutes: 60,
    daily_entity_cap: 200,
  });

  const [target, setTarget] = useState<FootprintPost>({
    platform: 'instagram',
    handle: '',
    target_kind: 'competitor',
    capture_tier: 't1',
    watch_state: 'watching',
    priority: 5,
  });

  const startPoll = () =>
    run(() => api.signals.pollNow({}), {
      pendingTitle: 'Starting a collection pass',
      success: 'Collection job queued.',
      invalidate: [['signals'], ['industry']],
    });

  useHotkeys({
    r: () => void startPoll(),
    n: () => setTab('rules'),
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Signals and rules"
        blurb="What the collector looks for, what it has captured, and which pages it watches to find it."
        actions={
          can('signal.poll') ? (
            <Button
              variant="primary"
              size="sm"
              icon={<Radio className="size-3.5" aria-hidden />}
              pending={pending}
              onClick={() => void startPoll()}
            >
              Run poll now
              <kbd className="kk-num ml-1.5 text-2xs opacity-70">R</kbd>
            </Button>
          ) : null
        }
      />

      <div role="tablist" className="flex gap-1 border-b kk-hairline">
        {(
          [
            ['captured', 'Captured signals'],
            ['rules', 'Rules'],
            ['targets', 'Watch targets'],
          ] as [Tab, string][]
        ).map(([value, label]) => (
          <button
            key={value}
            role="tab"
            type="button"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={clsx(
              '-mb-px border-b-2 px-3 py-2 text-sm transition-colors',
              tab === value ? 'border-gold-500 text-parchment' : 'border-transparent text-muted hover:text-parchment',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'captured' ? (
        <Panel title="Captured signals" hint="Newest first, straight from the gateway.">
          <SignalFeed limit={40} />
        </Panel>
      ) : null}

      {tab === 'rules' ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div className="space-y-4">
            <section className="kk-panel flex flex-wrap items-end gap-3 p-3">
              <label className="w-60">
                <span className="kk-label">Industry pack</span>
                <Select className="mt-1" value={activePack} onChange={(event) => setPackCode(event.target.value)}>
                  {(packs.data ?? []).map((pack) => (
                    <option key={pack.id} value={pack.code}>
                      {pack.label}
                    </option>
                  ))}
                </Select>
              </label>
              <Button
                variant="outline"
                size="sm"
                icon={<RefreshCw className="size-3.5" aria-hidden />}
                pending={pending}
                disabled={!activePack}
                onClick={() =>
                  void run(() => api.industry.reconcile(activePack || undefined), {
                    pendingTitle: 'Reconciling rules',
                    success: 'Rules reconciled against the pack.',
                    invalidate: [['industry'], ['signals']],
                  })
                }
              >
                Reconcile rules
              </Button>
            </section>

            <Panel title="Playbooks" hint="One row per platform and signal kind the collector runs.">
              {playbooks.isPending ? (
                <CardSkeleton lines={4} />
              ) : (playbooks.data ?? []).length === 0 ? (
                <p className="text-sm text-muted">This pack has no playbooks yet. Add one on the right.</p>
              ) : (
                <ul className="divide-y divide-[var(--color-obsidian-800)]">
                  {(playbooks.data ?? []).map((playbook) => (
                    <li key={playbook.id} className="flex flex-wrap items-center gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-parchment">
                          {playbook.platform} · {playbook.signal_kind}
                        </p>
                        <p className="text-2xs text-muted">
                          every {playbook.poll_interval_minutes} min · cap {num(playbook.daily_entity_cap)}/day · yield 7d{' '}
                          {num(playbook.yield_7d)} · {agoEpoch(playbook.last_yield_at)}
                        </p>
                      </div>
                      <StatusPill value={playbook.review_state} />
                      {can('signal.write') ? (
                        <Button
                          size="xs"
                          variant={playbook.enabled ? 'quiet' : 'outline'}
                          pending={pending}
                          onClick={() =>
                            void run(() => api.industry.patchPlaybook(playbook.id, { enabled: !playbook.enabled }), {
                              pendingTitle: 'Updating the playbook',
                              success: playbook.enabled ? 'Playbook paused.' : 'Playbook enabled.',
                              invalidate: [['industry']],
                            })
                          }
                        >
                          {playbook.enabled ? 'Pause' : 'Enable'}
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <Panel title="Add a playbook" hint="The collector polls this rule on its own interval.">
            <div className="space-y-3">
              <Field label="Pack code" required>
                {(id) => (
                  <TextInput
                    id={id}
                    value={draft.pack_code || activePack}
                    onChange={(event) => setDraft({ ...draft, pack_code: event.target.value })}
                    className="kk-num"
                  />
                )}
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Platform" required>
                  {(id) => (
                    <TextInput id={id} value={draft.platform} onChange={(event) => setDraft({ ...draft, platform: event.target.value })} />
                  )}
                </Field>
                <Field label="Signal kind" required>
                  {(id) => (
                    <TextInput
                      id={id}
                      value={draft.signal_kind}
                      onChange={(event) => setDraft({ ...draft, signal_kind: event.target.value })}
                    />
                  )}
                </Field>
              </div>
              <Field label="Selector text" hint="What to look for on the page.">
                {(id) => (
                  <TextInput
                    id={id}
                    value={draft.selector_text ?? ''}
                    onChange={(event) => setDraft({ ...draft, selector_text: event.target.value })}
                  />
                )}
              </Field>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Poll (min)">
                  {(id) => (
                    <TextInput
                      id={id}
                      type="number"
                      value={draft.poll_interval_minutes ?? 60}
                      onChange={(event) => setDraft({ ...draft, poll_interval_minutes: Number(event.target.value) })}
                      className="kk-num"
                    />
                  )}
                </Field>
                <Field label="Daily cap">
                  {(id) => (
                    <TextInput
                      id={id}
                      type="number"
                      value={draft.daily_entity_cap ?? 200}
                      onChange={(event) => setDraft({ ...draft, daily_entity_cap: Number(event.target.value) })}
                      className="kk-num"
                    />
                  )}
                </Field>
                <Field label="Weight">
                  {(id) => (
                    <TextInput
                      id={id}
                      type="number"
                      value={draft.weight ?? 1}
                      onChange={(event) => setDraft({ ...draft, weight: Number(event.target.value) })}
                      className="kk-num"
                    />
                  )}
                </Field>
              </div>
              <Button
                variant="primary"
                size="md"
                icon={<Plus className="size-3.5" aria-hidden />}
                pending={pending}
                disabled={!can('signal.write')}
                onClick={() =>
                  void run(() => api.industry.createPlaybook({ ...draft, pack_code: draft.pack_code || activePack }), {
                    pendingTitle: 'Creating the playbook',
                    success: 'Playbook created. It starts on the next poll.',
                    invalidate: [['industry']],
                  })
                }
              >
                Create playbook
              </Button>
            </div>
          </Panel>
        </div>
      ) : null}

      {tab === 'targets' ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <Panel title="Watch targets" hint="Pages and profiles the collector visits on a schedule.">
            {footprints.isPending ? (
              <CardSkeleton lines={4} />
            ) : (footprints.data ?? []).length === 0 ? (
              <p className="text-sm text-muted">No targets yet. Add a handle on the right.</p>
            ) : (
              <ul className="divide-y divide-[var(--color-obsidian-800)]">
                {(footprints.data ?? []).map((footprint) => (
                  <li key={footprint.id} className="flex flex-wrap items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-parchment">
                        {footprint.platform} · <span className="kk-num">{footprint.handle}</span>
                      </p>
                      <p className="text-2xs text-muted">
                        {footprint.target_kind} · tier {footprint.capture_tier} · priority {footprint.priority} · captured{' '}
                        {agoEpoch(footprint.last_captured_at)}
                        {footprint.consecutive_failures ? ` · ${footprint.consecutive_failures} failures` : ''}
                      </p>
                    </div>
                    <StatusPill value={footprint.watch_state} />
                    {can('signal.write') ? (
                      <>
                        <Button
                          size="xs"
                          variant="quiet"
                          pending={pending}
                          onClick={() =>
                            void run(
                              () =>
                                api.industry.patchFootprint(footprint.id, {
                                  watch_state: footprint.watch_state === 'watching' ? 'paused' : 'watching',
                                }),
                              {
                                pendingTitle: 'Updating the target',
                                success: 'Target updated.',
                                invalidate: [['industry', 'footprints']],
                              },
                            )
                          }
                        >
                          {footprint.watch_state === 'watching' ? 'Pause' : 'Resume'}
                        </Button>
                        <Button
                          size="xs"
                          variant="ghost"
                          icon={<Trash2 className="size-3.5" aria-hidden />}
                          pending={pending}
                          onClick={() =>
                            void run(() => api.industry.removeFootprint(footprint.id), {
                              pendingTitle: 'Removing the target',
                              success: 'Target removed.',
                              invalidate: [['industry', 'footprints']],
                            })
                          }
                        >
                          Remove
                        </Button>
                      </>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Add a target" hint="A competitor page, a brand page, a marketplace listing.">
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Platform" required>
                  {(id) => (
                    <TextInput id={id} value={target.platform} onChange={(event) => setTarget({ ...target, platform: event.target.value })} />
                  )}
                </Field>
                <Field label="Handle" required>
                  {(id) => (
                    <TextInput id={id} value={target.handle} onChange={(event) => setTarget({ ...target, handle: event.target.value })} />
                  )}
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Kind">
                  {(id) => (
                    <Select
                      id={id}
                      value={target.target_kind ?? 'competitor'}
                      onChange={(event) => setTarget({ ...target, target_kind: event.target.value as TargetKind })}
                    >
                      <option value="competitor">competitor</option>
                      <option value="brand">brand</option>
                      <option value="marketplace">marketplace</option>
                      <option value="channel">channel</option>
                      <option value="partner">partner</option>
                    </Select>
                  )}
                </Field>
                <Field label="Tier">
                  {(id) => (
                    <Select
                      id={id}
                      value={target.capture_tier ?? 't1'}
                      onChange={(event) => setTarget({ ...target, capture_tier: event.target.value as CaptureTier })}
                    >
                      <option value="t0">t0</option>
                      <option value="t1">t1</option>
                      <option value="t2">t2</option>
                      <option value="t3">t3</option>
                    </Select>
                  )}
                </Field>
                <Field label="State">
                  {(id) => (
                    <Select
                      id={id}
                      value={target.watch_state ?? 'watching'}
                      onChange={(event) => setTarget({ ...target, watch_state: event.target.value as WatchState })}
                    >
                      <option value="watching">watching</option>
                      <option value="paused">paused</option>
                      <option value="blocked">blocked</option>
                      <option value="archived">archived</option>
                    </Select>
                  )}
                </Field>
              </div>
              <Field label="Profile URL">
                {(id) => (
                  <TextInput
                    id={id}
                    value={target.profile_url ?? ''}
                    onChange={(event) => setTarget({ ...target, profile_url: event.target.value })}
                  />
                )}
              </Field>
              <Button
                variant="primary"
                size="md"
                icon={<Plus className="size-3.5" aria-hidden />}
                pending={pending}
                disabled={!can('signal.write') || !target.handle}
                onClick={() =>
                  void run(() => api.industry.addFootprint(target), {
                    pendingTitle: 'Adding the target',
                    success: 'Target added to the watch schedule.',
                    invalidate: [['industry', 'footprints']],
                  })
                }
              >
                Add target
              </Button>
            </div>
          </Panel>
        </div>
      ) : null}
    </div>
  );
}
