'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { flexRender, getCoreRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from '@tanstack/react-table';
import { ArrowUpDown, Download, Search, Sparkles, ShieldCheck, X } from 'lucide-react';
import { clsx } from 'clsx';
import { api } from '../../../lib/api';
import { useLeads } from '../../../hooks/use-leads';
import { usePermission } from '../../../hooks/use-permission';
import { useRunner } from '../../../hooks/use-runner';
import { LeadDossier } from '../../../components/lead-dossier';
import { PageHeader } from '../../../components/page-header';
import { StatusPill, StagePill } from '../../../components/status-pill';
import { Button } from '../../../components/ui/button';
import { Select, TextInput } from '../../../components/ui/field';
import { TableSkeleton } from '../../../components/ui/skeleton';
import { agoEpoch, downloadText, num } from '../../../lib/format';
import type { EntityRole, Lead, LeadSearchQuery } from '../../../types/api';

const PAGE = 100;

export default function LeadsPage() {
  const { can } = usePermission();
  const { run, pending } = useRunner();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filters, setFilters] = useState<LeadSearchQuery>({ limit: PAGE, offset: 0 });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openLead, setOpenLead] = useState<string | null>(null);
  const [sorting, setSorting] = useState<SortingState>([]);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setFilters((current) => ({ ...current, q: debounced || undefined, offset: 0 }));
  }, [debounced]);

  const query = useLeads(filters);
  const rows = useMemo(() => query.data?.items ?? [], [query.data]);

  const columns = useMemo<ColumnDef<Lead>[]>(
    () => [
      {
        id: 'select',
        header: () => null,
        cell: ({ row }) => (
          <input
            type="checkbox"
            aria-label={`Select ${row.original.name}`}
            checked={selected.has(row.original.id)}
            onChange={(event) => {
              setSelected((current) => {
                const next = new Set(current);
                if (event.target.checked) next.add(row.original.id);
                else next.delete(row.original.id);
                return next;
              });
            }}
            className="size-3.5 accent-[var(--color-gold-500)]"
          />
        ),
        enableSorting: false,
      },
      {
        accessorKey: 'name',
        header: 'Name',
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => setOpenLead(row.original.id)}
            className="max-w-[18rem] truncate text-left text-parchment hover:text-gold-300"
          >
            {row.original.name}
          </button>
        ),
      },
      {
        accessorKey: 'entity_role',
        header: 'Role',
        cell: ({ getValue }) => <StatusPill value={String(getValue())} />,
      },
      {
        accessorKey: 'consumer_score',
        header: 'Score',
        cell: ({ getValue }) => <span className="kk-num">{num(getValue() as number | null)}</span>,
      },
      {
        accessorKey: 'enrichment_stage',
        header: 'Enrichment',
        cell: ({ getValue }) => <StagePill stage={Number(getValue())} />,
      },
      {
        accessorKey: 'crm_stage',
        header: 'CRM',
        cell: ({ getValue }) => (getValue() ? <StatusPill value={String(getValue())} /> : <span className="text-faint">—</span>),
      },
      {
        accessorKey: 'company',
        header: 'Company',
        cell: ({ getValue }) => <span className="truncate">{String(getValue() ?? '—')}</span>,
      },
      {
        accessorKey: 'pin_code',
        header: 'PIN',
        cell: ({ getValue }) => <span className="kk-num">{String(getValue() ?? '—')}</span>,
      },
      {
        accessorKey: 'phone',
        header: 'Phone',
        cell: ({ getValue }) => <span className="kk-num">{String(getValue() ?? '—')}</span>,
      },
      {
        accessorKey: 'updated_at',
        header: 'Updated',
        cell: ({ getValue }) => <span className="kk-num text-faint">{agoEpoch(getValue() as number)}</span>,
      },
    ],
    [selected],
  );

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const parentRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: table.getRowModel().rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 40,
    overscan: 12,
  });

  const ids = [...selected];
  const total = query.data?.total ?? 0;

  const exportCsv = async () => {
    const text = await run(() => api.leads.exportCsv({ fmt: 'csv', limit: 5000 }), {
      quiet: true,
      pendingTitle: 'Building the export',
    });
    if (typeof text === 'string') downloadText(`astradesk-leads-${Date.now()}.csv`, text);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Lead matrix"
        blurb="Every entity the collector resolved for this workspace. Open a row for the dossier, or select rows to work them in bulk."
        meta={
          <>
            <span className="kk-label">{num(total)} matching</span>
            <span className="kk-num text-2xs text-faint">
              showing {num(rows.length)} of {num(total)}
            </span>
          </>
        }
        actions={
          can('lead.export') ? (
            <Button variant="outline" size="sm" icon={<Download className="size-3.5" aria-hidden />} onClick={() => void exportCsv()}>
              Download CSV
            </Button>
          ) : null
        }
      />

      <section className="kk-panel flex flex-wrap items-end gap-3 p-3">
        <label className="min-w-[16rem] flex-1">
          <span className="kk-label">Search</span>
          <span className="relative mt-1 block">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-faint" aria-hidden />
            <TextInput
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name, company, phone, email"
              className="pl-8"
            />
          </span>
        </label>

        <label className="w-36">
          <span className="kk-label">Role</span>
          <Select
            className="mt-1"
            value={filters.entity_role ?? ''}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                entity_role: (event.target.value || undefined) as EntityRole | undefined,
                offset: 0,
              }))
            }
          >
            <option value="">Any</option>
            <option value="consumer">Consumer</option>
            <option value="competitor">Competitor</option>
            <option value="bot">Bot</option>
            <option value="suppressed">Suppressed</option>
          </Select>
        </label>

        <label className="w-32">
          <span className="kk-label">Min score</span>
          <TextInput
            className="mt-1 kk-num"
            type="number"
            value={filters.min_score ?? ''}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                min_score: event.target.value === '' ? undefined : Number(event.target.value),
                offset: 0,
              }))
            }
          />
        </label>

        <label className="w-32">
          <span className="kk-label">Stage</span>
          <Select
            className="mt-1"
            value={filters.enrichment_stage ?? ''}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                enrichment_stage: event.target.value === '' ? undefined : Number(event.target.value),
                offset: 0,
              }))
            }
          >
            <option value="">Any</option>
            {[0, 1, 2, 3, 4].map((stage) => (
              <option key={stage} value={stage}>
                Stage {stage}
              </option>
            ))}
          </Select>
        </label>

        <label className="w-28">
          <span className="kk-label">PIN</span>
          <TextInput
            className="mt-1 kk-num"
            value={filters.pin ?? ''}
            onChange={(event) => setFilters((current) => ({ ...current, pin: event.target.value || undefined, offset: 0 }))}
          />
        </label>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setSearch('');
            setFilters({ limit: PAGE, offset: 0 });
            setSelected(new Set());
          }}
        >
          Reset
        </Button>
      </section>

      <section className="kk-panel overflow-hidden">
        <div ref={parentRef} className="max-h-[62vh] overflow-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-obsidian-900">
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id} className="border-b kk-hairline">
                  {group.headers.map((header) => (
                    <th key={header.id} className="whitespace-nowrap px-3 py-2 text-left">
                      {header.isPlaceholder ? null : header.column.getCanSort() ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="kk-label inline-flex items-center gap-1 hover:text-parchment"
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          <ArrowUpDown className="size-3" aria-hidden />
                        </button>
                      ) : (
                        <span className="kk-label">{flexRender(header.column.columnDef.header, header.getContext())}</span>
                      )}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>

            <tbody>
              {query.isPending ? (
                <tr>
                  <td colSpan={columns.length} className="p-3">
                    <TableSkeleton rows={10} columns={7} />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="px-3 py-10 text-center text-sm text-muted">
                    No leads match this filter. Widen it, or run a collection pass on the signals screen.
                  </td>
                </tr>
              ) : (
                <>
                  {virtualizer.getVirtualItems().length === 0 ? (
                    <tr>
                      <td colSpan={columns.length} className="h-10" />
                    </tr>
                  ) : null}
                  {virtualizer.getVirtualItems()[0] ? (
                    <tr style={{ height: virtualizer.getVirtualItems()[0]?.start ?? 0 }} aria-hidden />
                  ) : null}
                  {virtualizer.getVirtualItems().map((virtualRow) => {
                    const row = table.getRowModel().rows[virtualRow.index];
                    if (!row) return null;
                    return (
                      <tr
                        key={row.id}
                        className={clsx(
                          'border-b border-[var(--color-obsidian-800)] transition-colors hover:bg-obsidian-800/50',
                          selected.has(row.original.id) && 'bg-gold-500/8',
                        )}
                        style={{ height: virtualRow.size }}
                      >
                        {row.getVisibleCells().map((cell) => (
                          <td key={cell.id} className="max-w-[18rem] truncate px-3 align-middle">
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                  <tr
                    style={{
                      height:
                        virtualizer.getTotalSize() -
                        (virtualizer.getVirtualItems().at(-1)?.end ?? 0),
                    }}
                    aria-hidden
                  />
                </>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between gap-3 border-t kk-hairline px-3 py-2 text-2xs text-muted">
          <span>
            {num(rows.length)} loaded · {num(total)} matching
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="xs"
              variant="outline"
              disabled={(filters.offset ?? 0) === 0}
              onClick={() => setFilters((current) => ({ ...current, offset: Math.max(0, (current.offset ?? 0) - PAGE) }))}
            >
              Previous
            </Button>
            <Button
              size="xs"
              variant="outline"
              disabled={(filters.offset ?? 0) + PAGE >= total}
              onClick={() => setFilters((current) => ({ ...current, offset: (current.offset ?? 0) + PAGE }))}
            >
              Next
            </Button>
          </div>
        </div>
      </section>

      {ids.length > 0 ? (
        <div className="fixed inset-x-0 bottom-16 z-40 mx-auto w-fit md:bottom-6">
          <div className="kk-panel flex flex-wrap items-center gap-2 border-gold-600/60 px-3 py-2 shadow-[var(--shadow-pop)]">
            <span className="kk-num text-sm text-gold-300">{ids.length} selected</span>
            {can('enrich.run') ? (
              <Button
                size="sm"
                variant="outline"
                icon={<Sparkles className="size-3.5" aria-hidden />}
                pending={pending}
                onClick={() =>
                  void run(() => api.enrich.bulk({ ids }), {
                    pendingTitle: 'Queueing enrichment',
                    success: `Enrichment queued for ${ids.length} lead(s).`,
                    invalidate: [['leads']],
                  })
                }
              >
                Enrich
              </Button>
            ) : null}
            {can('lead.verify') ? (
              <Button
                size="sm"
                variant="outline"
                icon={<ShieldCheck className="size-3.5" aria-hidden />}
                pending={pending}
                onClick={() =>
                  void run(() => api.leads.verify({ ids, channels: ['phone', 'email'] }), {
                    pendingTitle: 'Queueing verification',
                    success: `Verification queued for ${ids.length} lead(s).`,
                    invalidate: [['leads']],
                  })
                }
              >
                Verify
              </Button>
            ) : null}
            <Button size="sm" variant="ghost" icon={<X className="size-3.5" aria-hidden />} onClick={() => setSelected(new Set())}>
              Clear
            </Button>
          </div>
        </div>
      ) : null}

      <LeadDossier leadId={openLead} onOpenChange={(open) => !open && setOpenLead(null)} />
    </div>
  );
}
