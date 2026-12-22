'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { clsx } from 'clsx';
import { api } from '../../../lib/api';
import { usePermission } from '../../../hooks/use-permission';
import { useRunner } from '../../../hooks/use-runner';
import { PageHeader, Panel } from '../../../components/page-header';
import { StatusPill } from '../../../components/status-pill';
import { Button } from '../../../components/ui/button';
import { Field, Select, TextInput } from '../../../components/ui/field';
import { CardSkeleton } from '../../../components/ui/skeleton';
import { agoEpoch, num } from '../../../lib/format';

/** The gateway's allowlist (`lists.py::_VIEW_COLUMNS`). Anything else is a 422. */
const COLUMNS = [
  'name',
  'entity_role',
  'consumer_score',
  'enrichment_stage',
  'crm_stage',
  'phone',
  'email',
  'company',
  'pin_code',
  'source_tier',
  'confidence',
];

export default function ListsPage() {
  const { can } = usePermission();
  const { run, pending } = useRunner();
  const [listName, setListName] = useState('');
  const [listKind, setListKind] = useState<'segment' | 'suppression' | 'campaign'>('segment');
  const [viewName, setViewName] = useState('');
  const [viewKind, setViewKind] = useState<'table' | 'map' | 'board'>('table');
  const [columns, setColumns] = useState<string[]>(['name', 'entity_role', 'consumer_score', 'phone']);

  const lists = useQuery({ queryKey: ['lists'], queryFn: () => api.lists.list(), staleTime: 30_000 });
  const views = useQuery({ queryKey: ['views'], queryFn: () => api.views.list(), staleTime: 30_000 });
  const canWrite = can('list.write');

  const toggleColumn = (column: string) =>
    setColumns((current) => (current.includes(column) ? current.filter((c) => c !== column) : [...current, column]));

  const createList = async () => {
    const created = await run(() => api.lists.create({ name: listName.trim(), kind: listKind }), {
      pendingTitle: 'Creating the list',
      success: 'List created.',
      invalidate: [['lists']],
    });
    if (created) setListName('');
  };

  const createView = async () => {
    const created = await run(() => api.views.create({ name: viewName.trim(), kind: viewKind, columns }), {
      pendingTitle: 'Saving the view',
      success: 'View saved.',
      invalidate: [['views']],
    });
    if (created) setViewName('');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Lists and views"
        blurb="Reusable selections. A suppression list survives every later campaign selection; a view is a saved set of columns and filters."
        meta={
          <>
            <span className="kk-label">{num(lists.data?.length ?? 0)} lists</span>
            <span className="kk-num text-2xs text-faint">{num(views.data?.length ?? 0)} views</span>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <Panel title="Lists" hint="Segments, suppressions and campaigns.">
            {lists.isPending ? (
              <CardSkeleton lines={3} />
            ) : (lists.data ?? []).length === 0 ? (
              <p className="text-sm text-muted">No lists yet. Create a segment below, then add leads to it from the lead matrix.</p>
            ) : (
              <ul className="divide-y divide-[var(--color-obsidian-800)]">
                {(lists.data ?? []).map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-parchment">{row.name}</p>
                      <p className="text-2xs text-muted">
                        {num(row.size)} members · created {agoEpoch(row.created_at)}
                      </p>
                    </div>
                    <StatusPill value={row.kind} label={row.kind} />
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="New list">
            <div className="space-y-3">
              <Field label="Name" required>
                {(id) => <TextInput id={id} value={listName} onChange={(event) => setListName(event.target.value)} maxLength={120} />}
              </Field>
              <Field label="Kind">
                {(id) => (
                  <Select id={id} value={listKind} onChange={(event) => setListKind(event.target.value as typeof listKind)}>
                    <option value="segment">segment</option>
                    <option value="suppression">suppression</option>
                    <option value="campaign">campaign</option>
                  </Select>
                )}
              </Field>
              <Button
                variant="primary"
                size="md"
                icon={<Plus className="size-3.5" aria-hidden />}
                pending={pending}
                disabled={!canWrite || listName.trim().length < 2}
                onClick={() => void createList()}
              >
                Create list
              </Button>
            </div>
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel title="Saved views" hint="Columns come from a fixed allowlist; nothing reaches SQL verbatim.">
            {views.isPending ? (
              <CardSkeleton lines={3} />
            ) : (views.data ?? []).length === 0 ? (
              <p className="text-sm text-muted">No saved views yet. Build one below.</p>
            ) : (
              <ul className="divide-y divide-[var(--color-obsidian-800)]">
                {(views.data ?? []).map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-parchment">{row.name}</p>
                      <p className="text-2xs text-muted">{row.columns.join(' · ') || 'no columns'}</p>
                    </div>
                    <StatusPill value={row.kind} label={row.kind} />
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="New view">
            <div className="space-y-3">
              <Field label="Name" required>
                {(id) => <TextInput id={id} value={viewName} onChange={(event) => setViewName(event.target.value)} maxLength={120} />}
              </Field>
              <Field label="Kind">
                {(id) => (
                  <Select id={id} value={viewKind} onChange={(event) => setViewKind(event.target.value as typeof viewKind)}>
                    <option value="table">table</option>
                    <option value="map">map</option>
                    <option value="board">board</option>
                  </Select>
                )}
              </Field>
              <div>
                <span className="kk-label">Columns</span>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {COLUMNS.map((column) => (
                    <button
                      key={column}
                      type="button"
                      onClick={() => toggleColumn(column)}
                      aria-pressed={columns.includes(column)}
                      className={clsx(
                        'rounded-full border px-2.5 py-1 text-2xs transition-colors',
                        columns.includes(column)
                          ? 'border-gold-600/60 bg-gold-500/12 text-gold-300'
                          : 'border-obsidian-600 text-muted hover:text-parchment',
                      )}
                    >
                      {column}
                    </button>
                  ))}
                </div>
              </div>
              <Button
                variant="primary"
                size="md"
                icon={<Plus className="size-3.5" aria-hidden />}
                pending={pending}
                disabled={!canWrite || viewName.trim().length < 2 || columns.length === 0}
                onClick={() => void createView()}
              >
                Save view
              </Button>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
