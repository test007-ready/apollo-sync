import { useContext } from 'react';
import { SessionContext } from '../lib/session-context';
import { can, deniedBecause, type Capability } from '../lib/permissions';

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('SessionContext is missing — render inside <AppProviders>.');
  return value;
}

/**
 * The single gate for every control. A `false` here must correspond to a 403 at the gateway;
 * the table lives in lib/permissions.ts.
 *
 * Control-plane authority is `control_role`, not the tenant role: a platform admin has no tenant
 * capabilities until they open a client view, and inside one they must not reach the fleet.
 */
export function usePermission() {
  const { role, impersonating, isPlatformAdmin } = useSession();
  const effective = impersonating?.role ?? role;

  return {
    role: effective,
    isPlatformAdmin,
    can: (capability: Capability) => {
      if (capability === 'platform.admin') return isPlatformAdmin && !impersonating;
      return can(effective, capability);
    },
    reason: (capability: Capability) => {
      if (capability === 'platform.admin') {
        return isPlatformAdmin ? '' : 'Only platform administrators can do this.';
      }
      if (!effective && isPlatformAdmin) return 'Open a client view to act inside a workspace.';
      return deniedBecause(effective, capability);
    },
  };
}

export function useRequire(capability: Capability): boolean {
  return usePermission().can(capability);
}
