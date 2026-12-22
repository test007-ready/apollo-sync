'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useSession } from '../../hooks/use-permission';
import { AppShell } from '../../components/app-shell';
import { Button } from '../../components/ui/button';
import { CardSkeleton } from '../../components/ui/skeleton';
import { ApiError } from '../../lib/api';

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const { me, loading, switchOrg } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [binding, setBinding] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !me) router.replace(`/login?next=${encodeURIComponent(pathname ?? '/')}`);
  }, [loading, me, pathname, router]);

  if (loading || !me) {
    return (
      <div className="mx-auto max-w-3xl space-y-3 p-6">
        <p className="kk-label">Opening your workspace</p>
        <CardSkeleton lines={5} />
        <CardSkeleton lines={3} />
      </div>
    );
  }

  if (me.mfa_pending) {
    return (
      <div className="mx-auto max-w-xl space-y-4 p-6">
        <h1 className="kk-display text-xl text-parchment">Two-step verification is required</h1>
        <p className="text-sm text-muted">
          This seat cannot carry a workspace until an authenticator is enrolled.
        </p>
        <Link href={`/mfa?next=${encodeURIComponent(pathname ?? '/')}`}>
          <Button variant="primary" size="md">
            Set up my authenticator
          </Button>
        </Link>
      </div>
    );
  }

  if (!me.org8) {
    const seats = me.memberships.filter((m) => m.status === 'active');
    return (
      <div className="mx-auto max-w-xl space-y-5 p-6">
        <header className="space-y-1.5">
          <p className="kk-label">No workspace bound</p>
          <h1 className="kk-display text-xl text-parchment">Choose the workspace for this session</h1>
          <p className="text-sm text-muted">
            The gateway binds one organisation per session. Pick the seat you want to work in.
          </p>
        </header>

        {seats.length ? (
          <ul className="space-y-2">
            {seats.map((seat) => (
              <li key={seat.org_id}>
                <Button
                  variant="outline"
                  size="md"
                  className="w-full justify-between"
                  pending={binding === seat.org_id}
                  onClick={async () => {
                    setBinding(seat.org_id);
                    setError(null);
                    try {
                      await switchOrg(seat.org_id);
                    } catch (err) {
                      setError(err instanceof ApiError ? err.plain : 'That workspace could not be opened.');
                    } finally {
                      setBinding(null);
                    }
                  }}
                >
                  <span className="kk-num">{seat.org8}</span>
                  <span className="text-2xs text-muted">{seat.role}</span>
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">
            This account holds no active seat yet. Request a workspace, or wait for an administrator to approve
            the one you asked for.
          </p>
        )}

        {error ? (
          <p role="alert" className="text-sm text-verdict-no">
            {error}
          </p>
        ) : null}

        <Link href="/request-access" className="text-sm text-gold-300 underline underline-offset-2">
          Request a workspace
        </Link>
      </div>
    );
  }

  return <AppShell>{children}</AppShell>;
}
