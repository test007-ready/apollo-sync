'use client';

import { useQuery, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, api, onSessionLost, seedCsrfToken } from '../lib/api';
import { SessionContext } from '../lib/session-context';
import { pushToast } from '../lib/toast';
import { BRAND_KEY } from '../hooks/use-org';
import { usePerfBootstrap } from '../lib/perf';
import { OrbitalIntroGate } from './orbital-intro';
import { ToastHost } from './toast-host';
import type { AuthMe, Impersonation, Role } from '../types/api';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: false,
      retry: (count, error) => (error instanceof ApiError ? error.retryable && count < 2 : count < 1),
    },
    mutations: { retry: 0 },
  },
});

export function AppProviders({ children }: { children: React.ReactNode }) {
  usePerfBootstrap();
  return (
    <QueryClientProvider client={queryClient}>
      <SessionBoundary>{children}</SessionBoundary>
      <OrbitalIntroGate />
      <ToastHost />
    </QueryClientProvider>
  );
}

function SessionBoundary({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [me, setMe] = useState<AuthMe | null>(null);
  const [settled, setSettled] = useState(false);

  const brandQuery = useQuery({
    queryKey: BRAND_KEY,
    queryFn: () => api.org.brand(),
    enabled: Boolean(me?.org8),
    staleTime: 5 * 60_000,
  });

  const sessionsQuery = useQuery({
    queryKey: ['auth', 'sessions', me?.user_id ?? 'anonymous'],
    queryFn: () => api.auth.sessions(),
    enabled: Boolean(me),
    staleTime: 30_000,
  });

  const applyMe = useCallback((next: AuthMe) => {
    setMe(next);
    // Every cookie is HttpOnly, so the double-submit value only ever arrives in a body.
    seedCsrfToken(next.csrf);
  }, []);

  useEffect(() => {
    let cancelled = false;
    api.auth
      .me()
      .then((next) => {
        if (!cancelled) applyMe(next);
      })
      .catch(() => {
        if (!cancelled) setMe(null);
      })
      .finally(() => {
        if (!cancelled) setSettled(true);
      });
    return () => {
      cancelled = true;
    };
  }, [applyMe]);

  useEffect(() => {
    const off = onSessionLost((reason) => {
      setMe(null);
      queryClient.clear();
      pushToast({
        id: 'session-lost',
        tone: 'warn',
        title: reason === 'revoked' ? 'This session was revoked' : 'Your session ended',
        body: 'Sign in again to continue. Nothing you staged was sent.',
        ttlMs: 0,
      });
      router.replace(`/login?next=${encodeURIComponent(pathname ?? '/')}`);
    });
    return off;
  }, [pathname, router]);

  const signOut = useCallback(async () => {
    try {
      await api.auth.logout();
    } finally {
      setMe(null);
      queryClient.clear();
      router.replace('/login');
    }
  }, [router]);

  const switchOrg = useCallback(
    async (orgId: string) => {
      const rotated = await api.auth.refresh({ org: orgId });
      seedCsrfToken(rotated.csrf);
      queryClient.clear();
      applyMe(await api.auth.me());
    },
    [applyMe],
  );

  const impersonating = useMemo<Impersonation | null>(() => {
    const row = sessionsQuery.data?.find((session) => session.current && session.kind === 'impersonation');
    if (!row) return null;
    return {
      org8: row.org8,
      org_name: me?.org_name ?? null,
      role: (row.role as Role | null) ?? null,
      started_at: row.issued_at,
    };
  }, [me?.org_name, sessionsQuery.data]);

  const value = useMemo(
    () => ({
      me,
      loading: !settled,
      role: me?.role ?? null,
      isPlatformAdmin: me?.control_role === 'platform_admin',
      impersonating,
      brand: brandQuery.data ?? null,
      reload: () => {
        void api.auth
          .me()
          .then(applyMe)
          .catch(() => setMe(null));
      },
      signOut,
      applyMe,
      switchOrg,
    }),
    [applyMe, brandQuery.data, impersonating, me, settled, signOut, switchOrg],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
