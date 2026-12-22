import { createContext } from 'react';
import type { AuthMe, Impersonation, OrgBrand, Role } from '../types/api';

export interface SessionValue {
  me: AuthMe | null;
  loading: boolean;
  /** Tenant role carried by this session (`me.role`); null while the session has no organisation. */
  role: Role | null;
  /** Authority in kalki_control. Never a tenant bypass. */
  isPlatformAdmin: boolean;
  impersonating: Impersonation | null;
  brand: OrgBrand | null;
  /** Reload after login, org switch or impersonation change. */
  reload: () => void;
  signOut: () => Promise<void>;
  applyMe: (me: AuthMe) => void;
  /** The only org switch the gateway offers: rotate the session onto another membership. */
  switchOrg: (orgId: string) => Promise<void>;
}

export const SessionContext = createContext<SessionValue | null>(null);
