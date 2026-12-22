import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useSession } from './use-permission';
import type { Membership, OrgBrand } from '../types/api';

export const BRAND_KEY = ['org', 'brand'] as const;

export function useBrandQuery(enabled: boolean) {
  return useQuery({
    queryKey: BRAND_KEY,
    queryFn: () => api.org.brand(),
    enabled,
    staleTime: 5 * 60_000,
  });
}

/**
 * The tenant is whatever the session is bound to. There is no header that can select another one:
 * `X-Active-Org` only validates against the session, so switching means rotating the session with
 * `POST /auth/refresh {org}`.
 */
export function useOrg() {
  const { me, switchOrg, brand } = useSession();
  const memberships: Membership[] = (me?.memberships ?? []).filter((m) => m.status === 'active');
  const active = memberships.find((m) => m.org8 === me?.org8) ?? null;

  return {
    memberships,
    active,
    org8: me?.org8 ?? null,
    orgName: me?.org_name ?? null,
    brand: brand as OrgBrand | null,
    switchTo: switchOrg,
  };
}

export function useBrand() {
  return useBrandQuery(true).data ?? null;
}
