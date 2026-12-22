'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import { api } from '../../../lib/api';
import { usePermission } from '../../../hooks/use-permission';
import { useRunner } from '../../../hooks/use-runner';
import { PageHeader, Panel } from '../../../components/page-header';
import { Button } from '../../../components/ui/button';
import { Field, TextArea, TextInput } from '../../../components/ui/field';
import { CardSkeleton } from '../../../components/ui/skeleton';
import { agoEpoch } from '../../../lib/format';

export default function CompetitorsPage() {
  const { can } = usePermission();
  const { run, pending } = useRunner();
  const [name, setName] = useState('');
  const [domain, setDomain] = useState('');
  const [handle, setHandle] = useState('');
  const [why, setWhy] = useState('');

  const competitors = useQuery({ queryKey: ['competitors'], queryFn: () => api.competitors.list(), staleTime: 30_000 });
  const rows = competitors.data ?? [];
  const canWrite = can('competitor.write');

  const add = async () => {
    const created = await run(
      () =>
        api.competitors.add({
          name: name.trim(),
          domain: domain.trim() || undefined,
          handle: handle.trim() || undefined,
          watch_reason: why.trim() || undefined,
        }),
      {
        pendingTitle: 'Adding to the watchlist',
        success: 'Competitor watched. The next poll diffs against it.',
        invalidate: [['competitors']],
      },
    );
    if (created) {
      setName('');
      setDomain('');
      setHandle('');
      setWhy('');
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Competitors"
        blurb="The watchlist the collector diffs against. An entity promoted to competitor is excluded from every campaign selection."
        meta={<span className="kk-label">{rows.length} watched</span>}
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title="Watchlist" hint="Name, domain and handle are what the collector matches on.">
          {competitors.isPending ? (
            <CardSkeleton lines={4} />
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted">
              No competitors watched yet. Add one on the right and the collector will start diffing against it on the
              next poll.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--color-obsidian-800)]">
              {rows.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-parchment">{row.name}</p>
                    <p className="text-2xs text-muted">
                      {row.domain ? (
                        <a
                          href={`https://${row.domain}`}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="kk-num inline-flex items-center gap-1 hover:text-gold-300"
                        >
                          {row.domain}
                          <ExternalLink className="size-3" aria-hidden />
                        </a>
                      ) : (
                        'no domain'
                      )}
                      {row.handle ? ` · ${row.handle}` : ''} · added {agoEpoch(row.created_at)}
                    </p>
                    {row.watch_reason ? <p className="mt-1 text-2xs text-parchment-dim">{row.watch_reason}</p> : null}
                  </div>
                  {canWrite ? (
                    <Button
                      size="xs"
                      variant="ghost"
                      icon={<Trash2 className="size-3.5" aria-hidden />}
                      pending={pending}
                      onClick={() =>
                        void run(() => api.competitors.remove(row.id), {
                          pendingTitle: 'Removing from the watchlist',
                          success: 'Competitor removed.',
                          invalidate: [['competitors']],
                        })
                      }
                    >
                      Remove
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Add a competitor" hint="The domain must look like a hostname; www is stripped.">
          <div className="space-y-3">
            <Field label="Name" required>
              {(id) => <TextInput id={id} value={name} onChange={(event) => setName(event.target.value)} maxLength={180} />}
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Domain">
                {(id) => (
                  <TextInput
                    id={id}
                    value={domain}
                    onChange={(event) => setDomain(event.target.value)}
                    placeholder="example.com"
                    className="kk-num"
                  />
                )}
              </Field>
              <Field label="Handle">
                {(id) => <TextInput id={id} value={handle} onChange={(event) => setHandle(event.target.value)} placeholder="@brand" />}
              </Field>
            </div>
            <Field label="Why we watch it">
              {(id) => <TextArea id={id} rows={3} value={why} onChange={(event) => setWhy(event.target.value)} maxLength={400} />}
            </Field>
            <Button
              variant="primary"
              size="md"
              icon={<Plus className="size-3.5" aria-hidden />}
              pending={pending}
              disabled={!canWrite || name.trim().length === 0}
              onClick={() => void add()}
            >
              Add to watchlist
            </Button>
          </div>
        </Panel>
      </div>
    </div>
  );
}
