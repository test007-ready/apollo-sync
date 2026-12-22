'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { LeadSearchQuery } from '../types/api';

/** One live query for the matrix: the key is the whole filter, so a change is a new read. */
export function useLeads(query: LeadSearchQuery) {
  return useQuery({
    queryKey: ['leads', query],
    queryFn: ({ signal }) => api.leads.search(query, signal),
    placeholderData: (previous) => previous,
    staleTime: 10_000,
  });
}

export function useLead(id: string | null) {
  return useQuery({
    queryKey: ['lead', id],
    queryFn: () => api.leads.get(id as string),
    enabled: Boolean(id),
    staleTime: 10_000,
  });
}

export function useLeadSignals(entityId: string | null) {
  return useQuery({
    queryKey: ['signals', 'entity', entityId],
    queryFn: () => api.signals.list({ entity_id: entityId as string, limit: 25 }),
    enabled: Boolean(entityId),
    staleTime: 15_000,
  });
}
