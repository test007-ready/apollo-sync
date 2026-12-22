/**
 * The control session is the only one that knows the org id, so it is stashed before the child
 * session is minted; `POST /orgs/{org_id}/abandon-impersonation` is keyed by id, not org8.
 */
export const IMPERSONATION_ORG_KEY = 'astradesk.impersonated_org_id';

export function rememberImpersonatedOrg(orgId: string): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.setItem(IMPERSONATION_ORG_KEY, orgId);
}

export function recallImpersonatedOrg(): string | null {
  if (typeof window === 'undefined') return null;
  return window.sessionStorage.getItem(IMPERSONATION_ORG_KEY);
}

export function forgetImpersonatedOrg(): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(IMPERSONATION_ORG_KEY);
}
